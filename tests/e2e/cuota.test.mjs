import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza, simulaGoogle, CUOTA } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

async function sesion({ pagina, reason, code = 1011, espera }) {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const p = await ctx.newPage();
  const errores = []; p.on("pageerror", e => errores.push(e.message));
  const g = await simulaGoogle(ctx, { code, reason });
  await p.goto(srv.url + pagina);
  if (pagina.includes("entrevistador")) { await p.fill("#clave", "AIzaPRUEBA"); await p.check("#consent"); await p.click("#ini"); }
  else { await p.evaluate(() => { document.getElementById("key").value = "AIzaPRUEBA"; }); await p.click("#start"); }
  await p.waitForTimeout(espera);
  const sockets = await p.evaluate(() => window.__sockets);
  const diag = await p.evaluate(() => { const e = document.querySelector(".diag"); return e ? e.textContent : null; });
  const html = await p.evaluate(() => { const e = document.querySelector(".diag"); return e ? e.innerHTML : ""; });
  await ctx.close();
  return { sockets, diag, html, tokens: g.tokens, errores };
}

test("Live Lab: cierre 1011 por cuota no reconecta y muestra el diagnóstico", async () => {
  const r = await sesion({ pagina: "/piloto-empresas.html", reason: CUOTA, espera: 4000 });
  assert.equal(r.sockets, 1);
  assert.equal(r.tokens, 1);
  assert.match(r.diag, /Límite de uso de Gemini alcanzado/);
  assert.match(r.diag, /Respuesta completa del proveedor/);
  assert.deepEqual(r.errores, []);
});

test("Live Lab: 1011 transitorio se reintenta tres veces y luego informa", async () => {
  const r = await sesion({ pagina: "/piloto-empresas.html", reason: "", espera: 20000 });
  assert.equal(r.sockets, 4, "una conexión inicial y tres reintentos");
  assert.match(r.diag, /Se agotaron los reintentos/);
});

test("Live Lab: cierre por clave no válida no se reintenta", async () => {
  const r = await sesion({ pagina: "/piloto-empresas.html", code: 1008, reason: "API key not valid. Please pass a valid API key.", espera: 4000 });
  assert.equal(r.sockets, 1);
  assert.match(r.diag, /rechazado la clave/);
});

test("Live Lab: el motivo del proveedor se muestra como texto, nunca como HTML", async () => {
  const r = await sesion({ pagina: "/piloto-empresas.html", reason: 'quota <img src=x onerror="window.__xss=1"> exceeded', espera: 3000 });
  assert.doesNotMatch(r.html, /<img/);
  assert.match(r.diag, /<img src=x/);
});

test("Entrevistador: cierre por cuota no reconecta y muestra el diagnóstico", async () => {
  const r = await sesion({ pagina: "/entrevistador-voz/entrevistador.html", reason: CUOTA, espera: 4000 });
  assert.equal(r.sockets, 1);
  assert.match(r.diag, /Límite de uso de Gemini alcanzado/);
  assert.deepEqual(r.errores, []);
});
