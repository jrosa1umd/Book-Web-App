import { useState } from "react";
import { MOTIFS } from "../lib/motifs";
import type { Book } from "../lib/types";

export function Cover({ book }: { book: Pick<Book, "cover"> }) {
  const [broken, setBroken] = useState<string>();
  const { image, color, ink, motif } = book.cover;
  if (image && broken !== image) return <img className="cover" src={image} alt="" loading="lazy" style={{ background: color }} onError={() => setBroken(image)} />;
  return (
    <svg className="cover" viewBox="0 0 40 58" aria-hidden="true">
      <rect width="40" height="58" rx="2" fill={color} />
      <rect width="4" height="58" rx="2" fill="#000" opacity=".22" />
      <path d={MOTIFS[motif]} fill={ink} fillRule="evenodd" transform="translate(9.500 16)" />
    </svg>
  );
}
