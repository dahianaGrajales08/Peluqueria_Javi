/*
 * Pruebas del cifrado (Web Crypto en Node). Se usan menos iteraciones
 * para que vayan rápidas; la aplicación usa 600 000.   npm test
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../sitio/app/js/cripto.js");

const IT = 1000;
const DATOS = { clientes: [{ id: "c1", nombre: "Ana", alergias: "PPD", visitas: [] }] };

test("crea sobre cifrado sin texto legible y lo abre con la clave", async function () {
  const codigo = C.generarCodigo();
  const { sobre } = await C.crearSobre(DATOS, "tijeras rojas mayor", codigo, IT);
  const txt = JSON.stringify(sobre);
  assert.ok(!txt.includes("Ana") && !txt.includes("PPD"));
  assert.ok(C.esSobre(sobre));
  const r = await C.abrirSobre(sobre, "tijeras rojas mayor");
  assert.deepEqual(r.datos, DATOS);
  assert.equal(r.via, "clave");
});

test("el código de recuperación abre los datos (aunque se escriba distinto)", async function () {
  const codigo = C.generarCodigo();
  assert.match(codigo, /^([A-HJKMNP-Z2-9]{4}-){5}[A-HJKMNP-Z2-9]{4}$/);
  const { sobre } = await C.crearSobre(DATOS, "tijeras rojas mayor", codigo, IT);
  const escrito = codigo.toLowerCase().replace(/-/g, " ");
  const r = await C.abrirSobre(sobre, escrito);
  assert.equal(r.via, "recuperacion");
  assert.deepEqual(r.datos, DATOS);
});

test("clave incorrecta o datos manipulados = error", async function () {
  const { sobre } = await C.crearSobre(DATOS, "tijeras rojas mayor", C.generarCodigo(), IT);
  await assert.rejects(C.abrirSobre(sobre, "otra clave cualquiera"), /secreto/);
  const roto = JSON.parse(JSON.stringify(sobre));
  const b = Buffer.from(roto.datos.ct, "base64");
  b[0] ^= 1;
  roto.datos.ct = b.toString("base64");
  await assert.rejects(C.abrirSobre(roto, "tijeras rojas mayor"), "AES-GCM detecta manipulación");
  await assert.rejects(C.abrirSobre({ formato: "otro" }, "x"), /formato/);
});

test("cambiar clave conserva los datos y anula la clave vieja", async function () {
  const codigo = C.generarCodigo();
  const { sobre, dek } = await C.crearSobre(DATOS, "clave vieja larga", codigo, IT);
  const nuevoCod = C.generarCodigo();
  const s2 = await C.recambiar(sobre, dek, "clave nueva larga", nuevoCod, IT);
  assert.deepEqual((await C.abrirSobre(s2, "clave nueva larga")).datos, DATOS);
  await assert.rejects(C.abrirSobre(s2, "clave vieja larga"));
  await assert.rejects(C.abrirSobre(s2, codigo), "el código viejo ya no sirve");
  assert.deepEqual((await C.abrirSobre(s2, nuevoCod)).datos, DATOS);
});

test("sellar usa un IV nuevo cada vez", async function () {
  const { sobre, dek } = await C.crearSobre(DATOS, "tijeras rojas mayor", C.generarCodigo(), IT);
  const iv1 = sobre.datos.iv;
  await C.sellar(sobre, dek, DATOS);
  assert.notEqual(sobre.datos.iv, iv1);
});

test("huella de PIN con sal: distinta cada vez y comprobable", async function () {
  const h1 = await C.crearHuella("4826", IT);
  const h2 = await C.crearHuella("4826", IT);
  assert.notEqual(h1.huella, h2.huella, "sal distinta");
  assert.ok(await C.comprobarHuella("4826", h1));
  assert.ok(!(await C.comprobarHuella("4827", h1)));
  assert.ok(!(await C.comprobarHuella("4826", null)));
  assert.equal(C.ITER, 600000);
});
