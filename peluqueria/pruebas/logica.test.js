/*
 * Pruebas de las funciones críticas: solapes, fechas/horas, importación,
 * CSV, teléfonos y protección de datos.   npm test
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../sitio/app/js/logica.js");

function datos(clientes) {
  const d = L.datosVacios();
  d.clientes = clientes;
  return d;
}
function cli(id, visitas, extra) {
  return Object.assign({ id: id, nombre: "Cliente " + id, tel: "", notas: "", visitas: visitas || [] }, extra || {});
}

test("solapes: detecta choques y respeta citas contiguas", function () {
  const D = datos([cli("c1", [{ id: "v1", fecha: "2026-12-20", ini: "10:00", fin: "10:30", est: "pend" }])]);
  assert.ok(L.choque(D, "2026-12-20", "10:15", "10:45", null), "solape parcial");
  assert.ok(L.choque(D, "2026-12-20", "09:30", "11:00", null), "la envuelve");
  assert.ok(L.choque(D, "2026-12-20", "10:05", "10:10", null), "dentro");
  assert.equal(L.choque(D, "2026-12-20", "10:30", "11:00", null), null, "empieza cuando acaba");
  assert.equal(L.choque(D, "2026-12-20", "09:30", "10:00", null), null, "acaba cuando empieza");
  assert.equal(L.choque(D, "2026-12-21", "10:00", "10:30", null), null, "otro día");
  assert.equal(L.choque(D, "2026-12-20", "10:00", "10:30", "v1"), null, "se ignora a sí misma al editar");
});

test("solapes: canceladas y no vino no bloquean; sin fin = 1 hora", function () {
  const D = datos([
    cli("c1", [
      { id: "v1", fecha: "2026-12-20", ini: "10:00", fin: "11:00", est: "canc" },
      { id: "v2", fecha: "2026-12-20", ini: "12:00", fin: "13:00", est: "nov" },
      { id: "v3", fecha: "2026-12-20", ini: "16:00", fin: "", est: "pend" },
    ]),
  ]);
  assert.equal(L.choque(D, "2026-12-20", "10:00", "11:00", null), null);
  assert.equal(L.choque(D, "2026-12-20", "12:00", "13:00", null), null);
  assert.ok(L.choque(D, "2026-12-20", "16:45", "17:00", null), "sin fin ocupa 1 h");
  assert.equal(L.choque(D, "2026-12-20", "17:00", "17:30", null), null);
});

test("fechas y horas: validación estricta", function () {
  assert.ok(L.esFecha("2026-02-28"));
  assert.ok(L.esFecha("2028-02-29"), "bisiesto");
  assert.ok(!L.esFecha("2026-02-29"));
  assert.ok(!L.esFecha("2026-13-01"));
  assert.ok(!L.esFecha("2026-1-1"));
  assert.ok(!L.esFecha('2026-01-01"><img'));
  assert.ok(L.esHora("00:00") && L.esHora("23:59"));
  assert.ok(!L.esHora("24:00") && !L.esHora("9:00") && !L.esHora("10:60"));
  assert.equal(L.sumaMin("23:30", 45), "00:15");
  assert.equal(L.mas1h("10:30"), "11:30");
  assert.equal(L.fmt("2026-12-05"), "05/12/2026");
  assert.equal(L.lunesDe("2026-12-20"), "2026-12-14", "domingo → lunes anterior");
  assert.equal(L.sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(L.diasDesde("2026-12-01", "2026-12-16"), 15);
});

test("validarCita: reglas de siempre", function () {
  const hoy = "2026-12-16";
  const max = "2027-02-16";
  const ok = { fe: "2026-12-20", i: "10:00", fi: "10:30", s: "Corte", p: "15" };
  assert.equal(L.validarCita(ok, hoy, max), null);
  assert.match(L.validarCita(Object.assign({}, ok, { fe: "" }), hoy, max), /Falta el día/);
  assert.match(L.validarCita(Object.assign({}, ok, { fe: "2026-12-15" }), hoy, max), /pasados/);
  assert.match(L.validarCita(Object.assign({}, ok, { fe: "2027-03-01" }), hoy, max), /dos meses/);
  assert.match(L.validarCita(Object.assign({}, ok, { i: "" }), hoy, max), /inicio/);
  assert.match(L.validarCita(Object.assign({}, ok, { fi: "" }), hoy, max), /fin/);
  assert.match(L.validarCita(Object.assign({}, ok, { fi: "09:00" }), hoy, max), /posterior/);
  assert.match(L.validarCita(Object.assign({}, ok, { p: "-3" }), hoy, max), /precio/);
  assert.equal(L.validarCita(Object.assign({}, ok, { p: "" }), hoy, max), null, "precio opcional");
});

test("maxF: dos meses desde hoy", function () {
  assert.equal(L.maxF(new Date(2026, 11, 16, 12)), "2027-02-16");
});

test("CSV: neutraliza inyección de fórmulas", function () {
  assert.equal(L.celdaCsv("=1+1"), "\"'=1+1\"");
  assert.equal(L.celdaCsv("+34 600"), "\"'+34 600\"");
  assert.equal(L.celdaCsv("-5"), "\"'-5\"");
  assert.equal(L.celdaCsv("@SUM(A1)"), "\"'@SUM(A1)\"");
  assert.equal(L.celdaCsv("\tx"), "\"'\tx\"");
  assert.equal(L.celdaCsv("\rx"), "\"'\rx\"");
  assert.equal(L.celdaCsv("＝1+1"), "\"'＝1+1\"", "signo igual de ancho completo");
  assert.equal(L.celdaCsv('di "hola"'), '"di ""hola"""', "comillas dobladas");
  assert.equal(L.celdaCsv(15), '"15"', "los números no se tocan");
  assert.equal(L.celdaCsv(null), '""');
  assert.equal(L.celdaCsv("Corte"), '"Corte"');
});

test("CSV del día: sin alergias, con total y BOM para Excel", function () {
  const D = datos([
    cli("c1", [{ id: "v1", fecha: "2026-12-20", ini: "10:00", fin: "10:30", servicio: "=HYPERLINK()", precio: "15", est: "fin" }], {
      tel: "+34 600 000 000",
      notas: "rubio 9.1",
      alergias: "PPD",
      consSalud: "2026-12-01",
    }),
    cli("c2", [{ id: "v2", fecha: "2026-12-20", ini: "11:00", fin: "11:30", servicio: "Barba", precio: "10", est: "canc" }]),
  ]);
  const csv = L.csvDia(D, "2026-12-20");
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(!csv.includes("PPD"), "las alergias no salen en el CSV");
  assert.ok(!csv.includes("Notas"), "las notas tampoco (minimización)");
  assert.ok(csv.includes("\"'=HYPERLINK()\""));
  assert.ok(csv.includes("\"'+34 600 000 000\""), "el + del teléfono no se convierte en fórmula");
  assert.ok(csv.includes('"TOTAL COBRADO";"15.00"'));
  assert.equal(csv.split("\r\n").length, 4);
});

test("resumen mensual: combina días cerrados y abiertos", function () {
  const D = datos([
    cli("c1", [
      { id: "v1", fecha: "2026-12-20", ini: "10:00", fin: "10:30", precio: "15", est: "fin" },
      { id: "v2", fecha: "2026-12-21", ini: "10:00", fin: "10:30", precio: "10", est: "nov" },
      { id: "v3", fecha: "2027-01-02", ini: "10:00", fin: "10:30", precio: "99", est: "fin" },
    ]),
  ]);
  D.hist["2026-12-05"] = { n: 3, fin: 2, tot: 40, canc: 1, nov: 0 };
  const r = L.resumenMes(D, "2026-12");
  assert.deepEqual(r.tot, { n: 5, fin: 3, tot: 55, canc: 1, nov: 1 });
  assert.equal(r.filas.length, 3);
  assert.ok(L.csvMes(r).includes('"TOTAL";"5";"3";"55.00";"1";"1"'));
});

test("teléfonos para WhatsApp: España e internacionales", function () {
  assert.deepEqual(L.telWa("612 345 678", "34"), { ok: true, num: "34612345678" });
  assert.deepEqual(L.telWa("+44 7700 900123", "34"), { ok: true, num: "447700900123" });
  assert.deepEqual(L.telWa("0033 6 12 34 56 78", "34"), { ok: true, num: "33612345678" });
  assert.deepEqual(L.telWa("34612345678", "34"), { ok: true, num: "34612345678" }, "ya con prefijo");
  assert.deepEqual(L.telWa("612345678", "351"), { ok: true, num: "351612345678" }, "prefijo configurable");
  assert.equal(L.telWa("", "34").ok, false);
  assert.equal(L.telWa("123", "34").ok, false);
  assert.equal(L.telWa("+1234567890123456", "34").ok, false, "más de 15 cifras");
  assert.equal(L.urlWa("34612345678", "Hola & adiós"), "https://wa.me/34612345678?text=Hola%20%26%20adi%C3%B3s");
});

test("importación: acepta copias de la versión anterior", function () {
  const antigua = {
    clientes: [{ id: "c1734000000000", nombre: "Ana", tel: "600111222", notas: "rubio", ult: "2026-11-01",
      visitas: [
        { id: "v1734000000000", fecha: "2026-12-20", ini: "10:00", fin: "10:30", servicio: "Corte", precio: "15", est: "pend" },
        { id: "v1734000000001", fecha: "2026-11-01", ini: "", fin: "", servicio: "Tinte", precio: 35 },
      ] }],
    servicios: [{ n: "Corte", p: 15, m: 30 }],
    hist: { "2026-11-30": { n: 2, fin: 2, tot: 30, canc: 0, nov: 0 } },
    cerrados: { "2026-11-30": true },
  };
  const r = L.sanearDatos(antigua);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errores, []);
  const c = r.datos.clientes[0];
  assert.equal(c.nombre, "Ana");
  assert.equal(c.visitas[1].est, "fin", "sin estado = hecha (como antes)");
  assert.equal(c.visitas[1].precio, "35");
  assert.equal(r.datos.cerrados["2026-11-30"], true);
  assert.deepEqual(r.datos.ajustes, { prefijo: "34", autoBloqueoMin: 30 });
});

test("importación: descarta y sanea contenido malicioso", function () {
  const malo = JSON.parse(
    '{"__proto__":{"contaminado":true},"clientes":[{"id":"c1\\" onmouseover=\\"x","nombre":"<script>alert(1)</script>","tel":{"x":1},"notas":"ok","extra":"descartar",' +
      '"visitas":[{"id":"v1","fecha":"2026-12-20","ini":"10:00\\"><img>","fin":"11:00"},' +
      '{"id":"v2","fecha":"2026-12-20","ini":"12:00","fin":"12:30","precio":"1e99","est":"pend"},' +
      '{"id":"v3","fecha":"2026-12-20","ini":"13:00","fin":"13:30","est":"hackeado"},' +
      '{"id":"v4","fecha":"2026-12-21","ini":"10:00","fin":"10:30","est":"pend"}]}],' +
      '"cerrados":{"2026-12-01":"si","2026-12-02":true},"hist":{"<b>":{"n":1}}}'
  );
  // Se añaden 40 clientes correctos: un archivo casi todo roto se rechaza
  // entero (prueba siguiente); uno con pocas anomalías se sanea.
  for (let i = 0; i < 40; i++) malo.clientes.push(cli("ok" + i));
  const r = L.sanearDatos(malo);
  assert.equal(r.ok, true, JSON.stringify(r.errores));
  assert.equal(({}).contaminado, undefined, "sin contaminación de prototipo");
  const c = r.datos.clientes[0];
  assert.match(c.id, /^[A-Za-z0-9_-]+$/, "id regenerado");
  assert.equal(c.nombre, "<script>alert(1)</script>", "se guarda como texto; la vista usa textContent");
  assert.equal(c.tel, "", "tipo incorrecto → vacío");
  assert.equal(c.extra, undefined, "campos desconocidos fuera");
  assert.deepEqual(c.visitas.map((v) => v.id), ["v2", "v4"], "horas y estados inválidos descartados");
  assert.equal(c.visitas[0].precio, "", "precio absurdo anulado");
  assert.deepEqual(r.datos.cerrados, { "2026-12-02": true });
  assert.deepEqual(r.datos.hist, {});
  assert.ok(r.errores.length >= 5);
});

test("importación: rechaza archivos que no son copias", function () {
  assert.equal(L.sanearDatos(null).ok, false);
  assert.equal(L.sanearDatos([]).ok, false);
  assert.equal(L.sanearDatos({ hola: 1 }).ok, false);
  const basura = { clientes: Array.from({ length: 20 }, () => "x") };
  assert.equal(L.sanearDatos(basura).ok, false, "demasiados errores = archivo dañado");
  const casiTodoRoto = { clientes: [{ id: "c1", nombre: "x", visitas: Array.from({ length: 8 }, (_, i) => ({ id: "v" + i, fecha: "2026-99-99" })) }] };
  assert.equal(L.sanearDatos(casiTodoRoto).ok, false);
});

test("importación: ids repetidos se separan", function () {
  const r = L.sanearDatos({ clientes: [cli("c1"), cli("c1")] });
  assert.notEqual(r.datos.clientes[0].id, r.datos.clientes[1].id);
});

test("servicios: lectura del texto nombre;precio;minutos", function () {
  const s = L.parseServicios("Corte;15;30\nTinte;35,5;60\n;5;5\nMalo;x;10\nNeg;-1;10\nLargo;10;9999");
  assert.deepEqual(s, [{ n: "Corte", p: 15, m: 30 }, { n: "Tinte", p: 35.5, m: 60 }]);
  assert.equal(L.textoServicios(s), "Corte;15;30\nTinte;35.5;60");
});

test("protección de datos: aviso de salud, inactivos, exportación y purga", function () {
  assert.ok(L.pareceSalud("tiene ALERGIA al tinte"));
  assert.ok(L.pareceSalud("dermatitis"));
  assert.ok(!L.pareceSalud("rubio ceniza 9.1"));
  const D = datos([
    cli("viejo", [{ id: "v1", fecha: "2022-01-10", ini: "10:00", fin: "10:30", est: "fin" }]),
    cli("nuevo", [{ id: "v2", fecha: "2026-11-10", ini: "10:00", fin: "10:30", est: "fin" }]),
    cli("viejoConCita", [{ id: "v3", fecha: "2026-12-20", ini: "10:00", fin: "10:30", est: "pend" }], { ult: "2021-01-01" }),
  ]);
  assert.deepEqual(L.inactivos(D, "2026-12-16", 1095).map((c) => c.id), ["viejo"]);
  const e = L.exportarCliente(Object.assign(D.clientes[0], { alergias: "PPD", consSalud: "2025-01-01" }));
  assert.equal(e.alergias, "PPD");
  assert.equal(e.citas.length, 1);
  D.cerrados["2022-01-10"] = true;
  L.purgar(D, "2026-12-16");
  assert.equal(D.clientes[0].visitas.length, 0, "días cerrados se purgan");
  assert.equal(D.clientes[2].visitas.length, 1, "citas futuras se conservan");
});

test("PIN y clave: fortaleza mínima y espera creciente", function () {
  assert.match(L.validarSecreto("pin", "12"), /entre 4 y 8/);
  assert.match(L.validarSecreto("pin", "1111"), /fácil/);
  assert.match(L.validarSecreto("pin", "1234"), /fácil/);
  assert.equal(L.validarSecreto("pin", "4826", "4826"), null);
  assert.match(L.validarSecreto("pin", "4826", "4827"), /no coinciden/);
  assert.match(L.validarSecreto("cifrado", "corta"), /10 caracteres/);
  assert.match(L.validarSecreto("cifrado", "aaaaaaaaaaaa"), /repetido/);
  assert.equal(L.validarSecreto("cifrado", "tijeras rojas mayor"), null);
  assert.equal(L.esperaTrasFallos(2), 0);
  assert.equal(L.esperaTrasFallos(3), 30000);
  assert.equal(L.esperaTrasFallos(4), 60000);
  assert.equal(L.esperaTrasFallos(20), 15 * 60000, "máximo 15 min");
});

test("ids únicos aunque se creen en el mismo milisegundo", function () {
  const s = new Set();
  for (let i = 0; i < 500; i++) s.add(L.nuevoId("v"));
  assert.equal(s.size, 500);
});
