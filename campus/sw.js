// Only for the daily reminder. It keeps no pages and reads nothing: the reminder arrives without words, and the words are here.
self.addEventListener("push", (e) => e.waitUntil(self.registration.showNotification("What did you do today?", { body: "One line is enough. Others are working on theirs too.", icon: "/img/icon-192.png", tag: "today" })));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => (l.length ? l[0].focus().then((c) => c.navigate("/#home")).catch(() => self.clients.openWindow("/#home")) : self.clients.openWindow("/#home"))));
});
