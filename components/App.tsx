import { useEffect, useMemo, useRef, useState } from "react";
import { bestSurprise, findConnections, possibleLinks, sentence, surpriseLabel } from "../lib/connections";
import { detailKey, hide, surprising, unhide, visible } from "../lib/filter";
import { sample } from "../lib/sample";
import { EMPTY, addLookups, combine, deleteBook, deleteDetail, load, onOtherTab, renameDetail, save, saveBook } from "../lib/store";
import type { Kept } from "../lib/store";
import type { Suggestion } from "../lib/suggest";
import type { Book, Detail, Library } from "../lib/types";
import { Backup } from "./Backup";
import { BookEditor } from "./BookEditor";
import { BookWeb } from "./BookWeb";
import { Cover } from "./Cover";
import { ImportSheet } from "./ImportSheet";
import { ReviewSheet } from "./ReviewSheet";
import { Sheet } from "./Sheet";
import type { Focus } from "./WebCanvas";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Show = "surprising" | "all";
const SHOW_KEY = "book-web.show";
const savedShow = (): Show | undefined => {
  try { const s = localStorage.getItem(SHOW_KEY); return s === "all" || s === "surprising" ? s : undefined; } catch { return undefined; }
};

/** Open on the best surprise rather than on a tangle. */
const opening = (library: Library): Focus => {
  const shown = visible(library), best = surprising(shown)[0] ?? findConnections(shown)[0];
  return best && !best.expected ? { kind: "pair", id: best.id } : null;
};

/** A hidden detail's own name, or its wording if no book has it any more */
const hiddenName = (library: Library, key: string) => {
  const name = library.details.find((d) => detailKey(d) === key)?.name ?? key.slice(key.indexOf(":") + 1);
  return name.charAt(0).toUpperCase() + name.slice(1);
};

export function App() {
  const [mine, setMine] = useState<Library>(EMPTY);
  const [ready, setReady] = useState(false);
  const [which, setWhich] = useState<"mine" | "sample">("sample");
  const [view, setView] = useState<"web" | "list">("web");
  const [focus, setFocus] = useState<Focus>(null);
  const [editor, setEditor] = useState<{ book?: Book }>();
  const [added, setAdded] = useState<string>();
  /** A link made by editing a book, by connection and detail id */
  const [made, setMade] = useState<{ link: string; detail: string }>();
  const [unsaved, setUnsaved] = useState(false);
  const [importing, setImporting] = useState<"file" | "resume">();
  const [reviewing, setReviewing] = useState(false);
  /** The newest version, for lookups that finish after other changes */
  const latest = useRef(mine);

  useEffect(() => {
    const saved = load();
    latest.current = saved;
    setMine(saved);
    if (saved.books.length) { setWhich("mine"); setFocus(opening(saved)); }
    setReady(true);
    return onOtherTab(() => setMine((latest.current = load())));
  }, []);

  const [show, setShow] = useState<Show | undefined>(savedShow);
  const [hid, setHid] = useState<{ name: string; before?: string[] }>();
  const mineShown = useMemo(() => visible(mine), [mine]);
  const library = which === "mine" ? mineShown : sample;
  const every = useMemo(() => findConnections(library), [library]);
  const best = useMemo(() => surprising(library), [library]);
  // A small web can show everything. The sample always does.
  const everything = which === "sample" || (show ? show === "all" : mine.books.length <= 25);
  const connections = everything ? every : best;
  const choose = (s: Show) => {
    setShow(s);
    setFocus(null);
    try { localStorage.setItem(SHOW_KEY, s); } catch { /* the choice just won't be remembered */ }
  };

  const possible = useMemo(() => possibleLinks(mineShown).length, [mineShown]);
  const todo = mine.books.filter((b) => b.lookup === "todo").length;

  const keep = (next: Library) => {
    latest.current = next;
    setMine(next);
    setUnsaved(!save(next));
    void navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear her books
  };
  const update = (change: (l: Library) => Library) => keep(change(latest.current));
  const hideDetail = (d: Detail) => {
    setHid({ name: d.name, before: latest.current.hidden });
    update((l) => hide(l, d));
    if (focus?.kind === "detail") setFocus(null);
  };
  useEffect(() => {
    if (!hid) return;
    const timer = setTimeout(() => setHid(undefined), 10000);
    return () => clearTimeout(timer);
  }, [hid]);
  const startImport = (how: "file" | "resume") => { setEditor(undefined); setImporting(how); };
  /** After importing or checking, show the web with the best confirmed link */
  const showMine = () => { setImporting(undefined); setReviewing(false); if (latest.current.books.length) { setWhich("mine"); setView("web"); setFocus(opening(latest.current)); window.scrollTo({ top: 0 }); } };
  const loadCopy = (copy: Library) => { const l = combine(copy); keep(l); setFocus(opening(l)); };
  const open = (w: "mine" | "sample") => {
    setWhich(w);
    setFocus(w === "mine" ? opening(mine) : null); // the sample opens on its whole web
  };
  const saved = (book: Book, kept: Kept[], undecided: Set<string>, later: Suggestion[]) => {
    const isNew = !mine.books.some((b) => b.id === book.id), next = addLookups(saveBook(mine, book, kept, undecided), [{ bookId: book.id, suggestions: later, keepBook: true }]);
    const before = new Map(findConnections(visible(mine)).map((c) => [c.id, c.detailIds]));
    keep(next);
    setWhich("mine");
    setView("web");
    setFocus({ kind: "book", id: book.id });
    setEditor(undefined);
    if (isNew) { setMade(undefined); return setAdded(book.id); }
    for (const c of findConnections(visible(next))) {
      const detail = c.a === book.id || c.b === book.id ? c.detailIds.find((d) => !before.get(c.id)?.includes(d)) : undefined;
      if (detail && !c.expected) { setMade({ link: c.id, detail }); return setAdded(book.id); }
    }
  };

  const newBook = added ? mine.books.find((b) => b.id === added) : undefined;
  const surprise = newBook && which === "mine" ? (made ? every.find((c) => c.id === made.link) : bestSurprise(every, newBook.id)) : undefined;
  const other = surprise && mine.books.find((b) => b.id === (surprise.a === added ? surprise.b : surprise.a));

  return (
    <>
      <header>
        <div className="top-row">
          <h1>Book Web</h1>
          <button type="button" className="add" disabled={!ready} onClick={() => setEditor({})}>Add a book</button>
        </div>
        <div className="top-row">
          <div className="tabs" role="group" aria-label="Choose whose books to see">
            <button type="button" aria-pressed={which === "mine"} onClick={() => open("mine")}>My web</button>
            <button type="button" aria-pressed={which === "sample"} onClick={() => open("sample")}>Sample</button>
          </div>
          <div className="tabs" role="group" aria-label="Choose a view">
            <button type="button" aria-pressed={view === "web"} onClick={() => setView("web")}>Web</button>
            <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
          </div>
        </div>
      </header>
      {unsaved && <p className="warn" role="alert">This browser isn’t saving your books, so they’ll be gone when you close the page. Turn off private browsing, or save a copy from the List view.</p>}
      {which === "sample" && (
        <div className="strip intro">
          <p>Each string joins two books that share an odd little detail. These 8 books are made up.</p>
          <button type="button" className="main" disabled={!ready} onClick={() => open("mine")}>{mine.books.length ? "See my web" : "Start my own"}</button>
        </div>
      )}

      {hid && which === "mine" && (
        <div className="strip intro" role="status">
          <p>{hid.name} is hidden. You can bring it back from List.</p>
          <button type="button" className="second" onClick={() => { update((l) => ({ ...l, hidden: hid.before })); setHid(undefined); }}>Undo</button>
        </div>
      )}
      {which === "mine" && (todo > 0 || possible > 0) && (
        <div className="strip todo">
          {possible > 0 && <button type="button" className="main" onClick={() => setReviewing(true)}>Check {plural(possible, "possible connection")}</button>}
          {todo > 0 && <button type="button" className="second" onClick={() => startImport("resume")}>Find details for {plural(todo, "book")}</button>}
        </div>
      )}

      {!ready ? <main className="web" /> : !library.books.length ? (
        <main className="blank">
          <div className="note">
            <h2>Your board is empty</h2>
            <p>Pin up a book you’ve read. Once two of them share a detail, a string appears between them.</p>
            <button type="button" className="main" onClick={() => setEditor({})}>Add your first book</button>
            <button type="button" className="second" onClick={() => startImport("file")}>Import from Goodreads</button>
          </div>
          <Backup library={mine} onLoad={loadCopy} />
        </main>
      ) : (
        <BookWeb
          key={which} waiting={which === "mine" ? possible : 0}
          library={library} connections={connections} every={every} view={view} focus={focus}
          show={which === "mine" && every.length > best.length ? { everything, best: best.length, choose } : undefined}
          onView={setView} onFocus={setFocus}
          edit={which === "mine" ? {
            book: (book) => setEditor({ book }),
            rename: (id, name) => { const r = renameDetail(mine, id, name); keep(r.library); setFocus({ kind: "detail", id: r.id }); },
            hide: hideDetail,
            remove: (id) => { keep(deleteDetail(mine, id)); setFocus(null); },
          } : undefined}
          footer={which === "mine" && <>
            {!!mine.hidden?.length && (
              <section className="backup">
                <h2>Hidden details</h2>
                <p>Tap one to bring it back.</p>
                <div className="chips">
                  {mine.hidden.map((k) => <button type="button" key={k} onClick={() => { setHid(undefined); update((l) => unhide(l, k)); }}>{hiddenName(mine, k)}</button>)}
                </div>
              </section>
            )}
            <section className="backup">
              <h2>Import from Goodreads</h2>
              <p>Bring in the books you’ve read. Importing again only adds new ones.</p>
              <div className="choices"><button type="button" className="second" onClick={() => startImport("file")}>Import books</button></div>
            </section>
            <Backup library={mine} onLoad={loadCopy} />
          </>}
        />
      )}

      {editor && (
        <BookEditor
          key={editor.book?.id ?? "new"} library={mine} editing={editor.book}
          onEdit={(book) => setEditor({ book })} onSave={saved} onImport={() => startImport("file")} onClose={() => setEditor(undefined)}
          onDelete={(id) => { const next = deleteBook(mine, id); keep(next); setFocus(opening(next)); setEditor(undefined); }}
        />
      )}

      {importing && (
        <ImportSheet library={mine} resume={importing === "resume"} possible={possible} update={update} onClose={showMine}
          onReview={() => { setImporting(undefined); setReviewing(true); }} />
      )}
      {reviewing && <ReviewSheet library={mineShown} update={update} onHide={(d) => update((l) => hide(l, d))} onUnhide={(k) => update((l) => unhide(l, k))} onClose={showMine} />}

      {newBook && (
        <Sheet label="Book added" className="reveal" onClose={() => setAdded(undefined)}>
          {surprise && other ? (
            <>
              <h2>{surprise.score >= 0.25 ? "You’ll never believe this" : "You have a link"}</h2>
              <div className="covers"><Cover book={newBook} /><Cover book={other} /></div>
              <p className="claim">{sentence(library.details.find((d) => d.id === (made?.detail ?? surprise.detailIds[0]))!)}.</p>
              <p><strong>{newBook.title}</strong> and <strong>{other.title}</strong></p>
              <p className="hint">{surpriseLabel(surprise)}{surprise.detailIds.length > 1 && `, and they share ${plural(surprise.detailIds.length - 1, "more detail")}`}</p>
              <button type="button" className="main" onClick={() => { if (!connections.some((c) => c.id === surprise.id)) choose("all"); setFocus({ kind: "pair", id: surprise.id }); setAdded(undefined); }}>See it on my web</button>
            </>
          ) : (
            <>
              <h2>{newBook.title} is on your web</h2>
              <p>{every.some((c) => c.a === added || c.b === added)
                ? "It only links to books by the same author so far. Your next book might change that."
                : "No links yet. Your next book might change that."}</p>
              <button type="button" className="main" onClick={() => setAdded(undefined)}>See my web</button>
            </>
          )}
          <button type="button" className="second" onClick={() => { setAdded(undefined); setEditor({}); }}>Add another book</button>
        </Sheet>
      )}
    </>
  );
}
