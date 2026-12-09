// Retired. This worker used to keep an offline copy of the phone page, but the page can do nothing
// without the server, and the copy hid every connection problem: when the phone could not reach
// the computer (a new self-signed certificate, the wrong Wi-Fi) it ran the saved page, which could
// never connect and stopped at its heading, and the browser never got to show its certificate
// warning. A phone that still has the old worker picks this one up on its next visit that reaches
// the server: it deletes the saved copy, unregisters itself, and reloads the page from the network.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => e.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
})()));
