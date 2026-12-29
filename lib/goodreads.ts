export type GoodreadsBook = { id: string; title: string; author: string; series?: string; year?: number };

/** Reads CSV text, including quoted commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.length > 1 || row[0]) rows.push(row);
    row = [];
    cell = "";
  };
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; endRow(); }
    else cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** "The Deal (Off-Campus, #1)" becomes the title "The Deal" and the series "Off-Campus". */
export function splitTitle(full: string): { title: string; series?: string } {
  const m = /^(.+?)\s*\(([^()]*?),?\s*#[^()]*\)\s*$/.exec(full.trim());
  if (m && m[2].trim()) return { title: m[1].trim(), series: m[2].trim() };
  // Some have no number: "The Midnight Taxi (The Taxicab Mysteries)"
  const named = /^(.+?)\s*\(((?:[^(),]*\s)(?:myster(?:y|ies)|trilogy|duet|duology|series|saga|chronicles|novels?))\b[^()]*\)\s*$/i.exec(full.trim());
  return named ? { title: named[1].trim(), series: named[2].replace(/\s+(series|novels?)$/i, "").trim() } : { title: full.trim() };
}

/** Finds the books on the "read" shelf, or says which columns are missing. */
export function readGoodreads(text: string): { books: GoodreadsBook[] } | { missing: string[] } {
  const [head = [], ...rows] = parseCsv(text);
  const column = new Map(head.map((h, i) => [h.trim().toLowerCase(), i]));
  const missing = ["Book Id", "Title", "Author", "Exclusive Shelf", "Date Read"].filter((h) => !column.has(h.toLowerCase()));
  if (missing.length) return { missing };
  const books: GoodreadsBook[] = [], seen = new Set<string>();
  for (const row of rows) {
    const get = (h: string) => (row[column.get(h)!] ?? "").replace(/\s+/g, " ").trim();
    const id = get("book id"), full = get("title");
    if (!id || !full || seen.has(id) || get("exclusive shelf").toLowerCase() !== "read") continue;
    seen.add(id);
    const year = /\b(?:19|20)\d\d\b/.exec(get("date read"))?.[0];
    books.push({ id: id.slice(0, 40), ...splitTitle(full.slice(0, 290)), author: get("author").slice(0, 200) || "Unknown author", year: year ? Number(year) : undefined });
  }
  return { books };
}
