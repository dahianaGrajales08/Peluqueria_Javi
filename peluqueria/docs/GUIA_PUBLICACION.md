# Guía de publicación (para hacerla paso a paso)

Tiempo estimado: una tarde. Coste: el dominio (unos euros al año). El alojamiento recomendado tiene plan gratuito suficiente para esta web.

> Antes de nada: **haz una copia de tus datos con la versión vieja de la app** (botón «Descargar archivo»). La versión nueva, al abrirse desde otra dirección, empieza vacía y tendrás que cargar esa copia. Ver `MANUAL_DE_USO.md`, apartado 1.

---

## 1. Dónde alojarla: comparación y recomendación

La web necesita poder enviar **cabeceras de seguridad** (CSP, HSTS, etc.). Eso decide el alojamiento.

| | GitHub Pages | Cloudflare (Workers o Pages) | Netlify |
|---|---|---|---|
| Cabeceras propias (`_headers`) | **No** | Sí | Sí |
| CSP con `frame-ancestors`, HSTS, X-Frame-Options | No (solo CSP por `<meta>`, sin `frame-ancestors`) | Sí | Sí |
| HTTPS automático con tu dominio | Sí | Sí | Sí |
| Plan gratuito | Sí | Sí | Sí (revisa sus límites actuales al darte de alta) |
| Red y DNS en el mismo sitio | No | Sí | No |

**Recomendación: Cloudflare.** Motivos: aplica el archivo `_headers` tal cual (incluida la regla `! Cabecera` que necesita la app), te da DNS, HTTPS y protección en el mismo panel, y su plan gratuito cubre de sobra una web así. Netlify es una alternativa válida (también lee `_headers`). GitHub Pages **no** es adecuado: solo permitiría una CSP por `<meta>`, que no admite `frame-ancestors` ni `report-uri`, no puede poner HSTS ni X-Frame-Options, y se aplica después de que el navegador empiece a leer la página.

Cloudflare tiene dos productos que sirven: **Workers con recursos estáticos** (el que más está impulsando) y **Pages**. Los dos leen `_headers`. El repositorio trae `wrangler.jsonc` para Workers; si eliges Pages, indica como carpeta de salida `sitio` y sin comando de compilación.

---

## 2. Dominio

1. Compra un dominio (por ejemplo `tu-peluqueria.es`) en un registrador. Para `.es` te pedirán NIF.
2. En Cloudflare: **Añadir dominio** → plan gratuito → te dará dos servidores de nombres (DNS).
3. En tu registrador, cambia los servidores de nombres por los de Cloudflare. Tarda de minutos a 24 h.

## 3. Repositorio en GitHub (sin datos)

1. Activa la **verificación en dos pasos (2FA)** en GitHub: *Settings → Password and authentication*. Imprescindible: quien entre en tu cuenta podría publicar una app que robe datos.
2. Crea un repositorio **privado** y sube esta carpeta **tal cual**. El archivo `.gitignore` ya impide subir `.json`, `.csv`, `.txt` y copias (`peluqueria-*`), con las excepciones necesarias (`package.json`, licencias de fuentes, `robots.txt`).
3. Comprobación antes del primer envío: en la lista de archivos **no** debe aparecer ninguna copia de datos. Si por error subes una, no basta con borrarla: queda en el historial. Avísame y lo limpiamos.
4. Protege la rama principal: *Settings → Rules → Rulesets → New branch ruleset*, objetivo `main`, activa «Restrict deletions» y «Block force pushes».

## 4. Publicar en Cloudflare

1. Activa también la **2FA en Cloudflare** (*My Profile → Authentication*).
2. *Workers & Pages → Crear → Importar un repositorio* → conecta GitHub y elige el repositorio.
3. Sin comando de compilación. Carpeta de recursos: `sitio` (Workers la toma de `wrangler.jsonc`).
4. Despliega. Comprueba que se abre en la dirección provisional que te da.
5. *Dominios personalizados* → añade `www.tu-peluqueria.es` y el dominio sin `www`.
6. En el panel del dominio: *SSL/TLS → Modo: Completo (estricto)* y *Edge Certificates → Always Use HTTPS: activado*. HSTS ya lo envía `_headers` (1 año, con subdominios). **No** actives «HSTS preload» salvo que estés seguro de que todo lo que cuelgue del dominio irá siempre por HTTPS.

## 5. Sustituir los datos de plantilla

Busca y cambia todo lo que esté entre `[CORCHETES]` en `sitio/index.html`, `aviso-legal.html`, `privacidad.html`, `accesibilidad.html` y `404.html`, y `tu-dominio.es` en esas páginas, `robots.txt` y `sitemap.xml`. Truco: en el editor, busca `[` y `tu-dominio`. No publiques hasta que no quede ninguno.

## 6. Comprobaciones después de publicar

| Herramienta | Qué mirar | Resultado esperado* |
|---|---|---|
| securityheaders.com | Nota | A+ (están todas las cabeceras que evalúa) |
| developer.mozilla.org/observatory | Nota y pruebas | A o superior, sin fallos en CSP ni cookies |
| ssllabs.com/ssltest | Nota del certificado | A o A+ (con HSTS) |
| PageSpeed Insights (Lighthouse) | 4 categorías de `/` | ≥ 95 en todas (en local salió 100) |
| Navegador → F12 → Consola en `/app/` | Errores en rojo | Ninguno |
| `https://tu-dominio/robots.txt` | Contenido | Prohíbe `/app/` |

\* Son resultados **esperados**, no medidos: no se pueden medir hasta que la web esté publicada. Si alguno sale peor, mándame la captura.

## 7. Actualizaciones futuras

- Cada cambio en `sitio/app/` debe subir la constante `VERSION` de `sitio/app/sw.js` para que los navegadores renueven la caché.
- Antes de subir cambios: `npm test`, `npm run lint` y `npm run prueba:navegador`.

## 8. Alternativa más aislada (opcional)

Publicar la app en un subdominio propio (`app.tu-peluqueria.es`) como segundo proyecto de Cloudflare separa del todo su almacenamiento del de la web pública. Con la configuración actual no es necesario (la web pública no ejecuta JavaScript), pero es una mejora razonable si algún día añades cosas a la web.
