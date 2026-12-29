import { useState } from "react";
import { parse } from "../lib/store";
import type { Library } from "../lib/types";

/** Books live in this browser only, so offer a copy to keep or move to another device. */
export function Backup({ library, onLoad }: { library: Library; onLoad: (l: Library) => void }) {
  const [waiting, setWaiting] = useState<Library>();
  const [message, setMessage] = useState("");
  const count = library.books.length;

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(library, null, 1)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-book-web.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const read = async (file?: File) => {
    if (!file) return;
    const next = file.size < 20_000_000 ? parse(await file.text()) : undefined;
    if (!next?.books.length) return setMessage("That file isn’t a Book Web copy.");
    if (count) return setWaiting(next);
    onLoad(next);
  };

  return (
    <section className="backup">
      <h2>Keep a copy</h2>
      <p>Your books are saved in this browser, on this device only. Save a copy to keep them safe or move them to another device.</p>
      {waiting ? (
        <>
          <p>Replace the {count} {count === 1 ? "book" : "books"} here with the {waiting.books.length} in that file?</p>
          <div className="choices">
            <button type="button" className="main" onClick={() => { onLoad(waiting); setWaiting(undefined); setMessage("Copy loaded."); }}>Replace</button>
            <button type="button" className="second" onClick={() => setWaiting(undefined)}>Cancel</button>
          </div>
        </>
      ) : (
        <div className="choices">
          {count > 0 && <button type="button" className="second" onClick={download}>Save a copy</button>}
          <label className="second file">Load a copy<input id="load-copy" type="file" accept=".json,application/json" onChange={(e) => { setMessage(""); void read(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
      )}
      <p role="status" className="hint">{message}</p>
    </section>
  );
}
