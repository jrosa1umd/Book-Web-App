import type { Connection, Library } from "./types";

type Focus = { kind: "pair" | "book" | "detail"; id: string } | null;
/** How many books fit, and how many strings, before it turns into a tangle */
const PHONE = { few: 9, books: 7, strings: 8 }, WIDE = { few: 25, books: 14, strings: 20 };

/** Past this many strings, the web keeps every book's best one and the most surprising of the rest. */
const MOST = 1500;

export const isBig = (library: Library, phone: boolean) => library.books.length > (phone ? PHONE : WIDE).few;

/** Every book with a link, and the strings between them. */
export function wholeWeb(connections: Connection[]): { ids: Set<string>; strings: Connection[] } {
  const ids = new Set(connections.flatMap((c) => [c.a, c.b])), reached = new Set<string>();
  const best = new Set<Connection>();
  for (const c of connections) if (!reached.has(c.a) || !reached.has(c.b)) { best.add(c); reached.add(c.a); reached.add(c.b); }
  for (const c of connections) if (best.size < MOST) best.add(c);
  return { ids, strings: connections.filter((c) => best.has(c)) };
}

/** With hundreds of books, draw only what fits a phone: what's focused, or the biggest surprises. */
export function booksToDraw(library: Library, connections: Connection[], focus: Focus, phone = false): Set<string> {
  const { few, books: ROOM } = phone ? PHONE : WIDE;
  if (library.books.length <= few) return new Set(library.books.map((b) => b.id));
  const shown = new Set<string>();
  const add = (list: Connection[]) => {
    for (const c of list) {
      const extra = Number(!shown.has(c.a)) + Number(!shown.has(c.b));
      if (shown.size + extra <= ROOM) { shown.add(c.a); shown.add(c.b); }
    }
  };
  if (focus?.kind === "book") {
    shown.add(focus.id);
    add(connections.filter((c) => c.a === focus.id || c.b === focus.id));
    return shown;
  }
  if (focus?.kind === "detail") {
    for (const x of library.bookDetails) if (x.detailId === focus.id && x.status === "confirmed" && shown.size < ROOM) shown.add(x.bookId);
    return shown;
  }
  // At most two strings per detail to start with, so one popular detail doesn't fill the board.
  const used = new Map<string, number>();
  add(connections.filter((c) => {
    const n = used.get(c.detailIds[0]) ?? 0;
    used.set(c.detailIds[0], n + 1);
    return n < 2;
  }));
  const pair = focus && connections.find((c) => c.id === focus.id);
  if (pair && !(shown.has(pair.a) && shown.has(pair.b))) {
    shown.clear();
    add([pair, ...connections.filter((c) => c !== pair && [c.a, c.b].some((id) => id === pair.a || id === pair.b))]);
  }
  if (!shown.size) for (const b of library.books.slice(-12)) shown.add(b.id);
  return shown;
}

/** The strings to draw between those books: each book's best one first, then the most surprising of the rest. */
export function stringsToDraw(library: Library, connections: Connection[], shown: Set<string>, focus: Focus, phone = false): Connection[] {
  const between = connections.filter((c) => shown.has(c.a) && shown.has(c.b));
  const { few, strings } = phone ? PHONE : WIDE;
  if (library.books.length <= few) return between;
  const lit = between.filter((c) => (focus?.kind === "pair" ? c.id === focus.id : focus?.kind === "book" ? c.a === focus.id || c.b === focus.id : focus ? c.detailIds.includes(focus.id) : false));
  const keep = new Set(lit), reached = new Set(lit.flatMap((c) => [c.a, c.b]));
  for (const c of between) if (!reached.has(c.a) || !reached.has(c.b)) { keep.add(c); reached.add(c.a); reached.add(c.b); }
  for (const c of between) if (keep.size < strings) keep.add(c);
  return between.filter((c) => keep.has(c));
}
