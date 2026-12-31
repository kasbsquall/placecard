import { useCallback, useEffect, useRef, useState } from "react";

export const canListen = () => typeof AudioWorkletNode !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

type Turn = { type?: string; transcript?: string; end_of_turn?: boolean };

/**
 * Keeps the microphone open while the cook works, and hands over each sentence once it's finished.
 * Sound goes straight from this page to AssemblyAI and isn't kept here or in Convex.
 */
export function useListening({ open, onSentence, onTrouble }: {
  open: () => Promise<{ url: string; seconds: number }>; onSentence: (words: string) => void; onTrouble: (error?: unknown) => void;
}) {
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [words, setWords] = useState("");
  const close = useRef<(() => void) | null>(null);
  const run = useRef(0);
  // The newest handlers, so a sentence heard minutes in still meets today's table.
  const handlers = useRef({ onSentence, onTrouble });
  useEffect(() => { handlers.current = { onSentence, onTrouble }; });

  const stop = useCallback(() => {
    run.current += 1;
    close.current?.();
    close.current = null;
    setState("off");
    setWords("");
  }, []);
  useEffect(() => stop, [stop]);

  async function start() {
    stop();
    const mine = run.current;
    setState("starting");
    const undo: (() => void)[] = [];
    const end = () => undo.splice(0).forEach((step) => step());
    // From the first moment, so Stop also closes a microphone that is still opening.
    close.current = end;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      undo.push(() => stream.getTracks().forEach((track) => track.stop()));
      if (mine !== run.current) return end();
      const context = new AudioContext();
      undo.push(() => void context.close());
      const [{ url, seconds }] = await Promise.all([open(), context.audioWorklet.addModule("/pcm.js"), context.resume()]);
      if (mine !== run.current) return end();
      const address = new URL(url);
      address.searchParams.set("sample_rate", String(context.sampleRate));
      const socket = new WebSocket(address);
      const node = new AudioWorkletNode(context, "pcm");
      undo.push(() => {
        node.port.onmessage = null;
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "Terminate" }));
        socket.onclose = null;
        socket.close();
      });
      const limit = setTimeout(stop, seconds * 1000);
      undo.push(() => clearTimeout(limit));
      node.port.onmessage = ({ data }) => { if (socket.readyState === WebSocket.OPEN) socket.send(data.block); };
      socket.onopen = () => {
        context.createMediaStreamSource(stream).connect(node);
        setState("on");
      };
      socket.onmessage = ({ data }) => {
        const turn = JSON.parse(data) as Turn;
        if (turn.type !== "Turn" || !turn.transcript) return;
        setWords(turn.transcript);
        if (turn.end_of_turn) handlers.current.onSentence(turn.transcript);
      };
      socket.onclose = () => { stop(); handlers.current.onTrouble(); };
    } catch (error) {
      end();
      if (mine !== run.current) return;
      stop();
      handlers.current.onTrouble(error);
    }
  }
  return { state, words, start, stop };
}
