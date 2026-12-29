import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { sentence } from "../lib/connections";
import { layout } from "../lib/layout";
import type { Point } from "../lib/layout";
import { MOTIFS } from "../lib/motifs";
import type { Connection, Library } from "../lib/types";

export type Focus = { kind: "pair" | "book" | "detail"; id: string } | null;

type Props = { library: Library; connections: Connection[]; focus: Focus; onFocus: (f: Focus) => void };
type Box = { x: number; y: number; w: number; h: number };
type View = { k: number; x: number; y: number };

const INK = "#2b0a1a", STRING = "#c8102e", PAPER = "#ffffff";
const FONT = '"Figtree Variable", system-ui, sans-serif';
const MIN_ZOOM = 1, MAX_ZOOM = 5;

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (b: Box, p: Point, pad = 0) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;

/** The string hangs a little, like real thread. */
function curve(a: Point, b: Point) {
  const sag = Math.min(26, Math.hypot(a.x - b.x, a.y - b.y) * 0.12);
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sag };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t ** 2 * b.y,
  });
  return { c, at };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const out: string[] = [""];
  for (const word of text.split(" ")) {
    const next = out[out.length - 1] ? `${out[out.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width <= max || !out[out.length - 1]) out[out.length - 1] = next;
    else out.push(word);
  }
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out;
}

export function WebCanvas({ library, connections, focus, onFocus }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [fontsReady, setFontsReady] = useState(false);
  const hits = useRef<{ labels: (Box & { id: string })[]; books: (Box & { id: string })[] }>({ labels: [], books: [] });
  const images = useRef(new Map<string, HTMLImageElement>());
  const [, redraw] = useState(0);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({ moved: 0, multi: false });

  useEffect(() => {
    const el = canvas.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    Promise.all([document.fonts.load(`600 13px ${FONT}`), document.fonts.ready]).then(() => setFontsReady(true), () => setFontsReady(true));
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    for (const { cover } of library.books) {
      if (!cover.image || images.current.has(cover.image)) continue;
      const img = new Image();
      img.onload = () => redraw((n) => n + 1);
      img.src = cover.image;
      images.current.set(cover.image, img);
    }
  }, [library.books]);

  // Arranging is slow, so only do it again when the books or strings really change.
  const shape = [...library.books.map((b) => b.id), "", ...connections.map((c) => c.id)].join("|");
  const spots = useMemo(
    () => (size.w ? layout(library.books.map((b) => b.id), connections, size.w, size.h) : new Map<string, Point>()),
    [shape, size.w, size.h],
  );
  const place = (id: string): Point => {
    const p = spots.get(id)!;
    return { x: p.x * view.k + view.x, y: p.y * view.k + view.y };
  };

  const details = useMemo(() => new Map(library.details.map((d) => [d.id, d])), [library.details]);
  const isLit = (c: Connection) =>
    !focus ||
    (focus.kind === "pair" && c.id === focus.id) ||
    (focus.kind === "book" && (c.a === focus.id || c.b === focus.id)) ||
    (focus.kind === "detail" && c.detailIds.includes(focus.id));

  useEffect(() => {
    const el = canvas.current;
    if (!el || !size.w || !spots.size) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = size.w * dpr;
    el.height = size.h * dpr;
    const ctx = el.getContext("2d")!;
    ctx.scale(dpr, dpr);

    // Books grow a little as you zoom in, so it feels closer without covers crowding the strings.
    const grow = Math.min(1.9, view.k ** 0.4), W = 40 * grow, H = 58 * grow, text = Math.min(17, 13 * grow), line = text + 2;
    const lit = connections.filter(isLit);
    const litBooks = new Set(focus ? lit.flatMap((c) => [c.a, c.b]) : library.books.map((b) => b.id));
    if (focus?.kind === "book") litBooks.add(focus.id);
    if (focus?.kind === "detail")
      for (const bd of library.bookDetails) if (bd.detailId === focus.id && bd.status === "confirmed") litBooks.add(bd.bookId);

    const string = (c: Connection, on: boolean) => {
      const a = place(c.a), b = place(c.b), { c: mid } = curve(a, b);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
      ctx.strokeStyle = STRING;
      ctx.globalAlpha = on ? 1 : 0.3;
      ctx.lineWidth = on ? 1.5 + c.score * 2 : 1.25;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    for (const c of connections) if (!isLit(c)) string(c, false);
    for (const c of lit) string(c, true);

    // Books
    const taken: Box[] = [];
    hits.current = { labels: [], books: [] };
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const b of library.books) {
      const p = place(b.id), on = litBooks.has(b.id);
      const x = p.x - W / 2, y = p.y - H / 2;
      ctx.globalAlpha = on ? 1 : 0.55;
      ctx.fillStyle = "rgba(43,10,26,.28)";
      ctx.fillRect(x + 3, y + 4, W, H);
      const img = b.cover.image ? images.current.get(b.cover.image) : undefined;
      if (img?.complete && img.naturalWidth > 1) {
        // Crop to fill, keeping the cover's proportions
        const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), sw = W / s, sh = H / s;
        ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, W, H);
      } else {
        ctx.fillStyle = b.cover.color;
        ctx.fillRect(x, y, W, H);
        ctx.fillStyle = "rgba(0,0,0,.22)";
        ctx.fillRect(x, y, 4, H);
        ctx.save();
        ctx.translate(x + 9.5 * grow, y + 20 * grow);
        ctx.scale(grow, grow);
        ctx.fillStyle = b.cover.ink;
        ctx.fill(new Path2D(MOTIFS[b.cover.motif]), "evenodd");
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(p.x, y + 8, 4, 0, 7);
      ctx.fillStyle = STRING;
      ctx.fill();
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (focus?.kind === "book" && focus.id === b.id) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 4, y - 4, W + 8, H + 8);
      }

      ctx.font = `600 ${text}px ${FONT}`;
      const lines = wrap(ctx, b.title, 118 * grow, 2);
      const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const box = { x: p.x - tw / 2, y: y + H + 6, w: tw, h: lines.length * line };
      // A paper caption, so strings pass behind the title instead of through it
      ctx.globalAlpha = 1;
      ctx.fillStyle = on ? "#ffe6ec" : "#f8c6d1";
      ctx.beginPath();
      ctx.roundRect(box.x - 5, box.y - 3, tw + 10, box.h + 4, 3);
      ctx.fill();
      ctx.fillStyle = on ? INK : "#6b3a4c";
      lines.forEach((l, i) => ctx.fillText(l, p.x, box.y + i * line));
      taken.push({ x, y, w: W, h: H }, box);
      hits.current.books.push({ id: b.id, x: Math.min(x, box.x), y, w: Math.max(W, tw), h: H + 6 + box.h });
    }

    // Labels: most surprising first; one that would cover something is left out until you focus or zoom.
    ctx.textBaseline = "middle";
    for (const c of lit) {
      const first = focus?.kind === "detail" ? focus.id : c.detailIds[0];
      const extra = c.detailIds.length - 1;
      ctx.font = `600 13px ${FONT}`;
      const lines = wrap(ctx, (focus?.kind === "pair" ? sentence(details.get(first)!) : details.get(first)!.name) + (extra ? ` + ${extra} more` : ""), focus?.kind === "pair" ? 150 : 118, 4);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16, h = lines.length * 16 + 8;
      const { at } = curve(place(c.a), place(c.b));
      const boxAt = (t: number) => {
        const p = at(t);
        if (p.x < 0 || p.x > size.w || p.y < 0 || p.y > size.h) return undefined; // off screen
        return { x: Math.max(4, Math.min(size.w - w - 4, p.x - w / 2)), y: p.y - h / 2, w, h };
      };
      let box = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73].map(boxAt).find((b) => b && !taken.some((t) => overlaps(b, t)));
      if (!box && focus?.kind === "pair") {
        // Beside the string, as near as it can get without covering either book
        const mid = at(0.5), own = hits.current.books.filter((b) => b.id === c.a || b.id === c.b);
        let near = Infinity;
        for (let y = 4; y < size.h - h - 4; y += 10)
          for (let x = 4; x <= size.w - w - 4; x += 10) {
            const spot = { x, y, w, h };
            if (own.some((b) => overlaps(spot, b))) continue;
            const far = Math.hypot(x + w / 2 - mid.x, y + h / 2 - mid.y) + (taken.some((t) => overlaps(spot, t)) ? 60 : 0);
            if (far < near) [near, box] = [far, spot];
          }
      }
      if (!box) continue;
      taken.push(box);
      hits.current.labels.push({ ...box, id: c.id });
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, w, h, 4);
      ctx.fillStyle = focus ? STRING : PAPER;
      ctx.fill();
      ctx.strokeStyle = STRING;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = focus ? PAPER : INK;
      lines.forEach((l, i) => ctx.fillText(l, box.x + w / 2, box.y + 12 + i * 16));
    }
  });

  const clamp = (v: View): View => {
    const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.k));
    return { k, x: Math.min(0, Math.max(size.w * (1 - k), v.x)), y: Math.min(0, Math.max(size.h * (1 - k), v.y)) };
  };
  const zoomAt = (p: Point, factor: number, pan: Point = { x: 0, y: 0 }) =>
    setView((v) => {
      const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.k * factor)), f = k / v.k;
      return clamp({ k, x: p.x - (p.x - v.x) * f + pan.x, y: p.y - (p.y - v.y) * f + pan.y });
    });

  // If what was just picked is off screen, zoom back out to show it.
  useEffect(() => {
    if (!focus || !spots.size || view.k === 1) return;
    const ids = focus.kind === "book" ? [focus.id] : connections.filter(isLit).flatMap((c) => [c.a, c.b]);
    if (ids.some((id) => { const p = place(id); return p.x < 20 || p.x > size.w - 20 || p.y < 20 || p.y > size.h - 40; })) setView({ k: 1, x: 0, y: 0 });
  }, [focus?.kind, focus?.id]);

  // The mouse wheel zooms towards the pointer. The page still scrolls once the web is fully zoomed out.
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  wheel.current = (e) => {
    if (e.deltaY > 0 && view.k <= MIN_ZOOM) return;
    e.preventDefault();
    const steps = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    const r = canvas.current!.getBoundingClientRect();
    zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-Math.max(-240, Math.min(240, steps)) * (e.ctrlKey ? 0.01 : 0.002)));
  };
  useEffect(() => {
    const el = canvas.current!, listen = (e: WheelEvent) => wheel.current(e);
    el.addEventListener("wheel", listen, { passive: false });
    return () => el.removeEventListener("wheel", listen);
  }, []);

  const local = (e: ReactPointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const middle = () => {
    const p = [...pointers.current.values()];
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 };
  };

  const tap = (p: Point) => {
    const label = hits.current.labels.find((b) => inside(b, p, 6));
    if (label) return onFocus({ kind: "pair", id: label.id });
    const book = hits.current.books.find((b) => inside(b, p, 4));
    if (book) return onFocus({ kind: "book", id: book.id });
    let best: string | null = null, near = 14;
    for (const c of connections) {
      const { at } = curve(place(c.a), place(c.b));
      for (let t = 0.05; t < 1; t += 0.03) {
        const q = at(t), d = Math.hypot(q.x - p.x, q.y - p.y) + (isLit(c) ? 0 : 4);
        if (d < near) [near, best] = [d, c.id];
      }
    }
    onFocus(best ? { kind: "pair", id: best } : null);
  };

  return (
    <div className="web">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`A web of ${library.books.length} ${library.books.length === 1 ? "book" : "books"} joined by ${connections.length} ${connections.length === 1 ? "line" : "lines"}. The List view has the same connections as text.`}
        data-fonts={fontsReady}
        style={{ touchAction: view.k > 1 ? "none" : "pan-y" }}
        onPointerDown={(e) => {
          if (!pointers.current.size) gesture.current = { moved: 0, multi: false };
          pointers.current.set(e.pointerId, local(e));
          if (pointers.current.size > 1) gesture.current.multi = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const was = pointers.current.get(e.pointerId);
          if (!was) return;
          const now = local(e);
          if (pointers.current.size === 2) {
            const m0 = middle();
            pointers.current.set(e.pointerId, now);
            const m1 = middle();
            zoomAt(m0, m1.d / m0.d, { x: m1.x - m0.x, y: m1.y - m0.y });
          } else {
            pointers.current.set(e.pointerId, now);
            gesture.current.moved += Math.hypot(now.x - was.x, now.y - was.y);
            if (gesture.current.moved > 8) setView((v) => clamp({ k: v.k, x: v.x + now.x - was.x, y: v.y + now.y - was.y }));
          }
        }}
        onPointerUp={(e) => {
          const known = pointers.current.delete(e.pointerId);
          if (known && !pointers.current.size && !gesture.current.multi && gesture.current.moved <= 8) tap(local(e));
        }}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      />
      <div className="zoom">
        <button type="button" aria-label="Zoom in" disabled={view.k >= MAX_ZOOM} onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1.5)}>+</button>
        <button type="button" aria-label="Zoom out" disabled={view.k <= MIN_ZOOM} onClick={() => zoomAt({ x: size.w / 2, y: size.h / 2 }, 1 / 1.5)}>−</button>
      </div>
    </div>
  );
}
