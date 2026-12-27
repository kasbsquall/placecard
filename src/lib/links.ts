/** Keys travel after the "#", so they never reach a server log or another site. */
export const newKey = () => crypto.randomUUID();
export const path = {
  table: (hostKey: string, guestKey?: string) => `/table#${hostKey}${guestKey ? `.${guestKey}` : ""}`,
  join: (inviteKey: string) => `/join#${inviteKey}`,
  card: (guestKey: string) => `/card#${guestKey}`,
};
export const fullLink = (p: string) => window.location.origin + p;

/** `instead` drops the page we came from, so going back can't take a second seat. */
export function go(to: string, instead = false) {
  window.history[instead ? "replaceState" : "pushState"](null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
