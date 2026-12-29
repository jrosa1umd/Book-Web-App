import { useEffect, useState } from "react";
import { shareImage } from "../lib/share";
import type { Book, Detail } from "../lib/types";
import { Sheet } from "./Sheet";

export function ShareSheet({ a, b, detail, onClose }: { a: Book; b: Book; detail: Detail; onClose: () => void }) {
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [message, setMessage] = useState("Making your card…");
  useEffect(() => {
    let url = "", open = true;
    shareImage(a, b, detail).then((blob) => {
      if (!open) return;
      url = URL.createObjectURL(blob);
      setImage({ file: new File([blob], "book-web.png", { type: "image/png" }), url });
      setMessage("");
    }, () => setMessage("The card couldn’t be made. Close this and try again."));
    return () => { open = false; URL.revokeObjectURL(url); };
  }, []);
  const canSend = !!image && !!navigator.canShare?.({ files: [image.file] });
  const save = () => {
    const link = document.createElement("a");
    link.href = image!.url;
    link.download = "book-web.png";
    link.click();
  };
  return (
    <Sheet label="Share this connection" className="reveal share" onClose={onClose}>
      {image && <img src={image.url} alt={`Card: ${a.title} and ${b.title}`} />}
      <p role="status">{message}</p>
      {image && canSend && <button type="button" className="main" onClick={() => void navigator.share({ files: [image.file] }).catch(() => {})}>Send to a friend</button>}
      {image && <button type="button" className={canSend ? "second" : "main"} onClick={save}>Save the picture</button>}
      <button type="button" className="link" onClick={onClose}>Close</button>
    </Sheet>
  );
}
