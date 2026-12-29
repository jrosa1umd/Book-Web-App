import { findConnections } from "./connections";
import { matchKey } from "./terms";
import type { Connection, Detail, Library } from "./types";

/** Hidden details are remembered by wording, so they stay hidden if they turn up again later. */
export const detailKey = (d: Pick<Detail, "category" | "name">) => `${d.category}:${matchKey(d.category, d.name).full}`;

export const isHidden = (library: Library, d: Pick<Detail, "category" | "name">) => !!library.hidden?.includes(detailKey(d));

export function hide(library: Library, d: Pick<Detail, "category" | "name">): Library {
  return isHidden(library, d) ? library : { ...library, hidden: [...(library.hidden ?? []), detailKey(d)] };
}
export function unhide(library: Library, key: string): Library {
  return { ...library, hidden: library.hidden?.filter((k) => k !== key) };
}

function without(library: Library, drop: (d: Detail) => boolean): Library {
  const gone = new Set(library.details.filter(drop).map((d) => d.id));
  return gone.size ? { ...library, bookDetails: library.bookDetails.filter((x) => !gone.has(x.detailId)) } : library;
}

/** The library as the reader wants to see it, with hidden details left out. */
export const visible = (library: Library) => (library.hidden?.length ? without(library, (d) => isHidden(library, d)) : library);

/** Details that turn up everywhere, such as detectives and New York. First names are kept unless a crowd shares them. */
function generic(d: Detail, count: number): boolean {
  if (count > 12) return true;
  return d.category !== "character" && d.commonness >= (d.category === "place" ? 0.8 : 0.6);
}

export function surprising(library: Library): Connection[] {
  const count = new Map<string, number>();
  for (const x of library.bookDetails) if (x.status === "confirmed") count.set(x.detailId, (count.get(x.detailId) ?? 0) + 1);
  return findConnections(without(library, (d) => generic(d, count.get(d.id) ?? 0)));
}
