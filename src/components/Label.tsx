import type { Hit } from "../lib/types";

/** The label as it was read, with a pen ring round the exact words that raised a flag. */
export function Label({ text, hits }: { text: string; hits: Hit[] }) {
  const marks = hits
    .filter((h) => h.source === "label")
    .sort((a, b) => a.start - b.start)
    .filter((h, i, all) => all.findIndex((o) => o.start < h.end && h.start < o.end) === i);
  const parts: React.ReactNode[] = [];
  let at = 0;
  marks.forEach((m, i) => {
    parts.push(text.slice(at, m.start));
    parts.push(
      <mark key={m.start} style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
        {text.slice(m.start, m.end)}
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
          <path d="M12 7C40 0 97 2 98 19c1 16-34 20-54 20C16 39 1 32 2 20 3 9 28 3 62 3" vectorEffect="non-scaling-stroke" />
        </svg>
      </mark>,
    );
    at = m.end;
  });
  parts.push(text.slice(at));
  return (
    <div className={`bag ${text.length > 260 ? "bag-long" : ""}`}>
      <p className="bag-label"><b>Ingredients:</b> {parts}</p>
    </div>
  );
}
