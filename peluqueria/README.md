# Peluquería · web pública y aplicación de gestión

```
sitio/                 ← lo que se publica (nada más)
  index.html …         web pública: sin JavaScript, sin cookies, sin terceros
  _headers             cabeceras de seguridad (CSP, HSTS…) para Cloudflare/Netlify
  css/ fonts/ img/     estilos, fuentes locales (licencia OFL) y logotipo
  app/                 aplicación privada (noindex): agenda y fichas
    js/logica.js       funciones puras (fechas, solapes, CSV, validación…)
    js/cripto.js       cifrado AES-GCM + PBKDF2 (Web Crypto)
    js/almacen.js      localStorage e IndexedDB
    js/app.js          pantalla y acciones (sin innerHTML)
    sw.js              modo sin conexión (solo archivos fijos, nunca datos)
pruebas/               pruebas unitarias y de navegador
herramientas/          servidor local que aplica _headers
docs/                  informe, guías, manual, textos legales y lista final
original/              tus tres archivos tal como los entregaste (referencia)
```

Uso en desarrollo (necesita Node 20 o superior):

```
npm install            # solo herramientas de desarrollo (ESLint)
npm test               # pruebas unitarias
npm run lint           # linter
npm run servir         # http://localhost:8080 con las cabeceras reales
npm run prueba:navegador   # prueba completa en Chrome (necesita Playwright)
```

Los datos de clientes **nunca** van en este repositorio ni en el servidor: viven en el navegador del ordenador de la peluquería y en sus copias (cifradas).

Empieza por `docs/INFORME_AUDITORIA.md`, luego `docs/GUIA_PUBLICACION.md` y `docs/MANUAL_DE_USO.md`.
