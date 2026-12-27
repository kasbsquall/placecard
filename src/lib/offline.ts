import { useConvexConnectionState } from "convex/react";
import { useEffect, useState } from "react";

/** How long a connection has to be gone, or back, before we act on it. */
const LOST = 1500;
const BACK = 3000;

/**
 * True when no answer on screen can be trusted. A phone that loses its signal can keep its live
 * connection marked as open for a minute, so the browser's own word counts too, at once.
 */
export function useOffline(): boolean {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const [late, setLate] = useState(false);
  const [cut, setCut] = useState(() => !navigator.onLine);
  const gone = hasEverConnected && !isWebSocketConnected;
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setLate(true), LOST);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [gone]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      clearTimeout(timer);
      setCut(true);
    };
    // What changed meanwhile needs a moment to arrive.
    const back = () => {
      timer = setTimeout(() => setCut(false), BACK);
    };
    window.addEventListener("offline", lost);
    window.addEventListener("online", back);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", back);
    };
  }, []);
  return cut || (gone && late);
}
