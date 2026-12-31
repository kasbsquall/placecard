import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const can = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const current = async () => (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager.getSubscription() ?? null;

/** Some browsers never answer when they can't reach their push service. */
const inTime = <T,>(work: Promise<T>) => Promise.race([work, new Promise<never>((_, fail) => setTimeout(() => fail(new DOMException("No answer", "TimeoutError")), 40_000))]);

/** Warnings on this phone's lock screen while the card is closed. */
export function useWarnings(guestKey: string) {
  const key = useQuery(api.phones.key, can() ? {} : "skip");
  const add = useMutation(api.phones.add);
  const remove = useMutation(api.phones.remove);
  const [on, setOn] = useState<boolean>();
  useEffect(() => {
    if (!can()) return;
    // A phone can hold several dinners, so what matters is whether this card asked.
    current().then((s) => setOn(!!s && localStorage.getItem(`placecard-warn-${guestKey}`) === "1"), () => setOn(false));
  }, [guestKey]);

  async function turnOn(): Promise<"on" | "blocked"> {
    if ((await Notification.requestPermission()) !== "granted") return "blocked";
    await navigator.serviceWorker.register("/sw.js");
    const worker = await navigator.serviceWorker.ready;
    const phone = (await worker.pushManager.getSubscription()) ?? (await inTime(worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key!) })));
    const { endpoint, keys } = phone.toJSON();
    await add({ guestKey, endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth });
    localStorage.setItem(`placecard-warn-${guestKey}`, "1");
    setOn(true);
    return "on";
  }
  async function turnOff() {
    const phone = await current();
    if (phone) await remove({ guestKey, endpoint: phone.endpoint });
    localStorage.removeItem(`placecard-warn-${guestKey}`);
    setOn(false);
  }
  return key && on !== undefined ? { on, turnOn, turnOff } : null;
}
