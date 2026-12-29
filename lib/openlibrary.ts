import { normalize } from "./terms";
import type { Suggestion } from "./suggest";
import { suggest } from "./suggest";

/** What a search result shows */
export type Hit = { key: string; title: string; author: string; authors: string[]; year?: number; coverId?: number; series?: string };
/** A hit with everything its listing says about the story */
export type Listing = Hit & { people: string[]; places: string[]; subjects: string[]; description: string };

const HOST = "https://openlibrary.org";
const HIT = "key,title,author_name,cover_i,first_publish_year,series_name";
export const coverUrl = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`;

/** Open Library sometimes drops a connection, so try again before giving up. */
async function get(url: string, signal?: AbortSignal): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      const limit = AbortSignal.timeout(15000);
      const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
      if (!res.ok) throw new Error(`Open Library answered ${res.status}`);
      return await res.json();
    } catch (e) {
      if (signal?.aborted || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
}

const texts = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : typeof x === "string" ? [x] : []);

/** Listings write series several ways: a series field, or a "Series:Off-Campus" subject. */
const seriesTag = (subjects: string[]) =>
  subjects.find((s) => /^series?:/i.test(s))?.replace(/^series?:/i, "").replace(/_|(?<=The)-/g, " ").trim();

function toHit(d: any): Hit {
  const authors = texts(d.author_name);
  return {
    key: d.key, title: d.title.trim(), authors, author: authors[0]?.trim() ?? "Unknown author",
    year: d.first_publish_year, coverId: d.cover_i, series: texts(d.series_name)[0] ?? seriesTag(texts(d.subject)),
  };
}
const usable = (data: any): any[] => (Array.isArray(data?.docs) ? data.docs : []).filter((d: any) => typeof d.key === "string" && typeof d.title === "string");

const searches = new Map<string, Hit[]>();
const queryKey = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

/** Results from an earlier search that still fit, to show while the real ones load. */
export function recall(query: string): Hit[] | undefined {
  const q = queryKey(query), exact = searches.get(q);
  if (exact) return exact;
  const words = normalize(query).split(" ");
  const seen = new Map<string, Hit>();
  for (const hits of searches.values()) for (const h of hits) {
    const text = ` ${normalize(`${h.title} ${h.authors.join(" ")}`)}`;
    if (words.every((w) => text.includes(` ${w}`))) seen.set(h.key, h);
  }
  return seen.size ? [...seen.values()].slice(0, 6) : undefined;
}
export const known = (query: string) => searches.has(queryKey(query));

export async function search(query: string, signal?: AbortSignal): Promise<Hit[]> {
  const q = queryKey(query);
  const cached = searches.get(q);
  if (cached) return cached;
  const ask = async (text: string) => usable(await get(`${HOST}/search.json?${new URLSearchParams({ q: text, limit: "8", fields: HIT })}`, signal)).map(toHit);
  // Characters with a special meaning in Open Library searches
  const plain = q.replace(/["\\():*?~^[\]{}/!]/g, " ").trim();
  const words = normalize(plain).split(" ");
  const fits = (h: Hit) => { const t = ` ${normalize(`${h.title} ${h.authors.join(" ")}`)}`; return words.every((w) => t.includes(` ${w}`)); };
  let hits = await ask(plain);
  if (!hits.some(fits)) {
    // The last word may be unfinished: "the covenant of wat"
    const more = await ask(`${plain}*`);
    if (more.some(fits) || !hits.length) hits = more;
  }
  const seen = new Set<string>();
  hits = hits.filter((h) => {
    const id = `${h.title}|${h.author}`.toLowerCase();
    return !seen.has(id) && seen.add(id);
  });
  hits = [...hits.filter(fits), ...hits.filter((h) => !fits(h))].slice(0, 6);
  searches.set(q, hits);
  return hits;
}

const pages = new Map<string, Promise<Listing>>();

/** A book's own page, in one request. Remembered, so it can be fetched before it's needed. */
export function listing(hit: Hit): Promise<Listing> {
  if (!/^\/works\/OL\w+$/.test(hit.key)) return Promise.resolve({ ...hit, people: [], places: [], subjects: [], description: "" });
  let page = pages.get(hit.key);
  if (!page) {
    page = get(`${HOST}${hit.key}.json`).then((w): Listing => ({
      ...hit, series: hit.series ?? seriesTag(texts(w.subjects)), people: texts(w.subject_people), places: texts(w.subject_places), subjects: texts(w.subjects),
      description: typeof w.description === "string" ? w.description : typeof w.description?.value === "string" ? w.description.value : "",
    }));
    page.catch(() => pages.delete(hit.key));
    pages.set(hit.key, page);
  }
  return page;
}

export const suggestionsFor = async (hit: Hit): Promise<Suggestion[]> => suggest(await listing(hit));

const lastName = (author: string) => normalize(author.replace(/,?\s+(jr|sr|phd|md)\.?$/i, "")).split(" ").pop() ?? "";
/** Titles match without a subtitle, a leading "The", or a difference between "&" and "and". */
const mainTitle = (t: string) => t.replace(/\s*\([^()]*\)\s*$/, "").split(/:\s/)[0].trim() || t;
const titleKey = (t: string) => normalize(mainTitle(t).replace(/&/g, " and ")).replace(/^(a|an|the) (?=.)/, "");

export const GROUP = 10;

/** Looks up several books in one request. A book that isn't clearly found is left out, never guessed. */
export async function lookupGroup(books: { id: string; title: string; author: string }[], signal?: AbortSignal): Promise<Map<string, Listing>> {
  const clean = (s: string) => s.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim();
  const q = books.map((b) => {
    const title = clean(mainTitle(b.title)), last = lastName(b.author);
    const either = /&| and /i.test(title) ? `(title:"${title.replace(/&/g, "and")}" OR title:"${title.replace(/ and /gi, " & ")}")` : `title:"${title}"`;
    return `(${either}${last && b.author !== "Unknown author" ? ` AND author:"${last}"` : ""})`;
  }).join(" OR ");
  const docs = usable(await get(`${HOST}/search.json?${new URLSearchParams({ q, limit: "100", fields: `${HIT},person,place,subject,description` })}`, signal))
    .map((d): Listing => ({ ...toHit(d), people: texts(d.person), places: texts(d.place), subjects: texts(d.subject), description: texts(d.description)[0] ?? "" }));
  const richness = (l: Listing) => l.people.length * 40 + Math.min(l.description.length, 800) + l.subjects.length * 5 + (l.coverId ? 100 : 0);
  const found = new Map<string, Listing>();
  for (const b of books) {
    const same = docs.filter((d) => titleKey(d.title) === titleKey(b.title) && d.authors.some((a) => lastName(a) === lastName(b.author)));
    if (same.length) found.set(b.id, same.reduce((x, y) => (richness(y) > richness(x) ? y : x)));
  }
  return found;
}
