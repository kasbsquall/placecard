import type { ErrorEvent } from "@sentry/react";

let send: ((error: unknown) => void) | undefined;
const early: unknown[] = [];

/** Rebuilds a report from the few fields that help fix it. Links are keys to a table and lists are private, so neither leaves. */
export function scrub(event: ErrorEvent): ErrorEvent {
  const clean = (text = "") => text.replace(/#\S*/g, "").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[key]").slice(0, 200);
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: "page",
    // Sentry would otherwise fill in the visitor's address itself.
    sdk: { settings: { infer_ip: "never" } },
    tags: { page: location.pathname },
    exception: {
      values: event.exception?.values?.map(({ type, value, stacktrace }) => ({
        type, value: clean(value),
        stacktrace: { frames: stacktrace?.frames?.map(({ filename, function: fn, lineno, colno }) => ({ filename: clean(filename), function: fn, lineno, colno })) },
      })),
    },
  };
}

/** Loads Sentry only once the backend says where to report. */
export async function watch(dsn: string) {
  if (send) return;
  send = (error) => early.push(error);
  const { captureException, init } = await import("@sentry/react");
  init({ dsn, defaultIntegrations: false, beforeSend: scrub, beforeBreadcrumb: () => null });
  send = (error) => void captureException(error);
  early.splice(0).forEach(send);
}

export const tell = (error: unknown) => (send ? send(error) : void early.push(error));
window.addEventListener("error", (e) => tell(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => tell(e.reason));
