import type { Category } from "./types";
import { COMMON_NAMES, OTHER_NAMES, PLACES, SCHOOLS, TERMS, TRICKY_NAMES } from "./words";

/** Ignore capitals, accents and punctuation when comparing wordings. */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const noArticle = (key: string) => key.replace(/^(a|an|the) (?=.)/, "");
const TITLES = /^(dr|mr|mrs|ms|miss|sir|lady|lord|detective|inspector|captain|professor|aunt|uncle|agent|officer|father|sister) (?=.)/;

const SAME_PLACE: Record<string, string> = {
  nyc: "new york", ny: "new york", "new york city": "new york", "new york new york": "new york", "new york ny": "new york", la: "los angeles", sf: "san francisco",
  dc: "washington dc", "washington d c": "washington dc", vegas: "las vegas", philly: "philadelphia", nola: "new orleans",
  uk: "united kingdom", britain: "united kingdom", "great britain": "united kingdom", hamptons: "hamptons",
};
const STATES: Record<string, string> = Object.fromEntries(
  `al alabama,ak alaska,az arizona,ar arkansas,ca california,co colorado,ct connecticut,de delaware,fl florida,ga georgia,id idaho,il illinois,ia iowa,ks kansas,ky kentucky,la louisiana,md maryland,ma massachusetts,mi michigan,mn minnesota,ms mississippi,mo missouri,mt montana,ne nebraska,nv nevada,nh new hampshire,nj new jersey,nm new mexico,ny new york,nc north carolina,nd north dakota,oh ohio,pa pennsylvania,ri rhode island,sc south carolina,sd south dakota,tn tennessee,tx texas,ut utah,vt vermont,va virginia,wa washington,wv west virginia,wi wisconsin,wy wyoming,hawaii hawaii,maine maine,indiana indiana,oregon oregon,oklahoma oklahoma`
    .split(",").map((s) => [s.slice(0, s.indexOf(" ")), s.slice(s.indexOf(" ") + 1)]),
);
const STATE_END = new RegExp(` (${[...new Set(Object.values(STATES))].sort((a, b) => b.length - a.length).join("|")})$`);
const KNOWN_PLACES = new Set(PLACES.map(([p]) => normalize(p)));
const KNOWN_SCHOOLS = new Set(SCHOOLS.map(([s]) => normalize(s).replace(/ (college|university)$/, "")));
const FULL_TERMS = TERMS.map(([name, category, , pattern]) => ({ category, key: noArticle(normalize(name)), re: new RegExp(`^(?:${pattern})$`, "iu") }));

/** "dogs" and "dog" are the same. Leaves words like "chess" and "tennis" alone. */
const singular = (w: string) => (w.length < 4 || /(ss|us|is)$/.test(w) ? w : w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.replace(/(?<=ch|sh|x)es$|s$/, ""));

/** "Dr. Grace Ivers" is "Grace". */
export function firstName(name: string): string {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 && TITLES.test(`${normalize(words[0])} x`) ? words[1] : words[0]) ?? "";
}

export type Key = { full: string; short?: string };
const remembered = new Map<string, Key>();

/**
 * The form used for comparing two wordings. `short` is a form that also matches when the
 * other wording stops there: "Dartmouth" for "Dartmouth College", "Boston" for "Boston, MA".
 */
export function matchKey(category: Category, wording: string): Key {
  const id = `${category}:${wording}`;
  let key = remembered.get(id);
  if (!key) {
    key = work(category, noArticle(normalize(wording)), wording);
    remembered.set(id, key);
  }
  return key;
}

function work(category: Category, key: string, wording: string): Key {
  // Characters match on first name, so Hannah Wells matches Hannah Hall.
  if (category === "character") return { full: key.replace(TITLES, "").split(" ")[0] };
  if (category === "school") {
    const full = key.replace(/^(u|univ|uni) of /, "university of ").replace(/ (univ|uni|u)$/, " university").replace(/ coll$/, " college").replace(/ hs$/, " high school");
    const short = full.replace(/^university of (?=.)/, "").replace(/ (college|university|academy|high school|prep|prep school|school)$/, "");
    return { full, short: short === full ? undefined : short };
  }
  if (category === "place") {
    const spelled = SAME_PLACE[key] ?? key.replace(/ ([a-z]{2})$/, (all, s) => (STATES[s] ? ` ${STATES[s]}` : all));
    if (SAME_PLACE[spelled]) return { full: SAME_PLACE[spelled] };
    const short = KNOWN_PLACES.has(spelled) ? spelled : spelled.replace(STATE_END, "");
    if (short !== spelled && short.length >= 4) return { full: spelled, short: SAME_PLACE[short] ?? short };
    if (KNOWN_PLACES.has(spelled)) return { full: spelled };
  }
  // "attorney" and "lawyer", or "bookstore" and "bookshop"
  const plain = wording.trim().replace(/^(a|an|the)\s+/i, "");
  const term = FULL_TERMS.find((t) => t.category === category && (t.key === key || t.re.test(plain) || t.re.test(key)));
  return { full: term ? `=${term.key}` : key.split(" ").map(singular).join(" ") };
}

export const sameKey = (a: Key, b: Key) => a.full === b.full || a.short === b.full || b.short === a.full;

const SCHOOL_WORDS = /\b(college|university|univ|academy|high school|prep school|boarding school|law school|medical school)\b/;

/** Dartmouth is a school even if it's entered as a place. */
export function settle(category: Category, name: string): Category {
  if (category !== "place") return category;
  const key = noArticle(normalize(name));
  if (matchKey("place", name).full.startsWith("=")) return category; // "a boarding school" is a setting
  return SCHOOL_WORDS.test(key) || (KNOWN_SCHOOLS.has(key) && !KNOWN_PLACES.has(key)) ? "school" : category;
}

/** The kind of detail something probably is, or nothing when it isn't clear. */
export function guessCategory(name: string): Category | undefined {
  const key = noArticle(normalize(name)), plain = name.trim().replace(/^(a|an|the)\s+/i, "");
  if (!key) return undefined;
  const term = FULL_TERMS.find((t) => t.key === key || t.re.test(plain));
  if (term) return term.category;
  if (SCHOOL_WORDS.test(key) || KNOWN_SCHOOLS.has(key)) return "school";
  if (KNOWN_PLACES.has(key) || SAME_PLACE[key] || KNOWN_PLACES.has(matchKey("place", name).short ?? "")) return "place";
  const words = key.replace(TITLES, "").split(" ");
  return words.length <= 3 && NAMES.has(words[0]) ? "character" : undefined;
}
const NAMES = new Set([...COMMON_NAMES, ...OTHER_NAMES, ...TRICKY_NAMES].map(normalize));
