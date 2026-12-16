# Registro de actividades de tratamiento (art. 30 RGPD) — PLANTILLA

> Plantilla. Sustituye los `[CORCHETES]` y guárdalo actualizado (en papel o PDF). No sustituye el asesoramiento jurídico. **[REVISIÓN PROFESIONAL]**

**¿Tengo que tenerlo si soy una sola persona?** El art. 30.5 RGPD exime a quien tiene menos de 250 trabajadores **salvo** que el tratamiento no sea ocasional, pueda suponer un riesgo o incluya categorías especiales de datos. Aquí el tratamiento de clientes es **habitual** y puede incluir **alergias** (dato de salud), así que la excepción **no** se aplica. Tenlo hecho: son dos páginas.

**Responsable:** [TITULAR], NIF [NIF], [DIRECCIÓN], [EMAIL], [TELÉFONO].
**Delegado de protección de datos:** no designado (no es obligatorio: ni tratamiento a gran escala de datos de salud ni actividad del art. 34 LOPDGDD). **[REVISIÓN PROFESIONAL]**

---

## Actividad 1. Gestión de clientes y citas

| Campo | Contenido |
|---|---|
| Finalidad | Dar y gestionar citas, prestar el servicio, recordar citas, historial de servicios |
| Base jurídica | Ejecución de la relación contractual (art. 6.1.b RGPD) |
| Interesados | Clientes |
| Datos | Nombre, teléfono, fechas y horas de cita, servicios, precios, estado de la cita, notas del servicio (fórmulas de color, preferencias) |
| Destinatarios | Ninguno. Encargados: [Google/Microsoft] (copias cifradas), [Cloudflare] (alojamiento de la web, sin datos de clientes) |
| Transferencias internacionales | Posibles a EE. UU. por los proveedores, amparadas en el Marco de Privacidad de Datos UE-EE. UU. si están adheridos. **[Comprobar en cada contrato]** |
| Plazo de conservación | Ficha: mientras siga siendo cliente; se revisa y borra tras [3] años sin venir. Detalle de citas: se borra al cerrar el día (queda un resumen sin datos personales) |
| Medidas de seguridad | Ver «Medidas» abajo |

## Actividad 2. Datos de salud (alergias)

| Campo | Contenido |
|---|---|
| Finalidad | Evitar reacciones adversas en servicios (tintes, productos químicos) |
| Base jurídica | Consentimiento explícito (arts. 6.1.a y 9.2.a RGPD), registrado con fecha en la ficha |
| Datos | Alergias o avisos de salud que el cliente decida comunicar |
| Destinatarios | Ninguno. Nunca se incluyen en los Excel/CSV de cierre |
| Plazo | Hasta que retire el consentimiento o se borre la ficha |
| Medidas | Cifrado AES-GCM en el navegador y en las copias (modo cifrado) |

## Actividad 3. Comunicaciones promocionales por WhatsApp

| Campo | Contenido |
|---|---|
| Finalidad | Recordar a clientes que hace tiempo que no vienen |
| Base jurídica | Consentimiento (art. 6.1.a RGPD; art. 21 LSSI-CE) |
| Datos | Nombre, teléfono, fecha de la última visita |
| Destinatarios | WhatsApp Ireland Ltd. (Meta) como prestador de mensajería. **[REVISIÓN PROFESIONAL: papel de WhatsApp]** |
| Plazo | Hasta que pida la baja |

## Actividad 4. Contabilidad y obligaciones fiscales

| Campo | Contenido |
|---|---|
| Finalidad | Llevar los libros y justificantes de ingresos |
| Base jurídica | Obligación legal (art. 6.1.c RGPD) |
| Datos | Importes por día y mes. En facturas, los datos que exija la norma de facturación |
| Destinatarios | Agencia Tributaria; gestoría [NOMBRE] como encargada (necesita contrato de encargo) |
| Plazo | El que marque la normativa fiscal y mercantil. **[Gestoría: art. 66 LGT, art. 30 Código de Comercio]** |

---

## Medidas de seguridad (art. 32 RGPD)

- Ordenador con sesión de usuario con contraseña y sistema actualizado.
- Aplicación protegida con clave (PBKDF2 600 000 iteraciones) y datos cifrados con AES-GCM 256; bloqueo automático por inactividad; límite de intentos.
- Copias de seguridad cifradas, automáticas y manuales; código de recuperación en papel fuera del ordenador.
- Excel de cierre sin notas ni alergias; se guardan en carpeta privada y se borran cuando ya no hacen falta.
- Web pública sin cookies, sin analítica, sin recursos de terceros; cabeceras de seguridad (CSP, HSTS…).
- Verificación en dos pasos en GitHub, Cloudflare y la cuenta de Drive/OneDrive.

## Contratos de encargo (art. 28 RGPD) — pendientes de revisar

| Proveedor | Para qué | Qué revisar |
|---|---|---|
| [Google / Microsoft] | Copias cifradas | Una cuenta **personal gratuita** no incluye contrato de encargo para uso empresarial; las cuentas de empresa (Workspace / Microsoft 365) sí. **[REVISIÓN PROFESIONAL]** |
| [Cloudflare] | Alojamiento de la web | Su DPA (no trata datos de clientes, solo IP de visitas) |
| [Gestoría] | Contabilidad | Contrato de encargo firmado |

Fecha de la última revisión: [FECHA]
