import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { sentence } from "../lib/connections";
import { layout, layoutWhole } from "../lib/layout";
import type { Point } from "../lib/layout";
import { paintCover, wrap } from "../lib/paint";
import type { Connection, Library } from "../lib/types";

export type Focus = { kind: "pair" | "book" | "detail"; id: string } | null;

type Props = { library: Library; connections: Connection[]; focus: Focus; onFocus: (f: Focus) => void; /** Draw a big web, small enough to fit */ whole: boolean; /** Room to keep clear for what's in the top corner */ top: number; children?: ReactNode };
type Box = { x: number; y: number; w: number; h: number };
type View = { k: number; x: number; y: number };

const INK = "#3d0722", STRING = "#ff3350", PAPER = "#ffe6ec";
const FONT = '"Figtree Variable", system-ui, sans-serif';
const MIN_ZOOM = 1;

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

export function WebCanvas({ library, connections, focus, onFocus, whole, top, children }: Props) {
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
    Promise.all([document.fonts.load(`600 13px ${FONT}`), document.fonts.load('700 13px "Barlow Condensed"'), document.fonts.ready]).then(() => setFontsReady(true), () => setFontsReady(true));
    return () => ro.disconnect();
  }, []);

  const waiting = useRef(0);
  /** A cover picture, once it has loaded. Small covers use the small picture. */
  const picture = (url: string | undefined, width: number): HTMLImageElement | undefined => {
    if (!url) return undefined;
    const small = url.replace(/-M\.jpg/, "-S.jpg"), want = width < 34 ? small : url;
    if (!images.current.has(want)) {
      const img = new Image();
      img.onload = () => { cancelAnimationFrame(waiting.current); waiting.current = requestAnimationFrame(() => redraw((n) => n + 1)); };
      img.src = want;
      images.current.set(want, img);
    }
    return [want, url, small].map((u) => images.current.get(u)).find((img) => img?.complete && img.naturalWidth > 1);
  };

  const base = size.w < 700 ? { w: 74, h: 107 } : { w: 96, h: 139 };
  // Arranging is slow, so only do it again when the books or strings really change.
  const shape = [...library.books.map((b) => b.id), "", ...connections.map((c) => c.id)].join("|");
  const { spots, scale } = useMemo(() => {
    const ids = library.books.map((b) => b.id);
    if (!size.w) return { spots: new Map<string, Point>(), scale: 1 };
    const web = whole ? layoutWhole(ids, connections, size.w, size.h - top - 36, base) : { spots: layout(ids, connections, size.w, size.h - top, base), scale: 1 };
    return { scale: web.scale, spots: new Map([...web.spots].map(([id, p]) => [id, { x: p.x, y: p.y + top }])) };
  }, [shape, size.w, size.h, whole, top]);
  const maxZoom = 5 * scale;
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
    const near = view.k / scale, grow = near < 1 ? near : Math.min(1.7, near ** 0.35), W = base.w * grow, H = base.h * grow, text = Math.max(13, Math.min(16, 13 * grow)), line = text + 2;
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
      ctx.globalAlpha = on ? (whole && !focus ? 0.75 : 1) : whole ? 0.14 : 0.35;
      ctx.lineWidth = (on ? 1.5 + c.score * 2 : 1.25) * Math.max(0.45, Math.min(1, near));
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
      if (x > size.w || y > size.h || x + W < 0 || y + H < 0) continue;
      ctx.globalAlpha = on ? 1 : whole ? 0.3 : 0.55;
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(x + 3 * Math.min(1, near), y + 6 * Math.min(1, near), W, H);
      const img = picture(b.cover.image, W);
      paintCover(ctx, b, x, y, W, H, img);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.beginPath();
      ctx.arc(p.x, y + 1, Math.max(1.6, 5 * Math.min(1, near)), 0, 7);
      ctx.fillStyle = STRING;
      ctx.fill();
      if (focus?.kind === "book" && focus.id === b.id) {
        ctx.strokeStyle = PAPER;
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 4, y - 4, W + 8, H + 8);
      }

      ctx.globalAlpha = 1;
      const spot = { id: b.id, x, y, w: W, h: H };
      taken.push({ x, y, w: W, h: H });
      // A drawn cover already shows its title.
      if (img && near > 0.7) {
        ctx.font = `600 ${text}px ${FONT}`;
        const [name] = wrap(ctx, b.title, W + 26, 1), tw = ctx.measureText(name).width;
        const box = { x: p.x - tw / 2 - 5, y: y + H + 4, w: tw + 10, h: line + 4 };
        ctx.fillStyle = "rgba(29,6,19,.86)";
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, 3);
        ctx.fill();
        ctx.fillStyle = on ? PAPER : "#c08a9a";
        ctx.fillText(name, p.x, box.y + 3);
        taken.push(box);
        spot.h += line + 8;
      }
      hits.current.books.push(spot);
    }

    // Labels: most surprising first; one that would cover something is left out until you focus or zoom.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // From far away, name only a few of the biggest surprises.
    const far = whole && !focus && near < 0.6;
    for (const c of far ? lit.slice(0, 60) : lit) {
      if (far && hits.current.labels.length >= 8) break;
      const mid = curve(place(c.a), place(c.b)).at(0.5);
      if (!focus && (mid.x < -200 || mid.x > size.w + 200 || mid.y < -200 || mid.y > size.h + 200)) continue;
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
      ctx.fillStyle = focus ? "#1d0613" : INK;
      lines.forEach((l, i) => ctx.fillText(l, box.x + w / 2, box.y + 12 + i * 16));
    }
  });

  const clamp = (v: View): View => {
    const k = Math.max(MIN_ZOOM, Math.min(maxZoom, v.k));
    return { k, x: Math.min(0, Math.max(size.w * (1 - k), v.x)), y: Math.min(0, Math.max(size.h * (1 - k), v.y)) };
  };
  const moving = useRef(0);
  /** Heading back out to the whole web. More scrolling the same way shouldn't stop it. */
  const leaving = useRef(false);
  /** How far in the view went to show what's picked */
  const arrived = useRef(0);
  const halt = () => { cancelAnimationFrame(moving.current); leaving.current = false; };
  useEffect(() => halt, []);
  /** Move the view smoothly to somewhere else */
  const glide = (to: View, out = false) => {
    halt();
    leaving.current = out;
    const from = view, end = clamp(to), start = performance.now();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { leaving.current = false; return setView(end); }
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 650)), e = 1 - (1 - t) ** 3, k = from.k * (end.k / from.k) ** e;
      // Keep the zoom and the movement in step, so it heads straight there.
      const f = end.k === from.k ? e : (k - from.k) / (end.k - from.k);
      setView({ k, x: from.x + (end.x - from.x) * f, y: from.y + (end.y - from.y) * f });
      if (t < 1) moving.current = requestAnimationFrame(step);
      else leaving.current = false;
    };
    moving.current = requestAnimationFrame(step);
  };
  const zoomAt = (p: Point, factor: number, pan: Point = { x: 0, y: 0 }) => {
    if (leaving.current) return;
    // Zooming out of what's picked goes back to the whole web.
    if (focus && factor < 1 && view.k * factor < Math.max(MIN_ZOOM, arrived.current * 0.7)) {
      leaving.current = whole && view.k > 1;
      return onFocus(null);
    }
    setView((v) => {
      const k = Math.max(MIN_ZOOM, Math.min(maxZoom, v.k * factor)), f = k / v.k;
      return clamp({ k, x: p.x - (p.x - v.x) * f + pan.x, y: p.y - (p.y - v.y) * f + pan.y });
    });
  };

  // If what was just picked is off screen, zoom back out to show it.
  useEffect(() => {
    arrived.current = 0;
    if (!spots.size) return;
    if (whole) {
      if (!focus) return view.k > 1 ? glide({ k: 1, x: 0, y: 0 }, true) : void (leaving.current = false);
      const at = [...new Set([...(focus.kind === "book" ? [focus.id] : []), ...connections.filter(isLit).flatMap((c) => [c.a, c.b])])].flatMap((id) => spots.get(id) ?? []);
      if (!at.length) return;
      const xs = at.map((p) => p.x), ys = at.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const k = Math.max(1, Math.min(scale, (size.w - base.w * 1.6) / (x1 - x0 || 1), (size.h - base.h * 1.6) / (y1 - y0 || 1)));
      arrived.current = k;
      return glide({ k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k });
    }
    if (!focus || view.k === 1) return;
    const ids = focus.kind === "book" ? [focus.id] : connections.filter(isLit).flatMap((c) => [c.a, c.b]);
    if (ids.some((id) => { const p = place(id); return p.x < 20 || p.x > size.w - 20 || p.y < 20 || p.y > size.h - 40; })) setView({ k: 1, x: 0, y: 0 });
  }, [focus?.kind, focus?.id, spots]);
  // A different web starts zoomed out.
  useEffect(() => { if (!whole || !focus) { halt(); setView({ k: 1, x: 0, y: 0 }); } }, [spots]);

  // The mouse wheel zooms towards the pointer. The page still scrolls once the web is fully zoomed out.
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  wheel.current = (e) => {
    if (e.deltaY > 0 && view.k <= MIN_ZOOM && !focus) return;
    e.preventDefault();
    if (leaving.current && e.deltaY > 0) return;
    halt();
    const steps = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    const r = canvas.current!.getBoundingClientRect();
    zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-Math.max(-240, Math.min(240, steps)) * (e.ctrlKey ? 0.01 : 0.002)));
  };
  useEffect(() => {
    const el = canvas.current!, listen = (e: WheelEvent) => wheel.current(e);
    // Two fingers always zoom the web, never scroll the page.
    const pinching = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };
    el.addEventListener("wheel", listen, { passive: false });
    el.addEventListener("touchstart", pinching, { passive: false });
    el.addEventListener("touchmove", pinching, { passive: false });
    return () => {
      el.removeEventListener("wheel", listen);
      el.removeEventListener("touchstart", pinching);
      el.removeEventListener("touchmove", pinching);
    };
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
    const middleOf = (b: Box) => Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y);
    const book = hits.current.books.filter((b) => inside(b, p, b.w < 24 ? 9 : 4)).sort((a, b) => middleOf(a) - middleOf(b))[0];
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
          halt();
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
      {children}
      {whole && view.k < scale * 0.6 && <p className="far">Scroll or pinch to zoom in</p>}
    </div>
  );
}
