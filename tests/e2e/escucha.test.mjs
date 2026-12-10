import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { servidor } from "./helpers.mjs";

let srv, nav, dir;
/* Audio de prueba para el micrófono falso: ráfagas de habla (RMS indicado) separadas por ruido de sala; rms 0 = solo ruido de sala. */
function wav(nombre, rms) {
  const sr = 16000, n = sr * 3 * 4, v = new Int16Array(n);
  let sem = 7; const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647) * 2 - 1;
  if (!rms) for (let i = 0; i < n; i++) v[i] = Math.round(azar() * 0.003 * 32767); /* solo ruido de sala continuo */
  else for (let b = 0; b < 4; b++) {
    for (let i = 0; i < sr; i++) v[b * 3 * sr + i] = Math.round(azar() * 0.003 * 32767);
    let q = 0; const t = [];
    for (let i = 0; i < 2 * sr; i++) { const s = i / sr, env = 0.55 + 0.45 * Math.sin(2 * Math.PI * 3.5 * s); const x = (Math.sin(2 * Math.PI * 170 * s) + 0.5 * Math.sin(2 * Math.PI * 400 * s) + 0.25 * azar()) * env; t.push(x); q += x * x; }
    const k = rms ? rms / Math.sqrt(q / t.length) : 0;
    t.forEach((x, i) => v[b * 3 * sr + sr + i] = Math.round(Math.max(-1, Math.min(1, x * k)) * 32767));
  }
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  Buffer.from(v.buffer).copy(buf, 44);
  const f = path.join(dir, nombre); fs.writeFileSync(f, buf); return f;
}
const lanza = f => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + f, "--autoplay-policy=no-user-gesture-required"] });

before(async () => { srv = await servidor(); dir = fs.mkdtempSync(path.join(os.tmpdir(), "mv-")); });
after(async () => { await srv.cierra(); fs.rmSync(dir, { recursive: true, force: true }); });

/* Google simulado: tras el saludo del asistente cuenta cuántos fragmentos de audio con voz le llegan. */
async function conversacion(nav, ruta, espera) {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  await ctx.route("**/auth_tokens", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: "auth_tokens/p" }) }));
  await ctx.addInitScript(() => {
    window.__voz = 0;
    window.WebSocket = class {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      constructor() { this.readyState = 0; this.bufferedAmount = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 30); }
      send(t) {
        let m; try { m = JSON.parse(t); } catch { return; }
        if (m.setup) {
          setTimeout(() => this.onmessage({ data: JSON.stringify({ setupComplete: {} }) }), 20);
          setTimeout(() => {
            const n = 24000, b = new Int16Array(n); for (let i = 0; i < n; i++) b[i] = Math.sin(i / 20) * 6000;
            let s = ""; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
            this.onmessage({ data: JSON.stringify({ serverContent: { outputTranscription: { text: "Hola, bienvenido." }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: btoa(s) } }] } } }) });
            setTimeout(() => this.onmessage({ data: JSON.stringify({ serverContent: { turnComplete: true } }) }), 1000);
          }, 150);
        }
        if (m.realtimeInput?.audio) {
          const bin = atob(m.realtimeInput.audio.data); let q = 0;
          for (let i = 0; i < bin.length >> 1; i++) { let x = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (x > 32767) x -= 65536; q += (x / 32768) ** 2; }
          if (Math.sqrt(q / (bin.length >> 1)) > 0.003) window.__voz++;
        }
      }
      close() {}
    };
  });
  const p = await ctx.newPage();
  await p.goto(srv.url + ruta);
  return { ctx, p };
}

test("entrevistador: la voz de nivel bajo llega al asistente tras su saludo y las ondas lo indican", async () => {
  const nav = await lanza(wav("baja.wav", 0.012));
  try {
  const { ctx, p } = await conversacion(nav, "/entrevistador-voz/entrevistador.html");
  await p.evaluate(() => { document.querySelector("#clave").value = "AIzaPrueba"; });
  await p.check("#consent"); await p.click("#ini");
  await p.waitForFunction(() => window.__voz > 20, null, { timeout: 15000 });
  assert.equal(await p.evaluate(() => document.querySelector("#ondas").children.length), 39);
  await p.waitForFunction(() => /Le escucho/.test(document.querySelector("#ondasTxt").textContent), null, { timeout: 8000 });
  await ctx.close();
  } finally { await nav.close(); }
});

test("entrevistador: si no llega voz, tras unos segundos se avisa con una indicación concreta", async () => {
  const nav = await lanza(wav("silencio.wav", 0));
  try {
  const { ctx, p } = await conversacion(nav, "/entrevistador-voz/entrevistador.html");
  await p.evaluate(() => { document.querySelector("#clave").value = "AIzaPrueba"; });
  await p.check("#consent"); await p.click("#ini");
  await p.waitForFunction(() => /No se detecta su voz/.test(document.querySelector("#ondasTxt").textContent), null, { timeout: 25000 });
  assert.equal(await p.evaluate(() => document.querySelector("#ondas").dataset.modo), "silencio");
  await ctx.close();
  } finally { await nav.close(); }
});

test("Live Lab: la configuración es un panel lateral no modal y usa las mismas ondas", async () => {
  const nav = await lanza(wav("baja2.wav", 0.02));
  try {
  const { ctx, p } = await conversacion(nav, "/piloto-empresas.html");
  await p.setViewportSize({ width: 1280, height: 820 });
  assert.equal(await p.evaluate(() => document.querySelector("#wave").children.length), 39);
  await p.click("#settings");
  const r = await p.evaluate(() => { const d = document.querySelector("#config"), b = d.getBoundingClientRect(); return { abierto: d.open, modal: d.matches(":modal"), derecha: Math.round(b.right), ancho: window.innerWidth }; });
  assert.equal(r.abierto, true); assert.equal(r.modal, false);
  assert.ok(r.derecha >= r.ancho - 2, "anclado a la derecha");
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(() => document.querySelector("#config").open), false);
  await ctx.close();
  } finally { await nav.close(); }
});

/* Servidor de Google simulado con registro por conexión, aviso de fin de conexión (GoAway) y reanudación de sesión. */
async function sesionCompleta(nav, { goAway = false, saludoMs = 3000 } = {}) {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  await ctx.route("**/auth_tokens", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: "auth_tokens/p" }) }));
  await ctx.addInitScript(({ goAway, saludoMs }) => {
    window.__socks = []; window.__ag = null; window.__t = [];
    window.WebSocket = class {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      constructor() { this.readyState = 0; this.bufferedAmount = 0; this.reg = { setup: null, voz: 0, textos: 0 }; window.__socks.push(this.reg); setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 30); }
      emite(o) { this.onmessage && this.onmessage({ data: JSON.stringify(o) }); }
      send(t) {
        let m; try { m = JSON.parse(t); } catch { return; }
        if (m.setup) {
          this.reg.setup = m.setup; const primera = window.__socks.length === 1;
          setTimeout(() => this.emite({ setupComplete: {} }), 20);
          setTimeout(() => this.emite({ sessionResumptionUpdate: { resumable: true, newHandle: "h" + window.__socks.length } }), 40);
          if (!primera) return;
          setTimeout(() => {
            const n = Math.round(24 * saludoMs), b = new Int16Array(n); for (let i = 0; i < n; i++) b[i] = Math.sin(i / 20) * 6000;
            let s = ""; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
            window.__ag = { ini: performance.now(), fin: performance.now() + saludoMs };
            this.emite({ serverContent: { outputTranscription: { text: "Hola, bienvenido." }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: btoa(s) } }] } } });
            if (goAway) setTimeout(() => this.emite({ goAway: { timeLeft: "20s" } }), 400);
            setTimeout(() => this.emite({ serverContent: { turnComplete: true } }), saludoMs);
          }, 150);
        }
        if (m.realtimeInput?.text) this.reg.textos++;
        if (m.realtimeInput?.audio) {
          const bin = atob(m.realtimeInput.audio.data); let q = 0;
          for (let i = 0; i < bin.length >> 1; i++) { let x = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (x > 32767) x -= 65536; q += (x / 32768) ** 2; }
          if (Math.sqrt(q / (bin.length >> 1)) > 0.003) { this.reg.voz++; window.__t.push(performance.now()); }
        }
      }
      close() { this.readyState = 3; }
    };
  }, { goAway, saludoMs });
  const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  await p.evaluate(() => { document.querySelector("#clave").value = "AIzaPrueba"; });
  await p.check("#consent"); await p.click("#ini");
  return { ctx, p };
}

test("entrevistador: ante GoAway reanuda la sesión con el identificador, sin repetir el saludo y sin perder el audio", async () => {
  const nav = await lanza(wav("reanuda.wav", 0.02));
  try {
    const { ctx, p } = await sesionCompleta(nav, { goAway: true, saludoMs: 1500 });
    await p.waitForFunction(() => window.__socks.length >= 2 && window.__socks[1].voz > 5, null, { timeout: 20000 });
    const r = await p.evaluate(() => ({ n: window.__socks.length, h: window.__socks[1].setup.sessionResumption, c: window.__socks[0].setup.contextWindowCompression, saludos: window.__socks.reduce((a, s) => a + s.textos, 0), estado: document.querySelector("#txtEstado").textContent }));
    assert.equal(r.n, 2);
    assert.equal(r.h.handle, "h1");
    assert.deepEqual(r.c, { slidingWindow: {} });
    assert.ok(r.saludos <= 1, "el saludo inicial no debe repetirse");
    assert.match(r.estado, /En directo/);
    await ctx.close();
  } finally { await nav.close(); }
});
