// Only here to show a warning while the card is closed. It keeps nothing and changes no request.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  const { title, body, tag, open } = e.data.json();
  e.waitUntil(self.registration.showNotification(title, { body, tag, renotify: true, icon: "/icon.png", data: { open }, requireInteraction: true }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.open, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((open) => {
    const card = open.find((client) => client.url === url);
    return card ? card.focus() : self.clients.openWindow(url);
  }));
});
