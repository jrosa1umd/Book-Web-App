import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/** A panel over the page. The browser keeps keyboard focus inside it while it's open. */
export function Sheet({ label, className = "", onClose, children }: { label: string; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!, before = document.activeElement;
    if (!el.open) el.showModal();
    el.querySelector<HTMLElement>("[data-first]")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      // Put the keyboard back where it was, or at the top if that button has gone.
      setTimeout(() => {
        if (document.activeElement !== document.body && document.activeElement) return;
        (before instanceof HTMLElement && before.isConnected && before !== document.body ? before : document.querySelector<HTMLElement>("header .add"))?.focus();
      });
    };
  }, []);
  return (
    <dialog ref={ref} className={className} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}
