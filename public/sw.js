/* Shows the note "your page is ready". It keeps no pages and no data. */
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data.json(); } catch { /* an empty note still says that something is there */ }
  event.waitUntil(self.registration.showNotification(String(d.title || "Your page is ready").slice(0, 80), { body: String(d.body || "").slice(0, 160), icon: "/img/icon-192.png", tag: "brief" }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const here = open.find((c) => new URL(c.url).pathname === "/app");
    if (here) { await here.focus(); here.postMessage("brief"); } else await self.clients.openWindow("/app");
  })());
});
