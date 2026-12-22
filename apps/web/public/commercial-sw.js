// Service worker de l'espace des conseillers (F-196, ADR 0396) et de l'administration (F-338,
// ADR 0521), selon sa portée : affiche les notifications reçues (web push) et ouvre la bonne page
// au toucher. Aucun cache, aucune donnée gardée.
const SPACE = new URL(self.registration.scope).pathname.startsWith("/admin")
  ? "/admin"
  : "/commercial";
const HOME = SPACE === "/admin" ? "/admin/appels" : "/commercial/journee";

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
      data: { link: typeof data.link === "string" ? data.link : HOME },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = event.notification.data?.link || HOME;
  const target = new URL(link, self.location.origin);
  // Lien vers un autre site : ignoré, on ouvre l'accueil de l'espace.
  const url = target.origin === self.location.origin ? target.href : HOME;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Une fenêtre déjà dans cet espace d'abord, pas un autre onglet du site.
      const inSpace = windows.find((w) => new URL(w.url).pathname.startsWith(SPACE));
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
