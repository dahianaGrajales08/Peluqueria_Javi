/*
 * logica.js — Funciones puras de la aplicación (sin DOM ni almacenamiento).
 *
 * Se usan en el navegador (window.PeluLogica) y en las pruebas de Node
 * (require). No tocan la pantalla ni el localStorage: reciben datos y
 * devuelven resultados, así se pueden probar de forma aislada.
 */
(function (raiz, fabrica) {
  "use strict";
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else raiz.PeluLogica = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Constantes                                                          */
  /* ------------------------------------------------------------------ */

  const SERVICIOS_INICIALES = [
    { n: "Corte", p: 15, m: 30 },
    { n: "Barba", p: 10, m: 15 },
    { n: "Corte + barba", p: 22, m: 45 },
    { n: "Tinte", p: 35, m: 60 },
    { n: "Mechas", p: 50, m: 90 },
    { n: "Afeitado", p: 12, m: 20 },
  ];

  const ESTADOS = {
    pend: "Pendiente",
    silla: "En el sillón",
    fin: "Hecha",
    canc: "Cancelada",
    nov: "No vino",
  };

  const AJUSTES_INICIALES = { prefijo: "34", autoBloqueoMin: 30 };

  // Límites de tamaño para validar lo que se importa o se lee del navegador.
  const LIMITES = {
    clientes: 20000,
    visitasPorCliente: 5000,
    servicios: 300,
    nombre: 120,
    tel: 32,
    notas: 4000,
    alergias: 1000,
    servicio: 120,
    precioMax: 100000,
    id: 64,
  };

  const RE_FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
  const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

  /* ------------------------------------------------------------------ */
  /* Fechas y horas                                                      */
  /* ------------------------------------------------------------------ */

  /** Fecha local en formato AAAA-MM-DD. */
  function ds(d) {
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }

  function hoyStr(ahora) {
    return ds(ahora || new Date());
  }

  /** ¿Es una fecha AAAA-MM-DD que existe de verdad (no 2026-02-31)? */
  function esFecha(f) {
    if (typeof f !== "string" || !RE_FECHA.test(f)) return false;
    const d = new Date(f + "T12:00:00");
    return !isNaN(d) && ds(d) === f;
  }

  function esHora(h) {
    return typeof h === "string" && RE_HORA.test(h);
  }

  /** AAAA-MM-DD → DD/MM/AAAA */
  function fmt(f) {
    const p = String(f).split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function toMin(h) {
    const p = h.split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  }

  function fromMin(m) {
    m = ((m % 1440) + 1440) % 1440;
    return (
      String(Math.floor(m / 60)).padStart(2, "0") +
      ":" +
      String(m % 60).padStart(2, "0")
    );
  }

  function sumaMin(h, m) {
    return fromMin(toMin(h) + m);
  }

  function mas1h(h) {
    return h ? sumaMin(h, 60) : "";
  }

  function rango(v) {
    return (v.ini || "--:--") + (v.fin ? "–" + v.fin : "");
  }

  /** Último día en el que se permite dar cita (dos meses desde hoy). */
  function maxF(ahora) {
    const d = ahora ? new Date(ahora.getTime()) : new Date();
    d.setMonth(d.getMonth() + 2);
    return ds(d);
  }

  function diasDesde(f, hoy) {
    return Math.round(
      (new Date((hoy || hoyStr()) + "T12:00:00") - new Date(f + "T12:00:00")) /
        864e5
    );
  }

  function maxStr(a, b) {
    return !a || b > a ? b : a;
  }

  function sumarDias(f, n) {
    const d = new Date(f + "T12:00:00");
    d.setDate(d.getDate() + n);
    return ds(d);
  }

  /** Lunes de la semana de la fecha dada. */
  function lunesDe(f) {
    const d = new Date(f + "T12:00:00");
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return ds(d);
  }

  /* ------------------------------------------------------------------ */
  /* Citas                                                               */
  /* ------------------------------------------------------------------ */

  function est(v) {
    return v.est || "fin";
  }

  function activa(v) {
    const e = est(v);
    return e !== "canc" && e !== "nov";
  }

  /** Fecha de la última visita hecha (o la guardada en c.ult). */
  function lastFin(c) {
    let f = c.ult || null;
    c.visitas.forEach(function (v) {
      if (est(v) === "fin") f = maxStr(f, v.fecha);
    });
    return f;
  }

  /** Citas de un día, ordenadas por hora. */
  function citasDe(D, f) {
    const l = [];
    D.clientes.forEach(function (c) {
      c.visitas.forEach(function (v) {
        if (v.fecha === f) l.push({ c: c, v: v });
      });
    });
    l.sort(function (a, b) {
      const x = a.v.ini || "99";
      const y = b.v.ini || "99";
      return x < y ? -1 : x > y ? 1 : 0;
    });
    return l;
  }

  /**
   * Busca una cita activa que se solape con [ini, fin) en ese día.
   * Si no hay hora de fin se supone una hora de duración.
   * Devuelve {c, v} de la primera que choca, o null.
   */
  function choque(D, fe, ini, fin, saltarId) {
    const a = toMin(ini);
    const b = fin ? toMin(fin) : a + 60;
    let r = null;
    D.clientes.forEach(function (c) {
      c.visitas.forEach(function (v) {
        if (r || v.id === saltarId || v.fecha !== fe || !v.ini || !activa(v))
          return;
        const a2 = toMin(v.ini);
        const b2 = v.fin ? toMin(v.fin) : a2 + 60;
        if (a < b2 && a2 < b) r = { c: c, v: v };
      });
    });
    return r;
  }

  /** Comprueba el formulario de cita. Devuelve un texto de error o null. */
  function validarCita(d, hoy, max) {
    if (!d.fe) return "Falta el día.";
    if (!esFecha(d.fe)) return "El día no es válido.";
    if (d.fe < hoy) return "No se pueden guardar citas en días pasados.";
    if (d.fe > max)
      return "Solo se guardan citas hasta el " + fmt(max) + " (dos meses).";
    if (!d.i) return "Falta la hora de inicio.";
    if (!esHora(d.i)) return "La hora de inicio no es válida.";
    if (!d.fi) return "Falta la hora de fin.";
    if (!esHora(d.fi)) return "La hora de fin no es válida.";
    if (d.fi <= d.i) return "La hora de fin debe ser posterior al inicio.";
    if (String(d.s || "").length > LIMITES.servicio)
      return "El nombre del servicio es demasiado largo.";
    if (d.p !== "" && d.p != null) {
      const n = Number(d.p);
      if (!isFinite(n) || n < 0 || n > LIMITES.precioMax)
        return "El precio no es válido.";
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Resúmenes                                                           */
  /* ------------------------------------------------------------------ */

  function summ(list) {
    const s = { n: 0, fin: 0, tot: 0, canc: 0, nov: 0 };
    list.forEach(function (x) {
      const e = est(x.v);
      s.n++;
      if (e === "fin") {
        s.fin++;
        s.tot += Number(x.v.precio) || 0;
      }
      if (e === "canc") s.canc++;
      if (e === "nov") s.nov++;
    });
    s.tot = Math.round(s.tot * 100) / 100;
    return s;
  }

  function resumenMes(D, ym) {
    const dias = {};
    const porDia = {};
    Object.keys(D.hist).forEach(function (f) {
      if (f.slice(0, 7) === ym) dias[f] = D.hist[f];
    });
    D.clientes.forEach(function (c) {
      c.visitas.forEach(function (v) {
        if (v.fecha.slice(0, 7) === ym && !D.hist[v.fecha])
          (porDia[v.fecha] = porDia[v.fecha] || []).push({ c: c, v: v });
      });
    });
    Object.keys(porDia).forEach(function (f) {
      dias[f] = summ(porDia[f]);
    });
    const tot = { n: 0, fin: 0, tot: 0, canc: 0, nov: 0 };
    const filas = [];
    Object.keys(dias)
      .sort()
      .forEach(function (f) {
        const s = dias[f];
        tot.n += s.n;
        tot.fin += s.fin;
        tot.tot += s.tot || 0;
        tot.canc += s.canc || 0;
        tot.nov += s.nov || 0;
        filas.push([fmt(f), s.n, s.fin, (s.tot || 0).toFixed(2), s.canc || 0, s.nov || 0]);
      });
    tot.tot = Math.round(tot.tot * 100) / 100;
    return { filas: filas, tot: tot };
  }

  /* ------------------------------------------------------------------ */
  /* CSV (Excel) — con protección contra inyección de fórmulas           */
  /* ------------------------------------------------------------------ */

  /**
   * Prepara una celda de texto para CSV.
   * Si empieza por = + - @ tabulador o retorno de carro, Excel/LibreOffice
   * podrían interpretarla como fórmula. Se antepone un apóstrofo (')
   * para que se muestre como texto, siguiendo la recomendación de OWASP.
   * Los números (typeof number) se escriben tal cual.
   */
  function celdaCsv(valor) {
    let s;
    if (typeof valor === "number" && isFinite(valor)) s = String(valor);
    else {
      s = valor == null ? "" : String(valor);
      if (/^[=+\-@\t\r＝＋－＠]/.test(s)) s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function filaCsv(arr) {
    return arr.map(celdaCsv).join(";");
  }

  function numeroCsv(p) {
    if (p === "" || p == null) return "";
    const n = Number(p);
    return isFinite(n) ? n.toFixed(2) : "";
  }

  /**
   * CSV del cierre de un día. Minimización (art. 5.1.c RGPD): no incluye
   * notas ni alergias, que no hacen falta para el resumen del día y viajan
   * sin cifrar en este archivo. Siguen en la ficha y en la copia cifrada.
   */
  function csvDia(D, f) {
    const l = citasDe(D, f);
    let t = 0;
    const r = [
      filaCsv(["Día", "Inicio", "Fin", "Cliente", "Teléfono", "Servicio", "Precio", "Estado"]),
    ];
    l.forEach(function (x) {
      if (est(x.v) === "fin") t += Number(x.v.precio) || 0;
      r.push(
        filaCsv([
          fmt(f),
          x.v.ini,
          x.v.fin,
          x.c.nombre,
          x.c.tel,
          x.v.servicio,
          numeroCsv(x.v.precio),
          ESTADOS[est(x.v)],
        ])
      );
    });
    r.push(filaCsv(["", "", "", "", "", "TOTAL COBRADO", t.toFixed(2), ""]));
    return "﻿" + r.join("\r\n");
  }

  function txtDia(D, f) {
    const l = citasDe(D, f);
    let t = 0;
    const r = ["PELUQUERÍA · " + fmt(f), ""];
    l.forEach(function (x) {
      if (est(x.v) === "fin") t += Number(x.v.precio) || 0;
      r.push(
        rango(x.v) +
          " · " +
          x.c.nombre +
          " · " +
          (x.c.tel || "sin teléfono") +
          " · " +
          (x.v.servicio || "—") +
          " · " +
          numeroCsv(x.v.precio) +
          " · " +
          ESTADOS[est(x.v)]
      );
    });
    r.push("", "Citas: " + l.length + " · Cobrado: " + t.toFixed(2));
    return r.join("\r\n");
  }

  function csvMes(r) {
    const out = [filaCsv(["Día", "Citas", "Hechas", "Cobrado", "Canceladas", "No vino"])];
    r.filas.forEach(function (x) {
      out.push(filaCsv(x));
    });
    out.push(filaCsv(["TOTAL", r.tot.n, r.tot.fin, r.tot.tot.toFixed(2), r.tot.canc, r.tot.nov]));
    return "﻿" + out.join("\r\n");
  }

  /* ------------------------------------------------------------------ */
  /* Teléfonos y WhatsApp                                                */
  /* ------------------------------------------------------------------ */

  /**
   * Convierte un teléfono escrito a mano en el formato que pide wa.me
   * (solo cifras, con prefijo de país, sin + ni 00).
   *  - "+44 7700 900123" o "0044…"  → se respeta el prefijo escrito.
   *  - 9 cifras (número español)    → se añade el prefijo por defecto.
   *  - 10 a 15 cifras sin +         → se supone que ya lleva prefijo.
   * Devuelve { ok: true, num } o { ok: false, error }.
   */
  function telWa(tel, prefijo) {
    const pre = String(prefijo || "34").replace(/\D/g, "") || "34";
    const s = String(tel || "").trim();
    if (!s) return { ok: false, error: "Falta el teléfono." };
    let num;
    if (s.charAt(0) === "+") num = s.slice(1).replace(/\D/g, "");
    else {
      const d = s.replace(/\D/g, "");
      if (d.indexOf("00") === 0) num = d.slice(2);
      else if (d.length === 9) num = pre + d;
      else num = d;
    }
    // E.164: como máximo 15 cifras; por debajo de 8 no es un móvil real.
    if (num.length < 8 || num.length > 15 || num.charAt(0) === "0")
      return {
        ok: false,
        error:
          "El teléfono no parece válido. Si es extranjero, escríbelo con su prefijo, por ejemplo +44 7700 900123.",
      };
    return { ok: true, num: num };
  }

  function urlWa(num, texto) {
    return "https://wa.me/" + num + "?text=" + encodeURIComponent(texto);
  }

  function textoRecordatorio(c, v) {
    return (
      "Hola " + c.nombre + ", te recuerdo tu cita el " + fmt(v.fecha) +
      " a las " + v.ini + " en la peluquería. ¡Hasta pronto!"
    );
  }

  function textoPromo(c) {
    return (
      "Hola " + c.nombre +
      ", hace tiempo que no te vemos por la peluquería. ¿Te reservo una cita? " +
      "(Si prefieres no recibir estos avisos, respóndeme BAJA.)"
    );
  }

  /* ------------------------------------------------------------------ */
  /* Servicios                                                           */
  /* ------------------------------------------------------------------ */

  /** Lee el texto "nombre;precio;minutos" (uno por línea). */
  function parseServicios(texto) {
    const out = [];
    String(texto || "")
      .split("\n")
      .forEach(function (l) {
        const p = l.split(";").map(function (x) {
          return x.trim();
        });
        const precio = parseFloat(String(p[1] || "").replace(",", "."));
        const min = parseInt(p[2], 10);
        if (
          p[0] &&
          p[0].length <= LIMITES.servicio &&
          isFinite(precio) && precio >= 0 && precio <= LIMITES.precioMax &&
          isFinite(min) && min > 0 && min <= 720
        )
          out.push({ n: p[0], p: precio, m: min });
      });
    return out.slice(0, LIMITES.servicios);
  }

  function textoServicios(servicios) {
    return servicios
      .map(function (s) {
        return s.n + ";" + s.p + ";" + s.m;
      })
      .join("\n");
  }

  /* ------------------------------------------------------------------ */
  /* Protección de datos                                                 */
  /* ------------------------------------------------------------------ */

  /** ¿El texto parece contener datos de salud? (aviso, no bloqueo) */
  function pareceSalud(texto) {
    return /alerg|intoleran|dermat|eczema|psoria|embaraz|medic|enfermedad|diabet|quimio|c[aá]ncer|al[oó]pecia/i.test(
      String(texto || "")
    );
  }

  /** Clientes cuya última visita (o alta) es anterior a `dias` días. */
  function inactivos(D, hoy, dias) {
    return D.clientes
      .filter(function (c) {
        const ref = lastFin(c) || c.creado || null;
        const pend = c.visitas.some(function (v) {
          return v.fecha >= hoy && activa(v);
        });
        return !pend && ref && diasDesde(ref, hoy) > dias;
      })
      .sort(function (a, b) {
        return (lastFin(a) || a.creado || "") < (lastFin(b) || b.creado || "") ? -1 : 1;
      });
  }

  /** Datos de un cliente para entregárselos (derecho de acceso/portabilidad). */
  function exportarCliente(c) {
    return {
      formato: "peluqueria-datos-cliente",
      generado: new Date().toISOString(),
      nombre: c.nombre,
      telefono: c.tel,
      notas: c.notas,
      alergias: c.alergias,
      consentimientoSalud: c.consSalud || null,
      consentimientoPromociones: c.consPromo || null,
      alta: c.creado || null,
      ultimaVisita: lastFin(c),
      citas: c.visitas.map(function (v) {
        return {
          fecha: v.fecha,
          inicio: v.ini,
          fin: v.fin,
          servicio: v.servicio,
          precio: v.precio,
          estado: ESTADOS[est(v)],
        };
      }),
    };
  }

  /** Borra visitas de días pasados que ya se cerraron (como antes). */
  function purgar(D, hoy) {
    D.clientes.forEach(function (c) {
      c.visitas = c.visitas.filter(function (v) {
        return v.fecha >= hoy || !D.cerrados[v.fecha];
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Límite de intentos del PIN / clave                                  */
  /* ------------------------------------------------------------------ */

  /** Espera tras n fallos seguidos: nada hasta 3; luego 30 s, 1 min, 2 min… máx. 15 min. */
  function esperaTrasFallos(n) {
    if (n < 3) return 0;
    return Math.min(30000 * Math.pow(2, n - 3), 15 * 60000);
  }

  /** Comprueba la fortaleza mínima del PIN o la clave. Devuelve error o null. */
  function validarSecreto(modo, s, repetido) {
    s = String(s || "");
    if (modo === "pin") {
      if (!/^\d{4,8}$/.test(s)) return "El PIN debe tener entre 4 y 8 números.";
      if (/^(\d)\1+$/.test(s) || "0123456789".indexOf(s) > -1 || "9876543210".indexOf(s) > -1)
        return "Ese PIN es demasiado fácil de adivinar.";
    } else {
      if (s.length < 10) return "La clave debe tener al menos 10 caracteres.";
      if (/^(.)\1+$/.test(s)) return "La clave no puede ser el mismo carácter repetido.";
    }
    if (repetido !== undefined && s !== repetido) return "Las dos no coinciden.";
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Identificadores                                                     */
  /* ------------------------------------------------------------------ */

  let contadorId = 0;
  function nuevoId(prefijo) {
    contadorId = (contadorId + 1) % 1000;
    let azar;
    try {
      const b = new Uint8Array(4);
      (typeof crypto !== "undefined" ? crypto : require("crypto").webcrypto).getRandomValues(b);
      azar = Array.from(b, function (x) {
        return x.toString(16).padStart(2, "0");
      }).join("");
    } catch (e) {
      azar = String(Math.floor(Math.random() * 1e8));
    }
    return prefijo + Date.now() + "_" + contadorId + azar;
  }

  /* ------------------------------------------------------------------ */
  /* Validación y saneado de datos (importación y lectura del navegador)  */
  /* ------------------------------------------------------------------ */

  function esObjeto(x) {
    return x !== null && typeof x === "object" && !Array.isArray(x);
  }

  function texto(x, max, campo, errores) {
    if (x == null) return "";
    if (typeof x !== "string" && typeof x !== "number") {
      errores.push(campo + ": no es texto");
      return "";
    }
    const s = String(x);
    if (s.length > max) {
      errores.push(campo + ": demasiado largo (máx. " + max + ")");
      return s.slice(0, max);
    }
    // Quita caracteres de control (salvo salto de línea y tabulador).
    return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  }

  function fechaOpcional(x, campo, errores) {
    if (x == null || x === "") return "";
    if (!esFecha(x)) {
      errores.push(campo + ": fecha no válida");
      return "";
    }
    return x;
  }

  function precio(x, campo, errores) {
    if (x === "" || x == null) return "";
    const n = typeof x === "number" ? x : Number(String(x).replace(",", "."));
    if (!isFinite(n) || n < 0 || n > LIMITES.precioMax) {
      errores.push(campo + ": precio no válido");
      return "";
    }
    return String(Math.round(n * 100) / 100);
  }

  /**
   * Comprueba y limpia un objeto de datos completo (de un archivo .json o
   * del navegador). Copia SOLO los campos conocidos, con tipo y formato
   * correctos; lo desconocido se descarta. Si hay errores graves
   * devuelve ok:false y no se debe usar.
   */
  function sanearDatos(n) {
    const errores = [];
    if (!esObjeto(n)) return { ok: false, errores: ["El archivo no contiene datos de la peluquería."] };
    if (!Array.isArray(n.clientes))
      return { ok: false, errores: ["Falta la lista de clientes."] };
    if (n.clientes.length > LIMITES.clientes)
      return { ok: false, errores: ["Demasiados clientes en el archivo."] };

    const ids = {};
    const idsVisita = {};
    const clientes = [];
    n.clientes.forEach(function (c, ic) {
      const pre = "Cliente " + (ic + 1);
      if (!esObjeto(c)) {
        errores.push(pre + ": formato no válido");
        return;
      }
      let id = typeof c.id === "string" && RE_ID.test(c.id) ? c.id : null;
      if (!id) {
        if (c.id != null) errores.push(pre + ": identificador no válido");
        id = nuevoId("c");
      }
      if (ids[id]) id = nuevoId("c");
      ids[id] = true;

      const visitasIn = Array.isArray(c.visitas) ? c.visitas : [];
      if (c.visitas != null && !Array.isArray(c.visitas))
        errores.push(pre + ": la lista de citas no es válida");
      if (visitasIn.length > LIMITES.visitasPorCliente)
        errores.push(pre + ": demasiadas citas");

      const visitas = [];
      visitasIn.slice(0, LIMITES.visitasPorCliente).forEach(function (v, iv) {
        const pv = pre + ", cita " + (iv + 1);
        if (!esObjeto(v)) {
          errores.push(pv + ": formato no válido");
          return;
        }
        if (!esFecha(v.fecha)) {
          errores.push(pv + ": fecha no válida");
          return;
        }
        const ini = v.ini == null || v.ini === "" ? "" : v.ini;
        const fin = v.fin == null || v.fin === "" ? "" : v.fin;
        if ((ini && !esHora(ini)) || (fin && !esHora(fin))) {
          errores.push(pv + ": hora no válida");
          return;
        }
        let vid = typeof v.id === "string" && RE_ID.test(v.id) ? v.id : null;
        if (!vid) {
          if (v.id != null) errores.push(pv + ": identificador no válido");
          vid = nuevoId("v");
        }
        if (idsVisita[vid]) vid = nuevoId("v");
        idsVisita[vid] = true;
        const e = v.est == null ? "fin" : v.est;
        if (!Object.prototype.hasOwnProperty.call(ESTADOS, e)) {
          errores.push(pv + ": estado no válido");
          return;
        }
        visitas.push({
          id: vid,
          fecha: v.fecha,
          ini: ini,
          fin: fin,
          servicio: texto(v.servicio, LIMITES.servicio, pv + " servicio", errores),
          precio: precio(v.precio, pv, errores),
          est: e,
        });
      });

      clientes.push({
        id: id,
        nombre: texto(c.nombre, LIMITES.nombre, pre + " nombre", errores) || "Cliente sin nombre",
        tel: texto(c.tel, LIMITES.tel, pre + " teléfono", errores),
        notas: texto(c.notas, LIMITES.notas, pre + " notas", errores),
        alergias: texto(c.alergias, LIMITES.alergias, pre + " alergias", errores),
        consSalud: fechaOpcional(c.consSalud, pre + " consentimiento salud", errores),
        consPromo: fechaOpcional(c.consPromo, pre + " consentimiento promociones", errores),
        creado: fechaOpcional(c.creado, pre + " alta", errores),
        ult: fechaOpcional(c.ult, pre + " última visita", errores) || null,
        visitas: visitas,
      });
    });

    // Sin consentimiento explícito no se guarda el dato de salud.
    clientes.forEach(function (c) {
      if (c.alergias && !c.consSalud) c.consSalud = "";
    });

    let servicios = [];
    if (Array.isArray(n.servicios)) {
      n.servicios.slice(0, LIMITES.servicios).forEach(function (s, i) {
        if (!esObjeto(s)) return;
        const nom = texto(s.n, LIMITES.servicio, "Servicio " + (i + 1), errores);
        const p = Number(s.p);
        const m = parseInt(s.m, 10);
        if (nom && isFinite(p) && p >= 0 && p <= LIMITES.precioMax && isFinite(m) && m > 0 && m <= 720)
          servicios.push({ n: nom, p: p, m: m });
        else errores.push("Servicio " + (i + 1) + ": datos no válidos");
      });
    }
    if (!servicios.length) servicios = SERVICIOS_INICIALES.map(function (s) {
      return { n: s.n, p: s.p, m: s.m };
    });

    const hist = {};
    if (esObjeto(n.hist)) {
      Object.keys(n.hist).forEach(function (f) {
        const s = n.hist[f];
        if (!esFecha(f) || !esObjeto(s)) {
          errores.push("Resumen del día " + f + ": no válido");
          return;
        }
        const ent = function (x) {
          const k = Number(x);
          return isFinite(k) && k >= 0 && k < 1e6 ? Math.floor(k) : 0;
        };
        const tot = Number(s.tot);
        hist[f] = {
          n: ent(s.n),
          fin: ent(s.fin),
          tot: isFinite(tot) && tot >= 0 && tot < 1e9 ? Math.round(tot * 100) / 100 : 0,
          canc: ent(s.canc),
          nov: ent(s.nov),
        };
      });
    }

    const cerrados = {};
    if (esObjeto(n.cerrados)) {
      Object.keys(n.cerrados).forEach(function (f) {
        if (esFecha(f) && n.cerrados[f] === true) cerrados[f] = true;
      });
    }

    const ajustes = { prefijo: AJUSTES_INICIALES.prefijo, autoBloqueoMin: AJUSTES_INICIALES.autoBloqueoMin };
    if (esObjeto(n.ajustes)) {
      if (typeof n.ajustes.prefijo === "string" && /^\d{1,4}$/.test(n.ajustes.prefijo))
        ajustes.prefijo = n.ajustes.prefijo;
      const ab = Number(n.ajustes.autoBloqueoMin);
      if ([0, 5, 15, 30, 60, 120].indexOf(ab) > -1) ajustes.autoBloqueoMin = ab;
    }

    // Demasiados errores = archivo dañado o manipulado: no se usa.
    const graves = errores.filter(function (e) {
      return !/demasiado largo/.test(e);
    });
    if (graves.length > 0 && graves.length > Math.max(5, clientes.length * 0.2))
      return { ok: false, errores: errores.slice(0, 20) };

    return {
      ok: true,
      errores: errores,
      datos: { clientes: clientes, servicios: servicios, hist: hist, cerrados: cerrados, ajustes: ajustes },
    };
  }

  function datosVacios() {
    return {
      clientes: [],
      servicios: SERVICIOS_INICIALES.map(function (s) {
        return { n: s.n, p: s.p, m: s.m };
      }),
      hist: {},
      cerrados: {},
      ajustes: { prefijo: AJUSTES_INICIALES.prefijo, autoBloqueoMin: AJUSTES_INICIALES.autoBloqueoMin },
    };
  }

  return {
    SERVICIOS_INICIALES: SERVICIOS_INICIALES,
    ESTADOS: ESTADOS,
    LIMITES: LIMITES,
    RE_MES: RE_MES,
    ds: ds,
    hoyStr: hoyStr,
    esFecha: esFecha,
    esHora: esHora,
    fmt: fmt,
    toMin: toMin,
    fromMin: fromMin,
    sumaMin: sumaMin,
    mas1h: mas1h,
    rango: rango,
    maxF: maxF,
    diasDesde: diasDesde,
    maxStr: maxStr,
    sumarDias: sumarDias,
    lunesDe: lunesDe,
    est: est,
    activa: activa,
    lastFin: lastFin,
    citasDe: citasDe,
    choque: choque,
    validarCita: validarCita,
    summ: summ,
    resumenMes: resumenMes,
    celdaCsv: celdaCsv,
    filaCsv: filaCsv,
    csvDia: csvDia,
    txtDia: txtDia,
    csvMes: csvMes,
    telWa: telWa,
    urlWa: urlWa,
    textoRecordatorio: textoRecordatorio,
    textoPromo: textoPromo,
    parseServicios: parseServicios,
    textoServicios: textoServicios,
    pareceSalud: pareceSalud,
    inactivos: inactivos,
    exportarCliente: exportarCliente,
    purgar: purgar,
    nuevoId: nuevoId,
    esperaTrasFallos: esperaTrasFallos,
    validarSecreto: validarSecreto,
    sanearDatos: sanearDatos,
    datosVacios: datosVacios,
  };
});
