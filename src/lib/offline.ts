import { useConvexConnectionState } from "convex/react";
import { useEffect, useState } from "react";

/** True once the live connection has been gone for a moment. Until it's back, no answer can be trusted. */
export function useOffline(): boolean {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const gone = hasEverConnected && !isWebSocketConnected;
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setLate(true), 1500);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [gone]);
  return gone && late;
}
