import { matchKey, normalize, sameKey } from "./terms";
import { PLACES } from "./words";
import type { Book, BookDetail, Category, Connection, Detail, Library } from "./types";

export { normalize } from "./terms";

const keys = (d: Detail) => [d.name, ...(d.aliases ?? [])].map((n) => matchKey(d.category, n));

/** Find an existing detail by any of its wordings, only within one category. */
export function findDetail(details: Detail[], category: Category, wording: string): Detail | undefined {
  const key = matchKey(category, wording);
  if (!key.full) return undefined;
  const same = details.filter((d) => d.category === category);
  // An exact match wins. A short form only matches when one side has it: Boston College isn't Boston University.
  return same.find((d) => keys(d).some((k) => k.full === key.full)) ?? same.find((d) => keys(d).some((k) => sameKey(k, key)));
}

/** A detail that might be the same thing, close enough that the reader should be asked. */
export function maybeSame(details: Detail[], category: Category, wording: string): Detail | undefined {
  const key = matchKey(category, wording);
  if (key.full.length < 3 || findDetail(details, category, wording)) return undefined;
  // A made-up school might be entered as a place in one book and a school in another.
  if (category === "school" || category === "place") {
    const other = details.find((d) => d.category === (category === "school" ? "place" : "school") && !PLACES.some(([p]) => normalize(p) === normalize(category === "place" ? wording : d.name))
      && sameKey(matchKey("school", d.name), matchKey("school", wording)));
    if (other) return other;
  }
  const text = key.full.replace("=", "");
  const sound = (w: string) => w.replace(/ck|c/g, "k").replace(/ph/g, "f").replace(/y/g, "i").replace(/h/g, "").replace(/(.)\1/g, "$1").replace(/ie$|e$/, "i");
  return details.find((d) => d.category === category && keys(d).some((k) => {
    const w = k.full.replace("=", "");
    if (category === "character") return sound(w) === sound(text); // Hanna and Hannah
    const [short, long] = w.length < text.length ? [w, text] : [text, w];
    return short.length >= 4 && (` ${long} `.includes(` ${short} `) || (long.length >= 6 && oneTypoApart(short, long)));
  }));
}

function oneTypoApart(short: string, long: string): boolean {
  if (long.length - short.length > 1) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  return short.slice(long.length === short.length ? i + 1 : i) === long.slice(i + 1);
}

/** Books by one author only count as unrelated when we know they're in different series. */
function expectedLink(a: Book, b: Book): Connection["expected"] {
  const [s, t] = [normalize(a.series ?? ""), normalize(b.series ?? "")];
  if (s && s === t) return "series";
  const author = normalize(a.author);
  return author && author === normalize(b.author) && !(s && t) ? "author" : undefined;
}

/**
 * How surprising one shared detail is, 0 to 1. Rarity in books generally does
 * most of the work. Rarity in this library counts for more as the library
 * grows, because everything looks rare when there are only a few books.
 */
export function surprise(commonness: number, booksWithIt: number, totalBooks: number): number {
  const general = 1 - commonness;
  const inLibrary = totalBooks > 2 ? 1 - Math.log(booksWithIt / 2) / Math.log(totalBooks / 2) : 0.5;
  const weight = 0.4 * (totalBooks / (totalBooks + 50));
  return Math.max(0, Math.min(1, (1 - weight) * general + weight * inLibrary));
}

/** Lines are always worked out from confirmed details, never stored. */
export function findConnections({ books, details, bookDetails }: Library): Connection[] {
  const book = new Map(books.map((b) => [b.id, b]));
  const booksByDetail = new Map<string, Set<string>>();
  for (const bd of bookDetails) {
    if (bd.status !== "confirmed" || !book.has(bd.bookId)) continue;
    const set = booksByDetail.get(bd.detailId) ?? new Set();
    set.add(bd.bookId);
    booksByDetail.set(bd.detailId, set);
  }

  const names = new Map(details.map((d) => [d.id, normalize(d.name)]));
  const overlaps = (a: string, b: string) => ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
  const pairs = new Map<string, { a: string; b: string; shared: { id: string; s: number }[] }>();
  for (const d of details) {
    const ids = [...(booksByDetail.get(d.id) ?? [])].sort();
    if (ids.length < 2) continue;
    const s = surprise(d.commonness, ids.length, books.length);
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const id = `${ids[i]}~${ids[j]}`;
        const pair = pairs.get(id) ?? { a: ids[i], b: ids[j], shared: [] };
        pair.shared.push({ id: d.id, s });
        pairs.set(id, pair);
      }
  }

  return [...pairs.entries()]
    .map(([id, { a, b, shared }]) => {
      shared.sort((x, y) => y.s - x.s);
      const expected = expectedLink(book.get(a)!, book.get(b)!);
      // Each extra shared detail closes part of the remaining gap to 1.
      // "Hockey" adds nothing when they already share "Hockey player".
      const extra = shared.filter((x, i) => !shared.some((y, j) => j !== i && overlaps(names.get(x.id)!, names.get(y.id)!) && (y.s > x.s || (y.s === x.s && j < i))));
      const score = expected ? 0 : 1 - extra.reduce((left, x) => left * (1 - x.s), 1);
      return { id, a, b, detailIds: shared.map((x) => x.id), score, expected };
    })
    .sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
}

/** The best match for one book, leaving out books that were bound to have things in common. */
export function bestSurprise(connections: Connection[], bookId: string): Connection | undefined {
  return connections.find((c) => !c.expected && (c.a === bookId || c.b === bookId));
}

export function surpriseLabel(c: Pick<Connection, "score" | "expected">): string {
  if (c.expected) return c.expected === "series" ? "Same series" : "Same author";
  if (c.score >= 0.85) return "Very unexpected";
  if (c.score >= 0.6) return "Unexpected";
  return "Fairly common";
}

/** What a shared detail says on the web, e.g. "Both have a character who went to Dartmouth". */
export function sentence({ category, name }: Pick<Detail, "category" | "name">): string {
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  const a = (/^(a|an|the) /.test(lower) ? "" : /^[aeiou]/.test(lower) ? "an " : "a ") + lower;
  switch (category) {
    case "character": return `Both have a character named ${name}`;
    case "school": return `Both have a character who went to ${name}`;
    case "place": return `Both are set in ${/^(A|An|The) /.test(name) ? lower : name}`;
    case "hobby": return `Both have a character who’s into ${lower}`;
    case "trope": return `Both use the ${lower} trope`;
    case "object": return `Both feature ${a}`;
    default: return `Both have ${a}`;
  }
}

/** Two books that might share a detail, waiting for the reader to say so */
export type Possible = { key: string; detail: Detail; a: BookDetail; b: BookDetail; score: number };

/** The next pair to ask about for each detail, most surprising first. */
export function possibleLinks({ books, details, bookDetails }: Library, skipped: Set<string> = new Set()): Possible[] {
  const book = new Map(books.map((b) => [b.id, b]));
  const byDetail = new Map<string, BookDetail[]>();
  for (const x of bookDetails) {
    if (x.status === "removed" || !book.has(x.bookId)) continue;
    const list = byDetail.get(x.detailId);
    if (list) list.push(x);
    else byDetail.set(x.detailId, [x]);
  }
  const found: Possible[] = [];
  for (const detail of details) {
    const all = byDetail.get(detail.id) ?? [];
    if (all.length < 2) continue;
    const list = [...all].sort((x, y) => Number(y.status === "confirmed") - Number(x.status === "confirmed")).slice(0, 40);
    search: for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i], list[j]], key = `${detail.id}:${a.bookId}:${b.bookId}`;
        if ((a.status === "confirmed" && b.status === "confirmed") || skipped.has(key) || expectedLink(book.get(a.bookId)!, book.get(b.bookId)!)) continue;
        found.push({ key, detail, a, b, score: surprise(detail.commonness, all.length, books.length) });
        break search;
      }
  }
  return found.sort((x, y) => y.score - x.score || x.key.localeCompare(y.key));
}
