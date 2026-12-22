import { useSyncExternalStore } from "react";

const KEY = "placecard-muted";
const listeners = new Set<() => void>();
const muted = () => localStorage.getItem(KEY) === "1";
const clips = new Map<string, HTMLAudioElement>();

/** Plays only after something the person did, and never when they've muted it. */
export function play(name: "lid" | "answered") {
  if (muted()) return;
  const clip = clips.get(name) ?? new Audio(`/sounds/${name}.ogg`);
  clips.set(name, clip);
  clip.volume = 0.28;
  clip.currentTime = 0;
  void clip.play().catch(() => undefined);
}

export function useMuted(): [boolean, () => void] {
  const value = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), muted);
  return [value, () => {
    localStorage.setItem(KEY, value ? "0" : "1");
    listeners.forEach((l) => l());
  }];
}
