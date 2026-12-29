import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { normalize, sentence, surpriseLabel } from "../lib/connections";
import { booksToDraw, isBig, stringsToDraw, wholeWeb } from "../lib/show";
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
  onShare: (c: Connection) => void;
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

export function BookWeb({ library, connections: chosen, every, show: choice, view, focus: wanted, onView, onFocus: setFocus, edit, footer, waiting, onShare }: Props) {
  // Something focused may have just been deleted.
  // One detail shows all its books, even when it's too common for the main web.
  const connections = wanted?.kind === "detail" ? every : chosen;
  const exists = !wanted || (wanted.kind === "pair" ? connections : wanted.kind === "book" ? library.books : library.details).some((x) => x.id === wanted.id);
  const focus = exists ? wanted : null;
  const [find, setFind] = useState("");
  const [cards, setCards] = useState(PAGE);
  const [shelf, setShelf] = useState(PAGE);

  const phone = usePhone();
  /** Only the biggest surprises, instead of the whole web */
  const [highlights, setHighlights] = useState(false);
  const all = useMemo(() => wholeWeb(connections), [connections]);
  const big = isBig(library, phone) && all.ids.size > 0;
  const whole = big && !highlights && focus?.kind !== "detail" && !(focus?.kind === "book" && !all.ids.has(focus.id));
  const drawn = useMemo(() => {
    if (whole) return { library: { ...library, books: library.books.filter((b) => all.ids.has(b.id)) }, connections: all.strings };
    const ids = booksToDraw(library, connections, focus, phone);
    return { library: { ...library, books: library.books.filter((b) => ids.has(b.id)) }, connections: stringsToDraw(library, connections, ids, focus, phone) };
  }, [library, connections, whole || focus, phone, whole, all]);
  const left = library.books.length - drawn.library.books.length;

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

  /** The next most surprising connection, going round again at the end */
  const pull = () => {
    const at = pair ? connections.indexOf(pair) : -1;
    setFocus({ kind: "pair", id: connections[(at + 1) % connections.length].id });
    if (phone) window.scrollTo({ top: 0 });
  };
  // On a phone the thread covers the web, so pinching it closed goes back.
  const pinch = useRef(0);
  const spread = (t: { [i: number]: { clientX: number; clientY: number } }) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const [lead, ...rest] = pair?.detailIds ?? [];
  const thread = pair && (
    <div className="thread" key={pair.id}
      onTouchStart={(e) => { pinch.current = e.touches.length === 2 ? spread(e.touches) : 0; }}
      onTouchMove={(e) => { if (e.touches.length === 2 && pinch.current && spread(e.touches) < pinch.current * 0.75) { pinch.current = 0; setFocus(null); } }}>
      <div className="covers"><Cover book={book(pair.a)} /><Cover book={book(pair.b)} /></div>
      <p className="count">{surpriseLabel(pair)}, {connections.indexOf(pair) + 1} of {connections.length}</p>
      <h2>{sentence(detail(lead))}.</h2>
      <div className="clues">
        {[pair.a, pair.b].map((b) => (
          <div key={b}><Cover book={book(b)} /><div><button type="button" className="link title" onClick={() => setFocus({ kind: "book", id: b })}>{book(b).title}</button><p>{proof(b, lead)}</p></div></div>
        ))}
      </div>
      {rest.length > 0 && <><h3>They also share</h3>{shared({ ...pair, detailIds: rest })}</>}
      <div className="moves">
        <button type="button" className="second" onClick={() => setFocus(null)}>Back to web</button>
        {connections.length > 1 && <button type="button" className="main" onClick={pull}>Pull another</button>}
      </div>
      <div className="moves small">
        <button type="button" className="link" onClick={() => onShare(pair)}>Share this</button>
        {edit && <button type="button" className="link" onClick={() => edit.hide(detail(lead))}>Boring? Hide {detail(lead).name}</button>}
      </div>
    </div>
  );

  return (
    <>
      {view === "web" ? (
        <main className={pair ? "split pulled" : "split"}>
          {!(phone && pair) && <WebCanvas library={drawn.library} connections={drawn.connections} focus={focus} onFocus={setFocus} whole={whole} top={big ? 56 : 0}>
            {big && !focus && <div className="scope" role="group" aria-label="How much of the web to show">
              <button type="button" aria-pressed={!highlights} onClick={() => setHighlights(false)}>Whole web</button>
              <button type="button" aria-pressed={highlights} onClick={() => setHighlights(true)}>Highlights</button>
            </div>}
          </WebCanvas>}
          <section className="panel" aria-live="polite">
            {thread}
            {focus && !pair && <button type="button" className="second" onClick={() => setFocus(null)}>Back to web</button>}
            {focus?.kind === "book" && <>
              <div className="bookhead big"><Cover book={book(focus.id)} /><div><h2>{book(focus.id).title}</h2><p>{book(focus.id).author}</p></div></div>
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
              <h2>{plural(library.books.length, "book")}.<br />{connections.length ? `${plural(connections.length, "coincidence")}.` : "No links yet."}</h2>
              {connections.length > 0 ? <button type="button" className="main pull" onClick={pull}>Pull a thread</button>
                : <p>{waiting ? "You have possible connections waiting to be checked." : "Your next book might change that."}</p>}
              {switcher}
              {left > 0 && <p>{!connections.length ? `The web shows your last ${drawn.library.books.length} books.` : whole ? `${plural(drawn.library.books.length, "book")} on the web. The other ${left} ${left === 1 ? "has" : "have"} no links ${choice && !choice.everything ? "here" : "yet"}, so ${left === 1 ? "it’s" : "they’re"} only in the list.` : `Showing the ${drawn.library.books.length} books with the biggest surprises.`}{whole && drawn.connections.length < connections.length && ` Drawing the ${drawn.connections.length.toLocaleString("en-US")} most surprising strings.`}</p>}
              {connections.length > 0 && <h3>The most unexpected</h3>}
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
                <button type="button" className="link" onClick={() => onShare(c)}>Share<span className="sr">: {book(c.a).title} and {book(c.b).title}</span></button>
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
