import { useState } from "react";

/** A step that can't be undone asks once more, in place. */
export function Confirm({ label, sure, className = "text-button", onConfirm }: {
  label: string; sure: string; className?: string; onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState(false);
  if (!asking) return <button type="button" className={className} autoFocus={kept} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="confirm" role="group" aria-label={label}>
      <button type="button" className={className} autoFocus onClick={() => { setKept(true); setAsking(false); }}>Keep</button>
      <button type="button" className={className} onClick={onConfirm}>{sure}</button>
    </span>
  );
}
