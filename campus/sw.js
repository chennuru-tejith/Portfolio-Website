// Shows reminders and alerts. It keeps no pages. An alert arrives as one encrypted word, and the sentences are here.
const SAY = { drop: ["Your Friday Drop is here", "One person, picked for you. Open it before Sunday night.", "drop"], met: ["You both said yes", "Your chat is open. Say hello.", "messages"], ask: ["Someone wants to connect", "Read their note and decide.", "messages"], yes: ["Someone accepted your request", "You can talk to them now.", "messages"], slot: ["Someone booked a time with you", "See when, and what they want to ask.", "talks"],
  complaint: ["A complaint needs an answer", "It has a deadline. Open Reports.", "reports"], report: ["Something was reported", "Open Reports to look at it.", "reports"], today: ["What did you do today?", "One line is enough. Others are working on theirs too.", "home"] };
self.addEventListener("push", (e) => { let k = "today"; try { k = (e.data && e.data.text()) || "today"; } catch {} const [title, body, to] = SAY[k] || SAY.today; e.waitUntil(self.registration.showNotification(title, { body, icon: "/img/icon-192.png", tag: k, data: to })); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const to = "/#" + (e.notification.data || "home");
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => (l.length ? l[0].focus().then((c) => c.navigate(to)).catch(() => self.clients.openWindow(to)) : self.clients.openWindow(to))));
});
