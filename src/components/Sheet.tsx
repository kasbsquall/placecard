import { XIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

/** A sheet of paper over the table. The browser keeps focus inside it and Escape closes it. */
export function Sheet({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  // Focus goes back to what opened the sheet, or to the note when that's gone.
  const [opener] = useState(() => document.activeElement);
  useEffect(() => () => {
    requestAnimationFrame(() => {
      if (document.querySelector("dialog[open]")) return;
      const back = opener instanceof HTMLElement && opener.isConnected && opener !== document.body ? opener : document.querySelector<HTMLElement>(".note h1");
      back?.focus();
    });
  }, [opener]);
  return (
    <dialog ref={ref} className={wide ? "sheet sheet-wide" : "sheet"} aria-label={title} onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
            <XIcon weight="light" size={22} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
