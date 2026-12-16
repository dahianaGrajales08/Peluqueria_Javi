# Manual de uso de la aplicación

Todo funciona igual que antes (agenda, fichas, WhatsApp, cierre de día, resumen mensual, copia automática). Cambia cómo se protege y algunos detalles de privacidad. Aquí va lo que tienes que saber.

---

## 1. Primer día con la versión nueva (pasar tus datos)

**Si la abres desde la misma dirección que antes**, te pedirá tu PIN de siempre y luego que elijas cómo proteger los datos. No se borra nada.

**Si la abres desde otra dirección** (por ejemplo, ya publicada en tu dominio), el navegador la trata como otra web y empieza vacía. Haz esto:

1. Abre la versión **vieja** → «Copias, servicios y resumen mensual» → **Descargar archivo**. Guarda ese `.json`.
2. Abre la versión **nueva** → elige protección (abajo) → apunta el código.
3. «Copias, seguridad…» → **Cargar copia** → elige el `.json` del paso 1 → acepta.
4. Comprueba que están tus clientes. Después **borra ese `.json` viejo**: va sin cifrar.

## 2. Elegir protección

- **Clave y datos cifrados (recomendado).** Eliges una frase de 10 caracteres o más (por ejemplo, «tijeras rojas en la calle mayor»). Los datos se guardan cifrados: aunque alguien copie el ordenador, no puede leerlos sin la clave. Las copias `.json` también van cifradas.
- **Solo PIN.** Un número de 4 a 8 cifras. Es como la cortina de un escaparate: evita miradas, pero los datos quedan **sin cifrar** en el ordenador. Puedes pasar al modo cifrado cuando quieras desde «Seguridad».

## 3. El código de recuperación (muy importante)

Al crear la clave o el PIN verás un código como `K7PM-3XQR-…`. **Apúntalo en papel** y guárdalo fuera del ordenador (con los papeles del negocio, no en un pósit en la pantalla).

- Si olvidas la clave: en la pantalla de entrada pulsa «¿Lo has olvidado?» y escribe el código. Te dejará poner una clave nueva y te dará un código nuevo.
- Si pierdes **la clave y el código** (modo cifrado): los datos de este navegador **no se pueden recuperar**. Nadie puede abrirlos. Solo te quedará cargar una copia y, si también está cifrada, necesitas la clave o el código con que se hizo.
- Puedes generar un código nuevo cuando quieras: «Seguridad → Nuevo código de recuperación». El anterior deja de valer.

Si te equivocas varias veces, la app te hará esperar (30 s, 1 min, 2 min… hasta 15 min). Es normal.

## 4. Uso diario

- **Bloquear**: botón «Bloquear» al apartarte del ordenador. También se bloquea sola tras el tiempo que elijas (por defecto, 30 minutos sin tocarla).
- **Citas, fichas, sentar/terminar, no vino, cancelar, WhatsApp, vista de la semana, «hace cuánto no viene», cierre de día y resumen mensual**: igual que antes.
- **Teléfonos extranjeros**: escríbelos con su prefijo, por ejemplo `+44 7700 900123`. Los de 9 cifras se tratan como españoles (el prefijo por defecto se cambia en «Seguridad»).

## 5. Datos de clientes: lo que cambia

- **Notas**: para la fórmula de color y preferencias. **No** escribas alergias aquí; si lo haces, aparece un aviso.
- **Alergias**: tienen su propio apartado. Para escribir, primero marca que el cliente te ha dado su consentimiento (se guarda la fecha). Si lo retira, desmarca la casilla y se borra.
- **Avisos promocionales** («hace tiempo que no te vemos»): solo puedes enviarlos a quien lo haya aceptado (casilla en la ficha). El recordatorio de una cita ya pedida sí se puede enviar siempre.
- **Pedir el consentimiento**: usa los textos de `docs/legal/CLAUSULA_INFORMATIVA_Y_CONSENTIMIENTOS.md`.
- **Si un cliente pide sus datos**: abre su ficha → «Exportar sus datos» → dale ese archivo.
- **Si pide que lo borres**: «Eliminar cliente» (dos pulsaciones). Ojo: sigue en las copias antiguas hasta que se sobrescriban.
- **Revisión anual**: en «Protección de datos» verás quién lleva más de 3 años sin venir. Si ya no son clientes, bórralos.

## 6. Copias de seguridad

- **Copia automática** (Chrome o Edge): «Activar copia automática» → elige un archivo dentro de tu carpeta de Drive u OneDrive. Cada cambio se guarda ahí, cifrado si usas clave. Si el navegador pide permiso al abrir, pulsa de nuevo el botón.
- **Copia a mano**: «Descargar copia». Hazla al menos una vez por semana y guárdala en otro sitio (un pendrive en casa, por ejemplo).
- **Cierre de día**: el Excel y el `.txt` **no van cifrados** (Excel no los abriría). Contienen nombres y teléfonos. Guárdalos en una carpeta privada y borra los que ya no necesites.

## 7. Si pierdes el ordenador o te lo roban

1. **Que no cunda el pánico si usabas clave y cifrado**: los datos no se pueden leer sin la clave.
2. Cambia la contraseña de tu cuenta de Google/Microsoft (Drive/OneDrive) y de GitHub/Cloudflare si las tenías abiertas en ese equipo.
3. En el ordenador nuevo: abre la app, crea tu protección y **Cargar copia** con tu última copia cifrada (necesitarás la clave o el código).
4. Si usabas **solo PIN**, o el ordenador tenía copias sin cifrar en Descargas: es una posible brecha de datos. Sigue `docs/legal/PROCEDIMIENTO_BRECHAS.md` (puede que haya que avisar a la AEPD en 72 horas).

## 8. Qué NO hacer

- No uses la app para hacer facturas: no es un programa de facturación (normativa Verifactu). Para facturas, habla con tu gestoría.
- No compartas la carpeta de copias con nadie.
- No guardes la clave en un archivo del mismo ordenador.
- No instales extensiones del navegador que no necesites: pueden leer lo que ves.
