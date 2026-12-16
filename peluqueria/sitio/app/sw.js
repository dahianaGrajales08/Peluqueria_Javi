/*
 * sw.js — Service worker de la aplicación (modo sin conexión).
 *
 * SOLO guarda en caché los archivos fijos de la aplicación (HTML, CSS, JS,
 * fuentes e iconos). NUNCA guarda datos de clientes: esos viven en el
 * localStorage del navegador, no pasan por aquí.
 *
 * Al publicar una versión nueva, cambia VERSION para que se renueve la caché.
 */
"use strict";
const VERSION = "peluqueria-app-v2.0.0";
const ARCHIVOS = [
  "./",
  "./index.html",
  "./css/app.css",
  "./js/logica.js",
  "./js/cripto.js",
  "./js/almacen.js",
  "./js/app.js",
  "./manifest.webmanifest",
  "./icons/icono-192.png",
  "./icons/icono-512.png",
  "./icons/icono-180.png",
  "../css/base.css",
  "../img/logo.svg",
  "../fonts/barlow-latin-400-normal.woff2",
  "../fonts/barlow-latin-500-normal.woff2",
  "../fonts/barlow-latin-600-normal.woff2",
  "../fonts/oswald-latin-500-normal.woff2",
  "../fonts/unifrakturcook-latin-700-normal.woff2",
];
const PERMITIDAS = new Set(ARCHIVOS.map((a) => new URL(a, self.location).href));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Red primero (para recibir arreglos), caché si no hay conexión.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  url.search = "";
  url.hash = "";
  if (url.origin !== self.location.origin) return;
  const esNavegacion = req.mode === "navigate";
  if (!esNavegacion && !PERMITIDAS.has(url.href)) return; // nada fuera de la lista
  e.respondWith(
    fetch(req)
      .then((r) => {
        if (r.ok && r.type === "basic" && PERMITIDAS.has(url.href)) {
          const copia = r.clone();
          caches.open(VERSION).then((c) => c.put(url.href, copia));
        }
        return r;
      })
      .catch(() =>
        caches.match(esNavegacion ? new URL("./index.html", self.location).href : url.href)
      )
  );
});
