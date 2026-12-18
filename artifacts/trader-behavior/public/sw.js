// TraderBoard background worker: shows phone alerts and opens the right page when one is tapped.
// It caches nothing, so the site always loads fresh.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

const scope = () => self.registration.scope; // e.g. https://example.com/trader-behavior/
const inApp = path => new URL(String(path || "").replace(/^\/+/, ""), scope()).href;

self.addEventListener("push", event => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch { message = {}; }
  event.waitUntil(self.registration.showNotification(message.title || "TraderBoard", {
    body: message.body || "",
    tag: message.tag || undefined,
    dir: "auto",
    icon: inApp("icons/icon-192.png"),
    badge: inApp("icons/badge-96.png"),
    data: { url: inApp(message.url) },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || scope();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = open.find(c => c.url.startsWith(scope()));
    if (tab) {
      await tab.focus();
      if ("navigate" in tab) return tab.navigate(url).catch(() => self.clients.openWindow(url));
      return undefined;
    }
    return self.clients.openWindow(url);
  })());
});

// The browser replaced its push address: tell the server, or alerts would stop silently.
self.addEventListener("pushsubscriptionchange", event => {
  event.waitUntil((async () => {
    const key = event.oldSubscription && event.oldSubscription.options.applicationServerKey;
    const fresh = event.newSubscription || (key && await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    if (!fresh) return;
    await fetch("/api/alerts/devices", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(fresh.toJSON()),
    });
  })());
});
