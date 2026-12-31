import { BarcodeIcon, CameraIcon, XIcon } from "@phosphor-icons/react";
import { useAction } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import { explain } from "../lib/talk";

type Found = FunctionReturnType<typeof api.barcodes.find>;

/** Finds the label from the pack's barcode, by camera or by typing the digits. */
export function Barcode({ hostKey, label = "Or use the barcode", go = "Find this label", onLook, onFound }: { hostKey: string; label?: string; go?: string; onLook: (looking: boolean) => void; onFound: (label: Found) => void }) {
  const find = useAction(api.barcodes.find);
  const [digits, setDigits] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function look(barcode: string) {
    setScanning(false);
    setDigits(barcode);
    setBusy(true);
    setError("");
    onLook(true);
    try {
      onFound(await find({ hostKey, barcode }));
    } catch (err) {
      setError(explain(err));
    }
    setBusy(false);
    onLook(false);
  }

  return (
    <form className="barcode" onSubmit={(e) => { e.preventDefault(); void look(digits); }}>
      <label className="field" htmlFor="barcode">{label}</label>
      {scanning && <Scanner onRead={look} onRefused={() => { setScanning(false); setError("We can't use the camera. Type the digits under the bars instead."); }} />}
      <div className="barcode-row">
        <input id="barcode" value={digits} onChange={(e) => setDigits(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={20} placeholder="Digits under the bars" />
        {!!navigator.mediaDevices?.getUserMedia && (
          <button type="button" className="icon-button" aria-label={scanning ? "Stop the camera" : "Scan it with the camera"} disabled={busy} onClick={() => { setError(""); setScanning(!scanning); }}>
            {scanning ? <XIcon weight="light" size={22} /> : <CameraIcon weight="light" size={22} />}
          </button>
        )}
      </div>
      <button type="submit" className="text-button" disabled={busy || !digits.trim()}><BarcodeIcon weight="light" size={20} aria-hidden /> {busy ? "Looking it up…" : go}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function Scanner({ onRead, onRefused }: { onRead: (code: string) => void; onRefused: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const say = useRef({ onRead, onRefused });
  useEffect(() => {
    let gone = false;
    let stop = () => {};
    void (async () => {
      try {
        // Loaded only when someone opens the camera.
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        if (gone || !video.current) return;
        const controls = await new BrowserMultiFormatOneDReader().decodeFromConstraints(
          { video: { facingMode: "environment", width: { ideal: 1280 } } }, video.current,
          (result, _error, self) => {
            if (gone || !result || !/^\d{8,14}$/.test(result.getText())) return;
            gone = true;
            self.stop();
            say.current.onRead(result.getText());
          },
        );
        stop = () => controls.stop();
        if (gone) stop();
      } catch {
        if (!gone) say.current.onRefused();
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return <video ref={video} className="scanner" muted playsInline aria-label="Camera. Point it at the barcode" />;
}
