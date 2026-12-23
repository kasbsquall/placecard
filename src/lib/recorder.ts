import { useCallback, useEffect, useRef, useState } from "react";

const LONGEST = 12_000;
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export type Recording = { audio: ArrayBuffer; type: string };

/** Records one short sentence. The microphone is let go as soon as it ends. */
export function useRecorder(onDone: (recording: Recording) => void, onRefused: () => void) {
  const [state, setState] = useState<"idle" | "asking" | "listening">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);
  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop();
    };
  }, [stop]);

  async function start() {
    setState("asking");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("idle");
      onRefused();
      return;
    }
    const letGo = () => stream.getTracks().forEach((track) => track.stop());
    if (gone.current) return letGo();
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const active = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    const limit = setTimeout(stop, LONGEST);
    active.ondataavailable = (e) => parts.push(e.data);
    active.onstop = async () => {
      clearTimeout(limit);
      letGo();
      if (gone.current) return;
      setState("idle");
      onDone({ audio: await new Blob(parts).arrayBuffer(), type: active.mimeType });
    };
    recorder.current = active;
    active.start();
    setState("listening");
  }

  return { state, start, stop };
}
