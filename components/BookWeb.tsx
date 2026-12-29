import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { normalize, sentence, surpriseLabel } from "../lib/connections";
import { booksToDraw, stringsToDraw } from "../lib/show";
import { CATEGORIES } from "../lib/types";
import type { Book, Connection, Detail, Library } from "../lib/types";
import { Cover } from "./Cover";
import { WebCanvas } from "./WebCanvas";
import type { Focus } from "./WebCanvas";

const PAGE = 30;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Props = {
  library: Library;
  /** The ones to show, and all of them */
  connections: Connection[]; every: Connection[];
  /** The choice between surprising connections and everything, when it makes a difference */
  show?: { everything: boolean; best: number; choose: (s: "surprising" | "all") => void };
  view: "web" | "list"; focus: Focus;
  onView: (v: "web" | "list") => void; onFocus: (f: Focus) => void;
  /** Left out on the sample, which can't be changed */
  edit?: { book: (b: Book) => void; rename: (detailId: string, name: string) => void; remove: (detailId: string) => void; hide: (d: Detail) => void };
  footer?: ReactNode;
  /** Possible connections the reader hasn't checked yet */
  waiting: number;
};

function usePhone(): boolean {
  const query = "(max-width: 899px)";
  const [phone, setPhone] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), listen = () => setPhone(m.matches);
    m.addEventListener("change", listen);
    return () => m.removeEventListener("change", listen);
  }, []);
  return phone;
}

export function BookWeb({ library, connections: chosen, every, show: choice, view, focus: wanted, onView, onFocus: setFocus, edit, footer, waiting }: Props) {
  // Something focused may have just been deleted.
  // One detail shows all its books, even when it's too common for the main web.
  const connections = wanted?.kind === "detail" ? every : chosen;
  const exists = !wanted || (wanted.kind === "pair" ? connections : wanted.kind === "book" ? library.books : library.details).some((x) => x.id === wanted.id);
  const focus = exists ? wanted : null;
  const [find, setFind] = useState("");
  const [cards, setCards] = useState(PAGE);
  const [shelf, setShelf] = useState(PAGE);

  const phone = usePhone();
  const drawn = useMemo(() => {
    const ids = booksToDraw(library, connections, focus, phone);
    return { library: { ...library, books: library.books.filter((b) => ids.has(b.id)) }, connections: stringsToDraw(library, connections, ids, focus, phone) };
  }, [library, connections, focus, phone]);
  const partial = drawn.library.books.length < library.books.length;

  const q = normalize(find);
  const matches = (id: string) => { const b = book(id); return normalize(`${b.title} ${b.author}`).includes(q); };

  const byId = useMemo(() => ({ books: new Map(library.books.map((b) => [b.id, b])), details: new Map(library.details.map((d) => [d.id, d])) }), [library]);
  const book = (id: string) => byId.books.get(id)!;
  const detail = (id: string) => byId.details.get(id)!;
  const confirmed = library.bookDetails.filter((bd) => bd.status === "confirmed");
  const links = useMemo(() => new Map(library.bookDetails.map((bd) => [`${bd.bookId}|${bd.detailId}`, bd])), [library]);
  /** The reader's note, then the listing's own words */
  const proof = (bookId: string, detailId: string) => {
    const { note, why } = links.get(`${bookId}|${detailId}`) ?? {};
    return <>{note && <span className="noted">{note}</span>}{why && <span className="quote">{why}</span>}</>;
  };
  const holders = (detailId: string) => confirmed.filter((bd) => bd.detailId === detailId).map((bd) => bd.bookId);

  const show = (f: Focus) => {
    setFocus(f);
    if (view === "list") {
      onView("web");
      window.scrollTo({ top: 0 });
    }
  };

  const shared = (c: Connection) =>
    c.detailIds.map((id) => (
      <div className="shared" key={id}>
        <h3>{sentence(detail(id))} <small>{CATEGORIES[detail(id).category]}</small></h3>
        {edit && <button type="button" className="link hide" onClick={() => edit.hide(detail(id))}>Boring? Hide {detail(id).name}</button>}
        <dl>
          {[c.a, c.b].map((b) => (
            <div key={b}><dt>{book(b).title}</dt><dd>{proof(b, id)}</dd></div>
          ))}
        </dl>
      </div>
    ));

  const pairHead = (c: Connection) => (
    <div className="pair">
      <Cover book={book(c.a)} /><Cover book={book(c.b)} />
      <p><strong>{surpriseLabel(c)}</strong><br />{plural(c.detailIds.length, "shared detail")}</p>
    </div>
  );

  const bookDetails = (id: string) => (
    <ul className="details">
      {confirmed.filter((bd) => bd.bookId === id).map((bd) => {
        const others = holders(bd.detailId).length - 1;
        return (
          <li key={bd.detailId}>
            <h3>{detail(bd.detailId).name} <small>{CATEGORIES[detail(bd.detailId).category]}</small></h3>
            <p>{proof(id, bd.detailId)}</p>
            {others > 0 && (
              <button type="button" className="link" onClick={() => show({ kind: "detail", id: bd.detailId })}>
                Also in {plural(others, "other book")}<span className="sr">: {detail(bd.detailId).name}</span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );

  const switcher = choice && (
    <div className="switch" role="group" aria-label="Which connections to show">
      <button type="button" aria-pressed={!choice.everything} onClick={() => choice.choose("surprising")}>Surprising only ({choice.best})</button>
      <button type="button" aria-pressed={choice.everything} onClick={() => choice.choose("all")}>Everything ({every.length})</button>
    </div>
  );
  const linked = q ? connections.filter((c) => matches(c.a) || matches(c.b)) : connections;
  const onShelf = q ? library.books.filter((b) => matches(b.id)) : library.books;
  const pair = focus?.kind === "pair" ? connections.find((c) => c.id === focus.id) : undefined;

  return (
    <>
      {view === "web" ? (
        <main className="split">
          <WebCanvas library={drawn.library} connections={drawn.connections} focus={focus} onFocus={setFocus} />
          <section className="panel" aria-live="polite">
            {focus && <button type="button" className="all" onClick={() => setFocus(null)}>Show the whole web</button>}
            {pair && <>
              <h2>{pair.id === connections[0].id && !pair.expected ? "The most unexpected match" : "What these two share"}</h2>
              {pairHead(pair)}
              {shared(pair)}
            </>}
            {focus?.kind === "book" && <>
              <div className="bookhead"><Cover book={book(focus.id)} /><div><h2>{book(focus.id).title}</h2><p>{book(focus.id).author}</p></div></div>
              {bookDetails(focus.id)}
              {!connections.some((c) => c.a === focus.id || c.b === focus.id) && <p>No links yet. Your next book might change that.</p>}
              {edit && <button type="button" className="second" onClick={() => edit.book(book(focus.id))}>Edit this book</button>}
            </>}
            {focus?.kind === "detail" && <>
              <h2>{detail(focus.id).name}</h2>
              <p>{CATEGORIES[detail(focus.id).category]} in {plural(holders(focus.id).length, "book")}</p>
              <ul className="details">
                {holders(focus.id).map((id) => (
                  <li key={id} className="row"><Cover book={book(id)} />
                    <div><button type="button" className="link title" onClick={() => setFocus({ kind: "book", id })}>{book(id).title}</button><p>{proof(id, focus.id)}</p></div>
                  </li>
                ))}
              </ul>
              {edit && <EditDetail key={focus.id} name={detail(focus.id).name} count={holders(focus.id).length} onHide={() => edit.hide(detail(focus.id))} onRename={(n) => edit.rename(focus.id, n)} onRemove={() => edit.remove(focus.id)} />}
            </>}
            {!focus && <>
              <h2>{connections.length ? `${plural(connections.length, choice && !choice.everything ? "surprising connection" : "connection")} between ${plural(library.books.length, "book")}` : `${plural(library.books.length, "book")} on your board`}</h2>
              {switcher}
              <p>{connections.length ? "Tap a book, a label or a string to see what’s behind it. Thicker strings are more unexpected." : waiting ? "You have possible connections waiting to be checked." : "No links yet. Your next book might change that."}</p>
              {partial && <p>{connections.length ? `Showing the ${drawn.library.books.length} books with the biggest surprises.` : `Showing your last ${drawn.library.books.length} books.`} Use List to find any book.</p>}
              <ul className="top">
                {connections.slice(0, 3).map((c) => (
                  <li key={c.id}><button type="button" onClick={() => setFocus({ kind: "pair", id: c.id })}>
                    <strong>{sentence(detail(c.detailIds[0]))}{c.detailIds.length > 1 && `, + ${c.detailIds.length - 1} more`}</strong>
                    <span>{book(c.a).title} and {book(c.b).title}</span>
                  </button></li>
                ))}
              </ul>
            </>}
          </section>
        </main>
      ) : (
        <main className="list">
          {library.books.length > 10 && <label className="find">Find a book<input id="find-book" type="search" autoComplete="off" value={find} onChange={(e) => { setFind(e.target.value); setCards(PAGE); setShelf(PAGE); }} /></label>}
          <h2>{connections.length ? "Connections, most unexpected first" : "No links yet"}</h2>
          {switcher}
          {!connections.length && <p>{waiting ? "You have possible connections waiting to be checked." : "Your next book might change that."}</p>}
          <ol className="cards">
            {linked.slice(0, cards).map((c) => (
              <li key={c.id}>
                {pairHead(c)}
                {shared(c)}
                <button type="button" className="link" onClick={() => show({ kind: "pair", id: c.id })}>
                  Show on the web<span className="sr">: {book(c.a).title} and {book(c.b).title}</span>
                </button>
              </li>
            ))}
          </ol>
          {q && !linked.length && <p>No connections for that book yet.</p>}
          {linked.length > cards && <button type="button" className="second" onClick={() => setCards(cards + PAGE)}>Show more connections</button>}
          <h2 className="next">Books</h2>
          <div className="shelf">
            {onShelf.slice(0, shelf).map((b) => (
              <details key={b.id}>
                <summary><Cover book={b} /><span><strong>{b.title}</strong><br />{b.author}</span></summary>
                {bookDetails(b.id)}
                {edit && <button type="button" className="link" onClick={() => edit.book(b)}>Edit<span className="sr"> {b.title}</span></button>}
              </details>
            ))}
          </div>
          {q && !onShelf.length && <p>No books match “{find.trim()}”.</p>}
          {onShelf.length > shelf && <button type="button" className="second more" onClick={() => setShelf(shelf + PAGE)}>Show more books</button>}
          {footer}
        </main>
      )}
    </>
  );
}

function EditDetail({ name, count, onHide, onRename, onRemove }: { name: string; count: number; onHide: () => void; onRename: (name: string) => void; onRemove: () => void }) {
  const [mode, setMode] = useState<"" | "rename" | "remove">("");
  const [text, setText] = useState(name);
  if (mode === "rename")
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onRename(text); setMode(""); } }}>
        <label>New name<input id="rename-detail" autoFocus required maxLength={80} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="choices"><button className="main">Rename</button><button type="button" className="second" onClick={() => setMode("")}>Cancel</button></div>
      </form>
    );
  if (mode === "remove")
    return (
      <div>
        <p>Remove {name} from {plural(count, "book")}? Its strings go too.</p>
        <div className="choices"><button type="button" className="main" onClick={onRemove}>Remove</button><button type="button" className="second" onClick={() => setMode("")}>Cancel</button></div>
      </div>
    );
  return (
    <div className="choices">
      <button type="button" className="second" onClick={onHide}>Hide this detail</button>
      <button type="button" className="second" onClick={() => setMode("rename")}>Rename</button>
      <button type="button" className="second" onClick={() => setMode("remove")}>Remove from all books</button>
    </div>
  );
}
