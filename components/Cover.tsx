import { useState } from "react";
import { ART } from "../lib/motifs";
import { titleSize } from "../lib/paint";
import { drawnCover } from "../lib/store";
import type { Book } from "../lib/types";

export function Cover({ book }: { book: Pick<Book, "cover" | "title"> }) {
  const [broken, setBroken] = useState<string>();
  const { image, color, ink, motif } = book.cover, art = ART[motif] ?? ART.moon;
  if (image && broken !== image) return <img className="cover" src={image} alt="" loading="lazy" style={{ background: color }} onError={() => setBroken(image)} />;
  return (
    <span className="cover drawn" aria-hidden="true" style={{ background: color, color: ink }}>
      <svg viewBox="0 0 84 122"><path d={art.a} fill={art.ca ?? ink} /><path d={art.b} fill={art.cb ?? ink} /><path d="M0 0h4v122H0z" opacity=".2" /></svg>
      <span style={{ fontSize: `${titleSize(book.title)}cqw` }}>{book.title}</span>
    </span>
  );
}

/** A few drawn covers, fanned out */
export function Fan({ titles }: { titles: string[] }) {
  return <span className="fan" aria-hidden="true">{titles.map((t, i) => <Cover key={`${i}${t}`} book={{ title: t, cover: drawnCover(t) }} />)}</span>;
}
