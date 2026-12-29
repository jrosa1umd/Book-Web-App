import { useState } from "react";
import type { ReactNode } from "react";
import type { Book } from "../lib/types";
import { Cover } from "./Cover";
import { Sheet } from "./Sheet";

/** A new book's best surprise, sealed until it's tapped. */
export function Envelope({ book, other, claim, note, actions, onClose }: { book: Book; other: Book; claim: string; note: string; actions: ReactNode; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet label="A new connection" className={open ? "envelope open" : "envelope"} onClose={onClose}>
      <div className="stage">
        <div className="before" aria-hidden={open}>
          <Cover book={book} />
          <p>Pinned to your web</p>
          <h2>And a thread just pulled tight.</h2>
        </div>
        <div className="back" />
        <svg className="flap" viewBox="0 0 342 142" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H342L182 134q-11 9-22 0z" /></svg>
        <div className="slot">
          {open && <article aria-live="polite">
            <h2>You’ll never believe this</h2>
            <div className="covers"><Cover book={book} /><Cover book={other} /></div>
            <p className="claim">{claim}.</p>
            <p>{book.title} and {other.title}</p>
            <p className="hint">{note}</p>
          </article>}
        </div>
        <svg className="front" viewBox="0 0 342 230" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4L171 124 342 4V230H0Z" /><path className="fold" d="M2 230L142 104M340 230L200 104" /></svg>
        {open ? <div className="after">{actions}</div> : (
          <>
            <button type="button" className="seal" data-first aria-label="Break the seal" onClick={() => setOpen(true)}>
              <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 14c10-10 28 4 14 13S6 34 14 40c8 5 26-4 24-15S20 6 24 24s10 18 16 16" /></svg>
            </button>
            <p className="tap">Tap the seal to open it</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
