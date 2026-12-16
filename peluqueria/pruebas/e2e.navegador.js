/*
 * Prueba de extremo a extremo en Chrome real (Playwright), con las cabeceras
 * de seguridad de _headers aplicadas por herramientas/servidor.js.
 *
 *   npm run prueba:navegador
 *
 * Requiere Playwright y Chrome instalados (solo en el ordenador de desarrollo;
 * no forman parte de la web publicada).
 */
"use strict";
const { spawn } = require("child_process");
const path = require("path");
const assert = require("assert");
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (e) {
  ({ chromium } = require("/opt/node-tools/node_modules/playwright"));
}

const PUERTO = 8099;
const BASE = "http://localhost:" + PUERTO;
const resultados = [];
function ok(nombre) {
  resultados.push("✓ " + nombre);
  console.log("✓ " + nombre);
}

function hpAntiguo(p) {
  const s = "pel:" + p;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return "p" + (h >>> 0);
}
function manana() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function hoyStr() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

async function nuevaPagina(navegador, problemas) {
  const ctx = await navegador.newContext({ acceptDownloads: true, serviceWorkers: "block" });
  const p = await ctx.newPage();
  p.on("console", (m) => {
    if (m.type() === "error") problemas.push(m.text());
  });
  p.on("pageerror", (e) => problemas.push("pageerror: " + e.message));
  p.on("dialog", async (d) => {
    if (d.type() === "alert") problemas.push("ALERT inesperado: " + d.message());
    await d.accept();
  });
  return { ctx, p };
}

(async function () {
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "herramientas", "servidor.js")], {
    env: Object.assign({}, process.env, { PUERTO: String(PUERTO) }),
    stdio: "ignore",
  });
  await new Promise((r) => setTimeout(r, 600));
  const navegador = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const problemas = [];
  try {
    /* ---------- 1. Alta con clave y cifrado ---------- */
    let { ctx, p } = await nuevaPagina(navegador, problemas);
    const resp = await p.goto(BASE + "/app/");
    const csp = resp.headers()["content-security-policy"];
    assert(csp && csp.includes("script-src 'self'") && !csp.includes("unsafe-inline"), "CSP de la app");
    ok("La app se sirve con CSP estricta sin 'unsafe-inline'");
    assert(await p.isVisible("#pnlCrear"));
    assert.strictEqual(await p.locator("#hoy").evaluate((n) => n.childElementCount), 0, "sin datos antes de desbloquear");
    await p.check("input[name=modo][value=cifrado]");
    await p.fill("#creSec", "corta");
    await p.fill("#creRep", "corta");
    await p.click("#creOk");
    assert((await p.textContent("#lkm")).includes("10 caracteres"));
    ok("Rechaza claves cortas");
    const CLAVE = "tijeras rojas en la calle mayor";
    await p.fill("#creSec", CLAVE);
    await p.fill("#creRep", CLAVE);
    await p.click("#creOk");
    await p.waitForSelector("#pnlCodigo:not([hidden])", { timeout: 20000 });
    const codigo = await p.textContent("#codTxt");
    assert(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/.test(codigo), "formato del código: " + codigo);
    assert(await p.isDisabled("#codSeguir"));
    await p.check("#codOk");
    await p.click("#codSeguir");
    await p.waitForSelector("#bloqueo", { state: "hidden" });
    ok("Crea clave, muestra código de recuperación y desbloquea");

    /* ---------- 2. Cliente con nombre malicioso, cita y solape ---------- */
    const XSS = '<img src=x onerror=alert(1)>"\'=HYPERLINK("http://malo")';
    await p.click("#nuevo");
    await p.fill("#fn", XSS);
    await p.fill("#ft", "612 345 678");
    await p.fill("#fo", "Fórmula 6.1 + 20 vol. Alergia a la PPD");
    assert(await p.isVisible("#foSalud"));
    ok("Avisa si las notas parecen contener datos de salud");
    assert(await p.isDisabled("#fa"));
    await p.check("#fcs");
    await p.fill("#fa", "Alergia a la PPD");
    ok("Alergias solo con consentimiento");
    await p.fill("#vf", manana());
    await p.fill("#vi", "10:00");
    await p.fill("#ve", "10:30");
    await p.fill("#vs", "=1+1");
    await p.fill("#vp", "15");
    await p.click("button[data-a=addv]");
    await p.click("#nuevo");
    await p.fill("#fn", "Segunda clienta");
    await p.fill("#vf", manana());
    await p.fill("#vi", "10:15");
    await p.fill("#ve", "10:45");
    await p.click("button[data-a=addv]");
    assert((await p.textContent("#msg")).includes("No se puede guardar"));
    ok("Bloquea citas que se solapan");
    await p.fill("#vi", "10:30");
    await p.fill("#ve", "11:00");
    await p.click("button[data-a=addv]");
    assert.strictEqual(await p.locator("#hoy .row").count(), 2);
    ok("Permite cita contigua (10:30 tras 10:00–10:30)");
    assert.strictEqual(await p.locator("#hoy img").count(), 0, "no se crea ningún <img> desde el nombre");
    ok("El nombre con HTML se muestra como texto (sin XSS)");

    /* ---------- 3. Almacenamiento cifrado ---------- */
    await p.waitForTimeout(700);
    const ls = await p.evaluate(() => Object.assign({}, localStorage));
    assert(!ls.peluqueria_v1, "no hay datos en claro");
    assert(ls.peluqueria_cifrado_v1 && !ls.peluqueria_cifrado_v1.includes("PPD") && !ls.peluqueria_cifrado_v1.includes("Segunda"));
    ok("localStorage solo contiene datos cifrados");

    /* ---------- 4. WhatsApp ---------- */
    // No se sale a Internet: se responde localmente a wa.me.
    const urlsWa = [];
    await ctx.route("https://wa.me/**", (ruta) => {
      urlsWa.push(ruta.request().url());
      ruta.fulfill({ status: 200, contentType: "text/html", body: "<p>wa</p>" });
    });
    await p.locator("#hoy button[data-a=wa]").first().click();
    await p.waitForTimeout(1500);
    assert(urlsWa.length && urlsWa[0].startsWith("https://wa.me/34612345678?text="), JSON.stringify(urlsWa));
    const popup = ctx.pages().find((x) => x !== p);
    if (popup) {
      assert.strictEqual(await popup.evaluate(() => window.opener), null);
      await popup.close();
    }
    ok("WhatsApp abre wa.me/34… sin acceso a la ventana (noopener)");

    /* ---------- 5. Cierre de día y CSV ---------- */
    await p.fill("#ag", manana());
    await p.click("#cerrar");
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#mx")]);
    const csv = require("fs").readFileSync(await dl.path(), "utf8");
    assert(csv.includes("\"'=1+1\""), "celda neutralizada");
    assert(csv.includes("\"'<img") === false && csv.includes("<img"), "texto tal cual");
    assert(!csv.includes("PPD") && !csv.includes("Fórmula"), "ni alergias ni notas en el CSV");
    ok("CSV del cierre neutraliza fórmulas (=1+1 → '=1+1)");
    await p.keyboard.press("Escape");

    /* ---------- 6. Bloqueo, intentos y recuperación ---------- */
    await p.click("#bloq");
    await p.waitForSelector("#pnlEntrar:not([hidden])");
    assert.strictEqual(await p.locator("#lista .row").count(), 0);
    ok("Al bloquear se borran los datos de la pantalla");
    for (let i = 0; i < 3; i++) {
      await p.fill("#entSec", "mala clave " + i);
      await p.click("#entOk");
      await p.waitForFunction(() => document.getElementById("lkm").textContent && !document.getElementById("lkm").textContent.includes("Comprobando"), null, { timeout: 20000 });
    }
    assert((await p.textContent("#lkm")).includes("espera"));
    await p.fill("#entSec", CLAVE);
    await p.click("#entOk");
    assert((await p.textContent("#lkm")).includes("Demasiados intentos"));
    ok("Tras 3 fallos impone espera creciente");
    await p.evaluate(() => localStorage.setItem("peluqueria_intentos", JSON.stringify({ n: 0, hasta: 0 })));
    await p.click("#entOlv");
    await p.fill("#recSec", codigo.toLowerCase().replace(/-/g, " "));
    await p.click("#recOk");
    await p.waitForSelector("#pnlCrear:not([hidden])", { timeout: 20000 });
    const CLAVE2 = "navaja dorada del barbero";
    await p.fill("#creSec", CLAVE2);
    await p.fill("#creRep", CLAVE2);
    await p.click("#creOk");
    await p.waitForSelector("#pnlCodigo:not([hidden])", { timeout: 20000 });
    const codigo2 = await p.textContent("#codTxt");
    assert.notStrictEqual(codigo2, codigo);
    await p.check("#codOk");
    await p.click("#codSeguir");
    await p.waitForSelector("#bloqueo", { state: "hidden" });
    assert.strictEqual(await p.locator("#lista .row").count(), 2);
    ok("Recupera con el código, pone clave nueva y conserva los datos");

    /* ---------- 7. Copia cifrada y reimportación ---------- */
    await p.click("details.opciones > summary");
    const [dl2] = await Promise.all([p.waitForEvent("download"), p.click("#bkd")]);
    const copia = JSON.parse(require("fs").readFileSync(await dl2.path(), "utf8"));
    assert.strictEqual(copia.formato, "peluqueria-cifrado");
    assert(!JSON.stringify(copia).includes("Segunda"));
    ok("La copia descargada va cifrada");

    /* ---------- 8. Importar archivo malicioso ---------- */
    const malicioso = {
      clientes: [
        { id: 'c1" onmouseover="alert(1)', nombre: "<script>alert(1)</script>", tel: "=cmd|' /C calc'!A0", notas: "", visitas: [
          { id: "v1", fecha: manana(), ini: '10:00"><img src=x onerror=alert(1)>', fin: "11:00", servicio: "x", precio: "5" },
          { id: "v2", fecha: manana(), ini: "12:00", fin: "12:30", servicio: "<b>Corte</b>", precio: "12", est: "pend" },
        ] },
      ],
      servicios: [{ n: "<i>x</i>", p: 1, m: 10 }],
      hist: { "2026-01-01": { n: 1, fin: 1, tot: 10 } },
    };
    const ruta = path.join(require("os").tmpdir(), "malicioso.json");
    require("fs").writeFileSync(ruta, JSON.stringify(malicioso).replace("{", '{"__proto__":{"contaminado":true},'));
    const [dl3] = await Promise.all([p.waitForEvent("download"), p.setInputFiles("#bkf", ruta)]);
    assert(dl3, "descarga copia previa antes de sustituir");
    await p.waitForFunction(() => document.getElementById("estado").textContent.includes("Copia cargada"));
    assert.strictEqual(await p.locator("#lista .row").count(), 1);
    assert.strictEqual(await p.locator("script:not([src])").count(), 0);
    assert.strictEqual(await p.evaluate(() => ({}).contaminado), undefined);
    await p.locator("#lista button.enlace").first().click();
    assert.strictEqual(await p.locator("#ficha .v").count(), 1, "la cita con hora inválida se descarta");
    ok("Importar un .json malicioso: se sanea, descarta lo inválido y no ejecuta nada");

    await ctx.close();

    /* ---------- 9. Migración desde la versión anterior (PIN débil) ---------- */
    ({ ctx, p } = await nuevaPagina(navegador, problemas));
    await p.goto(BASE + "/app/");
    await p.evaluate(
      ([pin, datos]) => {
        localStorage.clear();
        localStorage.setItem("peluqueria_pin", pin);
        localStorage.setItem("peluqueria_v1", datos);
      },
      [hpAntiguo("1357"), JSON.stringify({
        clientes: [{ id: "c1700000000000", nombre: "María Antigua", tel: "600111222", notas: "rubio", visitas: [
          { id: "v1700000000000", fecha: hoyStr(), ini: "09:00", fin: "09:30", servicio: "Corte", precio: "15", est: "pend" },
        ] }],
        servicios: [{ n: "Corte", p: 15, m: 30 }], hist: {}, cerrados: {},
      })]
    );
    await p.reload();
    assert(await p.isVisible("#pnlAntiguo"));
    await p.fill("#antSec", "0000");
    await p.click("#pnlAntiguo button[type=submit]");
    assert((await p.textContent("#lkm")).includes("incorrecto"));
    await p.fill("#antSec", "1357");
    await p.click("#pnlAntiguo button[type=submit]");
    await p.waitForSelector("#pnlCrear:not([hidden])");
    await p.check("input[name=modo][value=pin]");
    await p.fill("#creSec", "1111");
    await p.fill("#creRep", "1111");
    await p.click("#creOk");
    assert((await p.textContent("#lkm")).includes("fácil"));
    await p.fill("#creSec", "4826");
    await p.fill("#creRep", "4826");
    await p.click("#creOk");
    await p.waitForSelector("#pnlCodigo:not([hidden])", { timeout: 20000 });
    await p.check("#codOk");
    await p.click("#codSeguir");
    assert.strictEqual(await p.locator("#lista .row").count(), 1);
    assert((await p.textContent("#lista")).includes("María Antigua"));
    const seg = await p.evaluate(() => JSON.parse(localStorage.getItem("peluqueria_seguridad_v2")));
    assert(seg.pin && seg.pin.sal && seg.pin.iter === 600000 && !JSON.stringify(seg).includes("4826"));
    assert.strictEqual(await p.evaluate(() => localStorage.getItem("peluqueria_pin")), null);
    ok("Migra desde el PIN antiguo sin perder datos (PBKDF2 600 000 iteraciones, con sal)");
    // Funciones de siempre: sentar, terminar, resumen mensual
    await p.click("#hoy button[data-a=adv]");
    await p.click("#hoy button[data-a=adv]");
    assert((await p.textContent("#hoy")).includes("Hecha"));
    await p.click("details.opciones > summary");
    await p.click("#resv");
    assert((await p.textContent("#resu")).includes("Cobrado: 15.00"));
    ok("Sentar → Terminar → resumen mensual funcionan");
    // Paso a cifrado desde ajustes
    await p.click("#segCifrar");
    await p.fill("#entSec", "4826");
    await p.click("#entOk");
    await p.waitForSelector("#pnlCrear:not([hidden])", { timeout: 20000 });
    await p.fill("#creSec", "otra frase bastante larga");
    await p.fill("#creRep", "otra frase bastante larga");
    await p.click("#creOk");
    await p.waitForSelector("#pnlCodigo:not([hidden])", { timeout: 20000 });
    await p.check("#codOk");
    await p.click("#codSeguir");
    const ls2 = await p.evaluate(() => Object.assign({}, localStorage));
    assert(!ls2.peluqueria_v1 && ls2.peluqueria_cifrado_v1);
    assert((await p.textContent("#lista")).includes("María Antigua"));
    ok("Pasa de modo PIN a modo cifrado sin perder datos");
    await ctx.close();

    /* ---------- 9b. Resto de funciones de siempre (modo PIN, nueva sesión) ---------- */
    ({ ctx, p } = await nuevaPagina(navegador, problemas));
    await p.goto(BASE + "/app/");
    await p.check("input[name=modo][value=pin]");
    await p.fill("#creSec", "4826");
    await p.fill("#creRep", "4826");
    await p.click("#creOk");
    await p.waitForSelector("#pnlCodigo:not([hidden])", { timeout: 20000 });
    await p.check("#codOk");
    await p.click("#codSeguir");
    await p.click("#nuevo");
    await p.fill("#fn", "Lucía");
    await p.selectOption("#vsv", "1"); // Barba 15 min
    await p.fill("#vf", manana());
    await p.fill("#vi", "17:00");
    assert.strictEqual(await p.inputValue("#ve"), "17:15", "la duración del servicio calcula la hora de fin");
    await p.click("button[data-a=addv]");
    // Editar: hace falta pulsar tres veces (doble confirmación)
    const ed = () => p.locator("#ficha button[data-a=ev]").first();
    await ed().click();
    assert.strictEqual(await ed().textContent(), "¿Seguro?");
    await ed().click();
    assert.strictEqual(await ed().textContent(), "¿Seguro de verdad?");
    await ed().click();
    await p.fill("#vi", "18:00");
    await p.fill("#ve", "18:30");
    await p.click("button[data-a=savev]");
    assert((await p.textContent("#hoy")).includes("18:00–18:30"));
    ok("Editar cita solo desde la ficha con doble confirmación");
    await p.click("#hoy button[data-a=canc]");
    assert((await p.textContent("#hoy")).includes("Cancelada"));
    ok("Estado cancelada");
    assert((await p.textContent("#sem")).includes("libre"));
    ok("Vista semanal cuenta solo citas activas");
    await p.click("#ficha button[data-a=dv]");
    await p.click("#ficha button[data-a=dv]");
    assert.strictEqual(await p.locator("#ficha .v").count(), 0);
    ok("Borrar cita con confirmación");
    await p.click("details.opciones > summary");
    await p.fill("#svt", "Corte;16;30\nDegradado;18;40");
    await p.click("button[data-a=svSave]");
    assert((await p.textContent("#svm")).includes("2"));
    assert.strictEqual(await p.locator("#vsv option").count(), 3);
    ok("Servicios con precio y duración se guardan");
    await p.click("#ficha button[data-a=del]");
    await p.click("#ficha button[data-a=del]");
    assert.strictEqual(await p.locator("#lista .row").count(), 0);
    ok("Eliminar cliente con confirmación");
    // Teclado: atajo "/" lleva al buscador
    await p.locator("body").click({ position: { x: 5, y: 600 } });
    await p.keyboard.press("/");
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), "q");
    ok("Atajo / al buscador");
    // Móvil
    await p.setViewportSize({ width: 375, height: 740 });
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
    assert(ancho <= 375, "sin scroll horizontal en móvil: " + ancho);
    ok("Se adapta al móvil (375 px sin desbordes)");
    await ctx.close();

    /* ---------- 9c. Funciona sin conexión (service worker) ---------- */
    {
      const ctx2 = await navegador.newContext({ serviceWorkers: "allow" });
      const p2 = await ctx2.newPage();
      await p2.goto(BASE + "/app/");
      await p2.evaluate(() => navigator.serviceWorker.ready);
      await p2.reload();
      await p2.waitForTimeout(500);
      const cacheadas = await p2.evaluate(async () => {
        const ks = await caches.keys();
        const c = await caches.open(ks[0]);
        return (await c.keys()).map((r) => r.url);
      });
      assert(cacheadas.length >= 15 && cacheadas.every((u) => !/datos|json$/.test(u) || u.endsWith("manifest.webmanifest")));
      await ctx2.setOffline(true);
      await p2.reload();
      assert(await p2.isVisible("#pnlCrear"));
      ok("Sin conexión: la app carga desde la caché (solo archivos fijos, ningún dato)");
      await ctx2.close();
    }

    /* ---------- 10. Web pública ---------- */
    ({ ctx, p } = await nuevaPagina(navegador, problemas));
    const r2 = await p.goto(BASE + "/");
    assert(r2.headers()["content-security-policy"].includes("default-src 'none'"));
    assert.strictEqual(await p.locator("script:not([type='application/ld+json'])").count(), 0);
    const cookies = await ctx.cookies();
    assert.strictEqual(cookies.length, 0);
    const externas = [];
    p.on("request", (r) => {
      if (!r.url().startsWith(BASE)) externas.push(r.url());
    });
    for (const pag of ["/", "/aviso-legal.html", "/privacidad.html", "/accesibilidad.html", "/no-existe"]) {
      await p.goto(BASE + pag);
    }
    assert.deepStrictEqual(externas, []);
    ok("Web pública: CSP, sin JavaScript, sin cookies y sin peticiones a terceros");
    await ctx.close();

    const csp2 = problemas.filter((x) => /Content Security Policy|Refused/.test(x));
    assert.deepStrictEqual(csp2, [], "violaciones de CSP");
    ok("Sin violaciones de CSP en la consola");
    const otros = problemas.filter((x) => !/Failed to load resource.*404/.test(x));
    assert.deepStrictEqual(otros, [], "errores en consola");
    ok("Sin errores de JavaScript ni alert() inesperados");
    console.log("\nTODAS LAS PRUEBAS DE NAVEGADOR PASAN (" + resultados.length + ")");
  } catch (e) {
    console.error("\n✗ FALLO:", e.message);
    console.error("Problemas recogidos:", problemas);
    process.exitCode = 1;
  } finally {
    await navegador.close();
    srv.kill();
  }
})();
