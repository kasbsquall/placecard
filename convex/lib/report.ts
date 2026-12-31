/**
 * Tells Sentry which service failed and how, and nothing about the dinner. Table links are keys and
 * lists of allergies are private, so a report is built from these few fields and never from the request.
 */
export async function report(service: string, error: unknown): Promise<void> {
  const why = (error instanceof Error ? error.message : "failed").replace(/https?:\/\/\S+/g, "").slice(0, 120);
  console.error(service, why);
  const dsn = URL.parse(process.env.SENTRY_DSN ?? "");
  if (!dsn) return;
  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment: "convex",
    tags: { service },
    fingerprint: [service, why.replace(/\d+/g, "#")],
    exception: { values: [{ type: `${service} failed`, value: why }] },
  };
  const envelope = [{ event_id: event.event_id, dsn: dsn.href }, { type: "event" }, event].map((line) => JSON.stringify(line)).join("\n");
  // A report that can't be sent must never become the cook's problem.
  await fetch(`${dsn.origin}/api${dsn.pathname}/envelope/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.username}, sentry_client=placecard/1.0` },
    body: envelope,
    signal: AbortSignal.timeout(4_000),
  }).catch(() => undefined);
}
