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

const SAME_PLACE = new Map(Object.entries({
  nyc: "new york", ny: "new york", "new york city": "new york", "new york new york": "new york", "new york ny": "new york", la: "los angeles", sf: "san francisco",
  dc: "washington dc", "washington d c": "washington dc", vegas: "las vegas", philly: "philadelphia", nola: "new orleans",
  uk: "united kingdom", britain: "united kingdom", "great britain": "united kingdom",
}));
/** Where a well-known city is, so "Boston, MA" is Boston but "Paris, Texas" isn't Paris. */
const HOME = new Map(Object.entries({
  boston: "massachusetts", chicago: "illinois", seattle: "washington", "san francisco": "california", "los angeles": "california", hollywood: "california", "las vegas": "nevada",
  atlanta: "georgia", austin: "texas", dallas: "texas", houston: "texas", baltimore: "maryland", charleston: "south carolina", cincinnati: "ohio", cleveland: "ohio", denver: "colorado",
  detroit: "michigan", miami: "florida", milwaukee: "wisconsin", minneapolis: "minnesota", nashville: "tennessee", philadelphia: "pennsylvania", phoenix: "arizona", pittsburgh: "pennsylvania",
  savannah: "georgia", "new orleans": "louisiana", nantucket: "massachusetts", "cape cod": "massachusetts", "palm springs": "california",
}));
/** Different words for exactly the same thing */
const SYNONYMS = new Map(Object.entries({
  attorney: "lawyer", physician: "doctor", reporter: "journalist", realtor: "real estate agent", actress: "actor", bookstore: "bookshop", "fake relationship": "fake dating", "pretend dating": "fake dating",
  "leprosy colony": "leprosy settlement", "leper colony": "leprosy settlement", leprosarium: "leprosy settlement", "serial murderer": "serial killer", crossword: "crossword puzzle", graveyard: "cemetery", "single father": "single dad", "single mother": "single mom",
}));
const STATES = new Map(
  `al alabama,ak alaska,az arizona,ar arkansas,ca california,co colorado,ct connecticut,de delaware,fl florida,ga georgia,id idaho,il illinois,ia iowa,ks kansas,ky kentucky,la louisiana,md maryland,ma massachusetts,mi michigan,mn minnesota,ms mississippi,mo missouri,mt montana,ne nebraska,nv nevada,nh new hampshire,nj new jersey,nm new mexico,ny new york,nc north carolina,nd north dakota,oh ohio,pa pennsylvania,ri rhode island,sc south carolina,sd south dakota,tn tennessee,tx texas,ut utah,vt vermont,va virginia,wa washington,wv west virginia,wi wisconsin,wy wyoming,hawaii hawaii,maine maine,indiana indiana,oregon oregon,oklahoma oklahoma`
    .split(",").map((s): [string, string] => [s.slice(0, s.indexOf(" ")), s.slice(s.indexOf(" ") + 1)]),
);
const STATE_END = new RegExp(` (${[...new Set(STATES.values())].sort((a, b) => b.length - a.length).join("|")})$`);
const KNOWN_PLACES = new Set(PLACES.map(([p]) => normalize(p)));
const FULL_TERMS = TERMS.map(([name, category, , pattern]) => ({ category, key: noArticle(normalize(name)), re: new RegExp(`^(?:${pattern})$`, "iu") }));

/** "dogs" and "dog" are the same. Leaves words like "chess" and "tennis" alone. */
const singular = (w: string) => (w.length < 4 || /(ss|us|is)$/.test(w) ? w : w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.replace(/(?<=ch|sh|x)es$|s$/, ""));

/** "Dr. Grace Ivers" is "Grace". */
export function firstName(name: string): string {
  const words = name.trim().replace(/^((?:\p{L}\.\s+)+\p{L}\.)(?=\s|$)/u, (m) => m.replace(/\s/g, "")).split(/\s+/); // "J. D." is one name
  return (words.length > 1 && TITLES.test(`${normalize(words[0])} x`) ? words[1] : words[0]) ?? "";
}

/** Titles match with "&" or "and", and with or without a leading "The". */
const titleKey = (t: string) => noArticle(normalize(t.replace(/&/g, " and ")));
/** Takes off a subtitle or a note in brackets, but keeps a volume number, which makes it a different book. */
export function mainTitle(t: string): string {
  const [main, ...rest] = t.replace(/\s*\([^()]*\)\s*$/, "").split(/:\s/);
  return main.trim() && !/\d|\b(vol|volume|part|book)\b/i.test(rest.join(" ")) ? main.trim() : t;
}
export function sameTitle(a: string, b: string): boolean {
  const [x, y, mx, my] = [titleKey(a), titleKey(b), titleKey(mainTitle(a)), titleKey(mainTitle(b))];
  return x === y || x === my || y === mx; // one of them left the subtitle out
}

/**
 * How a wording is compared. `short` also matches when the other wording stops there:
 * "Dartmouth" for "Dartmouth College". `like` only means the reader should be asked.
 */
export type Key = { full: string; short?: string; like?: string };
const remembered = new Map<string, Key>();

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
  // Characters match on first name, so Hannah Wells matches Hannah Hall. "J.D." and "Mary-Kate" are whole names.
  if (category === "character") return { full: normalize(firstName(wording).replace(/[^\p{L}\p{N}]/gu, "")) };
  if (category === "school") {
    const full = key.replace(/^(u|univ|uni) of /, "university of ").replace(/ (univ|uni|u)$/, " university").replace(/ coll$/, " college").replace(/ hs$/, " high school");
    const short = full.replace(/^university of (?=.)/, "").replace(/ (college|university|academy|high school|prep|prep school|school)$/, "");
    return { full, short: short === full ? undefined : short };
  }
  if (category === "place") {
    const spelled = SAME_PLACE.get(key) ?? key.replace(/ ([a-z]{2})$/, (all, s) => (STATES.has(s) ? ` ${STATES.get(s)}` : all));
    if (SAME_PLACE.has(spelled)) return { full: SAME_PLACE.get(spelled)! };
    if (KNOWN_PLACES.has(spelled)) return { full: spelled };
    const state = STATE_END.exec(spelled)?.[1], city = state && spelled.slice(0, -state.length - 1);
    if (city && HOME.get(city) === state) return { full: city };
    if (city && city.length >= 4) return { full: spelled, like: city };
  }
  const plain = key.split(" ").map(singular).join(" "), full = SYNONYMS.get(plain) ?? plain;
  const bare = wording.trim().replace(/^(a|an|the)\s+/i, "");
  const term = FULL_TERMS.find((t) => t.category === category && (t.re.test(bare) || t.re.test(key)));
  return { full, like: term?.key.split(" ").map(singular).join(" ") };
}

/** Whether a new wording is certainly the same as something with these wordings. */
export function joins(have: Key[], key: Key): boolean {
  if (have.some((k) => k.full === key.full)) return true;
  const base = key.short ?? key.full;
  if (!have.some((k) => (k.short ?? k.full) === base && (key.short ? k.full === base : k.short === base))) return false;
  // Boston is already Boston College here, so Boston University must be something else.
  return !key.short || !have.some((k) => k.short === base && k.full !== key.full);
}
/** Close enough to ask: "Corgi" and "Dog", or "Paris" and "Paris, Texas". */
export const alike = (a: Key, b: Key) => a.like === b.full || b.like === a.full;

const SCHOOL_NAME = /( (college|university|univ|academy|high school|prep school|law school|medical school)$)|^(university|univ) of /;
const SCHOOL_ONLY = new Set(SCHOOLS.map(([s]) => normalize(s)).filter((s) => s !== "princeton"));

/** Dartmouth is a school even if it's entered as a place. Oxford and College Park stay places. */
export function settle(category: Category, name: string): Category {
  if (category !== "place") return category;
  const key = noArticle(normalize(name));
  return SCHOOL_NAME.test(key) || SCHOOL_ONLY.has(key) ? "school" : category;
}

/** The kind of detail something probably is, or nothing when it isn't clear. */
export function guessCategory(name: string): Category | undefined {
  const key = noArticle(normalize(name)), plain = name.trim().replace(/^(a|an|the)\s+/i, "");
  if (!key) return undefined;
  const term = FULL_TERMS.find((t) => t.key === key || t.re.test(plain));
  if (term) return term.category;
  if (SCHOOL_NAME.test(key) || SCHOOL_ONLY.has(key)) return "school";
  const words = name.trim().replace(/^\S+\.\s+/, "").split(/\s+/), first = normalize(words[0]);
  // Austin, Ruby and Hope could be several things.
  if (TRICKY.has(first) && words.length === 1) return undefined;
  if (KNOWN_PLACES.has(key) || SAME_PLACE.has(key) || HOME.has(matchKey("place", name).full)) return "place";
  return NAMES.has(first) && words.length <= 3 && words.slice(1).every((w) => /^\p{Lu}/u.test(w)) ? "character" : undefined;
}
const TRICKY = new Set([...TRICKY_NAMES].map(normalize));
const NAMES = new Set([...COMMON_NAMES, ...OTHER_NAMES, ...TRICKY_NAMES].map(normalize));
