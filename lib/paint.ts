import { ART } from "./motifs";
import type { Book } from "./types";

export const COVER_FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** Breaks text to fit a width. A line too many ends in an ellipsis. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const out: string[] = [""];
  for (const word of text.split(" ")) {
    const last = out.length - 1, next = out[last] ? `${out[last]} ${word}` : word;
    if (ctx.measureText(next).width <= max || !out[last]) out[last] = next;
    else out.push(word);
  }
  if (out.length <= lines) return out;
  let end = out.slice(lines - 1).join(" ");
  while (end && ctx.measureText(`${end}…`).width > max) end = end.slice(0, -1);
  return [...out.slice(0, lines - 1), `${end.trim()}…`];
}

/** Shrinks a title with a very long word, such as "Mother-Daughter", so it fits its cover. */
export const titleSize = (title: string) => 16 * Math.min(1, 11.5 / Math.max(...title.split(" ").map((w) => w.length)));

/** Draws a book's cover: its picture when there is one, otherwise a drawn cover with its title. */
export function paintCover(ctx: CanvasRenderingContext2D, book: Pick<Book, "title" | "cover">, x: number, y: number, w: number, h: number, img?: HTMLImageElement): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, w * 0.04);
  ctx.clip();
  if (img) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / s, sh = h / s;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  } else {
    const { color, ink, motif } = book.cover, art = ART[motif] ?? ART.moon;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 84, h / 122);
    ctx.fillStyle = art.ca ?? ink;
    ctx.fill(new Path2D(art.a));
    ctx.fillStyle = art.cb ?? ink;
    ctx.fill(new Path2D(art.b));
    ctx.fillStyle = "rgba(0,0,0,.2)";
    ctx.fillRect(0, 0, 4, 122);
    ctx.restore();
    if (w >= 26) { // any smaller and the title can't be read
    ctx.fillStyle = ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const size = (w * titleSize(book.title)) / 100;
    ctx.font = `700 ${size}px ${COVER_FONT}`;
    wrap(ctx, book.title, w * 0.84, 4).forEach((l, i) => ctx.fillText(l, x + w * 0.1, y + w * 0.08 + i * size));
    }
  }
  ctx.restore();
}
