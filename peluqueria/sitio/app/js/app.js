/*
 * app.js — Pantalla y acciones de la aplicación de gestión.
 *
 * Reglas de esta versión:
 *  - Nunca se usa innerHTML: todo se construye con createElement/textContent,
 *    así un nombre o un archivo importado no puede inyectar código (XSS).
 *  - Nada se dibuja en pantalla hasta desbloquear con PIN o clave.
 *  - Los datos solo se guardan en este navegador y en las copias que haga
 *    la persona usuaria. No hay servidor.
 *
 * Depende de: logica.js (PeluLogica), cripto.js (PeluCripto),
 *             almacen.js (PeluAlmacen).
 */
(function () {
  "use strict";

  const L = window.PeluLogica;
  const C = window.PeluCripto;
  const A = window.PeluAlmacen;
  const LAB = L.ESTADOS;
  const $ = function (id) {
    return document.getElementById(id);
  };

  /* ================================================================== */
  /* Estado                                                              */
  /* ================================================================== */

  let D = null; // datos en memoria (solo mientras está desbloqueado)
  let seg = null; // configuración de seguridad
  let sobre = null; // datos cifrados (modo cifrado)
  let dek = null; // clave de datos (modo cifrado, solo en memoria)
  let desbloqueado = false;

  // Estado de la pantalla (igual que la versión anterior)
  let sel = null;
  let borrar = null;
  let agF = "";
  let pe = null;
  let pen = 0;
  let pd = null;
  let edV = null;
  let cierre = null;
  let auto = null;
  let cola = Promise.resolve();
  let guardando = Promise.resolve();
  let tmrGuardar = null;
  let ultimaActividad = Date.now();
  let flujo = null; // qué hacer tras comprobar el PIN/clave
  let opCrear = {}; // opciones del panel "crear"
  let sobreImportado = null;
  let abrioModal = null;

  /* ================================================================== */
  /* Utilidades de DOM seguro                                            */
  /* ================================================================== */

  /**
   * Crea un elemento sin usar HTML como texto.
   *   el("button", { class: "s", data: { a: "wa" }, text: "WhatsApp" })
   * Los hijos pueden ser nodos o textos (se insertan como texto, nunca HTML).
   */
  function el(tag, props, hijos) {
    const e = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      const v = props[k];
      if (v == null || v === false) return;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k === "data")
        Object.keys(v).forEach(function (d) {
          if (v[d] != null) e.dataset[d] = String(v[d]);
        });
      else if (k === "value" || k === "checked" || k === "disabled" || k === "hidden") e[k] = v;
      else e.setAttribute(k, v === true ? "" : String(v));
    });
    [].concat(hijos == null ? [] : hijos).forEach(function (h) {
      if (h == null || h === false) return;
      e.appendChild(typeof h === "string" || typeof h === "number" ? document.createTextNode(String(h)) : h);
    });
    return e;
  }

  function vaciar(nodo, hijos) {
    nodo.replaceChildren.apply(nodo, [].concat(hijos || []).filter(Boolean));
  }

  function avisar(texto) {
    const a = $("aviso");
    a.textContent = texto;
    a.hidden = !texto;
    if (texto)
      setTimeout(function () {
        if (a.textContent === texto) a.hidden = true;
      }, 9000);
  }

  function estado(t) {
    $("estado").textContent = t;
  }

  function hoy() {
    return L.hoyStr();
  }

  function byId(id) {
    return (
      D.clientes.filter(function (c) {
        return c.id === id;
      })[0] || null
    );
  }

  /* ================================================================== */
  /* Carga y guardado                                                    */
  /* ================================================================== */

  /** Valida y completa los datos (fechas de alta, purga de días cerrados). */
  function preparar(datos) {
    const r = L.sanearDatos(datos);
    if (!r.ok) return null;
    const d = r.datos;
    const h = hoy();
    d.clientes.forEach(function (c) {
      if (!c.creado) c.creado = h;
    });
    L.purgar(d, h);
    return d;
  }

  function cargarPlano() {
    const crudo = A.leerPlano();
    if (!crudo) return L.datosVacios();
    const d = preparar(crudo);
    if (d) return d;
    // No pasa la validación: se aparta una copia para no perder nada.
    A.guardarRespaldo(JSON.stringify(crudo));
    avisar("Los datos guardados parecían dañados. Se ha apartado una copia de seguridad interna. Carga tu última copia.");
    return L.datosVacios();
  }

  /** Guarda ya (al pulsar botones). */
  function save() {
    clearTimeout(tmrGuardar);
    tmrGuardar = null;
    guardando = guardando.then(persistir).catch(function (e) {
      avisar("No se pudo guardar en el navegador: " + e.message + ". Descarga una copia ahora.");
    });
    return guardando;
  }

  /** Guarda poco después (mientras se escribe). */
  function saveSuave() {
    clearTimeout(tmrGuardar);
    tmrGuardar = setTimeout(save, 400);
  }

  async function persistir() {
    if (!D || !desbloqueado) return;
    if (seg.modo === "cifrado") {
      await C.sellar(sobre, dek, D);
      A.guardarSobre(sobre);
    } else {
      A.guardarPlano(D);
    }
    escribirAuto();
  }

  /** Lo que se escribe en las copias: cifrado si el modo es cifrado. */
  function contenidoCopia() {
    return JSON.stringify(seg && seg.modo === "cifrado" ? sobre : D);
  }

  /* ---- Copia automática (File System Access, Chrome/Edge) ---- */
  function escribirAuto() {
    cola = cola.then(hacerCopia);
  }
  async function hacerCopia() {
    if (!auto) return;
    try {
      if ((await auto.queryPermission({ mode: "readwrite" })) !== "granted") {
        estado("Copia pendiente: pulsa «Activar copia automática».");
        return;
      }
      const w = await auto.createWritable();
      await w.write(contenidoCopia());
      await w.close();
      estado(
        "✓ Guardado " +
          new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) +
          " en " + auto.name + (seg.modo === "cifrado" ? " (cifrado)" : " (sin cifrar)")
      );
    } catch (e) {
      estado("Error al guardar la copia: " + e.message);
    }
  }
  async function activarAuto() {
    try {
      if (!window.showSaveFilePicker) {
        estado("Este navegador no permite copia automática. Usa Chrome o Edge, o descarga copias a mano.");
        return;
      }
      if (!auto) {
        auto = await window.showSaveFilePicker({
          suggestedName: seg.modo === "cifrado" ? "peluqueria-datos-cifrados.json" : "peluqueria-datos.json",
          types: [{ description: "Datos de la peluquería", accept: { "application/json": [".json"] } }],
        });
        try {
          await A.guardarManejador(auto);
        } catch (e) {
          /* si falla, se pedirá de nuevo la próxima vez */
        }
      }
      if ((await auto.requestPermission({ mode: "readwrite" })) !== "granted") {
        estado("Permiso denegado.");
        return;
      }
      await save();
    } catch (e) {
      if (e.name !== "AbortError") estado("No se pudo activar: " + e.message);
    }
  }

  function descarga(nombre, texto, tipo) {
    const bl = new Blob([texto], { type: tipo });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(bl);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 10000);
  }

  async function bajar() {
    await save();
    const cif = seg.modo === "cifrado";
    descarga(
      "peluqueria-copia-" + hoy() + (cif ? "-cifrada" : "") + ".json",
      contenidoCopia(),
      "application/json"
    );
  }

  /* ================================================================== */
  /* Pantalla de bloqueo                                                 */
  /* ================================================================== */

  /** Contraseña de la versión anterior (solo para migrar). NO es segura. */
  function hpAntiguo(p) {
    const s = "pel:" + p;
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return "p" + (h >>> 0);
  }

  const PANELES = ["pnlEntrar", "pnlCrear", "pnlCodigo", "pnlRecuperar", "pnlAntiguo"];

  function mostrarPanel(id, foco) {
    PANELES.forEach(function (p) {
      $(p).hidden = p !== id;
    });
    $("lkm").textContent = "";
    $("bloqueo").hidden = false;
    $("appRaiz").inert = true;
    $(id).querySelectorAll("input[type=password],input[type=text]").forEach(function (i) {
      i.value = "";
    });
    const f = foco ? $(foco) : $(id).querySelector("input,button");
    if (f) setTimeout(function () {
      f.focus();
    }, 30);
  }

  function ocultarBloqueo() {
    $("bloqueo").hidden = true;
    $("appRaiz").inert = false;
  }

  function msgBloqueo(t) {
    $("lkm").textContent = t;
  }

  function esperaRestante() {
    const x = A.leerIntentos();
    return Math.max(0, x.hasta - Date.now());
  }
  function registrarFallo() {
    const x = A.leerIntentos();
    x.n += 1;
    x.hasta = Date.now() + L.esperaTrasFallos(x.n);
    A.guardarIntentos(x);
    return x.hasta - Date.now();
  }
  function reiniciarFallos() {
    A.guardarIntentos({ n: 0, hasta: 0 });
  }
  function textoEspera(ms) {
    const s = Math.ceil(ms / 1000);
    return s >= 60 ? Math.ceil(s / 60) + " min" : s + " s";
  }
  function comprobarEspera() {
    const ms = esperaRestante();
    if (ms > 0) {
      msgBloqueo("Demasiados intentos fallidos. Espera " + textoEspera(ms) + " antes de volver a probar.");
      return false;
    }
    return true;
  }
  function fallo(texto) {
    const ms = registrarFallo();
    msgBloqueo(texto + (ms > 0 ? " Por seguridad, espera " + textoEspera(ms) + " antes de volver a probar." : ""));
  }

  function mostrarEntrar(verificar) {
    flujo = verificar || null;
    const cif = seg.modo === "cifrado";
    $("entTxt").textContent = verificar
      ? "Para continuar, confirma " + (cif ? "tu clave." : "tu PIN.")
      : cif
        ? "Escribe tu clave para abrir los datos."
        : "Introduce tu PIN para entrar.";
    $("entLbl").textContent = cif ? "Clave" : "PIN";
    $("entSec").inputMode = cif ? "text" : "numeric";
    $("entCancel").hidden = !verificar;
    $("entOk").textContent = verificar ? "Confirmar" : "Entrar";
    mostrarPanel("pnlEntrar", "entSec");
  }

  function modoElegido() {
    if (opCrear.inicial) return document.querySelector("input[name=modo]:checked").value;
    if (opCrear.aCifrado) return "cifrado";
    return seg.modo;
  }

  function actualizarAyudaCrear() {
    const m = modoElegido();
    $("creLbl").textContent = m === "pin" ? "PIN nuevo" : "Clave nueva";
    $("creSec").inputMode = m === "pin" ? "numeric" : "text";
    $("creRep").inputMode = $("creSec").inputMode;
    $("creAyuda").textContent =
      m === "pin"
        ? "Entre 4 y 8 números. Recuerda: el PIN solo tapa la pantalla; no cifra los datos."
        : "Mínimo 10 caracteres. Lo más fácil es una frase que solo tú sepas, por ejemplo «tijeras rojas en la calle mayor». Si la olvidas, necesitarás el código de recuperación.";
  }

  function mostrarCrear(op) {
    opCrear = op || {};
    $("creModo").hidden = !opCrear.inicial;
    $("creCancel").hidden = !opCrear.cancelable;
    $("creTxt").textContent = opCrear.inicial
      ? "Protege los datos de tus clientes. Elige cómo:"
      : opCrear.aCifrado
        ? "Elige una clave para cifrar los datos. Sustituye a tu PIN."
        : seg && seg.modo === "pin"
          ? "Elige tu nuevo PIN."
          : "Elige tu nueva clave. Los datos no cambian.";
    actualizarAyudaCrear();
    mostrarPanel("pnlCrear", opCrear.inicial ? null : "creSec");
  }

  function mostrarCodigo(codigo) {
    $("codTxt").textContent = codigo;
    $("codOk").checked = false;
    $("codSeguir").disabled = true;
    mostrarPanel("pnlCodigo", "codOk");
  }

  async function ocupado(boton, fn) {
    const b = boton;
    if (b) b.disabled = true;
    msgBloqueo("Comprobando…");
    try {
      await fn();
    } finally {
      if (b) b.disabled = false;
    }
  }

  async function onEntrar() {
    if (!comprobarEspera()) return;
    const sec = $("entSec").value;
    if (!sec) return;
    await ocupado($("entOk"), async function () {
      if (seg.modo === "cifrado") {
        let r;
        try {
          r = await C.abrirSobre(sobre || A.leerSobre(), sec);
        } catch (e) {
          if (e.message === "secreto") return fallo("Clave incorrecta.");
          return msgBloqueo("No se pueden leer los datos cifrados de este navegador. Carga tu última copia.");
        }
        reiniciarFallos();
        if (!flujo) {
          const d = preparar(r.datos);
          if (!d) return msgBloqueo("Los datos descifrados no son válidos. Carga tu última copia.");
          sobre = sobre || A.leerSobre();
          dek = r.dek;
          D = d;
        }
        if (r.via === "recuperacion") return mostrarCrear({});
      } else {
        const ok = await C.comprobarHuella(sec, seg.pin);
        if (!ok) return fallo("PIN incorrecto.");
        reiniciarFallos();
        if (!flujo) D = cargarPlano();
      }
      if (flujo) {
        const f = flujo;
        flujo = null;
        return f();
      }
      desbloquear();
    });
  }

  async function onCrear() {
    const modo = modoElegido();
    const sec = $("creSec").value;
    const err = L.validarSecreto(modo, sec, $("creRep").value);
    if (err) return msgBloqueo(err);
    await ocupado($("creOk"), async function () {
      msgBloqueo("Preparando la protección… (unos segundos)");
      await save(); // que no quede un guardado a medias con la clave vieja
      const codigo = C.generarCodigo();
      if (modo === "cifrado") {
        if (seg && seg.modo === "cifrado" && dek) {
          // Cambiar la clave: se vuelve a envolver la clave de datos.
          sobre = await C.recambiar(sobre, dek, sec, codigo);
          A.guardarSobre(sobre);
        } else {
          // Crear el cifrado a partir de los datos actuales.
          const datos = D || cargarPlano();
          const r = await C.crearSobre(datos, sec, codigo);
          // Prueba de ida y vuelta antes de borrar nada sin cifrar.
          const prueba = await C.abrirSobre(r.sobre, sec);
          if (JSON.stringify(prueba.datos) !== JSON.stringify(datos))
            throw new Error("La comprobación del cifrado ha fallado. No se ha cambiado nada.");
          A.guardarSobre(r.sobre);
          A.guardarSeg({ v: 2, modo: "cifrado" });
          A.borrarPlano();
          sobre = r.sobre;
          dek = r.dek;
          D = datos;
        }
        seg = { v: 2, modo: "cifrado" };
        A.guardarSeg(seg);
      } else {
        seg = {
          v: 2,
          modo: "pin",
          pin: await C.crearHuella(sec),
          rec: await C.crearHuella(C.normalizarCodigo(codigo)),
        };
        if (!D) D = cargarPlano();
        A.guardarPlano(D);
        A.guardarSeg(seg);
      }
      A.borrarPinAntiguo();
      reiniciarFallos();
      mostrarCodigo(codigo);
    }).catch(function (e) {
      msgBloqueo("No se pudo guardar: " + e.message);
    });
  }

  async function onRecuperar() {
    if (!comprobarEspera()) return;
    const cod = $("recSec").value;
    if (!cod) return;
    await ocupado($("recOk"), async function () {
      if (seg.modo === "cifrado") {
        let r;
        try {
          r = await C.abrirSobre(sobre || A.leerSobre(), cod);
        } catch (e) {
          return fallo("El código no es correcto.");
        }
        const d = preparar(r.datos);
        if (!d) return msgBloqueo("Los datos descifrados no son válidos. Carga tu última copia.");
        sobre = sobre || A.leerSobre();
        dek = r.dek;
        D = d;
      } else {
        const ok = await C.comprobarHuella(C.normalizarCodigo(cod), seg.rec);
        if (!ok) return fallo("El código no es correcto.");
        D = cargarPlano();
      }
      reiniciarFallos();
      flujo = null;
      mostrarCrear({});
    });
  }

  async function onAntiguo() {
    if (!comprobarEspera()) return;
    const p = $("antSec").value.trim();
    if (hpAntiguo(p) !== A.pinAntiguo()) return fallo("PIN incorrecto.");
    reiniciarFallos();
    D = cargarPlano();
    mostrarCrear({ inicial: true });
  }

  async function borrarTodo() {
    if (!window.confirm("Se borrarán TODOS los datos de la peluquería de este navegador. Solo podrás recuperarlos si tienes una copia (.json). ¿Continuar?"))
      return;
    if (!window.confirm("Última confirmación: ¿borrar los datos de este navegador?")) return;
    await A.borrarTodo();
    D = null;
    seg = null;
    sobre = null;
    dek = null;
    auto = null;
    desbloqueado = false;
    mostrarCrear({ inicial: true });
    msgBloqueo("Datos borrados. Crea tu protección y después carga tu copia desde «Copias, seguridad…».");
  }

  function desbloquear() {
    desbloqueado = true;
    flujo = null;
    ultimaActividad = Date.now();
    ocultarBloqueo();
    if (!agF) agF = hoy();
    $("mes").value = hoy().slice(0, 7);
    $("svt").value = L.textoServicios(D.servicios);
    renderAll();
    renderAjustes();
    $("q").focus();
    reconectarCopia();
  }

  async function bloquear() {
    clearTimeout(tmrGuardar);
    await save();
    await cola;
    desbloqueado = false;
    // Se quita todo dato de la pantalla.
    ["ban", "sem", "hoy", "lista", "ficha", "resu", "inaLista"].forEach(function (id) {
      vaciar($(id));
    });
    $("q").value = "";
    $("svt").value = "";
    $("mod").hidden = true;
    sel = null;
    edV = null;
    if (seg.modo === "cifrado") {
      D = null;
      dek = null;
    }
    mostrarEntrar();
  }

  /* ================================================================== */
  /* Render                                                              */
  /* ================================================================== */

  function renderBan() {
    const s = {};
    const t = hoy();
    D.clientes.forEach(function (c) {
      c.visitas.forEach(function (v) {
        if (v.fecha < t && !D.cerrados[v.fecha]) s[v.fecha] = 1;
      });
    });
    const k = Object.keys(s).sort();
    if (!k.length) return vaciar($("ban"));
    const div = el("div", { class: "banner" }, "⚠ Días anteriores sin cerrar (no se borran hasta que descargues su resumen): ");
    k.forEach(function (f) {
      div.appendChild(el("button", { class: "s", type: "button", data: { a: "cierreDia", f: f } }, L.fmt(f)));
      div.appendChild(document.createTextNode(" "));
    });
    vaciar($("ban"), div);
  }

  function renderSem() {
    const LETRAS = ["L", "M", "X", "J", "V", "S", "D"];
    let f = L.lunesDe(agF);
    const botones = [];
    for (let i = 0; i < 7; i++) {
      const n = L.citasDe(D, f).filter(function (x) {
        return L.activa(x.v);
      }).length;
      const d = new Date(f + "T12:00:00");
      const txt = n ? n + (n === 1 ? " cita" : " citas") : "libre";
      botones.push(
        el(
          "button",
          {
            type: "button",
            class: f === agF ? "act" : null,
            "aria-pressed": f === agF ? "true" : "false",
            title: d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) + ": " + txt,
            data: { a: "dia", f: f },
          },
          [LETRAS[i] + " " + d.getDate(), el("small", {}, txt)]
        )
      );
      f = L.sumarDias(f, 1);
    }
    vaciar($("sem"), botones);
  }

  function filaCita(x) {
    const c = x.c;
    const v = x.v;
    const e = L.est(v);
    const acc = el("div", { class: "acc" });
    const boton = function (a, texto, clase) {
      return el("button", { type: "button", class: clase || "s", data: { a: a, c: c.id, v: v.id } }, texto);
    };
    if (e === "pend" || e === "silla") acc.appendChild(boton("adv", e === "pend" ? "Sentar" : "Terminar", "s p"));
    if (e === "pend") {
      acc.appendChild(boton("nov", "No vino"));
      acc.appendChild(boton("canc", "Cancelar"));
    }
    if (L.activa(v) && c.tel) acc.appendChild(boton("wa", "WhatsApp"));
    const solapa = v.ini && L.activa(v) && L.choque(D, v.fecha, v.ini, v.fin, v.id);
    return el("div", { class: "row", data: { open: c.id } }, [
      el("div", {}, [
        el("span", { class: "hora" }, L.rango(v)),
        " ",
        el("button", { type: "button", class: "enlace" + (L.activa(v) ? "" : " tach"), data: { open: c.id } }, c.nombre),
        el("br"),
        el("span", { class: "tag " + e }, LAB[e]),
        " ",
        el("small", {}, v.servicio || ""),
        solapa ? el("span", { class: "warn" }, " ⚠ se solapa") : null,
      ]),
      acc,
    ]);
  }

  function renderHoy() {
    $("ag").value = agF;
    renderSem();
    const l = L.citasDe(D, agF);
    let t = 0;
    l.forEach(function (x) {
      if (L.est(x.v) === "fin") t += Number(x.v.precio) || 0;
    });
    $("ht").textContent =
      new Date(agF + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) +
      " · " + l.length + (l.length === 1 ? " cita" : " citas") + (t ? " · cobrado " + t.toFixed(2) : "");
    if (!l.length) return vaciar($("hoy"), el("div", { class: "vacio" }, "Sin citas este día. Abre una ficha y añade una cita."));
    vaciar($("hoy"), l.map(filaCita));
  }

  function renderLista() {
    const q = norm($("q").value.trim());
    const qd = $("q").value.replace(/\D/g, "");
    const l = D.clientes
      .filter(function (c) {
        return !q || norm(c.nombre).indexOf(q) > -1 || (qd && (c.tel || "").replace(/\D/g, "").indexOf(qd) > -1);
      })
      .sort(function (a, b) {
        return norm(a.nombre) < norm(b.nombre) ? -1 : 1;
      });
    $("th").textContent = "Clientes (" + l.length + ")";
    if (!l.length)
      return vaciar(
        $("lista"),
        el("div", { class: "vacio" },
          D.clientes.length
            ? "Sin resultados. Pulsa Enter para crear «" + $("q").value + "»."
            : "Aún no hay clientes. Pulsa «+ Nuevo cliente».")
      );
    const t = hoy();
    vaciar(
      $("lista"),
      l.map(function (c) {
        const prox = c.visitas
          .filter(function (v) {
            return v.fecha >= t && L.est(v) !== "fin" && L.activa(v);
          })
          .sort(function (a, b) {
            return a.fecha + (a.ini || "") < b.fecha + (b.ini || "") ? -1 : 1;
          })[0];
        return el("div", { class: "row" + (c.id === sel ? " sel" : ""), data: { open: c.id } }, [
          el("div", {}, [
            el("button", { type: "button", class: "enlace", data: { open: c.id }, "aria-current": c.id === sel ? "true" : null }, c.nombre),
            el("br"),
            el("small", {}, c.tel || "sin teléfono"),
          ]),
          el("small", {}, prox ? "Cita " + L.fmt(prox.fecha).slice(0, 5) + (prox.ini ? " " + prox.ini : "") : ""),
        ]);
      })
    );
  }

  function campo(id, etiqueta, control, ayuda) {
    return el("div", {}, [el("label", { for: id }, etiqueta), control, ayuda || null]);
  }

  function renderFicha() {
    const c = sel ? byId(sel) : null;
    const f = $("ficha");
    if (!c) return vaciar(f, el("div", { class: "vacio" }, "Busca o elige un cliente para ver su ficha."));
    const ev = edV && c.visitas.filter(function (x) {
      return x.id === edV;
    })[0];
    const X = ev || { fecha: agF < hoy() ? hoy() : agF, ini: "", fin: "", servicio: "", precio: "" };
    const vis = c.visitas.slice().sort(function (a, b) {
      return a.fecha + (a.ini || "") < b.fecha + (b.ini || "") ? 1 : -1;
    });
    let tot = 0;
    c.visitas.forEach(function (v) {
      if (L.est(v) === "fin") tot += Number(v.precio) || 0;
    });
    const ult = L.lastFin(c);
    const dias = ult ? L.diasDesde(ult) : null;
    const info = ult ? "Última visita: " + L.fmt(ult) + " (hace " + dias + " días)" : "Sin visitas hechas todavía";

    const n = [];
    n.push(
      el("div", { class: "top" }, [
        el("h2", { class: "sin-margen" }, "Ficha"),
        el("span", { class: "botones" }, [
          el("button", { type: "button", class: "s", data: { a: "exp", c: c.id } }, "Exportar sus datos"),
          el("button", { type: "button", class: "s peligro", data: { a: "del", c: c.id } }, borrar === c.id ? "¿Seguro? Pulsa otra vez" : "Eliminar cliente"),
        ]),
      ])
    );
    n.push(
      el("div", { class: "g2 g" }, [
        campo("fn", "Nombre", el("input", { id: "fn", value: c.nombre, autocomplete: "off", maxlength: L.LIMITES.nombre })),
        campo("ft", "Teléfono (WhatsApp)",
          el("input", { id: "ft", type: "tel", value: c.tel || "", autocomplete: "off", maxlength: L.LIMITES.tel, "aria-describedby": "ftAyuda" }),
          el("small", { id: "ftAyuda", class: "mut" }, "Si es extranjero, con prefijo: +44…")),
      ])
    );
    const avisoSalud = el("p", { id: "foSalud", class: "aviso-salud", hidden: !L.pareceSalud(c.notas) },
      "Parece que estas notas incluyen datos de salud (alergias, etc.). Pásalos al apartado de alergias, que pide consentimiento, y bórralos de aquí.");
    n.push(
      el("div", { class: "g" }, [
        el("label", { for: "fo" }, "Notas (fórmula de color, preferencias…)"),
        el("textarea", { id: "fo", maxlength: L.LIMITES.notas, "aria-describedby": "foAyuda" }, c.notas || ""),
        el("small", { id: "foAyuda", class: "mut" }, "No escribas aquí alergias ni datos de salud."),
        avisoSalud,
      ])
    );
    n.push(
      el("fieldset", {}, [
        el("legend", {}, "Alergias o avisos de salud (opcional)"),
        el("label", { class: "casilla" }, [
          el("input", { type: "checkbox", id: "fcs", checked: !!c.consSalud }),
          el("span", {}, "El cliente me ha dado su consentimiento expreso para anotar este dato" + (c.consSalud ? " (desde " + L.fmt(c.consSalud) + ")" : "") + "."),
        ]),
        el("label", { for: "fa", class: "solo-lector" }, "Alergias o avisos de salud"),
        el("textarea", { id: "fa", maxlength: L.LIMITES.alergias, disabled: !c.consSalud, placeholder: c.consSalud ? "Por ejemplo: alergia a la PPD (tintes)" : "Marca primero la casilla de consentimiento" }, c.alergias || ""),
      ])
    );
    const promoTxt = "Acepta recibir avisos promocionales por WhatsApp (como «hace tiempo que no te vemos»)" + (c.consPromo ? " (desde " + L.fmt(c.consPromo) + ")" : "") + ".";
    n.push(el("label", { class: "casilla" }, [el("input", { type: "checkbox", id: "fcp", checked: !!c.consPromo }), el("span", {}, promoTxt)]));
    n.push(el("p", { class: "vacio compacto" }, info));
    if (ult && dias > 60) {
      n.push(
        el("div", { class: "warn bloque" }, [
          "⚠ Lleva más de 2 meses sin venir. ",
          c.consPromo
            ? el("button", { type: "button", class: "s p", data: { a: "waRec", c: c.id } }, "Recordarle que venga")
            : el("small", {}, "No ha dado permiso para avisos promocionales: no se le puede escribir para esto."),
        ])
      );
    }

    n.push(el("h2", {}, ev ? "Editando cita" : "Nueva cita"));
    const selSv = el("select", { id: "vsv" }, el("option", { value: "" }, "— elegir o escribir —"));
    D.servicios.forEach(function (s, i) {
      selSv.appendChild(el("option", { value: String(i) }, s.n + " · " + s.p + " € · " + s.m + " min"));
    });
    n.push(
      el("div", { class: "g2 g" }, [
        campo("vsv", "Servicio de la lista", selSv),
        campo("vs", "Servicio (texto)", el("input", { id: "vs", value: X.servicio || "", placeholder: "Corte, tinte, mechas…", maxlength: L.LIMITES.servicio })),
      ])
    );
    n.push(
      el("div", { class: "g3 g" }, [
        campo("vf", "Día", el("input", { id: "vf", type: "date", min: hoy(), max: L.maxF(), value: X.fecha })),
        campo("vi", "Hora inicio", el("input", { id: "vi", type: "time", value: X.ini || "" })),
        campo("ve", "Hora fin", el("input", { id: "ve", type: "time", value: X.fin || "" })),
      ])
    );
    n.push(
      el("div", { class: "g2 g" }, [
        campo("vp", "Precio (€)", el("input", { id: "vp", type: "number", step: "0.01", min: "0", inputmode: "decimal", placeholder: "0", value: X.precio == null ? "" : String(X.precio) })),
        el("div"),
      ])
    );
    if (ev) {
      n.push(el("button", { type: "button", class: "p", data: { a: "savev", c: c.id } }, "Guardar cambios"));
      n.push(" ");
      n.push(el("button", { type: "button", data: { a: "cancv", c: c.id } }, "Cancelar"));
    } else n.push(el("button", { type: "button", class: "p", data: { a: "addv", c: c.id } }, "Guardar cita"));
    n.push(el("div", { id: "msg", role: "alert" }));
    n.push(el("h2", { class: "mas-arriba" }, "Historial · " + vis.length + " citas · cobrado " + tot.toFixed(2)));
    if (!vis.length) n.push(el("div", { class: "vacio" }, "Sin citas todavía."));
    vis.forEach(function (v) {
      const e = L.est(v);
      const precio = v.precio !== "" && v.precio != null ? Number(v.precio).toFixed(2) + " " : "";
      n.push(
        el("div", { class: "v" },
          el("div", { class: "top sin-margen" }, [
            el("span", {}, [
              el("b", {}, L.fmt(v.fecha)), " ",
              el("span", { class: "hora" }, L.rango(v)),
              " · " + (v.servicio || "—") + " ",
              el("span", { class: "tag " + e }, LAB[e]),
            ]),
            el("span", {}, [
              precio,
              el("button", { type: "button", class: "s", data: { a: "ev", v: v.id, c: c.id } },
                pe === v.id ? (pen === 1 ? "¿Seguro?" : "¿Seguro de verdad?") : "Editar"),
              " ",
              el("button", { type: "button", class: "s", data: { a: "dv", v: v.id, c: c.id }, "aria-label": pd === v.id ? "¿Seguro? Pulsa otra vez para borrar la cita" : "Borrar cita del " + L.fmt(v.fecha) },
                pd === v.id ? "¿Seguro? Pulsa otra vez" : "✕"),
            ]),
          ])
        )
      );
    });
    vaciar(f, n);
  }

  function renderAjustes() {
    const cif = seg.modo === "cifrado";
    $("segTxt").textContent = cif
      ? "Modo actual: clave y datos cifrados en este navegador y en las copias .json."
      : "Modo actual: solo PIN de pantalla. Los datos NO están cifrados: cualquiera con acceso a este ordenador y algo de conocimiento puede leerlos. Recomendado: activar el cifrado.";
    $("segCifrar").hidden = cif;
    $("segCambiar").textContent = cif ? "Cambiar clave" : "Cambiar PIN";
    $("avisoCopia").textContent = cif
      ? "Las copias .json van cifradas con tu clave."
      : "Atención: en modo solo PIN las copias .json van SIN cifrar.";
    $("autoB").value = String(D.ajustes.autoBloqueoMin);
    $("pref").value = D.ajustes.prefijo;
    renderInactivos();
  }

  function renderInactivos() {
    const l = L.inactivos(D, hoy(), 3 * 365);
    $("inaTxt").textContent = l.length
      ? l.length + (l.length === 1 ? " cliente no viene" : " clientes no vienen") +
        " desde hace más de 3 años. Si ya no son clientes, bórralos: no se deben guardar datos más tiempo del necesario."
      : "No hay clientes que lleven más de 3 años sin venir.";
    vaciar(
      $("inaLista"),
      l.slice(0, 50).map(function (c) {
        const u = L.lastFin(c);
        return el("li", {}, [
          el("button", { type: "button", class: "enlace", data: { open: c.id } }, c.nombre),
          el("small", { class: "mut" }, " · " + (u ? "última visita " + L.fmt(u) : "sin visitas")),
        ]);
      })
    );
  }

  function renderAll() {
    renderBan();
    renderHoy();
    renderLista();
    renderFicha();
  }

  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  /* ================================================================== */
  /* Citas, cierre y resúmenes                                           */
  /* ================================================================== */

  function aviso(ch) {
    vaciar($("msg"), [
      "⛔ No se puede guardar: ese día ya tiene a ",
      el("b", {}, ch.c.nombre),
      " de " + ch.v.ini + " a " + (ch.v.fin || L.mas1h(ch.v.ini)) + ". Para cambiar esa cita, ve a su ficha: ",
      el("button", { type: "button", class: "s", data: { open: ch.c.id } }, "Abrir ficha de " + ch.c.nombre),
    ]);
  }

  function leerForm() {
    return { fe: $("vf").value, i: $("vi").value, fi: $("ve").value, s: $("vs").value.trim(), p: $("vp").value };
  }

  function abrirCierre(f, opener) {
    cierre = f;
    const s = L.summ(L.citasDe(D, f));
    $("mt").textContent = "Cerrar el día " + L.fmt(f);
    $("mr").textContent =
      s.n + (s.n === 1 ? " cita" : " citas") + " · cobrado " + s.tot.toFixed(2) +
      ". Descarga el resumen para guardarlo; al hacerlo el día queda cerrado.";
    $("mm").textContent = "";
    abrioModal = opener || document.activeElement;
    $("mod").hidden = false;
    $("appRaiz").inert = true;
    $("mx").focus();
  }

  function cerrarModal() {
    $("mod").hidden = true;
    $("appRaiz").inert = false;
    if (abrioModal && abrioModal.focus) abrioModal.focus();
  }

  function cerrarOk() {
    D.cerrados[cierre] = true;
    D.hist[cierre] = L.summ(L.citasDe(D, cierre));
    save();
    $("mm").textContent = "✓ Día cerrado. Guarda el archivo en tu carpeta de Drive u OneDrive.";
    renderBan();
  }

  function abrirWa(c, txt) {
    const r = L.telWa(c.tel, D.ajustes.prefijo);
    if (!r.ok) {
      avisar(c.nombre + ": " + r.error);
      return;
    }
    // noopener/noreferrer: WhatsApp no recibe acceso a esta ventana ni la dirección de la app.
    window.open(L.urlWa(r.num, txt), "_blank", "noopener,noreferrer");
  }

  function nombreArchivo(s) {
    return (
      String(s || "cliente")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "cliente"
    );
  }

  /* ================================================================== */
  /* Acciones                                                            */
  /* ================================================================== */

  function act(a, b) {
    const c = b.dataset.c ? byId(b.dataset.c) : null;
    let v = null;
    if (c && b.dataset.v)
      v = c.visitas.filter(function (x) {
        return x.id === b.dataset.v;
      })[0] || null;
    if (a === "dia") {
      agF = b.dataset.f;
      renderHoy();
      return;
    }
    if (a === "cierreDia") return abrirCierre(b.dataset.f, b);
    if (a === "svSave") {
      const out = L.parseServicios($("svt").value);
      if (!out.length) {
        $("svm").textContent = "No hay servicios válidos.";
        return;
      }
      D.servicios = out;
      save();
      $("svm").textContent = "✓ Guardado (" + out.length + ")";
      renderFicha();
      return;
    }
    if (!c) return;
    if ((a === "adv" || a === "canc" || a === "nov" || a === "wa" || a === "ev" || a === "dv") && !v) return;
    if (a === "adv") {
      if (L.est(v) === "pend") v.est = "silla";
      else {
        v.est = "fin";
        c.ult = L.maxStr(c.ult, v.fecha);
      }
      save();
      renderAll();
      return;
    }
    if (a === "canc" || a === "nov") {
      v.est = a;
      save();
      renderAll();
      return;
    }
    if (a === "wa") return abrirWa(c, L.textoRecordatorio(c, v));
    if (a === "waRec") {
      if (!c.consPromo) return avisar("Este cliente no ha aceptado avisos promocionales.");
      return abrirWa(c, L.textoPromo(c));
    }
    if (a === "exp") {
      if (!window.confirm("Se descargará un archivo SIN cifrar con todos los datos de " + c.nombre + " para entregárselo. ¿Continuar?")) return;
      descarga("datos-" + nombreArchivo(c.nombre) + "-" + hoy() + ".json", JSON.stringify(L.exportarCliente(c), null, 2), "application/json");
      return;
    }
    if (a === "ev") {
      const id = b.dataset.v;
      if (pe !== id) {
        pe = id;
        pen = 1;
      } else if (pen === 1) pen = 2;
      else {
        edV = id;
        pe = null;
        pen = 0;
      }
      pd = null;
      renderFicha();
      return;
    }
    if (a === "dv") {
      const id2 = b.dataset.v;
      if (pd !== id2) {
        pd = id2;
        pe = null;
        pen = 0;
        renderFicha();
        return;
      }
      c.visitas = c.visitas.filter(function (x) {
        return x.id !== id2;
      });
      pd = null;
      save();
      renderAll();
      return;
    }
    if (a === "cancv") {
      edV = null;
      renderFicha();
      return;
    }
    if (a === "addv" || a === "savev") {
      const d = leerForm();
      const err = L.validarCita(d, hoy(), L.maxF());
      if (err) {
        $("msg").textContent = err;
        return;
      }
      const ch = L.choque(D, d.fe, d.i, d.fi, a === "savev" ? edV : null);
      if (ch) return aviso(ch);
      const precio = d.p === "" ? "" : String(Math.round(Number(d.p) * 100) / 100);
      if (a === "addv") {
        c.visitas.push({ id: L.nuevoId("v"), fecha: d.fe, ini: d.i, fin: d.fi, servicio: d.s, precio: precio, est: "pend" });
      } else {
        const old = c.visitas.filter(function (x) {
          return x.id === edV;
        })[0];
        if (!old) return;
        old.fecha = d.fe;
        old.ini = d.i;
        old.fin = d.fi;
        old.servicio = d.s;
        old.precio = precio;
        edV = null;
      }
      save();
      agF = d.fe;
      renderAll();
      return;
    }
    if (a === "del") {
      if (borrar === c.id) {
        D.clientes = D.clientes.filter(function (x) {
          return x.id !== c.id;
        });
        sel = null;
        borrar = null;
        save();
        renderAll();
        renderInactivos();
      } else {
        borrar = c.id;
        renderFicha();
      }
    }
  }

  function nuevo(nombre) {
    const c = {
      id: L.nuevoId("c"),
      nombre: (nombre || "Cliente nuevo").slice(0, L.LIMITES.nombre),
      tel: "",
      notas: "",
      alergias: "",
      consSalud: "",
      consPromo: "",
      creado: hoy(),
      ult: null,
      visitas: [],
    };
    D.clientes.push(c);
    save();
    sel = c.id;
    borrar = null;
    edV = null;
    pe = null;
    pd = null;
    renderAll();
    const n = $("fn");
    if (n) {
      n.focus();
      n.select();
    }
  }

  /* ---- Importar copias ---- */
  async function leerArchivo(fl) {
    if (fl.size > 30 * 1024 * 1024) return estado("El archivo es demasiado grande.");
    let n;
    try {
      n = JSON.parse(await fl.text());
    } catch (e) {
      return estado("Archivo no válido: no es una copia de la peluquería.");
    }
    if (C.esSobre(n)) {
      sobreImportado = n;
      $("impForm").hidden = false;
      $("impSec").value = "";
      $("impSec").focus();
      estado("Copia cifrada: escribe su clave.");
      return;
    }
    if (n && n.formato === "peluqueria-datos-cliente")
      return estado("Ese archivo son los datos de un solo cliente (para entregar), no una copia completa.");
    await importar(n, false);
  }

  async function importar(n, cifrada) {
    const r = L.sanearDatos(n);
    if (!r.ok) {
      estado("Archivo no válido. " + r.errores.slice(0, 3).join(" · "));
      return;
    }
    const msg =
      "La copia tiene " + r.datos.clientes.length + " clientes" + (cifrada ? " (estaba cifrada)" : "") + ".\n" +
      "Va a SUSTITUIR los datos actuales (" + D.clientes.length + " clientes).\n" +
      "Antes se descargará una copia de lo que hay ahora, por si acaso." +
      (r.errores.length ? "\n\nOjo: se han corregido o descartado " + r.errores.length + " datos dañados o sospechosos." : "") +
      "\n\n¿Continuar?";
    if (!window.confirm(msg)) {
      estado("Carga cancelada. No se ha cambiado nada.");
      return;
    }
    await bajar();
    const d = r.datos;
    d.clientes.forEach(function (c) {
      if (!c.creado) c.creado = hoy();
    });
    L.purgar(d, hoy());
    D = d;
    sel = null;
    edV = null;
    await save();
    $("svt").value = L.textoServicios(D.servicios);
    renderAll();
    renderAjustes();
    estado("✓ Copia cargada (" + D.clientes.length + " clientes)." + (seg.modo === "cifrado" ? " Se ha vuelto a cifrar con tu clave actual." : ""));
  }

  /* ================================================================== */
  /* Eventos                                                             */
  /* ================================================================== */

  document.addEventListener("click", function (e) {
    if (!desbloqueado) return;
    const b = e.target.closest("button");
    const r = e.target.closest("[data-open]");
    if (b && b.dataset.a) {
      const clave = { a: b.dataset.a, c: b.dataset.c, v: b.dataset.v, f: b.dataset.f };
      act(b.dataset.a, b);
      reenfocar(clave);
      return;
    }
    if (b && b.id) {
      const id = b.id;
      if (id === "nuevo") {
        nuevo($("q").value.trim());
        $("q").value = "";
        return;
      }
      if (id === "cerrar") return abrirCierre(agF, b);
      if (id === "bloq") return bloquear();
      if (id === "ant" || id === "sig") {
        agF = L.sumarDias(agF, id === "sig" ? 1 : -1);
        renderHoy();
        return;
      }
      if (id === "hoyb") {
        agF = hoy();
        renderHoy();
        return;
      }
      if (id === "actauto") return activarAuto();
      if (id === "bkd") return bajar();
      if (id === "resv" || id === "resx") {
        const ym = L.RE_MES.test($("mes").value) ? $("mes").value : hoy().slice(0, 7);
        const rs = L.resumenMes(D, ym);
        if (id === "resx") return descarga("peluqueria-mes-" + ym + ".csv", L.csvMes(rs), "text/csv;charset=utf-8");
        $("resu").className = "";
        vaciar($("resu"), [
          "Citas: ", el("b", {}, String(rs.tot.n)),
          " · Hechas: ", el("b", {}, String(rs.tot.fin)),
          " · Cobrado: ", el("b", {}, rs.tot.tot.toFixed(2)),
          " · Canceladas: ", el("b", {}, String(rs.tot.canc)),
          " · No vinieron: ", el("b", {}, String(rs.tot.nov)),
        ]);
        return;
      }
      if (id === "mz") return cerrarModal();
      if (id === "mx") {
        descarga("peluqueria-" + cierre + ".csv", L.csvDia(D, cierre), "text/csv;charset=utf-8");
        return cerrarOk();
      }
      if (id === "mn") {
        descarga("peluqueria-" + cierre + ".txt", L.txtDia(D, cierre), "text/plain;charset=utf-8");
        return cerrarOk();
      }
      if (id === "mc") {
        bajar().then(cerrarOk);
        return;
      }
      if (id === "segCambiar")
        return mostrarEntrar(function () {
          mostrarCrear({ cancelable: true });
        });
      if (id === "segCifrar")
        return mostrarEntrar(function () {
          mostrarCrear({ aCifrado: true, cancelable: true });
        });
      if (id === "segCodigo")
        return mostrarEntrar(async function () {
          msgBloqueo("Generando código…");
          await save();
          const codigo = C.generarCodigo();
          if (seg.modo === "cifrado") {
            sobre = await C.recambiar(sobre, dek, null, codigo);
            A.guardarSobre(sobre);
          } else {
            seg.rec = await C.crearHuella(C.normalizarCodigo(codigo));
            A.guardarSeg(seg);
          }
          mostrarCodigo(codigo);
        });
      if (id === "impCancel") {
        sobreImportado = null;
        $("impForm").hidden = true;
        estado("Carga cancelada.");
        return;
      }
    }
    if (r) {
      sel = r.dataset.open;
      borrar = null;
      pe = null;
      pen = 0;
      pd = null;
      edV = null;
      renderLista();
      renderFicha();
      const fn = $("fn");
      if (b && fn) fn.focus();
    }
  });

  /** Tras redibujar, devuelve el foco al botón equivalente (uso con teclado). */
  function reenfocar(k) {
    if (document.activeElement && document.activeElement !== document.body && document.contains(document.activeElement)) return;
    const sel2 = Object.keys(k)
      .filter(function (x) {
        return k[x];
      })
      .map(function (x) {
        return "[data-" + x + '="' + CSS.escape(k[x]) + '"]';
      })
      .join("");
    const b = document.querySelector("button" + sel2);
    if (b) b.focus();
  }

  // Botones de la pantalla de bloqueo (funcionan también bloqueado).
  $("pnlEntrar").addEventListener("submit", function (e) {
    e.preventDefault();
    onEntrar();
  });
  $("pnlCrear").addEventListener("submit", function (e) {
    e.preventDefault();
    onCrear();
  });
  $("pnlRecuperar").addEventListener("submit", function (e) {
    e.preventDefault();
    onRecuperar();
  });
  $("pnlAntiguo").addEventListener("submit", function (e) {
    e.preventDefault();
    onAntiguo();
  });
  $("entOlv").addEventListener("click", function () {
    mostrarPanel("pnlRecuperar", "recSec");
  });
  $("entCancel").addEventListener("click", function () {
    flujo = null;
    ocultarBloqueo();
  });
  $("creCancel").addEventListener("click", function () {
    ocultarBloqueo();
  });
  $("recVolver").addEventListener("click", function () {
    mostrarEntrar(flujo);
  });
  $("recBorrar").addEventListener("click", borrarTodo);
  $("antBorrar").addEventListener("click", borrarTodo);
  $("codOk").addEventListener("change", function () {
    $("codSeguir").disabled = !this.checked;
  });
  $("codSeguir").addEventListener("click", function () {
    if (desbloqueado) {
      ocultarBloqueo();
      renderAjustes();
    } else desbloquear();
  });
  document.querySelectorAll("input[name=modo]").forEach(function (r) {
    r.addEventListener("change", actualizarAyudaCrear);
  });
  $("impForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!sobreImportado) return;
    estado("Abriendo la copia…");
    let r;
    try {
      r = await C.abrirSobre(sobreImportado, $("impSec").value);
    } catch (x) {
      estado("Clave o código incorrecto para esa copia.");
      return;
    }
    $("impForm").hidden = true;
    sobreImportado = null;
    await importar(r.datos, true);
  });

  document.addEventListener("keydown", function (e) {
    ultimaActividad = Date.now();
    if (e.key === "Escape" && !$("mod").hidden) return cerrarModal();
    if (!desbloqueado) return;
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && $("bloqueo").hidden) {
      e.preventDefault();
      $("q").focus();
    }
  });
  document.addEventListener("pointerdown", function () {
    ultimaActividad = Date.now();
  });

  document.addEventListener("change", function (e) {
    if (!desbloqueado) return;
    const t = e.target;
    if (t.id === "bkf") {
      const fl = t.files[0];
      t.value = "";
      if (fl) leerArchivo(fl);
      return;
    }
    if (t.id === "vsv") {
      const s = D.servicios[t.value];
      if (!s) return;
      $("vs").value = s.n;
      $("vp").value = s.p;
      if ($("vi").value) $("ve").value = L.sumaMin($("vi").value, s.m);
      return;
    }
    if (t.id === "autoB") {
      D.ajustes.autoBloqueoMin = Number(t.value);
      save();
      return;
    }
    if (t.id === "pref") {
      if (/^\d{1,4}$/.test(t.value)) {
        D.ajustes.prefijo = t.value;
        save();
      } else t.value = D.ajustes.prefijo;
      return;
    }
    const c = sel ? byId(sel) : null;
    if (!c) return;
    if (t.id === "fcs") {
      if (t.checked) c.consSalud = hoy();
      else {
        if (c.alergias && !window.confirm("Si el cliente retira su consentimiento, se borra lo anotado sobre alergias. ¿Continuar?")) {
          t.checked = true;
          return;
        }
        c.consSalud = "";
        c.alergias = "";
      }
      save();
      renderFicha();
      $("fcs").focus();
      return;
    }
    if (t.id === "fcp") {
      c.consPromo = t.checked ? hoy() : "";
      save();
      renderFicha();
      $("fcp").focus();
    }
  });

  document.addEventListener("input", function (e) {
    if (!desbloqueado) return;
    ultimaActividad = Date.now();
    const id = e.target.id;
    if (id === "ag") {
      if (L.esFecha(e.target.value)) {
        agF = e.target.value;
        renderHoy();
      }
      return;
    }
    if (id === "vi") {
      const s = D.servicios[$("vsv").value];
      if (L.esHora(e.target.value)) $("ve").value = s ? L.sumaMin(e.target.value, s.m) : L.mas1h(e.target.value);
      return;
    }
    const c = sel ? byId(sel) : null;
    if (!c) return;
    if (id === "fn") {
      c.nombre = e.target.value;
      saveSuave();
      renderLista();
      renderHoy();
    }
    if (id === "ft") {
      c.tel = e.target.value;
      saveSuave();
      renderLista();
    }
    if (id === "fo") {
      c.notas = e.target.value;
      $("foSalud").hidden = !L.pareceSalud(c.notas);
      saveSuave();
    }
    if (id === "fa" && c.consSalud) {
      c.alergias = e.target.value;
      saveSuave();
    }
  });

  $("q").addEventListener("input", function () {
    if (desbloqueado) renderLista();
  });
  $("q").addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || !desbloqueado) return;
    const q = norm($("q").value.trim());
    if (!q) return;
    const l = D.clientes.filter(function (c) {
      return norm(c.nombre).indexOf(q) > -1;
    });
    if (l.length === 1 || (l.length && norm(l[0].nombre) === q)) {
      sel = l[0].id;
      renderLista();
      renderFicha();
    } else if (!l.length) {
      nuevo($("q").value.trim());
      $("q").value = "";
      renderLista();
    }
  });

  // Guardar antes de cerrar la pestaña.
  window.addEventListener("pagehide", function () {
    if (desbloqueado && seg && seg.modo !== "cifrado" && D) {
      try {
        A.guardarPlano(D);
      } catch (e) {
        /* nada más que hacer */
      }
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && desbloqueado) save();
  });

  // Bloqueo automático por inactividad.
  setInterval(function () {
    if (!desbloqueado || !D || !D.ajustes.autoBloqueoMin) return;
    if (Date.now() - ultimaActividad > D.ajustes.autoBloqueoMin * 60000) bloquear();
  }, 20000);

  async function reconectarCopia() {
    if (auto) return;
    try {
      auto = await A.leerManejador();
      if (!auto) return;
      if ((await auto.queryPermission({ mode: "readwrite" })) === "granted") escribirAuto();
      else estado("Pulsa «Activar copia automática» para reconectar " + auto.name);
    } catch (e) {
      /* el navegador no lo permite */
    }
  }

  /* ================================================================== */
  /* Arranque                                                            */
  /* ================================================================== */

  function arrancar() {
    seg = A.leerSeg();
    if (seg && seg.modo === "cifrado") sobre = A.leerSobre();
    if (seg && seg.modo === "cifrado" && !sobre) {
      // Configuración sin datos cifrados: algo se borró. Empezar limpio.
      seg = null;
    }
    if (!seg) {
      if (A.pinAntiguo()) mostrarPanel("pnlAntiguo", "antSec");
      else mostrarCrear({ inicial: true });
    } else mostrarEntrar();

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("sw.js").catch(function () {
        /* sin modo sin conexión: la app funciona igual */
      });
    }
  }

  arrancar();
})();
