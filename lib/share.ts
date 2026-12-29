import { sentence } from "./connections";
import { paintCover, wrap } from "./paint";
import type { Book, Detail } from "./types";

/** "Two books. Two Hannahs." or "Two books. One three-legged dog." */
export function headline(d: Pick<Detail, "category" | "name">): string {
  const lower = /^\p{Lu}{2}/u.test(d.name) ? d.name : d.name.charAt(0).toLowerCase() + d.name.slice(1);
  if (d.category === "character" && !/[sxz]$/i.test(d.name)) return `Two books. Two ${d.name}s.`;
  if (["pet", "object", "job"].includes(d.category) && !/s$/i.test(d.name)) return `Two books. One ${lower.replace(/^(a|an|the) /i, "")}.`;
  if (d.category === "school" || (d.category === "place" && !/^(a|an|the) /i.test(d.name))) return `Two books. One ${d.name}.`;
  return `Two books. ${sentence(d)}.`;
}

const picture = (url?: string) => new Promise<HTMLImageElement | undefined>((done) => {
  if (!url) return done(undefined);
  const img = new Image(), timer = setTimeout(() => done(undefined), 6000);
  img.crossOrigin = "anonymous"; // without permission to reuse it, the drawn cover is used
  img.onload = () => { clearTimeout(timer); done(img.naturalWidth > 1 ? img : undefined); };
  img.onerror = () => { clearTimeout(timer); done(undefined); };
  img.src = url;
});

/** Draws a connection as a 1080 by 1350 picture. */
export async function shareImage(a: Book, b: Book, detail: Detail): Promise<Blob> {
  const [pa, pb] = await Promise.all([picture(a.cover.image), picture(b.cover.image)]);
  await Promise.all(['500 100px "Bodoni Moda"', 'italic 500 50px "Bodoni Moda"', '700 50px "Barlow Condensed"', '600 34px "Figtree Variable"'].map((f) => document.fonts.load(f)));
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#d0122f";
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = "#ffd3dc";
  ctx.lineWidth = 8;
  ctx.stroke(new Path2D("M-30 110Q190 330 338 150Q530 640 752 200Q900 140 1120 300"));
  const cover = (book: Book, img: HTMLImageElement | undefined, x: number, y: number, tilt: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.shadowColor = "rgba(60,0,14,.5)";
    ctx.shadowBlur = 44;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = book.cover.color;
    ctx.fillRect(-172, -250, 344, 500);
    ctx.shadowColor = "transparent";
    paintCover(ctx, book, -172, -250, 344, 500, img);
    ctx.beginPath();
    ctx.arc(0, -248, 17, 0, 7);
    ctx.fillStyle = "#ffd3dc";
    ctx.fill();
    ctx.restore();
  };
  cover(a, pa, 318, 392, -0.08);
  cover(b, pb, 762, 432, 0.08);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let size = 122, lines: string[] = [];
  do {
    size -= 6;
    ctx.font = `500 ${size}px "Bodoni Moda", serif`;
    lines = wrap(ctx, headline(detail), 930, 9);
  } while (size > 60 && lines.length * size > 370);
  lines.forEach((l, i) => ctx.fillText(l, 76, 740 + size + i * size * 1.02));
  ctx.font = '600 32px "Figtree Variable", sans-serif';
  wrap(ctx, `${a.title} + ${b.title}`, 620, 2).forEach((l, i) => ctx.fillText(l, 76, 1240 + i * 42));
  ctx.font = 'italic 500 52px "Bodoni Moda", serif';
  ctx.textAlign = "right";
  ctx.fillText("Book Web", 1004, 1284);
  return new Promise((done, fail) => canvas.toBlob((x) => (x ? done(x) : fail(new Error("The picture couldn't be made"))), "image/png"));
}
