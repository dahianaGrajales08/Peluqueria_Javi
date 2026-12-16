# Informe de auditoría · Peluquería (web pública + aplicación de gestión)

Fecha: 16 de diciembre de 2026 · Versión auditada: `index.html`, `style.css`, `app.js` entregados (copia literal en `original/`) · Versión resultante: 2.0.0

> Este informe es técnico. Lo legal está marcado con **[REVISIÓN PROFESIONAL]** donde debe confirmarlo un abogado o una gestoría. No sustituye asesoramiento jurídico.

---

## 0. Herramientas usadas en esta sesión

| Herramienta | Para qué se usó |
|---|---|
| Lectura de archivos y terminal | Leer los tres archivos línea a línea, escribir el código, ejecutar pruebas |
| Búsqueda web | Verificar normas y plazos vigentes (ver §6) |
| Node.js 22 + `node:test` | Pruebas unitarias sin dependencias |
| ESLint 10 | Linter, con regla que **prohíbe** `innerHTML`/`outerHTML`/`insertAdjacentHTML` |
| Chrome + Playwright | Prueba de extremo a extremo con las cabeceras reales de `_headers` |
| Lighthouse 13 y axe-core | Rendimiento, accesibilidad, buenas prácticas, SEO, WCAG |
| npm (`@fontsource`) | Descargar las fuentes woff2 con su licencia OFL |

No usé: subagentes, conectores externos ni skills de documentos (Word/PDF), porque los entregables pedidos son código y Markdown. No hay conexión a ningún hosting ni dominio tuyo, así que **no he podido** pasar securityheaders.com, Mozilla Observatory ni SSL Labs: las notas esperadas están en la guía de publicación y hay que comprobarlas al publicar.

---

## 1. Lo más importante (léelo aunque no leas lo demás)

1. **El botón «Guardar cita» de la versión entregada no funciona.** Los botones `addv`/`savev` no llevan `data-c` y `act()` hace `c.visitas.push` con `c = null` → `TypeError` (`original/app.js:107`, `:153`, `:167`, `:170`). Lo comprobé en Chrome: 0 citas guardadas y el error «Cannot read properties of null (reading 'visitas')». O usas otra versión distinta de la que me pasaste, o no estás creando citas desde la ficha. Arreglado.
2. **El PIN no protegía nada**: hash de 32 bits sin sal, se puede invertir en milisegundos, y «¿Olvidaste el PIN?» lo borra sin pedir nada. Además los datos se dibujaban en la página **antes** de desbloquear (`original/app.js:231`): la pantalla de bloqueo era una cortina encima de datos ya cargados.
3. **Si el navegador se quedaba sin espacio, los cambios se perdían en silencio** (`save()` con `catch(e){}` vacío, `original/app.js:38`).
4. **Cargar un archivo sustituía todos los datos sin preguntar ni hacer copia** (`original/app.js:210`). Un archivo equivocado = agenda perdida.

---

## 2. Hallazgos por gravedad

Leyenda: archivo:línea se refiere a `original/`.

### Crítico

| # | Hallazgo | Dónde | Impacto | Arreglo aplicado |
|---|---|---|---|---|
| C1 | «Guardar cita» y «Guardar cambios» fallan (`c` es `null`) | app.js:107, 153, 165-170 | No se pueden crear ni editar citas desde la ficha | Los botones llevan `data-c`; prueba de navegador lo cubre |
| C2 | PIN con hash de 32 bits sin sal (`hp`), guardado junto a los datos | app.js:58, 203 | Cualquiera con acceso al navegador recupera el PIN al instante | PBKDF2-SHA256, 600 000 iteraciones, sal aleatoria de 16 bytes (`cripto.js`) |
| C3 | Reseteo del PIN sin autenticación | app.js:196 | El PIN se quita con un clic | Reseteo solo con **código de recuperación**; sin él, la única salida es borrar los datos del navegador y cargar una copia |
| C4 | Datos de salud (alergias) en claro en `localStorage`, mezclados en «Notas» | app.js:101 | Dato de categoría especial (art. 9 RGPD) sin consentimiento ni protección | Campo propio «Alergias», bloqueado hasta marcar consentimiento expreso (con fecha); retirar el consentimiento lo borra; aviso si las notas parecen contener salud; **cifrado opcional AES-GCM** |
| C5 | XSS: `innerHTML` en todo el render, `esc()` no escapa `'`, y `fecha`, `ini`, `fin`, `id`, `precio` se insertan sin escapar | app.js:11, 63-112, 116 | Un `.json` manipulado ejecuta código con acceso a todos los datos | Cero `innerHTML` (render con `createElement`/`textContent`), ESLint lo prohíbe, CSP sin `'unsafe-inline'`, validación estricta de lo importado |

### Alto

| # | Hallazgo | Dónde | Impacto | Arreglo |
|---|---|---|---|---|
| A1 | Datos dibujados antes de desbloquear; al bloquear siguen en el DOM | app.js:231, 183 | El bloqueo no oculta nada a quien abra las herramientas del navegador | No se dibuja nada hasta desbloquear; al bloquear se vacía la pantalla y, en modo cifrado, se borran datos y clave de la memoria |
| A2 | Importación sin validar: copia cualquier propiedad (`for k in n`), sin esquema | app.js:37, 210 | XSS, contaminación de prototipo, datos corruptos | `sanearDatos()`: solo campos conocidos, tipos, fechas reales, horas `HH:MM`, longitudes, estados válidos, ids seguros; si hay demasiados errores se rechaza el archivo entero |
| A3 | Importar sustituye todo sin confirmar ni copiar | app.js:210 | Pérdida total de datos por error | Confirmación con resumen + descarga automática de la copia actual antes de sustituir |
| A4 | Errores de guardado silenciados | app.js:38 | Pérdida silenciosa de datos | Se comprueba la escritura y se avisa en pantalla para descargar copia |
| A5 | Inyección de fórmulas en CSV | app.js:132 | Un nombre `=HYPERLINK(...)` se ejecuta al abrir el Excel | Apóstrofo delante de `= + - @ tab CR` (y variantes de ancho completo), regla de OWASP |
| A6 | Copias JSON en claro a Drive/OneDrive y Descargas | app.js:47, 147 | Fuga de datos de salud si se comparte o roba la carpeta | En modo cifrado, **todas** las copias `.json` (automática y manual) van cifradas; aviso visible en modo PIN y en el cierre de día |
| A7 | Google Fonts desde servidores de Google | index.html:10 | Envía la IP de cada visita a Google sin base legal clara | Fuentes woff2 en `/fonts` con `font-display: swap` y precarga |
| A8 | Sin cabeceras de seguridad ni CSP | — | Sin defensa en profundidad | `_headers` con CSP estricta (sitio y app distintas), HSTS, XFO, XCTO, Referrer-Policy, Permissions-Policy, COOP, CORP |
| A9 | Mensaje promocional sin consentimiento | app.js:98, 150 | Comunicación comercial no solicitada (art. 21 LSSI-CE) | Botón «Recordarle que venga» solo si el cliente aceptó avisos promocionales (con fecha); el mensaje incluye cómo darse de baja |

### Medio

| # | Hallazgo | Dónde | Arreglo |
|---|---|---|---|
| M1 | `window.open` a wa.me sin `noopener noreferrer` | app.js:29 | `window.open(url, "_blank", "noopener,noreferrer")` |
| M2 | Prefijo `+34` fijo; números extranjeros mal formados | app.js:28 | `telWa()` respeta `+` y `00`, prefijo configurable, valida E.164 (8-15 cifras) |
| M3 | Ids `"v"+Date.now()` pueden repetirse en el mismo milisegundo | app.js:33, 167, 200 | `nuevoId()` con contador y 32 bits aleatorios |
| M4 | Nombres largos sin espacios desbordaban la columna y tapaban botones | style.css:23 | `overflow-wrap: anywhere` |
| M5 | El CSV de cierre incluía las notas (con alergias) | app.js:134 | CSV sin notas ni alergias (minimización); siguen en la ficha y en la copia cifrada |
| M6 | Sin plazo de conservación de fichas | — | Lista de clientes sin venir hace más de 3 años para revisar y borrar |
| M7 | Sin forma de atender el derecho de acceso/portabilidad | — | Botón «Exportar sus datos» en la ficha (JSON legible) |
| M8 | Sin bloqueo por inactividad | — | Bloqueo automático configurable (por defecto 30 min) |
| M9 | Accesibilidad: etiquetas sin `for`, filas solo clicables con ratón, mensajes sin `aria-live`, `outline:0`, botones de 24 px, contraste de `--mut` 4,3:1 | index.html, style.css, app.js | Etiquetas asociadas, nombres como botones, `role=alert/status`, foco visible dorado, objetivos ≥ 32 px, `--mut` aclarado, modal con foco y `Escape`, `prefers-reduced-motion`, enlace «saltar» |
| M10 | Emojis como logotipo (se ven distinto en cada sistema y el lector de pantalla dice «calavera tijeras») | index.html:17, 27 | Logotipo SVG propio (calavera con tijeras, paleta original) |

### Bajo

| # | Hallazgo | Arreglo |
|---|---|---|
| B1 | Botón «Descargar notas (.txt)» no contiene notas | Renombrado a «Descargar resumen (.txt)» (mismo contenido de siempre) |
| B2 | `style="..."` en línea (incompatible con CSP estricta) | Movido a clases CSS |
| B3 | `alert()` para errores | Aviso en pantalla con `role="alert"` |
| B4 | Sin pruebas ni linter | 23 pruebas unitarias + 31 comprobaciones en navegador + ESLint |
| B5 | `apple-mobile-web-app-capable` obsoleto | `mobile-web-app-capable` + manifiesto PWA |

---

## 3. Decisiones y supuestos (sin bloquear el trabajo)

1. **Sin reservas online.** Dijiste que las citas se piden por teléfono. La web no tiene formularios ni backend. Si algún día quieres reservas online: hace falta servidor y base de datos, contratos de encargado con cada proveedor (art. 28 RGPD), cláusula informativa en el formulario, protección contra abuso y bots, y el hosting pasa a tratar datos de clientes. Es otro proyecto; no lo he implementado.
2. **Arquitectura.** Una carpeta `sitio/` que se publica entera: la web pública en la raíz (sin JavaScript) y la app en `/app/` (con `noindex`, fuera de `robots.txt`). La app publicada **no contiene datos**: los datos viven en el navegador del ordenador de la peluquería. Alternativa más aislada: la app en un subdominio (`app.tu-dominio.es`), ver guía.
3. **Dos modos de protección**: «Clave y cifrado» (recomendado) y «Solo PIN» (lo que tenías, bien hecho). Decidí no forzar el cifrado para no obligarte a usar una clave larga si no quieres; la app lo recomienda y lo puedes activar cuando quieras desde «Seguridad».
4. **PBKDF2 y no Argon2**: Web Crypto trae PBKDF2; Argon2 exigiría una librería externa (más superficie y mantenimiento). 600 000 iteraciones es la cifra actual de OWASP para PBKDF2-HMAC-SHA256.
5. **Código de recuperación** de 24 caracteres (≈118 bits) en lugar de una «pregunta secreta». Si pierdes clave **y** código, los datos cifrados son irrecuperables: es el precio del cifrado real.
6. **CSV de cierre sin notas** (M5). Si las necesitas en el Excel, es una línea en `logica.js` (`csvDia`), pero piensa que ese archivo va sin cifrar.
7. **Promoción solo con consentimiento.** El art. 21.2 LSSI-CE permite escribir a clientes con relación previa sobre servicios similares si se les dio opción de oponerse; elegí el consentimiento expreso por ser más simple de demostrar. **[REVISIÓN PROFESIONAL]**
8. **Conservación**: 3 años sin venir como umbral para revisar fichas. Es un criterio razonable, no una cifra legal. **[REVISIÓN PROFESIONAL]**
9. **Plantillas**: todo dato de la peluquería está como `[CORCHETES]`; los precios de la web son los de ejemplo de la app.

---

## 4. Antes / después

| Aspecto | Antes | Después |
|---|---|---|
| Crear y editar citas desde la ficha | Roto (TypeError) | Funciona, probado |
| Protección | Hash de 32 bits sin sal; reset libre | PBKDF2 600k + sal; límite de intentos (30 s, 1, 2… hasta 15 min); reset solo con código |
| Datos en el navegador | En claro | Cifrados con AES-GCM 256 (modo cifrado) |
| Pantalla bloqueada | Datos ya cargados detrás | Nada en pantalla ni en memoria (modo cifrado) |
| Alergias | Texto libre en notas | Campo propio, consentimiento con fecha, fuera del CSV |
| XSS | `innerHTML` + escape incompleto | Sin `innerHTML`; CSP `script-src 'self'` |
| Importación | Cualquier JSON, sin aviso | Validada, con confirmación y copia previa |
| CSV | Fórmulas ejecutables | Neutralizadas |
| Copias | En claro | Cifradas (modo cifrado) |
| Terceros | Google Fonts | Ninguno (salvo wa.me al pulsar WhatsApp) |
| Cabeceras | Ninguna | CSP, HSTS, XFO, XCTO, RP, PP, COOP, CORP |
| Sin conexión | No | PWA: solo archivos fijos en caché, nunca datos |
| Pruebas | 0 | 23 unitarias + 31 en Chrome; ESLint limpio |

### Resultados medidos (en local, `npm run servir`, Chrome sin red externa)

- `npm test`: **23/23** pruebas pasan.
- `npm run prueba:navegador`: **31/31** comprobaciones pasan, entre ellas: CSP aplicada sin violaciones en consola, XSS por nombre y por archivo importado bloqueados, `localStorage` sin texto legible, migración desde el PIN antiguo sin pérdida, paso de PIN a cifrado sin pérdida, recuperación con código, límite de intentos, solapes, edición con doble confirmación, cancelada, borrar, servicios, resumen mensual, WhatsApp con `noopener`, CSV neutralizado, móvil a 375 px sin desbordes, funcionamiento sin conexión, web pública sin cookies ni peticiones a terceros.
- `npm run lint`: 0 errores.
- axe-core (WCAG 2.0/2.1/2.2 A y AA) sobre la app desbloqueada con datos, el modal de cierre y la web, en escritorio y móvil: **0 violaciones**.
- Lighthouse 13 (simulación móvil y escritorio):

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| `/` móvil / escritorio | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 |
| `/privacidad.html` móvil / escritorio | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 |
| `/app/` móvil / escritorio | 100 / 100 | 100 / 100 | 100 / 100 | 66 / 66 (*) |

Lighthouse solo ve la pantalla de bloqueo de la app; la app desbloqueada con datos se midió con axe-core (0 violaciones).

(*) La app tiene `noindex` **a propósito**: no debe salir en Google. Es la única nota por debajo de 95 y es intencionada. En el servidor real las notas pueden variar; repítelo tras publicar.

### Lo que NO he podido probar

- **Copia automática a Drive/OneDrive** (File System Access): requiere elegir un archivo a mano en un Chrome con interfaz; Playwright no puede. El código de escritura es el de siempre, cambiando solo el contenido (cifrado). Pruébalo tú: activa la copia, haz un cambio y mira la hora en «✓ Guardado».
- **Safari / iPhone y Firefox**: solo probé Chrome. El cifrado usa Web Crypto, que existe en todos los navegadores actuales; la copia automática solo existe en Chrome y Edge (igual que antes).
- **Herramientas públicas** (securityheaders, Observatory, SSL Labs): requieren la web publicada.

---

## 5. Riesgos que quedan (con honestidad)

1. **Modo «Solo PIN» = protección de pantalla, no seguridad.** Los datos siguen en claro en el disco. Si el ordenador se pierde o lo usa otra persona con conocimientos, los puede leer. Úsalo solo si de verdad no quieres una clave.
2. **El límite de intentos se puede saltar** borrando el almacenamiento del navegador. En modo cifrado da igual: lo que protege es el coste de PBKDF2 y la longitud de la clave. Con un PIN de 4-8 cifras, en cambio, un atacante con acceso al disco lo prueba entero en poco tiempo: por eso el PIN no cifra nada.
3. **Clave y código perdidos = datos perdidos** (solo en modo cifrado). Mitigación: el código en papel fuera del ordenador y copias cifradas automáticas.
4. **Copias antiguas en claro**: las que ya hiciste con la versión anterior (en Drive/Descargas) siguen sin cifrar. Bórralas cuando tengas copias nuevas cifradas.
5. **El Excel y el .txt de cierre van sin cifrar** (Excel no abre archivos cifrados así). Contienen nombre y teléfono.
6. **Navegador o equipo comprometidos** (virus, extensiones maliciosas): ninguna app web lo resuelve. Mantén el sistema actualizado y pocas extensiones.
7. **La app se descarga del hosting**: si alguien entra en tu cuenta de hosting o de GitHub, podría publicar una versión que robe datos al abrirla. Por eso la guía exige 2FA en ambas cuentas y protección de rama. Alternativa: abrir la app desde una copia local (ver guía).
8. **WhatsApp es un tercero**: al pulsar el botón, WhatsApp (Meta) recibe el número y el texto del mensaje.
9. **Verifactu**: la app registra importes pero **no emite facturas**. No la uses como programa de facturación: si lo hicieras, tendría que cumplir el Reglamento de sistemas de facturación (RD 1007/2023). **[REVISIÓN PROFESIONAL: gestoría]**

---

## 6. Normas y fuentes verificadas (diciembre de 2026)

- Reglamento (UE) 2016/679 (RGPD): arts. 5, 6, 9, 12-22, 28, 30, 32, 33, 34. Ley Orgánica 3/2018 (LOPDGDD): art. 11 (información por capas).
- Ley 34/2002 (LSSI-CE): art. 10 (información del titular), art. 21 (comunicaciones comerciales), art. 22.2 (cookies).
- Guía de cookies de la AEPD, actualizada el 11/07/2023 (criterios exigibles desde el 11/01/2024): [nota de la AEPD](https://www.aepd.es/prensa-y-comunicacion/notas-de-prensa/aepd-actualiza-guia-cookies-para-adaptarla-a-nuevas-directrices-cepd). Sin cookies ni tecnologías similares no necesarias → no hace falta banner.
- Ley 11/2023 (transpone la Directiva (UE) 2019/882): obligaciones exigibles desde el 28/06/2025; las microempresas que prestan servicios están exentas ([Fieldfisher](https://www.fieldfisher.com/es-es/locations/espana/actualidad/accesibilidad-obligatoria-claves-de-la-transposicion-accesibility-act)). Una web informativa sin venta online tampoco es uno de los servicios cubiertos. Aun así, cumplir WCAG 2.2 AA es buena práctica y está hecho.
- Marco de Privacidad de Datos UE-EE. UU.: confirmado por el Tribunal General el 03/09/2025 (asunto Latombe) ([AEPD](https://www.aepd.es/prensa-y-comunicacion/notas-de-prensa/aepd-valora-sentencia-tribunal-general-ue-que-confirma-marco-transferencias-datos-ue-eeuu)). Puede recurrirse ante el TJUE: vigílalo.
- OWASP Password Storage Cheat Sheet: PBKDF2-HMAC-SHA256 con 600 000 iteraciones ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)).
- Verifactu: el Real Decreto-ley 15/2025 lo aplazó a 01/01/2027 (sociedades) y 01/07/2027 (resto de contribuyentes); se ha publicado un plan para retrasarlo más que, según la fuente consultada, no estaba aprobado ([Emprendedores](https://emprendedores.es/gestion/aplazamiento-verifactu-2028/)). **[REVISIÓN PROFESIONAL: confírmalo con tu gestoría]**
- Cloudflare: `_headers` funciona igual en Workers (recursos estáticos) y en Pages, con `! Cabecera` para quitar una cabecera heredada ([documentación](https://developers.cloudflare.com/workers/static-assets/headers/)).
