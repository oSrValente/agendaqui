// Service worker mínimo: só existe para o celular aceitar instalar o atalho.
// Não guarda nada em cache; tudo vem da internet como antes.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
