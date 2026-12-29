export const CATEGORIES = {
  character: "Character name",
  school: "School",
  place: "Place",
  job: "Job",
  pet: "Pet",
  hobby: "Hobby",
  family: "Family",
  object: "Object",
  trope: "Trope",
} as const;

export type Category = keyof typeof CATEGORIES;

export type Book = {
  id: string;
  title: string;
  author: string;
  series?: string;
  goodreadsId?: string;
  /** Imported books start as "todo" until their listing is looked up. "missing" means it wasn't found. */
  lookup?: "todo" | "missing";
  /** Drawn cover, used when there is no image or it fails to load */
  cover: { color: string; ink: string; motif: string; image?: string };
};

export type Detail = {
  id: string;
  category: Category;
  name: string;
  /** Other wordings that mean the same thing, e.g. "Dartmouth College" */
  aliases?: string[];
  /** How often this turns up in books generally: 0 = almost never, 1 = everywhere */
  commonness: number;
};

export type BookDetail = {
  bookId: string;
  detailId: string;
  /** "listing" means it was suggested from the book's Open Library page */
  source: "listing" | "reader";
  status: "suggested" | "confirmed" | "removed";
  /** How the detail appears in this particular book */
  note?: string;
  /** Where a suggestion came from, shown until the reader decides */
  why?: string;
};

export type Library = {
  books: Book[]; details: Detail[]; bookDetails: BookDetail[];
  /** Details the reader finds boring, by category and wording */
  hidden?: string[];
};

export type Connection = {
  id: string;
  a: string;
  b: string;
  /** Most surprising first */
  detailIds: string[];
  /** 0 to 1 */
  score: number;
  /** Why sharing things is no surprise: one series, or one author with the series unknown */
  expected?: "series" | "author";
};
