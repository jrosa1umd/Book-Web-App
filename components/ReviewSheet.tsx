import { useMemo, useState } from "react";
import { possibleLinks, sentence } from "../lib/connections";
import { confirmAll, decide } from "../lib/store";
import { CATEGORIES } from "../lib/types";
import { detailKey } from "../lib/filter";
import type { Detail, Library } from "../lib/types";
import { Cover } from "./Cover";
import { Sheet } from "./Sheet";

/** Shows possible connections one at a time, most surprising first. */
export function ReviewSheet({ library, update, onHide, onUnhide, onClose }: { library: Library; onHide: (d: Detail) => void; onUnhide: (key: string) => void; update: (change: (l: Library) => Library) => void; onClose: () => void }) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<() => void>();
  const [kept, setKept] = useState(0);
  const [sure, setSure] = useState(false);
  /** Asking which of the two books is wrong */
  const [which, setWhich] = useState(false);
  const [undoLabel, setUndoLabel] = useState("");
  const links = useMemo(() => possibleLinks(library, skipped), [library, skipped]);
  const link = links[0];

  const open = link ? [link.a, link.b].filter((x) => x.status === "suggested") : [];
  const answer = (yes: boolean, only?: string) => {
    const ids = only ? [only] : open.map((x) => x.bookId), detailId = link.detail.id;
    update((l) => decide(l, detailId, ids, yes));
    setWhich(false);
    setUndoLabel("Undo last answer");
    if (yes) setKept(kept + 1);
    setUndo(() => () => {
      update((l) => ({ ...l, bookDetails: l.bookDetails.map((x) => (x.detailId === detailId && ids.includes(x.bookId) ? { ...x, status: "suggested" } : x)) }));
      if (yes) setKept(kept);
    });
  };
  const yesToAll = () => {
    const ids = new Set(links.map((l) => l.detail.id)), count = links.length;
    let changed = new Set<string>();
    update((l) => { const r = confirmAll(l, ids); changed = r.changed; return r.library; });
    setSure(false);
    setUndoLabel(`Undo all ${count}`);
    setKept(kept + count);
    setUndo(() => () => {
      update((l) => ({ ...l, bookDetails: l.bookDetails.map((x) => (changed.has(`${x.bookId}|${x.detailId}`) && x.status === "confirmed" ? { ...x, status: "suggested" } : x)) }));
      setKept(kept);
    });
  };
  const boring = () => {
    const { detail } = link;
    onHide(detail);
    setWhich(false);
    setUndoLabel(`Undo hiding ${detail.name}`);
    setUndo(() => () => onUnhide(detailKey(detail)));
  };
  const skip = () => {
    const before = skipped;
    setUndoLabel("Undo last answer");
    setSkipped(new Set([...skipped, link.detail.id]));
    setUndo(() => () => setSkipped(before));
  };

  return (
    <Sheet label="Possible connections" className="editor" onClose={onClose}>
      <div className="bar"><h2>Possible connections</h2><button type="button" className="plain" onClick={onClose}>{kept ? "Done" : "Close"}</button></div>
      <div className="body" aria-live="polite">
        {link && sure ? (
          <>
            <h3>Say yes to all {links.length}?</h3>
            <p>This adds every one of them to your web without checking. Some may be wrong. You can undo it right after, or fix single books later.</p>
          </>
        ) : link ? (
          <>
            <div className="heading">
              <p className="hint">{links.length} to check. Not on your web until you say yes.</p>
              {links.length > 1 && <button type="button" className="second" onClick={() => setSure(true)}>Yes to all</button>}
            </div>
            <div className="match" key={link.detail.id + link.a.bookId + link.b.bookId}>
              <div className="covers">{[link.a, link.b].map((x) => <Cover key={x.bookId} book={library.books.find((b) => b.id === x.bookId)!} />)}</div>
              <p className="claim">{sentence(link.detail)}? <small>{CATEGORIES[link.detail.category]}</small></p>
              <div className="clues">
                {[link.a, link.b].map((x) => {
                  const book = library.books.find((b) => b.id === x.bookId)!;
                  return <div key={x.bookId}><strong>{book.title}</strong><span className="by">{book.author}</span>
                    <p className="hint">{x.status === "confirmed" ? "You already confirmed this one." : [x.note, x.why].filter(Boolean).join(": ")}</p></div>;
                })}
              </div>
            </div>
          </>
        ) : (
          <>
            <h3>That’s all of them for now</h3>
            <p>{kept ? `You said yes to ${kept}. They’re on your web now.` : "Look up more books to find more possible connections."}</p>
            <button type="button" className="main" onClick={onClose}>See my web</button>
          </>
        )}
        {link && !sure && <button type="button" className="link" onClick={boring}>Boring? Hide {link.detail.name} everywhere</button>}
        {undo && <button type="button" className="link" onClick={() => { undo(); setUndo(undefined); }}>{undoLabel}</button>}
      </div>
      {link && sure && (
        <div className="foot">
          <button type="button" className="main" onClick={yesToAll}>Yes, add all {links.length}</button>
          <div className="pairbtns one"><button type="button" className="second" onClick={() => setSure(false)}>Go back to one at a time</button></div>
        </div>
      )}
      {link && !sure && which && (
        <div className="foot">
          <p><strong>Which one is wrong?</strong></p>
          <div className="pairbtns one">
            {open.map((x) => <button type="button" className="second" key={x.bookId} onClick={() => answer(false, x.bookId)}>{library.books.find((b) => b.id === x.bookId)!.title}</button>)}
            <button type="button" className="second" onClick={() => answer(false)}>Both are wrong</button>
            <button type="button" className="link" onClick={() => setWhich(false)}>Go back</button>
          </div>
        </div>
      )}
      {link && !sure && !which && (
        <div className="foot">
          <button type="button" className="main" onClick={() => answer(true)}>Yes, add it</button>
          <div className="pairbtns">
            <button type="button" className="second" onClick={skip}>Skip</button>
            <button type="button" className="second" onClick={() => (open.length > 1 ? setWhich(true) : answer(false))}>Not right</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
