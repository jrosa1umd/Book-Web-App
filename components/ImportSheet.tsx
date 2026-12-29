import { useEffect, useMemo, useRef, useState } from "react";
import { readGoodreads } from "../lib/goodreads";
import type { GoodreadsBook } from "../lib/goodreads";
import { GROUP, lookupGroup } from "../lib/openlibrary";
import { addFromGoodreads, addLookups, newFromGoodreads } from "../lib/store";
import { fromTitle, suggest } from "../lib/suggest";
import type { Library } from "../lib/types";
import { Sheet } from "./Sheet";

const books = (n: number) => `${n} book${n === 1 ? "" : "s"}`;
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

  const years = useMemo(() => {
    const count = new Map<number, number>();
    for (const r of rows) if (r.year) count.set(r.year, (count.get(r.year) ?? 0) + 1);
    return [...count].sort((a, b) => b[0] - a[0]);
  }, [rows]);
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
        <div className="body">
          <ol className="steps">
            <li>On a computer, sign in to the Goodreads website.</li>
            <li>Go to My Books, then find Import and Export under Tools.</li>
            <li>Choose Export Library, wait for the file link, and download it.</li>
            <li>Choose that file here. To import on your phone, email the file to yourself or save it to your cloud drive first.</li>
          </ol>
          <label className="main file">Choose your Goodreads file<input id="goodreads-file" type="file" accept=".csv,text/csv" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <p role="alert">{message}</p>
          <p className="hint">The file is read on this device and isn’t uploaded. To find details, titles and author names are sent to Open Library.</p>
        </div>
      ) : step === "year" ? (
        <div className="body">
          <p>Your file has {books(rows.length)} on the Read shelf.</p>
          <label>Which year did you read them?
            <select id="import-year" value={year} onChange={(e) => setYear(e.target.value)}>
              {years.map(([y, n]) => <option key={y} value={y}>{y} ({books(n)})</option>)}
              <option value="all">Every year ({books(rows.length - noDate)})</option>
            </select>
          </label>
          {noDate > 0 && (
            <label className="check"><input id="import-undated" type="checkbox" checked={undated} onChange={(e) => setUndated(e.target.checked)} />
              <span>Also bring in {books(noDate)} with no read date</span></label>
          )}
          <p className="hint">{chosen.length > fresh.length && `${chosen.length - fresh.length} of these ${chosen.length - fresh.length === 1 ? "is" : "are"} already on your web and will be skipped. `}The count can be lower than your Goodreads challenge, which may include Kindle books that aren’t on your Read shelf.</p>
          <div className="choices">
            <button type="button" className="main" disabled={!fresh.length} onClick={bringIn}>{fresh.length ? `Add ${books(fresh.length)}` : "Nothing new to add"}</button>
            <button type="button" className="second" onClick={() => setStep("file")}>Back</button>
          </div>
        </div>
      ) : (
        <Lookup library={library} result={result} possible={possible} update={update} onReview={onReview} />
      )}
    </Sheet>
  );
}

/** Looks books up a group at a time. Each group is saved, so it can stop and carry on later. */
function Lookup({ library, result, possible, update, onReview }: { library: Library; result: string; possible: number; update: Props["update"]; onReview: () => void }) {
  const [run, setRun] = useState<{ done: number; total: number }>();
  const [failed, setFailed] = useState(false);
  const control = useRef<AbortController>(undefined);
  useEffect(() => () => control.current?.abort(), []);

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
        setRun({ done: i + group.length, total: batch.length });
        // Open Library is free and shared, so leave a gap between requests.
        if (i + GROUP < batch.length) await new Promise((r) => setTimeout(r, 1000));
      }
    } catch {
      if (!mine.signal.aborted) setFailed(true);
    }
    if (control.current === mine) setRun(undefined);
  };
  const minutes = Math.max(1, Math.round((Math.ceil(todo.length / GROUP) * 4) / 60));

  return (
    <div className="body">
      {result && <p><strong>{result}</strong></p>}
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
