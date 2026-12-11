// Cache do painel da bomba. Os dados MQTT permanecem fora deste cache.
const PREFIX = 'agua-do-bairro-pwa-';
const CACHE = PREFIX + 'icones-v2';
const PASTA = new URL(self.registration.scope);
const INDEX = new URL('./index.html', PASTA).href;
const MANIFESTO = new URL('./manifest.webmanifest', PASTA).href;
const ICONES = new Set([
  './nexora-bomba-v2-180.png',
  './nexora-bomba-v2-192.png',
  './nexora-bomba-v2-512.png'
].map(path => new URL(path, PASTA).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([INDEX, MANIFESTO, ...ICONES].map(url => new Request(url, {cache: 'reload'})))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))
  )));
});

async function atualizarOuUsarCache(request, chave) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, {cache: 'no-cache'});
    if (!response.ok) return (await cache.match(chave)) || response;
    await cache.put(chave, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(chave);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== PASTA.origin || !url.pathname.startsWith(PASTA.pathname)) return;

  if (req.mode === 'navigate' &&
      (url.pathname === PASTA.pathname || url.pathname === new URL(INDEX).pathname)) {
    event.respondWith(atualizarOuUsarCache(req, INDEX));
  } else if (url.pathname === new URL(MANIFESTO).pathname) {
    event.respondWith(atualizarOuUsarCache(req, MANIFESTO));
  } else if (ICONES.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(req)) || fetch(req)
    ));
  }
});
