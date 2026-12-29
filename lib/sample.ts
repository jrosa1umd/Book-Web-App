import type { Book, BookDetail, Detail, Library } from "./types";

// Every title, author and character here is invented.
const books: Book[] = [
  { id: "salt", title: "Salt Season at Pelham Light", author: "Odette Marrin", cover: { color: "#0f5c73", ink: "#fff1e0", motif: "lighthouse" } },
  { id: "ninth", title: "The Ninth Passenger Lied", author: "Corwin Teague", cover: { color: "#0b0d16", ink: "#ffd9d2", motif: "ferry" } },
  { id: "ferment", title: "Faking It for the Fermentation Club", author: "Priya Lindqvist-Shaw", cover: { color: "#ff7a2f", ink: "#3d0722", motif: "jar" } },
  { id: "bees", title: "What the Beekeeper Buried", author: "Dashiell Oram", cover: { color: "#f5b91e", ink: "#241203", motif: "bee" } },
  { id: "cello", title: "Second Chair, First Kiss", author: "Marguerite Abiola-Finch", cover: { color: "#8c3fa6", ink: "#ffe3ec", motif: "cello" } },
  { id: "drown", title: "A Quiet Place to Drown Twice", author: "Sorrel Haddad-Pike", cover: { color: "#0b3d3a", ink: "#d5f8ea", motif: "moon" } },
  { id: "duluth", title: "Overdue in Duluth", author: "Tamsin Okafor-Bligh", cover: { color: "#2f62d9", ink: "#ffffff", motif: "books" } },
  { id: "alibi", title: "The Understudy’s Alibi", author: "Leopold Vance-Imani", cover: { color: "#c2102f", ink: "#ffe2d6", motif: "mask" } },
];

const details: Detail[] = [
  { id: "hannah", category: "character", name: "Hannah", commonness: 0.6 },
  { id: "wexcombe", category: "school", name: "Wexcombe College", aliases: ["Wexcombe"], commonness: 0.05 },
  { id: "duluth", category: "place", name: "Duluth", aliases: ["Duluth, Minnesota"], commonness: 0.2 },
  { id: "keeper", category: "job", name: "Lighthouse keeper", commonness: 0.25 },
  { id: "dog", category: "pet", name: "Three-legged dog", commonness: 0.1 },
  { id: "beekeeping", category: "hobby", name: "Beekeeping", commonness: 0.35 },
  { id: "crosswords", category: "hobby", name: "Crossword puzzles", aliases: ["Crosswords"], commonness: 0.4 },
  { id: "twin", category: "family", name: "Estranged twin sister", commonness: 0.45 },
  { id: "typewriter", category: "object", name: "Typewriter with a missing key", commonness: 0.08 },
  { id: "fake", category: "trope", name: "Fake dating", commonness: 0.75 },
  // In one book each, so they draw no lines
  { id: "watch", category: "object", name: "Stopped pocket watch", commonness: 0.4 },
  { id: "librarian", category: "job", name: "Librarian", commonness: 0.6 },
];

const has = (bookId: string, detailId: string, note: string): BookDetail => ({
  bookId, detailId, note, source: "reader", status: "confirmed",
});

const bookDetails: BookDetail[] = [
  has("salt", "keeper", "Hannah Voss inherits the job, and the leaky lighthouse, from an aunt she never met."),
  has("salt", "dog", "Biscuit, who guards the lighthouse stairs."),
  has("salt", "hannah", "Hannah Voss, the reluctant new keeper."),
  has("ninth", "hannah", "Hannah Reyes, the only passenger who saw the ninth one."),
  has("ninth", "duluth", "The ferry leaves Duluth with nine aboard and comes home with eight."),
  has("ninth", "watch", "Found in the ninth passenger’s empty coat."),
  has("ferment", "dog", "Pickle, the club’s unofficial mascot."),
  has("ferment", "fake", "Two rival kombucha brewers pretend to be a couple to win a grant."),
  has("ferment", "beekeeping", "The love interest keeps hives on the brewery roof."),
  has("bees", "beekeeping", "The missing man’s hives hold the first clue."),
  has("bees", "typewriter", "Every threatening note is missing the letter E."),
  has("cello", "wexcombe", "She trained at Wexcombe and still rehearses in its freezing chapel."),
  has("cello", "twin", "Her twin plays first chair in the rival quartet."),
  has("cello", "fake", "They pretend to date so the conductor will stop matchmaking."),
  has("drown", "wexcombe", "The detective dropped out of Wexcombe the week of the first drowning."),
  has("drown", "twin", "The detective’s twin is the main suspect."),
  has("drown", "keeper", "The last keeper logged a drowning that hadn’t happened yet."),
  has("duluth", "duluth", "A snowed-in branch library on the lakefront."),
  has("duluth", "librarian", "She hasn’t forgiven a fine since 2009."),
  has("duluth", "typewriter", "He leaves love notes with every R filled in by hand."),
  has("duluth", "crosswords", "They fall in love over one shared, unfinished puzzle."),
  has("alibi", "crosswords", "The alibi depends on when 14 Across was filled in."),
  has("alibi", "hannah", "Hannah Bright, who knows everyone’s lines."),
];

export const sample: Library = { books, details, bookDetails };
