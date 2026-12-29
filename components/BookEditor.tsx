import { useEffect, useMemo, useRef, useState } from "react";
import { findDetail, maybeSame, normalize } from "../lib/connections";
import { coverUrl, known, listing, lookupGroup, recall, search, suggestionsFor } from "../lib/openlibrary";
import type { Hit } from "../lib/openlibrary";
import { guessCategory, joins, matchKey, settle } from "../lib/terms";
import { fromTitle, suggest } from "../lib/suggest";
import type { Suggestion } from "../lib/suggest";
import { drawnCover, findBook, newId } from "../lib/store";
import type { Kept } from "../lib/store";
import { CATEGORIES } from "../lib/types";
import type { Book, Category, Detail, Library } from "../lib/types";
import { PLACES, SCHOOLS, TERMS } from "../lib/words";
import { Cover, Fan } from "./Cover";
import { Sheet } from "./Sheet";

type Row = Kept & {
  id: string; on: boolean; why?: string;
  /** A stored suggestion the reader hasn't decided on, by detail id */
  undecided?: string;
  /** A new suggestion the reader hasn't touched. It's kept to ask about later. */
  fresh?: boolean;
  /** The listing's words behind a detail that's already confirmed */
  proof?: string;
};
type Props = {
  library: Library;
  /** The book being edited, or nothing to add a new one */
  editing?: Book;
  onEdit: (book: Book) => void;
  onSave: (book: Book, kept: Kept[], undecided: Set<string>, later: Suggestion[]) => void;
  onImport: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

const same = (a: Pick<Kept, "category" | "name">, b: Pick<Kept, "category" | "name">) => a.category === b.category && joins([matchKey(a.category, a.name)], matchKey(b.category, b.name));
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What kind of detail this is, going by what's already on the web, then by the word lists */
const kindOf = (details: Detail[], text: string) => details.find((d) => findDetail([d], d.category, text))?.category ?? guessCategory(text);

export function BookEditor({ library, editing, onEdit, onSave, onImport, onDelete, onClose }: Props) {
  const [book, setBook] = useState<Book | undefined>(editing);
  const [rows, setRows] = useState<Row[]>(() => (editing ? savedRows(library, editing.id) : []));
  const [looking, setLooking] = useState(false);
  const [ask, setAsk] = useState<{ row: Row; detail: Detail }>();
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Typed under "Add your own" but not added yet */
  const [typed, setTyped] = useState("");
  const [nudge, setNudge] = useState(false);
  /** Show the words behind every suggestion */
  const [proofs, setProofs] = useState(false);
  const [last, setLast] = useState<string>();
  const touched = useRef(false);
  const open = useRef(true);
  const [failed, setFailed] = useState(false);
  /** Details already on the web, leaving out ones that are only suggested so far */
  const mine = useMemo(() => {
    const used = new Set(library.bookDetails.filter((x) => x.status === "confirmed").map((x) => x.detailId));
    return library.details.filter((d) => used.has(d.id));
  }, [library]);

  const change = (next: (rows: Row[]) => Row[]) => { touched.current = true; setRows(next); };

  const suggestFrom = async (find: () => Promise<Suggestion[]>) => {
    setLooking(true);
    setFailed(false);
    try {
      const found = await find();
      if (!open.current) return;
      // Keep anything the reader added while this was loading.
      setRows((now) => [...now, ...found.filter((s) => !now.some((r) => same(r, s))).map((s): Row => ({ ...s, id: newId(), on: false, source: "listing", fresh: true }))]);
    } catch {
      setFailed(true);
    }
    setLooking(false);
  };
  // An imported book that hasn't been looked up yet
  const findImported = () => suggestFrom(async () => {
    const found = (await lookupGroup([editing!])).get(editing!.id);
    setBook((b) => b && { ...b, lookup: found ? undefined : "missing", series: b.series ?? found?.series, cover: { ...b.cover, image: b.cover.image ?? (found?.coverId ? coverUrl(found.coverId) : undefined) } });
    return suggest(found ?? fromTitle(editing!));
  });
  useEffect(() => {
    open.current = true;
    if (editing?.lookup === "todo") void findImported();
    return () => { open.current = false; };
  }, []);

  const pick = (hit: Hit) => {
    const id = hit.key.split("/").pop()!;
    const already = findBook(library, id, hit.title, hit.author);
    if (already) return onEdit(already);
    setBook({
      id, title: hit.title, author: hit.author, series: hit.series,
      cover: { ...drawnCover(hit.title), image: hit.coverId ? coverUrl(hit.coverId) : undefined },
    });
    void suggestFrom(async () => {
      const page = await listing(hit);
      if (page.series) setBook((b) => b && { ...b, series: b.series ?? page.series });
      return suggest(page);
    });
  };
  const byHand = (title: string, author: string) => {
    const already = findBook(library, "", title, author);
    if (already) return onEdit(already);
    setBook({ id: `hand-${newId()}`, title, author, cover: drawnCover(title) });
    void suggestFrom(() => suggestionsFor({ key: "", title, author, authors: [author] }));
  };

  const withOwn = (now: Row[], kind: Category, name: string): Row[] => {
    const category = settle(kind, name), it = { category, name };
    return now.some((r) => same(r, it))
      ? now.map((r) => (same(r, it) ? { ...r, on: true, undecided: undefined, fresh: undefined, note: r.note ?? (normalize(name) !== normalize(r.name) ? name : undefined) } : r))
      : [{ id: newId(), category, name, on: true, source: "reader" }, ...now];
  };
  const add = (category: Category, name: string) => {
    change((now) => withOwn(now, category, name));
    setTyped("");
    setNudge(false);
  };
  /** Never drop something typed but not added: work out its kind, or ask. */
  const save = () => {
    const text = typed.trim();
    if (!text) return finish(rows);
    const kind = kindOf(mine, text);
    if (!kind) return setNudge(true);
    const next = withOwn(rows, kind, capital(text));
    setRows(next);
    setTyped("");
    finish(next);
  };

  /** Ask about anything that might match a detail already on the web, one at a time. */
  const finish = (current: Row[]) => {
    for (const row of current) {
      if (!row.on || row.sameAs !== undefined) continue;
      const detail = maybeSame(mine, row.category, row.name);
      if (detail) return setAsk({ row, detail });
    }
    onSave({ ...book!, title: book!.title.trim() || editing?.title || "Untitled", author: book!.author.trim() || "Unknown author", series: book!.series?.trim() || undefined }, current.filter((r) => r.on).map((r) => ({ ...r, why: r.why ?? r.proof })), new Set(current.flatMap((r) => (r.undecided ? [r.undecided] : []))),
      current.flatMap((r) => (r.fresh && !r.on ? [{ category: r.category, name: r.name, note: r.note, why: r.why!, commonness: r.commonness! }] : [])));
  };
  const answer = (sameAs: string | null) => {
    const next = rows.map((r) => (r.id === ask!.row.id ? { ...r, sameAs } : r));
    setRows(next);
    setAsk(undefined);
    finish(next);
  };

  const close = () => ((touched.current || typed.trim()) && !leaving ? setLeaving(true) : onClose());
  const kept = rows.filter((r) => r.on).length;
  /** How many other books on the web already have this detail */
  const links = (r: Row) => {
    const d = findDetail(mine, r.category, r.name);
    return d ? library.bookDetails.filter((x) => x.detailId === d.id && x.status === "confirmed" && x.bookId !== book?.id).length : 0;
  };
  const suggested = rows.filter((r) => r.why);
  const groups = [
    { title: "", rows: rows.filter((r) => !r.why) },
    { title: "Would link to your other books", rows: suggested.filter((r) => links(r) > 0) },
    { title: suggested.some((r) => links(r) > 0) ? "Other suggestions" : "Suggestions", rows: suggested.filter((r) => !links(r)) },
  ].filter((g) => g.rows.length);
  const tapped = rows.find((r) => r.id === last), reason = tapped?.why ?? tapped?.proof;
  const toggle = (r: Row) => {
    setLast(r.id);
    change((now) => now.map((x) => (x.id === r.id ? { ...x, on: !x.on, undecided: undefined, fresh: undefined } : x)));
  };
  const allOn = suggested.every((r) => r.on);
  const selectAll = () => change((now) => now.map((r) => (r.why ? { ...r, on: !allOn, undecided: undefined, fresh: undefined } : r)));

  return (
    <Sheet label={editing ? "Edit book" : "Add a book"} className="editor" onClose={close}>
      <div className="bar">
        <h2>{editing ? "Edit book" : "Add a book"}</h2>
        <button type="button" className="plain" onClick={close}>Close</button>
      </div>

      {leaving ? (
        <div className="body">
          <p>Leave without saving your changes?</p>
          <div className="choices">
            <button type="button" className="main" onClick={() => setLeaving(false)}>Keep going</button>
            <button type="button" className="second" onClick={onClose}>Leave</button>
          </div>
        </div>
      ) : ask ? (
        <div className="body" aria-live="polite">
          <h3>Are these the same thing?</h3>
          <p>You kept <strong>{ask.row.note ?? ask.row.name}</strong>. Your web already has <strong>{ask.detail.name}</strong> ({CATEGORIES[ask.detail.category].toLowerCase()}).</p>
          <div className="choices">
            <button type="button" className="main" onClick={() => answer(ask.detail.id)}>Yes, same thing</button>
            <button type="button" className="second" onClick={() => answer(null)}>No, different</button>
          </div>
        </div>
      ) : !book ? (
        <Finder library={library} onPick={pick} onHand={byHand} onImport={onImport} />
      ) : (
        <>
          <div className="body">
            <div className="bookhead band" style={{ background: book.cover.color, color: book.cover.ink }}><Cover book={book} /><div><h3>{book.title}</h3><p>{book.author}{book.series && `, ${book.series} series`}</p></div></div>
            <details className="info">
              <summary>Fix the title, author or series</summary>
              {(["title", "author", "series"] as const).map((field) => (
                <label key={field}>{field[0].toUpperCase() + field.slice(1)}{field === "series" && " (if it has one)"}
                  <input id={`book-${field}`} value={book[field] ?? ""} maxLength={200} onChange={(e) => { touched.current = true; setBook({ ...book, [field]: e.target.value }); }} />
                </label>
              ))}
            </details>

            <div>
              <div className="heading">
                <h3 className="fancy">{editing ? "What’s in it" : "What’s in it?"}</h3>
                {suggested.length > 1 && <button type="button" className="second" onClick={selectAll}>{allOn ? "Clear all" : "Select all"}</button>}
              </div>
              <p role="status" className="hint">{looking ? "Looking for details…" : failed ? "The book’s listing isn’t answering right now. You can still add your own details." : !rows.length ? "The listing didn’t mention any details I recognize. Add the ones you remember." : ""}</p>
              <AddOwn library={library} mine={mine} text={typed} nudge={nudge} onText={(t) => { setTyped(t); setNudge(false); }} onAdd={add} onUnsure={() => setNudge(true)} />
              {groups.map((g) => (
                <section className="group" key={g.title} aria-label={g.title || "Your details"}>
                  {g.title && <h4>{g.title}</h4>}
                  <ul className="tags">
                    {g.rows.map((r) => (
                      <li key={r.id} className={proofs && (r.why ?? r.proof) ? "wide" : undefined}>
                        <button type="button" aria-pressed={r.on} onClick={() => toggle(r)}>
                          <span className="hole" aria-hidden="true" />
                          <span><strong>{r.note ?? r.name}</strong> <small className={r.category === "character" ? "sr" : undefined}>{CATEGORIES[r.category]}</small>{links(r) > 0 && <b className="badge">links {links(r)}</b>}
                            {proofs && (r.why ?? r.proof) && <em>{r.why ?? r.proof}</em>}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {suggested.length > 0 && <div className="source">
                <p className="hint" aria-live="polite">{!proofs && reason ? <><strong>{tapped!.note ?? tapped!.name}:</strong> {reason}</> : "Suggestions come from the book’s public listing and may be wrong. Tap the ones that are true."}</p>
                <button type="button" className="link" aria-pressed={proofs} onClick={() => setProofs(!proofs)}>{proofs ? "Hide the reasons" : "Show the reason for each"}</button>
              </div>}
            </div>

            {editing && (deleting ? (
              <div>
                <p>Delete {editing.title} and its details from your web? You can’t undo this.</p>
                <div className="choices">
                  <button type="button" className="main" onClick={() => onDelete(editing.id)}>Delete book</button>
                  <button type="button" className="second" onClick={() => setDeleting(false)}>Keep it</button>
                </div>
              </div>
            ) : <button type="button" className="link" onClick={() => setDeleting(true)}>Delete this book</button>)}
          </div>
          <div className="foot">
            <button type="button" className="main" onClick={save}>
              {editing ? "Save" : "Pin it to my web"}{kept > 0 && ` with ${kept} detail${kept === 1 ? "" : "s"}`}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function savedRows(library: Library, bookId: string): Row[] {
  return library.bookDetails.filter((x) => x.bookId === bookId && x.status !== "removed").map((x): Row => {
    const d = library.details.find((y) => y.id === x.detailId)!, on = x.status === "confirmed";
    return { id: x.detailId, category: d.category, name: d.name, note: x.note, source: x.source, sameAs: d.id, on, why: on ? undefined : x.why, proof: on ? x.why : undefined, undecided: on ? undefined : d.id };
  }).sort((a, b) => Number(b.on) - Number(a.on));
}

function Finder({ library, onPick, onHand, onImport }: { library: Library; onPick: (h: Hit) => void; onHand: (title: string, author: string) => void; onImport: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Hit[]>();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [hand, setHand] = useState<{ title: string; author: string }>();
  const [again, setAgain] = useState(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) { setResults(undefined); setState("idle"); return; }
    const control = new AbortController();
    const ready = known(q), earlier = recall(q);
    if (earlier) setResults(earlier);
    setState(ready ? "idle" : "busy");
    const timer = setTimeout(() => {
      search(q, control.signal).then(
        (r) => {
          if (control.signal.aborted) return;
          setResults(r);
          setState("idle");
          // Most picks are the first result, so have its details ready.
          if (r[0]) listing(r[0]).catch(() => {});
        },
        () => { if (!control.signal.aborted) { setResults(undefined); setState("failed"); } },
      );
    }, ready ? 0 : 250);
    return () => { clearTimeout(timer); control.abort(); };
  }, [query, again]);

  if (hand)
    return (
      <form className="body" onSubmit={(e) => { e.preventDefault(); if (hand.title.trim()) onHand(hand.title.trim(), hand.author.trim() || "Unknown author"); }}>
        <label>Title<input id="hand-title" required autoFocus maxLength={200} value={hand.title} onChange={(e) => setHand({ ...hand, title: e.target.value })} /></label>
        <label>Author<input id="hand-author" maxLength={200} value={hand.author} onChange={(e) => setHand({ ...hand, author: e.target.value })} /></label>
        <div className="choices">
          <button className="main">Next</button>
          <button type="button" className="second" onClick={() => setHand(undefined)}>Back to search</button>
        </div>
      </form>
    );

  return (
    <div className="body finder">
      <h3 className="fancy">What did you read?</h3>
      <label>Title, or title and author
        <input id="book-search" type="search" data-first autoFocus autoComplete="off" enterKeyHint="search" placeholder="The Deal Kennedy" maxLength={200} value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p role="status" className="hint">
        {state === "busy" ? "Searching…" : state === "failed" ? "The book search isn’t answering right now." : results && !results.length ? "No books found. Check the spelling, or finish typing the last word." : ""}
      </p>
      {state === "failed" && <button type="button" className="second" onClick={() => setAgain(again + 1)}>Try again</button>}
      {results && (
        <ul className={`results${state === "busy" ? " old" : ""}`}>
          {results.map((r) => {
            const have = findBook(library, r.key.split("/").pop()!, r.title, r.author);
            return (
              <li key={r.key}><button type="button" onPointerDown={() => void listing(r).catch(() => {})} onClick={() => onPick(r)}>
                <Cover book={{ title: r.title, cover: { ...drawnCover(r.title), image: r.coverId ? coverUrl(r.coverId) : undefined } }} />
                <span><strong>{r.title}</strong><span>{r.author}{r.year && `, ${r.year}`}</span>{have && <em>Already on your web. Tap to edit.</em>}</span>
              </button></li>
            );
          })}
        </ul>
      )}
      <button type="button" className="link" onClick={() => setHand(splitQuery(query))}>Can’t find it? Add it by hand</button>
      {!results && (
        <button type="button" className="shelfcard" onClick={onImport}>
          <Fan titles={["Salt Season", "The Ninth Passenger", "Second Chair"]} />
          <span><strong>Bring your whole shelf</strong>Import the books you’ve read from Goodreads.</span>
        </button>
      )}
    </div>
  );
}

/** "Blade by Wendy Walker" fills in both boxes. */
function splitQuery(query: string): { title: string; author: string } {
  const m = /^(.+?)\s+by\s+(\S.*)$/i.exec(query.trim());
  return m ? { title: m[1], author: m[2] } : { title: query.trim(), author: "" };
}

const KNOWN: { category: Category; name: string }[] = [
  ...TERMS.map(([name, category]) => ({ name, category })),
  ...SCHOOLS.map(([name]) => ({ name, category: "school" as const })),
  ...PLACES.map(([name]) => ({ name, category: "place" as const })),
];

function AddOwn({ library, mine: details, text, nudge, onText: setText, onAdd, onUnsure }: {
  library: Library; mine: Detail[]; text: string; nudge: boolean; onText: (t: string) => void; onAdd: (category: Category, name: string) => void; onUnsure: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const options = useMemo(() => {
    const q = normalize(text);
    if (q.length < 2) return [];
    const starts = (name: string) => ` ${normalize(name)}`.includes(` ${q}`);
    const mine = details.filter((d) => [d.name, ...(d.aliases ?? [])].some(starts)).map((d) => ({
      category: d.category, name: d.name, count: library.bookDetails.filter((x) => x.detailId === d.id && x.status === "confirmed").length,
    }));
    const known = KNOWN.filter((k) => starts(k.name) && !findDetail(details, k.category, k.name)).map((k) => ({ ...k, count: 0 }));
    return [...mine, ...known].slice(0, 5);
  }, [text, library, details]);
  const add = (category: Category, name: string) => {
    onAdd(category, capital(name));
    input.current?.focus();
  };
  const typed = text.trim(), guess = typed ? kindOf(details, typed) : undefined;
  const kinds = (Object.keys(CATEGORIES) as Category[]).sort((a, b) => Number(b === guess) - Number(a === guess));
  useEffect(() => { if (nudge) input.current?.focus(); }, [nudge]);
  return (
    <div className="own">
      <label>Noticed something odd?
        <input ref={input} id="own-detail" enterKeyHint="done" onKeyDown={(e) => { if (e.key === "Enter" && typed) { e.preventDefault(); if (guess) add(guess, typed); else onUnsure(); } }} autoComplete="off" placeholder="A three-legged dog" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {options.length > 0 && (
        <ul className="options">
          {options.map((o) => (
            <li key={`${o.category}:${o.name}`}><button type="button" onClick={() => add(o.category, o.name)}>
              <strong>{o.name}</strong> <small>{CATEGORIES[o.category]}{o.count > 0 && `, already in ${o.count} of your books`}</small>
            </button></li>
          ))}
        </ul>
      )}
      {typed && (
        <div role="group" aria-label={`What kind of detail is ${typed}?`}>
          {nudge ? <p role="alert"><strong>What kind of detail is “{typed}”? Tap one to add it.</strong></p> : <p className="hint">Tap what kind of detail “{typed}” is:</p>}
          <div className="chips">
            {kinds.map((c) => <button type="button" key={c} className={c === guess ? "guess" : undefined} onClick={() => add(c, typed)}>{CATEGORIES[c]}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
