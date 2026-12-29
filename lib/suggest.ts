import { firstName, matchKey, normalize } from "./terms";
import type { Category } from "./types";
import type { Listing } from "./openlibrary";
import { COMMON_NAMES, OTHER_NAMES, PLACES, SCHOOLS, TERMS, TRICKY_NAMES } from "./words";

export type Suggestion = {
  category: Category; name: string; commonness: number;
  /** Full wording in this book, such as "Hannah Wells" */
  note?: string;
  /** Where it came from, shown so the reader can judge it */
  why: string;
};

export function commonnessOf(category: Category, name: string): number {
  const key = normalize(name);
  if (category === "character") {
    const first = firstName(name);
    const has = (set: Set<string>) => [...set].some((n) => normalize(n) === normalize(first));
    return has(COMMON_NAMES) ? 0.7 : has(OTHER_NAMES) || has(TRICKY_NAMES) ? 0.5 : 0.25;
  }
  const known = category === "place" ? PLACES.find(([n]) => normalize(n) === key) : category === "school" ? SCHOOLS.find(([n]) => normalize(n) === key) : undefined;
  const term = TERMS.find(([n, c]) => c === category && [matchKey(category, name).full, matchKey(category, name).like].includes(matchKey(c, n).full));
  return known?.[1] ?? term?.[2] ?? { school: 0.2, place: 0.3, job: 0.35, pet: 0.3, hobby: 0.3, family: 0.45, object: 0.2, trope: 0.6, character: 0.5 }[category];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TITLES = /^(dr|mr|mrs|ms|miss|sir|lady|lord|detective|inspector|captain|professor|aunt|uncle|agent|officer|father|sister)\.?\s+/i;

const STARTERS = /^(a|after|all|and|as|at|because|before|but|by|can|does|even|enter|every|for|from|how|if|in|is|it|just|like|meanwhile|meet|now|on|once|only|or|poor|since|so|still|that|the|then|though|to|until|what|when|where|while|who|why|will|with|yet|young|dr\.?|miss|aunt|uncle|lady|lord|sir|princess|prince|queen|king|sister|nurse|agent)$/i;
/** Too broad, or another language's name for a country */
const NOT_PLACES = new Set(["united states", "usa", "america", "angleterre", "etats unis", "earth", "europe", "world"]);

/** Skips a match inside a proper name, such as "library" in "The Midnight Library". */
function findTerm(re: RegExp, text: string, category: Category): RegExpExecArray | undefined {
  for (const m of text.matchAll(new RegExp(re.source, "giu"))) {
    const capital = /^\p{Lu}\p{Ll}/u.test(m[0]);
    // A job in front of a name, as in "Detective Kat", still counts.
    if (capital && category !== "job" && (/\p{Lu}[\p{L}'’]*\s$/u.test(text.slice(0, m.index)) || /^\s\p{Lu}/u.test(text.slice(m.index + m[0].length)))) continue;
    return m;
  }
  return undefined;
}

/** A few words either side, so the reader sees the detail in context. */
function snippet(text: string, at: number, length: number): string {
  let from = Math.max(0, at - 32), to = Math.min(text.length, at + length + 32);
  while (from > 0 && /\S/.test(text[from - 1])) from--;
  while (to < text.length && /\S/.test(text[to])) to++;
  return `“${from ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}”`;
}

/** Spots details in a book's public listing with word lists. No AI is involved. */
export function suggest(book: Pick<Listing, "title" | "authors" | "people" | "places" | "subjects" | "description">): Suggestion[] {
  const found = new Map<string, Suggestion>();
  const add = (category: Category, name: string, why: string, note?: string) => {
    const id = `${category}:${normalize(name)}`;
    if (normalize(name) && !found.has(id)) found.set(id, { category, name, why, note, commonness: commonnessOf(category, name) });
  };
  // Links, markdown and lists of other editions aren't about the story.
  let text = (book.description ?? "").split(/-{5,}|also contained in/i)[0]
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_#]+/g, "").replace(/New York Times/gi, "NYT").replace(/\s+/g, " ").trim();
  for (const author of book.authors) text = text.replace(new RegExp(escape(author), "gi"), (m) => "·".repeat(m.length));

  const authorNames = new Set(book.authors.map(normalize));
  for (const person of book.people) {
    const full = person.replace(/\s*\([^)]*\)/g, "").trim();
    if (!full || authorNames.has(normalize(full)) || full.length > 40) continue;
    const nickname = full.match(/["“]([^"”]+)["”]/)?.[1];
    const first = nickname ?? full.replace(TITLES, "").split(/\s+/)[0];
    if (first.length < 2 || /^the$/i.test(first)) continue;
    add("character", first[0].toUpperCase() + first.slice(1), "Listed as a character", full.includes(" ") ? full : undefined);
  }

  // First names in the description or title, with a last name when there is one
  for (const [source, from] of [[text, ""], [book.title, "title"]] as const) {
    let surnameAt = -1;
    for (const m of source.matchAll(/(?<![\p{L}'’])(\p{Lu}\p{Ll}+)(?=(\s+)?(\p{Lu}\p{Ll}[\p{L}-]+)?)/gu)) {
      const [, first, gap, next] = m;
      if (!isName(first) || m.index === surnameAt) continue; // "Logan" in "John Logan"
      const surname = gap ? next : undefined;
      if (surname) surnameAt = m.index + first.length + gap.length;
      // "in Austin" is a city and "May" is a month, so these need a last name to count.
      if (TRICKY_NAMES.has(first) && (!surname || from || /\b(in|to|from|near|of|at)\s$/i.test(source.slice(0, m.index)))) continue;
      // "Kat Donovan" and "Mayor Kelly" are last names, but "When Hannah" and "Aunt Grace" aren't.
      const before = /(\p{Lu}[\p{L}'’.]*)\s$/u.exec(source.slice(0, m.index))?.[1];
      if (before && !STARTERS.test(before)) continue;
      const full = surname && !from && !isName(surname) ? `${first} ${surname}` : first;
      add("character", first, from ? "From the title" : snippet(source, m.index, full.length), full === first ? undefined : full);
    }
  }

  for (const place of book.places) {
    const name = place.replace(/\s*\([^)]*\)/g, "").trim();
    if (name.length < 3 || name.length > 40 || !/^\p{Lu}/u.test(name) || found.has(`character:${normalize(name)}`) || NOT_PLACES.has(normalize(name))) continue;
    add("place", name, "Listed as a place");
  }
  for (const [name] of PLACES) {
    // "in Austin" is a place; "Austin smiled" isn't.
    const m = new RegExp(`\\b(?:in|to|from|near|of|at|across|outside|around|through|southern|northern|downtown|rural|coastal)\\s+(${escape(name)})(?![\\p{L}'’]| (?:University|College|State))`, "u").exec(text);
    if (m && !/university $/i.test(text.slice(0, m.index)) && !(m[0].startsWith("of ") && /\p{Lu}\p{L}*\s$/u.test(text.slice(0, m.index)))) add("place", name, snippet(text, m.index, m[0].length));
  }

  for (const m of text.matchAll(/\b(University of \p{Lu}\p{Ll}+(?:,? \p{Lu}\p{Ll}+){0,2}|(?:\p{Lu}\p{Ll}+ ){1,3}(?:University|College|Academy|High School|Prep))\b/gu))
    add("school", m[1].replace(/^(The|At|In|From|When|After) /, ""), snippet(text, m.index, m[0].length));
  for (const [name] of SCHOOLS) {
    const m = new RegExp(`\\b${escape(name)}\\b`).exec(text);
    if (m && ![...found.values()].some((s) => s.category === "school" && s.name.startsWith(name))) add("school", name, snippet(text, m.index, m[0].length));
  }

  const subjects = book.subjects.filter((s) => !/:|open library|staff picks|^fiction\b.*general|bestseller|(mystery|crime|suspense).*detective|detective.*(mystery|fiction|stories)/i.test(s));
  for (const [name, category, , pattern] of TERMS) {
    const re = new RegExp(`(?<![\\p{L}-])(?:${pattern})(?![\\p{L}-])`, "iu");
    const m = findTerm(re, text, category);
    const subject = m ? undefined : subjects.find((s) => re.test(s));
    if (m) add(category, name, snippet(text, m.index, m[0].length));
    else if (subject) add(category, name, `Listed under “${subject}”`);
    else if (re.test(book.title)) add(category, name, "From the title");
  }
  // Rarest first within each kind, since those make the best surprises.
  const order: Category[] = ["character", "school", "place", "job", "pet", "hobby", "family", "object", "trope"];
  return [...found.values()].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.commonness - b.commonness);
}

function isName(word: string): boolean {
  return COMMON_NAMES.has(word) || OTHER_NAMES.has(word) || TRICKY_NAMES.has(word);
}

/** For a book with no listing, the title is still a clue. */
export const fromTitle = (book: { title: string; author: string }) =>
  ({ title: book.title, authors: [book.author], people: [], places: [], subjects: [], description: "" });
