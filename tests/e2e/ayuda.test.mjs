import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

test("la ayuda de Ollama se abre en un modal, adapta los comandos y no añade texto al panel principal", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: srv.url }).catch(() => {});
  const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.click("#btnCfg");
  assert.equal(await p.isVisible("#ayAbre"), false, "el enlace de ayuda solo aparece con Ollama");
  await p.selectOption("#prov", "ollama");
  await p.fill("#olModelo", "llama3.2:3b");
  assert.equal(await p.isVisible("#ayAbre"), true);
  assert.equal(await p.evaluate(() => document.querySelector("#ayudaOllama").open), false);

  await p.click("#ayAbre");
  assert.equal(await p.evaluate(() => document.querySelector("#ayudaOllama").open), true);
  assert.equal(await p.textContent("#ayPull"), "ollama pull llama3.2:3b");
  assert.equal(await p.textContent("#ayRun"), "ollama run llama3.2:3b");

  await p.click("#tab-lin");
  assert.match(await p.textContent('.ayCors[data-so="lin"]'), /OLLAMA_ORIGINS=http:\/\/127\.0\.0\.1:\d+/);
  assert.equal(await p.isVisible("#cors-lin"), true);
  assert.equal(await p.isVisible("#cors-win"), false);
  await p.click("#tab-win");
  assert.match(await p.textContent('.ayCors[data-so="win"]'), /^setx OLLAMA_ORIGINS "http:\/\/127\.0\.0\.1:\d+"$/);

  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => document.querySelector("#ayudaOllama").open), false);
  await ctx.close();
});

test("el modelo inicial del entrevistador es el de menor coste documentado", async () => {
  const ctx = await nav.newContext();
  const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  assert.equal(await p.evaluate(() => document.querySelector("#modelo").value), "gemini-2.5-flash-native-audio-preview-12-2025");
  await ctx.close();
});

test("la ayuda de Ollama usa la dirección y el puerto configurados", async () => {
  const ctx = await nav.newContext();
  const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.click("#btnCfg");
  await p.selectOption("#prov", "ollama");
  await p.fill("#olUrl", "http://localhost:11435");
  await p.click("#ayAbre");
  assert.equal(await p.textContent(".ayUrl"), "http://localhost:11435");
  await ctx.close();
});
