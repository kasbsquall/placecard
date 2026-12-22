/** Keys travel after the "#", so they never reach a server log or another site. */
export const newKey = () => crypto.randomUUID();
export const path = {
  table: (hostKey: string, guestKey?: string) => `/table#${hostKey}${guestKey ? `.${guestKey}` : ""}`,
  join: (inviteKey: string) => `/join#${inviteKey}`,
  card: (guestKey: string) => `/card#${guestKey}`,
};
export const fullLink = (p: string) => window.location.origin + p;

export function go(to: string) {
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
