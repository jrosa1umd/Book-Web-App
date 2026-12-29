import { useEffect, useMemo, useRef, useState } from "react";
import { readGoodreads } from "../lib/goodreads";
import type { GoodreadsBook } from "../lib/goodreads";
import { GROUP, lookupGroup } from "../lib/openlibrary";
import { addFromGoodreads, addLookups, drawnCover, newFromGoodreads } from "../lib/store";
import { fromTitle, suggest } from "../lib/suggest";
import type { Library } from "../lib/types";
import { Cover, Fan } from "./Cover";
import { Sheet } from "./Sheet";

const books = (n: number) => `${n.toLocaleString("en-US")} book${n === 1 ? "" : "s"}`;
const FIRST = 20;

type Props = {
  library: Library;
  /** Skip the file step and go on looking up books that were imported earlier */
  resume: boolean;
  possible: number;
  update: (change: (l: Library) => Library) => void;
  onReview: () => void;
  onClose: () => void;
};

export function ImportSheet({ library, resume, possible, update, onReview, onClose }: Props) {
  const [step, setStep] = useState<"file" | "year" | "lookup">(resume ? "lookup" : "file");
  const [rows, setRows] = useState<GoodreadsBook[]>([]);
  const [year, setYear] = useState("");
  const [undated, setUndated] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [over, setOver] = useState(false);

  const years = useMemo(() => {
    const count = new Map<number, number>();
    for (const r of rows) if (r.year) count.set(r.year, (count.get(r.year) ?? 0) + 1);
    return [...count].sort((a, b) => b[0] - a[0]);
  }, [rows]);
  const most = Math.max(1, ...years.map(([, n]) => n));
  const noDate = rows.filter((r) => !r.year).length;
  const chosen = rows.filter((r) => (r.year ? year === "all" || String(r.year) === year : undated));
  const fresh = useMemo(() => newFromGoodreads(library, chosen), [library, rows, year, undated]);

  const read = async (file?: File) => {
    if (!file) return;
    setMessage("");
    const found = file.size < 50_000_000 ? readGoodreads(await file.text()) : { missing: ["a readable size"] };
    if ("missing" in found) return setMessage(`That doesn’t look like a Goodreads export. It’s missing: ${found.missing.join(", ")}.`);
    if (!found.books.length) return setMessage("There are no books on the Read shelf in that file.");
    const newest = Math.max(...found.books.map((b) => b.year ?? 0));
    setRows(found.books);
    setYear(newest ? String(newest) : "all");
    setUndated(!newest);
    setStep("year");
  };
  const bringIn = () => {
    const skipped = chosen.length - fresh.length;
    update((l) => addFromGoodreads(l, chosen));
    setResult(`Added ${books(fresh.length)}.${skipped ? ` Skipped ${skipped} already on your web.` : ""}`);
    setStep("lookup");
  };

  return (
    <Sheet label="Import from Goodreads" className="editor" onClose={onClose}>
      <div className="bar">
        <h2>{step === "lookup" ? "Find details" : "Import from Goodreads"}</h2>
        <button type="button" className="plain" onClick={onClose}>Close</button>
      </div>
      {step === "file" ? (
        <div className="body arrive">
          <Fan titles={["Salt Season", "The Ninth Passenger", "Overdue", "Second Chair", "A Quiet Place"]} />
          <h3 className="big">Bring your whole shelf.</h3>
          <label className={over ? "drop over" : "drop"} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); }}>
            <span className="main">Choose your Goodreads file</span>
            <span className="mouse">or drop it here</span>
            <input id="goodreads-file" type="file" accept=".csv,text/csv" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <p role="alert">{message}</p>
          <details className="info">
            <summary>How do I get this file?</summary>
            <ol className="steps">
              <li>On a computer, sign in to the Goodreads website.</li>
              <li>Go to My Books, then find Import and Export under Tools.</li>
              <li>Choose Export Library, wait for the file link, and download it.</li>
              <li>Choose that file here. To import on your phone, email the file to yourself or save it to your cloud drive first.</li>
            </ol>
          </details>
          <p className="hint">The file is read on this device and isn’t uploaded. To find details, titles and author names are sent to Open Library.</p>
        </div>
      ) : step === "year" ? (
        <><div className="body">
          <h3 className="big">{books(rows.length)}. Pick a year off the shelf.</h3>
          {years.length > 0 && <div className="spines" role="group" aria-label="Which year did you read them?">
            {years.map(([y, n]) => {
              const { color, ink } = drawnCover(`Read in ${y}`);
              return <button type="button" key={y} aria-pressed={year === String(y)} aria-label={`${y}, ${books(n)}`} style={{ background: color, color: ink, height: 104 + Math.round((76 * n) / most) }} onClick={() => setYear(String(y))}><b>{y}</b><span>{n}</span></button>;
            })}
          </div>}
          <div className="chips"><button type="button" aria-pressed={year === "all"} onClick={() => setYear("all")}>Every year ({books(rows.length - noDate)})</button></div>
          {noDate > 0 && (
            <label className="check"><input id="import-undated" type="checkbox" checked={undated} onChange={(e) => setUndated(e.target.checked)} />
              <span>Also bring in {books(noDate)} with no read date</span></label>
          )}
          <p className="hint">{chosen.length > fresh.length && `${chosen.length - fresh.length} of these ${chosen.length - fresh.length === 1 ? "is" : "are"} already on your web and will be skipped. `}The count can be lower than your Goodreads challenge, which may include Kindle books that aren’t on your Read shelf.</p>
          <button type="button" className="link" onClick={() => setStep("file")}>Choose a different file</button>
        </div>
        <div className="foot"><button type="button" className="main" disabled={!fresh.length} onClick={bringIn}>{fresh.length ? `Add ${books(fresh.length)}${year === "all" ? "" : ` from ${year}`}` : "Nothing new to add"}</button></div></>
      ) : (
        <Lookup library={library} result={result} possible={possible} update={update} onReview={onReview} auto={!resume} onClose={onClose} />
      )}
    </Sheet>
  );
}

/** Looks books up a group at a time. Each group is saved, so it can stop and carry on later. */
function Lookup({ library, result, possible, update, onReview, auto, onClose }: { library: Library; result: string; possible: number; update: Props["update"]; onReview: () => void; auto: boolean; onClose: () => void }) {
  const [run, setRun] = useState<{ done: number; total: number }>();
  const [failed, setFailed] = useState(false);
  /** Books looked up while this has been open, newest first */
  const [seen, setSeen] = useState<string[]>([]);
  const control = useRef<AbortController>(undefined);

  const todo = library.books.filter((b) => b.lookup === "todo");
  const missing = library.books.filter((b) => b.lookup === "missing").length;
  const started = library.books.some((b) => b.goodreadsId && b.lookup !== "todo");

  const start = async (count: number) => {
    // Exports list the newest books first, and those are the least likely to be in Open Library yet.
    const batch = [...todo].reverse().slice(0, count), mine = new AbortController();
    control.current = mine;
    setFailed(false);
    setRun({ done: 0, total: batch.length });
    try {
      for (let i = 0; i < batch.length && !mine.signal.aborted; i += GROUP) {
        const group = batch.slice(i, i + GROUP), found = await lookupGroup(group, mine.signal);
        update((l) => addLookups(l, group.map((b) => ({ bookId: b.id, listing: found.get(b.id), suggestions: suggest(found.get(b.id) ?? fromTitle(b)) }))));
        setSeen((now) => [...group.map((b) => b.id), ...now]);
        setRun({ done: i + group.length, total: batch.length });
        // Open Library is free and shared, so leave a gap between requests.
        if (i + GROUP < batch.length) await new Promise((r) => setTimeout(r, 1000));
      }
    } catch {
      if (!mine.signal.aborted) setFailed(true);
    }
    if (control.current === mine) setRun(undefined);
  };
  // Go straight on to the first few after an import.
  useEffect(() => {
    if (auto && todo.length) void start(FIRST);
    return () => control.current?.abort();
  }, []);
  const pile = seen.slice(0, 10).flatMap((id) => library.books.find((b) => b.id === id) ?? []);
  const minutes = Math.max(1, Math.round((Math.ceil(todo.length / GROUP) * 4) / 60));

  return (
    <div className="body arrive">
      <h3 className="big">{run ? "Looking for threads…" : possible > 0 ? `${possible} possible thread${possible === 1 ? "" : "s"} found.` : todo.length ? "Find what they share." : "Your books are pinned up."}</h3>
      {result && <p>{result}</p>}
      {pile.length > 0 && <div className="pile">{pile.map((b) => <Cover key={b.id} book={b} />)}</div>}
      {run ? (
        <>
          <p role="status">Looked up {run.done} of {run.total}…</p>
          <progress max={run.total} value={run.done} aria-label="Books looked up" />
          <p className="hint">Keep this page open. If you stop, the books found so far are saved.</p>
          <button type="button" className="second" onClick={() => { control.current?.abort(); setRun(undefined); }}>Stop</button>
        </>
      ) : (
        <>
          {todo.length > 0 ? <p>{books(todo.length)} still {todo.length === 1 ? "needs" : "need"} details. Looking them up is free.</p> : <p>Every book has been looked up.</p>}
          {failed && <p role="alert">Open Library stopped answering. What it found is saved, so you can carry on whenever you like.</p>}
          {possible > 0 && <button type="button" className="main" onClick={onReview}>Check {possible} possible connection{possible === 1 ? "" : "s"}</button>}
          {!possible && !todo.length && <button type="button" className="main" onClick={onClose}>See my web</button>}
          {todo.length > 0 && (
            <div className="choices">
              {todo.length > FIRST && <button type="button" className={possible ? "second" : "main"} onClick={() => void start(FIRST)}>Look up {started ? "the next" : "the first"} {FIRST}</button>}
              {(started || todo.length <= FIRST) && <button type="button" className="second" onClick={() => void start(todo.length)}>Look up {todo.length > FIRST ? `all ${todo.length} (about ${minutes} minute${minutes === 1 ? "" : "s"})` : books(todo.length)}</button>}
            </div>
          )}
          {missing > 0 && <p className="hint">{books(missing)} {missing === 1 ? "wasn’t" : "weren’t"} in Open Library. {missing === 1 ? "It’s" : "They’re"} still on your web, and you can add details by hand.</p>}
        </>
      )}
    </div>
  );
}
