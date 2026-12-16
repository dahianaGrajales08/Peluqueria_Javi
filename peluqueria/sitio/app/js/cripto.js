/*
 * cripto.js — Cifrado de los datos con Web Crypto (incluido en el navegador).
 *
 * Esquema ("sobre cifrado"):
 *  - Los datos se cifran con una clave de datos aleatoria (AES-GCM 256 bits).
 *  - Esa clave de datos se guarda dos veces, cifrada ("envuelta"):
 *      1) con una clave derivada de la CLAVE que elige la persona usuaria;
 *      2) con una clave derivada del CÓDIGO DE RECUPERACIÓN (aleatorio,
 *         se apunta en papel).
 *    Así, si se olvida la clave, el código de recuperación abre los datos.
 *  - La derivación usa PBKDF2-HMAC-SHA256 con sal aleatoria de 16 bytes y
 *    600 000 iteraciones (cifra recomendada por la OWASP Password Storage
 *    Cheat Sheet). Argon2 no viene en Web Crypto y exigiría una librería.
 *
 * Si se pierden la clave Y el código de recuperación, los datos cifrados
 * NO se pueden recuperar. Es el precio de que nadie más pueda leerlos.
 */
(function (raiz, fabrica) {
  "use strict";
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.PeluCripto = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const cr = typeof crypto !== "undefined" && crypto.subtle ? crypto : require("crypto").webcrypto;
  const subtle = cr.subtle;
  const ITER = 600000;
  const FORMATO = "peluqueria-cifrado";
  const VERSION = 1;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  /* -------- utilidades base64 -------- */
  function aB64(bytes) {
    const u = new Uint8Array(bytes);
    let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deB64(t) {
    const s = atob(t);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function azar(n) {
    const u = new Uint8Array(n);
    cr.getRandomValues(u);
    return u;
  }

  /* -------- derivación de claves -------- */
  async function material(secreto) {
    return subtle.importKey("raw", enc.encode(secreto.normalize("NFC")), "PBKDF2", false, ["deriveBits", "deriveKey"]);
  }

  /** Clave AES-GCM derivada de un secreto (clave o código de recuperación). */
  async function derivarClave(secreto, sal, iter) {
    return subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter || ITER },
      await material(secreto),
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  /** Huella de un PIN para comprobarlo sin guardarlo (modo solo PIN). */
  async function huella(secreto, sal, iter) {
    const bits = await subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter || ITER },
      await material(secreto),
      256
    );
    return aB64(bits);
  }

  async function crearHuella(secreto, iter) {
    const sal = azar(16);
    return { sal: aB64(sal), iter: iter || ITER, huella: await huella(secreto, sal, iter || ITER) };
  }

  /** Compara en tiempo constante (evita pistas por tiempo de respuesta). */
  function iguales(a, b) {
    if (a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }

  async function comprobarHuella(secreto, h) {
    if (!h || !h.sal || !h.huella) return false;
    return iguales(await huella(secreto, deB64(h.sal), h.iter || ITER), h.huella);
  }

  /* -------- cifrado -------- */
  async function cifrarBytes(clave, bytes) {
    const iv = azar(12);
    const ct = await subtle.encrypt({ name: "AES-GCM", iv: iv }, clave, bytes);
    return { iv: aB64(iv), ct: aB64(ct) };
  }
  async function descifrarBytes(clave, caja) {
    return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: deB64(caja.iv) }, clave, deB64(caja.ct)));
  }

  async function nuevaClaveDatos() {
    return subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }

  async function envolver(dek, secreto, iter) {
    const sal = azar(16);
    const kek = await derivarClave(secreto, sal, iter);
    const crudo = await subtle.exportKey("raw", dek);
    const caja = await cifrarBytes(kek, crudo);
    return { sal: aB64(sal), iter: iter || ITER, iv: caja.iv, ct: caja.ct };
  }

  async function desenvolver(env, secreto) {
    const kek = await derivarClave(secreto, deB64(env.sal), env.iter || ITER);
    const crudo = await descifrarBytes(kek, env); // falla si el secreto no es correcto
    return subtle.importKey("raw", crudo, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
  }

  /* -------- código de recuperación -------- */
  // Alfabeto sin caracteres que se confunden (0/O, 1/I/L).
  const ALFA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  /** 24 caracteres en 6 grupos (≈ 118 bits de azar). */
  function generarCodigo() {
    const out = [];
    const b = azar(48);
    let i = 0;
    while (out.length < 24) {
      const x = b[i++];
      if (i >= b.length) {
        b.set(azar(48));
        i = 0;
      }
      if (x < 248) out.push(ALFA[x % 31]); // 248 = 31*8, evita sesgo
    }
    return out.join("").replace(/(.{4})(?!$)/g, "$1-");
  }
  /** Normaliza lo que escribe la persona (minúsculas, espacios, guiones). */
  function normalizarCodigo(t) {
    const s = String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "")
      .replace(/O/g, "0").replace(/[IL]/g, "1");
    return s.replace(/(.{4})(?!$)/g, "$1-");
  }

  /* -------- sobre completo -------- */
  async function crearSobre(datos, clave, codigo, iter) {
    const dek = await nuevaClaveDatos();
    const sobre = {
      formato: FORMATO,
      version: VERSION,
      kdf: "PBKDF2-SHA256",
      claves: {
        clave: await envolver(dek, clave, iter),
        recuperacion: await envolver(dek, normalizarCodigo(codigo), iter),
      },
      datos: null,
    };
    await sellar(sobre, dek, datos);
    return { sobre: sobre, dek: dek };
  }

  /** Cifra los datos dentro del sobre (cada vez con un IV nuevo). */
  async function sellar(sobre, dek, datos) {
    sobre.datos = await cifrarBytes(dek, enc.encode(JSON.stringify(datos)));
    sobre.guardado = new Date().toISOString();
    return sobre;
  }

  function esSobre(x) {
    return !!(
      x && typeof x === "object" && x.formato === FORMATO && x.version === VERSION &&
      x.claves && x.claves.clave && x.claves.recuperacion && x.datos &&
      typeof x.datos.iv === "string" && typeof x.datos.ct === "string"
    );
  }

  /**
   * Abre un sobre con la clave o con el código de recuperación.
   * Devuelve { datos, dek, via } o lanza un error si no coincide.
   */
  async function abrirSobre(sobre, secreto) {
    if (!esSobre(sobre)) throw new Error("formato");
    let dek;
    let via = "clave";
    try {
      dek = await desenvolver(sobre.claves.clave, secreto);
    } catch (e) {
      try {
        dek = await desenvolver(sobre.claves.recuperacion, normalizarCodigo(secreto));
        via = "recuperacion";
      } catch (e2) {
        throw new Error("secreto", { cause: e2 });
      }
    }
    const bytes = await descifrarBytes(dek, sobre.datos);
    return { datos: JSON.parse(dec.decode(bytes)), dek: dek, via: via };
  }

  /** Cambia la clave (y opcionalmente el código) sin tocar los datos. */
  async function recambiar(sobre, dek, nuevaClave, nuevoCodigo, iter) {
    const s = JSON.parse(JSON.stringify(sobre));
    if (nuevaClave) s.claves.clave = await envolver(dek, nuevaClave, iter);
    if (nuevoCodigo) s.claves.recuperacion = await envolver(dek, normalizarCodigo(nuevoCodigo), iter);
    return s;
  }

  return {
    ITER: ITER,
    FORMATO: FORMATO,
    crearHuella: crearHuella,
    comprobarHuella: comprobarHuella,
    generarCodigo: generarCodigo,
    normalizarCodigo: normalizarCodigo,
    crearSobre: crearSobre,
    sellar: sellar,
    esSobre: esSobre,
    abrirSobre: abrirSobre,
    recambiar: recambiar,
  };
});
