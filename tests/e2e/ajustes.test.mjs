import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { servidor, lanza } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

const elige = (p, sel, v) => p.evaluate(([s, v]) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [sel, v]);
const abre = async (ctx, ruta) => { const p = await ctx.newPage(); await p.goto(srv.url + ruta); return p; };

test("el modelo y la voz elegidos en Live Lab se recuerdan en el entrevistador y viceversa", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const lab = await abre(ctx, "/piloto-empresas.html");
  await elige(lab, "#model", "gemini-3.8-live-extended-thinking");
  await elige(lab, "#voice", "Puck");

  const ent = await abre(ctx, "/entrevistador-voz/entrevistador.html");
  await ent.click("#btnCfg");
  assert.equal(await ent.inputValue("#modelo"), "gemini-3.8-live-extended-thinking");
  assert.equal(await ent.inputValue("#voz"), "Puck");

  await elige(ent, "#modelo", "gemini-4-live");
  await elige(ent, "#voz", "Aoede");
  const lab2 = await abre(ctx, "/piloto-empresas.html");
  assert.equal(await lab2.evaluate(() => document.querySelector("#model").value), "gemini-4-live");
  assert.equal(await lab2.evaluate(() => document.querySelector("#voice").value), "Aoede");
  await ctx.close();
});

test("el proveedor local y su configuración se recuerdan, y no se guarda ninguna clave", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const ent = await abre(ctx, "/entrevistador-voz/entrevistador.html");
  await ent.click("#btnCfg");
  await ent.fill("#clave", "AIzaClaveSecretaDePrueba");
  await ent.selectOption("#prov", "ollama");
  await ent.fill("#olModelo", "qwen3.5:9b");
  await ent.dispatchEvent("#olModelo", "change");

  const ajustes = await ent.evaluate(() => localStorage.getItem("mediaVOZ.ajustes.v1"));
  assert.ok(ajustes && !ajustes.includes("AIza"), ajustes);

  const otra = await abre(ctx, "/entrevistador-voz/entrevistador.html");
  await otra.click("#btnCfg");
  assert.equal(await otra.inputValue("#prov"), "ollama");
  assert.equal(await otra.inputValue("#olModelo"), "qwen3.5:9b");
  assert.equal(await otra.inputValue("#clave"), "");
  await ctx.close();
});

test("Live Lab ofrece el selector de proveedor y lleva al entrevistador con Ollama ya seleccionado", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const lab = await abre(ctx, "/piloto-empresas.html");
  await lab.click("#settings");
  assert.equal(await lab.evaluate(() => [...document.querySelectorAll("#prov option")].map(o => o.value + ":" + o.disabled).join(",")), "google:false,ollama:false,openai:true");
  assert.equal(await lab.isVisible("#provIr"), false);
  await lab.selectOption("#prov", "ollama");
  assert.equal(await lab.isVisible("#provIr"), true);
  assert.equal(await lab.inputValue("#prov"), "google", "Live Lab sigue usando Gemini: el selector no queda en un valor que no aplica");
  await Promise.all([lab.waitForURL(/entrevistador\.html/), lab.click("#provAbre")]);
  await lab.click("#btnCfg");
  assert.equal(await lab.inputValue("#prov"), "ollama");
  assert.equal(await lab.isVisible("#cfgLocal"), true);
  await ctx.close();
});
