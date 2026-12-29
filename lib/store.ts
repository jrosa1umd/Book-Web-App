import { findDetail, normalize } from "./connections";
import { commonnessOf } from "./suggest";
import { firstName, joins, matchKey, sameTitle, settle } from "./terms";
import { CATEGORIES } from "./types";
import type { GoodreadsBook } from "./goodreads";
import { coverUrl } from "./openlibrary";
import type { Listing } from "./openlibrary";
import type { Suggestion } from "./suggest";
import type { Book, BookDetail, Category, Detail, Library } from "./types";

const KEY = "book-web.v1";
export const EMPTY: Library = { books: [], details: [], bookDetails: [] };
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** A detail the reader has kept for a book, before it's saved */
export type Kept = {
  category: Category; name: string; note?: string; source: BookDetail["source"]; commonness?: number;
  /** The listing's words, kept as evidence */
  why?: string;
  /** Set when the reader answered "are these the same?": a detail's id, or null for a new one */
  sameAs?: string | null;
};

export function load(): Library {
  try {
    return combine(parse(localStorage.getItem(KEY) ?? "") ?? EMPTY);
  } catch {
    return EMPTY;
  }
}

export function save(library: Library): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(library));
    return true;
  } catch {
    return false;
  }
}

export function onOtherTab(callback: () => void): () => void {
  const listen = (e: StorageEvent) => e.key === KEY && callback();
  addEventListener("storage", listen);
  return () => removeEventListener("storage", listen);
}

const str = (x: unknown, max = 300): x is string => typeof x === "string" && x.length > 0 && x.length <= max;

/** Reads saved books or a backup file, keeping only what has the right shape. */
export function parse(text: string): Library | undefined {
  let raw: any;
  try { raw = JSON.parse(text); } catch { return undefined; }
  if (!raw || ![raw.books, raw.details, raw.bookDetails].every(Array.isArray)) return undefined;
  const books = raw.books.filter((b: any) => b && str(b.id) && str(b.title) && str(b.author)).map((b: any): Book => ({
    id: b.id, title: b.title, author: b.author, series: str(b.series) ? b.series : undefined,
    goodreadsId: str(b.goodreadsId) ? b.goodreadsId : undefined, lookup: b.lookup === "todo" || b.lookup === "missing" ? b.lookup : undefined,
    cover: {
      ...drawnCover(b.title),
      image: str(b.cover?.image) && b.cover.image.startsWith("https://covers.openlibrary.org/") ? b.cover.image : undefined,
    },
  }));
  const details = raw.details.filter((d: any) => d && str(d.id) && str(d.name) && Object.hasOwn(CATEGORIES, d.category)).map((d: any): Detail => ({
    id: d.id, category: d.category, name: d.name, aliases: Array.isArray(d.aliases) ? d.aliases.filter((a: unknown) => str(a)) : undefined,
    commonness: typeof d.commonness === "number" ? Math.max(0, Math.min(1, d.commonness)) : commonnessOf(d.category, d.name),
  }));
  const ids = new Set([...books, ...details].map((x: Book | Detail) => x.id));
  const bookDetails = raw.bookDetails.filter((x: any) => x && ids.has(x.bookId) && ids.has(x.detailId)).map((x: any): BookDetail => ({
    bookId: x.bookId, detailId: x.detailId, note: str(x.note) ? x.note : undefined, why: str(x.why) ? x.why : undefined,
    source: x.source === "listing" ? "listing" : "reader",
    status: x.status === "confirmed" || x.status === "removed" ? x.status : "suggested",
  }));
  const hidden = Array.isArray(raw.hidden) ? raw.hidden.filter((k: unknown) => str(k)) : [];
  return { books, details, bookDetails, ...(hidden.length ? { hidden } : {}) };
}

const COLORS: [string, string][] = [
  ["#1f5f7a", "#ffe3a8"], ["#20232e", "#ff6a4d"], ["#ff8a3d", "#4a1030"], ["#f2c230", "#2b1a08"], ["#7a2f8f", "#ffd0e4"], ["#0f4a45", "#bdf0dc"], ["#3f6fd8", "#fff3d6"], ["#a3122f", "#ffe9d9"],
];
const MOTIF = ["book", "key", "heart", "moon", "books", "mask"];

export function drawnCover(title: string): Book["cover"] {
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [color, ink] = COLORS[h % COLORS.length];
  return { color, ink, motif: MOTIF[(h >>> 4) % MOTIF.length] };
}

export function findBook(library: Library, id: string, title: string, author: string): Book | undefined {
  return library.books.find((b) => b.id === id || (normalize(b.author) === normalize(author) && sameTitle(b.title, title)));
}

/**
 * Adds or updates a book. Its details become exactly the ones the reader kept,
 * apart from `undecided` detail ids, which stay as suggestions to ask about later.
 */
export function saveBook(library: Library, book: Book, kept: Kept[], undecided: Set<string> = new Set()): Library {
  const details = [...library.details];
  const links = new Map<string, BookDetail>();
  for (const given of kept) {
    const name = given.name.trim(), k = { ...given, category: settle(given.category, name) };
    if (!name) continue;
    let index = k.sameAs === null ? -1 : details.findIndex((d) => d.id === (k.sameAs ?? findDetail(details, k.category, name)?.id));
    if (index < 0) {
      const shown = k.category === "character" ? firstName(name) : name;
      index = details.push({ id: newId(), category: k.category, name: shown, commonness: k.commonness ?? commonnessOf(k.category, shown) }) - 1;
    } else {
      const d = details[index], wording = k.category === "character" ? firstName(name) : name;
      if (![d.name, ...(d.aliases ?? [])].some((n) => normalize(n) === normalize(wording))) details[index] = { ...d, aliases: [...(d.aliases ?? []), wording] };
    }
    // Keep the reader's own wording for this book when it says more than the detail's name.
    const note = k.note ?? (normalize(name) !== normalize(details[index].name) ? name : undefined);
    links.set(details[index].id, { bookId: book.id, detailId: details[index].id, note, why: k.why, source: k.source, status: "confirmed" });
  }
  const isNew = !library.books.some((b) => b.id === book.id);
  return tidy({
    ...library,
    books: isNew ? [...library.books, book] : library.books.map((b) => (b.id === book.id ? book : b)),
    details,
    bookDetails: [
      ...library.bookDetails.filter((x) => x.bookId !== book.id || (!links.has(x.detailId) && (x.status === "removed" || undecided.has(x.detailId)))),
      ...links.values(),
    ],
  });
}

export function deleteBook(library: Library, id: string): Library {
  return tidy({ ...library, books: library.books.filter((b) => b.id !== id), bookDetails: library.bookDetails.filter((x) => x.bookId !== id) });
}

export function deleteDetail(library: Library, id: string): Library {
  return tidy({ ...library, bookDetails: library.bookDetails.filter((x) => x.detailId !== id) });
}

/** Renames a detail everywhere. If the new name is already on the web, the two are joined. */
export function renameDetail(library: Library, id: string, name: string): { library: Library; id: string } {
  const old = library.details.find((d) => d.id === id)!;
  const twin = findDetail(library.details.filter((d) => d.id !== id), old.category, name);
  if (!twin)
    return { id, library: { ...library, details: library.details.map((d) => (d.id === id ? { ...d, name: name.trim(), aliases: undefined, commonness: commonnessOf(d.category, name) } : d)) } };
  return {
    id: twin.id,
    library: tidy({ ...library, bookDetails: relink(library.bookDetails, new Map([[id, twin.id]])) }),
  };
}

/** Joins details that were saved separately but mean the same thing, such as "Dartmouth" and "Dartmouth College". */
export function combine(library: Library): Library {
  const details: Detail[] = [], moved = new Map<string, string>();
  const byFull = new Map<string, Detail>(), byShort = new Map<string, Detail>();
  let changed = false;
  const confirmed = new Set(library.bookDetails.filter((x) => x.status === "confirmed").map((x) => x.detailId));
  // Confirmed ones first, so the reader's own wording is kept.
  for (const d of [...library.details].sort((a, b) => Number(confirmed.has(b.id)) - Number(confirmed.has(a.id)))) {
    const category = settle(d.category, d.name);
    const wordings = [d.name, ...(d.aliases ?? [])].map((n) => matchKey(category, n));
    const near = wordings.map((k) => byFull.get(`${category}:${k.full}`) ?? (k.short && byFull.get(`${category}:${k.short}`)) ?? byShort.get(`${category}:${k.full}`)).find((t) => !!t) || undefined;
    const theirs = near && [near.name, ...(near.aliases ?? [])].map((n) => matchKey(category, n));
    const twin = theirs && wordings.every((k) => joins(theirs, k)) ? near : undefined;
    const kept = twin ?? { ...d, category };
    for (const k of wordings) {
      if (k.full && !byFull.has(`${category}:${k.full}`)) byFull.set(`${category}:${k.full}`, kept);
      if (k.short && !byShort.has(`${category}:${k.short}`)) byShort.set(`${category}:${k.short}`, kept);
    }
    if (twin) {
      moved.set(d.id, twin.id);
      twin.aliases = [...new Set([...(twin.aliases ?? []), d.name, ...(d.aliases ?? [])])].filter((n) => n !== twin.name);
      changed = true;
    } else {
      details.push(kept);
      if (category !== d.category) changed = true;
    }
  }
  if (!changed) return library;
  return { ...library, details, bookDetails: relink(library.bookDetails, moved) };
}

/** Points links at joined details. If a book had both, the reader's own answer wins over a suggestion. */
function relink(bookDetails: BookDetail[], moved: Map<string, string>): BookDetail[] {
  const rank = { suggested: 0, removed: 1, confirmed: 2 };
  const links = new Map<string, BookDetail>();
  for (const x of bookDetails) {
    const y = { ...x, detailId: moved.get(x.detailId) ?? x.detailId }, id = `${y.bookId}|${y.detailId}`, had = links.get(id);
    if (!had || rank[y.status] > rank[had.status]) links.set(id, y);
  }
  return [...links.values()];
}

/** Drop details no book uses any more. */
function tidy(library: Library): Library {
  const used = new Set(library.bookDetails.map((x) => x.detailId));
  return { ...library, details: library.details.filter((d) => used.has(d.id)) };
}

/** Splits an import into books to add and books already here, by Goodreads ID or title and author. */
export function newFromGoodreads(library: Library, rows: GoodreadsBook[]): GoodreadsBook[] {
  const title = (t: string, a: string) => `${normalize(t.replace(/&/g, " and "))}|${normalize(a)}`;
  const ids = new Set(library.books.map((b) => b.goodreadsId)), titles = new Set(library.books.map((b) => title(b.title, b.author)));
  const byAuthor = new Map<string, string[]>();
  for (const b of library.books) byAuthor.set(normalize(b.author), [...(byAuthor.get(normalize(b.author)) ?? []), b.title]);
  return rows.filter((r) => {
    const key = title(r.title, r.author);
    if (ids.has(r.id) || titles.has(key) || byAuthor.get(normalize(r.author))?.some((t) => sameTitle(t, r.title))) return false;
    ids.add(r.id);
    titles.add(key);
    return true;
  });
}

export function addFromGoodreads(library: Library, rows: GoodreadsBook[]): Library {
  const added = newFromGoodreads(library, rows).map((r): Book => ({
    id: `gr-${r.id}`, title: r.title, author: r.author, series: r.series, goodreadsId: r.id, lookup: "todo", cover: drawnCover(r.title),
  }));
  return { ...library, books: [...library.books, ...added] };
}

/** Records what a lookup found. Details stay suggestions until the reader confirms them. */
export function addLookups(library: Library, results: { bookId: string; listing?: Listing; suggestions: Suggestion[]; keepBook?: boolean }[]): Library {
  const found = new Map(results.map((r) => [r.bookId, r]));
  const details = [...library.details], bookDetails = [...library.bookDetails];
  const known = new Set(library.books.map((b) => b.id));
  for (const r of results) {
    if (!known.has(r.bookId)) continue;
    const has = new Set(bookDetails.filter((x) => x.bookId === r.bookId).map((x) => x.detailId));
    for (const s of r.suggestions) {
      let detail = findDetail(details, s.category, s.name);
      if (!detail) details.push((detail = { id: newId(), category: s.category, name: s.name, commonness: s.commonness }));
      if (has.has(detail.id)) continue;
      has.add(detail.id);
      bookDetails.push({ bookId: r.bookId, detailId: detail.id, note: s.note, why: s.why, source: "listing", status: "suggested" });
    }
  }
  const books = library.books.map((b): Book => {
    const r = found.get(b.id);
    if (!r) return b;
    const image = r.listing?.coverId ? coverUrl(r.listing.coverId) : undefined;
    if (r.keepBook) return b;
    return { ...b, series: b.series ?? r.listing?.series, lookup: r.listing ? undefined : "missing", cover: { ...b.cover, image: b.cover.image ?? image } };
  });
  return { ...library, books, details, bookDetails };
}

/** The reader's answer about a possible link. Confirming it confirms the detail for both books. */
export function decide(library: Library, detailId: string, bookIds: string[], yes: boolean): Library {
  return {
    ...library,
    bookDetails: library.bookDetails.map((x) =>
      x.detailId === detailId && bookIds.includes(x.bookId) && x.status === "suggested" ? { ...x, status: yes ? "confirmed" : "removed" } : x),
  };
}

/** Confirms every suggestion for these details at once. Returns what changed, so it can be undone. */
export function confirmAll(library: Library, detailIds: Set<string>): { library: Library; changed: Set<string> } {
  const changed = new Set<string>();
  const bookDetails = library.bookDetails.map((x): BookDetail => {
    if (x.status !== "suggested" || !detailIds.has(x.detailId)) return x;
    changed.add(`${x.bookId}|${x.detailId}`);
    return { ...x, status: "confirmed" };
  });
  return { library: { ...library, bookDetails }, changed };
}
