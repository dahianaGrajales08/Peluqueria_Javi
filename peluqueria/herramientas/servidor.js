/*
 * servidor.js — Servidor local para probar la web en tu ordenador
 * con las MISMAS cabeceras de seguridad que tendrá publicada (_headers).
 *
 *   npm run servir      →  http://localhost:8080
 *
 * Solo para pruebas: no lo uses para publicar.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..", "sitio");
const PUERTO = Number(process.env.PUERTO) || 8080;
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

/** Lee _headers con las mismas reglas que Cloudflare (orden y "! quitar"). */
function leerReglas() {
  const reglas = [];
  let actual = null;
  fs.readFileSync(path.join(RAIZ, "_headers"), "utf8")
    .split(/\r?\n/)
    .forEach(function (l) {
      if (!l.trim() || l.trim().startsWith("#")) return;
      if (!/^\s/.test(l)) {
        actual = { patron: l.trim(), ops: [] };
        reglas.push(actual);
      } else if (actual) {
        const t = l.trim();
        if (t.startsWith("! ")) actual.ops.push({ quitar: t.slice(2).trim().toLowerCase() });
        else {
          const i = t.indexOf(":");
          actual.ops.push({ nombre: t.slice(0, i).trim(), valor: t.slice(i + 1).trim() });
        }
      }
    });
  return reglas;
}

function coincide(patron, ruta) {
  const re = new RegExp("^" + patron.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
  return re.test(ruta);
}

function cabeceras(ruta) {
  const h = {};
  leerReglas().forEach(function (r) {
    if (!coincide(r.patron, ruta)) return;
    r.ops.forEach(function (o) {
      if (o.quitar) {
        Object.keys(h).forEach(function (k) {
          if (k.toLowerCase() === o.quitar) delete h[k];
        });
      } else h[o.nombre] = h[o.nombre] ? h[o.nombre] + ", " + o.valor : o.valor;
    });
  });
  return h;
}

http
  .createServer(function (req, res) {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let archivo = path.normalize(path.join(RAIZ, ruta));
    if (!archivo.startsWith(RAIZ)) {
      res.writeHead(403);
      return res.end();
    }
    if (fs.existsSync(archivo) && fs.statSync(archivo).isDirectory()) {
      if (!ruta.endsWith("/")) {
        res.writeHead(301, { Location: ruta + "/" });
        return res.end();
      }
      archivo = path.join(archivo, "index.html");
    }
    if (!fs.existsSync(archivo) && fs.existsSync(archivo + ".html")) archivo += ".html";
    let estado = 200;
    if (!fs.existsSync(archivo) || path.basename(archivo) === "_headers") {
      estado = 404;
      archivo = path.join(RAIZ, "404.html");
    }
    const h = cabeceras(ruta);
    // HSTS solo tiene sentido con HTTPS; en local se omite como haría el navegador.
    delete h["Strict-Transport-Security"];
    h["Content-Type"] = TIPOS[path.extname(archivo)] || "application/octet-stream";
    // En local (http) se quita upgrade-insecure-requests para que no fuerce https.
    Object.keys(h).forEach(function (k) {
      if (k === "Content-Security-Policy") h[k] = h[k].replace(/;\s*upgrade-insecure-requests/, "");
    });
    res.writeHead(estado, h);
    fs.createReadStream(archivo).pipe(res);
  })
  .listen(PUERTO, function () {
    console.log("Servidor de prueba en http://localhost:" + PUERTO + "  (Ctrl+C para parar)");
  });
