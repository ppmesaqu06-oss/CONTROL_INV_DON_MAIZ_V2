/* RECINV ALPINA DON MAIZ - Service Worker
   Estrategia: cache-first. En la primera carga guarda la app completa;
   desde ahí abre sin internet, sin señal y sin datos.
   Además recibe los archivos enviados con «Compartir» (Android instalada).
   Al cambiar index.html hay que subir la versión de CACHE. */

const PREFIJO = 'recinv-alpina-donmaiz-';
const CACHE = PREFIJO + 'v4';
const COMPARTIDOS = 'donmaiz-compartidos';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  // cache:'reload' evita guardar el index.html viejo que el navegador tenga en su caché HTTP.
  // Si la descarga falla, la instalación falla y sigue sirviendo la versión anterior.
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        // Solo las cachés propias: otras apps del mismo dominio comparten este almacenamiento.
        keys.filter(k => k.startsWith(PREFIJO) && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

async function recibirCompartido(req) {
  let destino = './index.html?compartido=error';
  try {
    const archivos = (await req.formData()).getAll('archivo');
    const archivo = archivos.find(a => a && a.name);
    if (archivo) {
      const cache = await caches.open(COMPARTIDOS);
      await cache.put('./compartido', new Response(archivo, {
        headers: { 'X-Nombre': encodeURIComponent(archivo.name) }
      }));
      destino = './index.html?compartido=1';
    }
  } catch (e) {
    console.error('No se pudo recibir el archivo compartido:', e);
  }
  return Response.redirect(new URL(destino, self.registration.scope).href, 303);
}

self.addEventListener('fetch', event => {
  const req = event.request;

  if (!req.url.startsWith('http')) return;

  if (req.method === 'POST' && req.url === new URL('./compartir', self.registration.scope).href) {
    event.respondWith(recibirCompartido(req));
    return;
  }
  if (req.method !== 'GET') return;

  // El servidor de separación está en otro dominio y nunca se cachea.
  if (!req.url.startsWith(self.registration.scope)) return;

  event.respondWith(
    caches.open(CACHE).then(cache => cache.match(req, { ignoreSearch: req.mode === 'navigate' })).then(hit => {
      if (hit) return hit;

      return fetch(req)
        .then(res => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => {
          // Sin red: si piden una página, servimos la app cacheada.
          if (req.mode === 'navigate') {
            return caches.open(CACHE).then(c => c.match('./index.html'));
          }
          return new Response('', { status: 504, statusText: 'Sin conexión' });
        });
    })
  );
});
