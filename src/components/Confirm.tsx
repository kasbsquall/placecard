import { useState } from "react";

/** A step that can't be undone asks once more, in place. */
export function Confirm({ label, sure, className = "text-button", onConfirm }: {
  label: string; sure: string; className?: string; onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="confirm" role="group" aria-label={label}>
      <button type="button" className={className} autoFocus onClick={onConfirm}>{sure}</button>
      <button type="button" className={className} onClick={() => setAsking(false)}>Keep</button>
    </span>
  );
}
