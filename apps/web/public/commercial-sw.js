// Service worker de l'espace des conseillers (F-196, ADR 0396) : affiche les notifications reçues
// sur le téléphone (web push) et ouvre la bonne page au toucher. Aucun cache, aucune donnée gardée.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "MENAO", body: event.data ? event.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "MENAO";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { link: typeof data.link === "string" ? data.link : "/commercial/journee" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = event.notification.data?.link || "/commercial/journee";
  const target = new URL(link, self.location.origin);
  // Lien vers un autre site : ignoré, on ouvre l'espace des conseillers.
  const url = target.origin === self.location.origin ? target.href : "/commercial/journee";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Une fenêtre déjà dans l'espace des conseillers d'abord, pas un autre onglet du site.
      const inSpace = windows.find((w) => new URL(w.url).pathname.startsWith("/commercial"));
      const win = inSpace || windows[0];
      if (win && "navigate" in win) {
        try {
          const moved = await win.navigate(url);
          if (moved) return moved.focus();
        } catch {
          // Fenêtre non contrôlée par ce service worker : on en ouvre une autre.
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
