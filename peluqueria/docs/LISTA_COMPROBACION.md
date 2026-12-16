# Lista de comprobación antes de publicar

Marca cada casilla. Si alguna no se puede marcar, no publiques todavía.

## Datos y copias
- [ ] He descargado una copia con la versión **vieja** de la app y la he cargado en la nueva.
- [ ] He elegido **clave y cifrado** (o sé por qué uso solo PIN y acepto el riesgo).
- [ ] El código de recuperación está **en papel**, fuera del ordenador.
- [ ] He probado a entrar con el código de recuperación una vez (y he puesto clave nueva).
- [ ] La copia automática está activada y veo «✓ Guardado … (cifrado)».
- [ ] He borrado las copias `.json` antiguas sin cifrar (Drive, OneDrive, Descargas, correo).

## Repositorio y cuentas
- [ ] 2FA activada en GitHub, Cloudflare y la cuenta de Drive/OneDrive.
- [ ] El repositorio es privado y **no** contiene ningún `.json`, `.csv` ni `.txt` de datos.
- [ ] La rama `main` está protegida (sin borrado ni «force push»).
- [ ] `npm test`, `npm run lint` y `npm run prueba:navegador` pasan.

## Contenido
- [ ] No queda ningún `[CORCHETE]` ni `tu-dominio.es` en `sitio/`.
- [ ] Servicios, precios y horario de la web son los reales.
- [ ] Aviso legal con titular, NIF, dirección y correo reales.
- [ ] Política de privacidad revisada por un profesional.
- [ ] Cartel informativo impreso en el local.
- [ ] Registro de actividades de tratamiento rellenado y guardado.

## Publicación
- [ ] HTTPS funciona en el dominio con y sin `www`; `http://` redirige a `https://`.
- [ ] securityheaders.com: A+ (o lo más cercano; guarda la captura).
- [ ] Mozilla Observatory: A o superior.
- [ ] SSL Labs: A o A+.
- [ ] La web no muestra ningún aviso de cookies (no hace falta) y en F12 → Aplicación → Cookies no hay ninguna.
- [ ] `/app/` abre, pide la clave y en F12 → Consola no hay errores.
- [ ] `/robots.txt` prohíbe `/app/`.

## Con tu gestoría / abogado
- [ ] Plazos de conservación fiscales y mercantiles confirmados.
- [ ] Confirmado que la app **no** se usa para facturar (Verifactu) y con qué emites facturas o tiques.
- [ ] Contratos de encargo: Drive/OneDrive (¿cuenta de empresa?), Cloudflare, gestoría.
- [ ] Papel de WhatsApp y transferencias internacionales revisados.
