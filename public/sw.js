// Service worker mínimo: permite instalar o app. Nunca guarda cotações nem dados do usuário em cache.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
