import { ArrowSquareOutIcon, CopyIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { encode } from "uqr";

function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 2 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code with the invite link" shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  );
}

/** Everything a cook needs to seat someone: a code to scan, a link to send, a seat to try. */
export function Invite({ link }: { link: string }) {
  const [copied, setCopied] = useState<boolean>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="seat">
      <QrCode text={link} />
      <div className="seat-side">
        <p>Scan it with a phone, or send the link. Each guest writes what they can't eat and gets their own live card. No account.</p>
        <p className="invite-link">{link}</p>
        <button type="button" className="button" onClick={copy}><CopyIcon weight="light" size={20} aria-hidden /> Copy the link</button>
        <p role="status">{copied === true ? "Copied." : copied === false ? "Your browser blocked copying. Select the link above." : ""}</p>
        <a className="text-button" href={link} target="_blank" rel="noreferrer"><ArrowSquareOutIcon weight="light" size={20} aria-hidden /> Take a seat in a new tab</a>
      </div>
    </div>
  );
}
