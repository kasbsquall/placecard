import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Card } from "./types";

/** Tells the cook which answers are really on this guest's screen. A hidden tab or a lost connection says nothing. */
export function useSeen(guestKey: string | undefined, card: Card | null | undefined, offline: boolean, beside = false) {
  const seen = useMutation(api.guests.seen);
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const look = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  const shown = card && visible && !offline ? JSON.stringify(card.dishes.map(({ id, version }) => ({ id, version }))) : "[]";
  useEffect(() => {
    if (!guestKey || shown === "[]") return;
    // If this doesn't arrive, the cook keeps seeing "not seen yet", which is the honest answer.
    seen({ guestKey, beside, dishes: JSON.parse(shown) }).catch(() => {});
  }, [guestKey, shown, beside, seen]);
}
