/*
 * almacen.js — Dónde se guardan las cosas en ESTE navegador.
 *
 *  localStorage:
 *   - peluqueria_v1            datos SIN cifrar (modo "solo PIN" y versión antigua)
 *   - peluqueria_cifrado_v1    datos cifrados (modo "clave y cifrado")
 *   - peluqueria_seguridad_v2  configuración de seguridad (modo, huellas, intentos)
 *   - peluqueria_pin           PIN de la versión antigua (se borra al migrar)
 *  IndexedDB "peluqueria":      el "permiso" del archivo de copia automática.
 *
 * Nada de esto sale del ordenador: no hay servidor.
 */
(function (raiz) {
  "use strict";

  const K = {
    DATOS: "peluqueria_v1",
    SOBRE: "peluqueria_cifrado_v1",
    SEG: "peluqueria_seguridad_v2",
    PIN_ANTIGUO: "peluqueria_pin",
    INTENTOS: "peluqueria_intentos",
    RESPALDO: "peluqueria_v1_respaldo",
  };

  function leerJSON(k) {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : null;
    } catch (e) {
      return null;
    }
  }

  /** Guarda y comprueba que se ha guardado (lanza error si no hay espacio). */
  function escribirJSON(k, valor) {
    const t = JSON.stringify(valor);
    localStorage.setItem(k, t);
    if (localStorage.getItem(k) !== t) throw new Error("No se pudo guardar en el navegador.");
  }

  /* -------- IndexedDB (archivo de copia automática) -------- */
  function idb() {
    return new Promise(function (res, rej) {
      const r = indexedDB.open("peluqueria", 1);
      r.onupgradeneeded = function () {
        r.result.createObjectStore("k");
      };
      r.onsuccess = function () {
        res(r.result);
      };
      r.onerror = function () {
        rej(r.error);
      };
    });
  }
  function idbOp(modo, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        const t = db.transaction("k", modo);
        const rq = fn(t.objectStore("k"));
        t.oncomplete = function () {
          res(rq.result);
        };
        t.onerror = function () {
          rej(t.error);
        };
      });
    });
  }

  raiz.PeluAlmacen = {
    K: K,
    leerSeg: function () {
      return leerJSON(K.SEG);
    },
    guardarSeg: function (s) {
      escribirJSON(K.SEG, s);
    },
    leerPlano: function () {
      return leerJSON(K.DATOS);
    },
    guardarPlano: function (d) {
      escribirJSON(K.DATOS, d);
    },
    borrarPlano: function () {
      localStorage.removeItem(K.DATOS);
    },
    leerSobre: function () {
      return leerJSON(K.SOBRE);
    },
    guardarSobre: function (s) {
      escribirJSON(K.SOBRE, s);
    },
    pinAntiguo: function () {
      return localStorage.getItem(K.PIN_ANTIGUO);
    },
    borrarPinAntiguo: function () {
      localStorage.removeItem(K.PIN_ANTIGUO);
    },
    /** Borra TODO lo de la peluquería de este navegador. */
    borrarTodo: function () {
      Object.keys(K).forEach(function (k) {
        if (k !== "INTENTOS") localStorage.removeItem(K[k]);
      });
      return idbOp("readwrite", function (s) {
        return s.delete("h");
      }).catch(function () {});
    },
    leerIntentos: function () {
      const x = leerJSON(K.INTENTOS);
      return x && typeof x.n === "number" && typeof x.hasta === "number" ? x : { n: 0, hasta: 0 };
    },
    guardarIntentos: function (x) {
      escribirJSON(K.INTENTOS, x);
    },
    /** Guarda aparte un texto de datos que no pasó la validación (no se pierde). */
    guardarRespaldo: function (texto) {
      try {
        localStorage.setItem(K.RESPALDO, texto);
      } catch (e) {
        /* sin espacio: se avisa en pantalla */
      }
    },
    guardarManejador: function (h) {
      return idbOp("readwrite", function (s) {
        return s.put(h, "h");
      });
    },
    leerManejador: function () {
      return idbOp("readonly", function (s) {
        return s.get("h");
      });
    },
  };
})(typeof self !== "undefined" ? self : this);
