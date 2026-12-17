const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
require("../../cuota.js");
require("../../gemini-live.js");
const G = globalThis.GeminiLive, C = globalThis.Cuota;
const Q = "You exceeded your current quota, please check your plan and billing details.";
beforeEach(() => C.levanta());

test("lista de modelos y voces", () => {
  assert.ok(G.MODELOS.length >= 6);
  assert.ok(G.MODELOS.some(m => m.id === "gemini-live-1"));
  assert.ok(!G.MODELOS.some(m => m.id === "gemini-live-duplex-1"), "usa otra API (Live Interactions)");
  assert.ok(G.MODELOS.some(m => m.id === "gemini-3.8-live"));
  assert.ok(G.MODELOS.some(m => m.id === "gemini-2.5-flash-native-audio-preview-12-2025"));
  assert.equal(G.MODELO_INICIAL, "gemini-3.8-live");
  assert.equal(G.MODELOS[0].id, G.MODELO_INICIAL);
  assert.deepEqual(G.VOCES.slice(0, 2), ["Kore", "Charon"]);
});

test("token: envía la clave solo en la cabecera y pide un solo uso", async () => {
  let pedido;
  const tk = await G.token({ clave: "AIzaX", modelo: "m", nuevaSesionMs: 1000, expiraMs: 5000,
    fetchImpl: async (u, i) => { pedido = { u, i }; return Response.json({ name: "auth_tokens/t" }); } });
  assert.equal(tk, "auth_tokens/t");
  assert.equal(pedido.i.headers["x-goog-api-key"], "AIzaX");
  assert.equal(pedido.i.credentials, "omit");
  const b = JSON.parse(pedido.i.body);
  assert.equal(b.uses, 1);
  assert.ok(new Date(b.expireTime) > new Date(b.newSessionExpireTime));
  assert.ok(!pedido.i.body.includes("AIzaX"));
  assert.match(G.urlWs("auth_tokens/a b"), /access_token=auth_tokens%2Fa%20b$/);
});

test("token: los errores llevan diagnóstico de cuota o de clave", async () => {
  await assert.rejects(G.token({ clave: "k", modelo: "m", fetchImpl: async () => Response.json({ error: { message: Q } }, { status: 429 }) }),
    e => e.diag.tipo === "cuota" && e.diag.modelo === "m");
  await assert.rejects(G.token({ clave: "k", fetchImpl: async () => Response.json({ error: { message: "API key not valid" } }, { status: 400 }) }),
    e => e.diag.tipo === "clave");
  await assert.rejects(G.token({ clave: "k", fetchImpl: async () => Response.json({}) }), /vacío/);
});

test("política de cierre: la cuota nunca se reintenta y deja una pausa global", () => {
  const r = G.politicaCierre({ code: 1011, reason: Q }, { modelo: "gemini-3.8-live", listo: true, reintentos: 0, permiteReintento: true });
  assert.equal(r.accion, "terminar");
  assert.equal(r.diag.tipo, "cuota");
  assert.ok(C.enPausa() > 0);
});

test("política de cierre: los transitorios se reintentan con espera progresiva y luego terminan", () => {
  const e = { modelo: "m", listo: true, reintentos: 0, permiteReintento: true };
  const esperas = [];
  for (let i = 0; i < 3; i++) { const r = G.politicaCierre({ code: 1011, reason: "" }, e); assert.equal(r.accion, "reintentar"); esperas.push(r.espera); e.reintentos = r.reintentos; }
  assert.deepEqual(esperas, [1500, 4000, 9000]);
  const fin = G.politicaCierre({ code: 1011, reason: "" }, e);
  assert.equal(fin.accion, "terminar");
  assert.match(fin.diag.consejo, /Se agotaron los reintentos/);
});

test("política de cierre: sin permiso de reintento termina; tras 2 minutos estables se reinicia el contador", () => {
  assert.equal(G.politicaCierre({ code: 1006, reason: "" }, { permiteReintento: false }).accion, "terminar");
  const r = G.politicaCierre({ code: 1006, reason: "" }, { permiteReintento: true, reintentos: 3, ultimoOk: Date.now() - 130000 });
  assert.equal(r.accion, "reintentar");
  assert.equal(r.reintentos, 1);
  assert.equal(G.politicaCierre({ code: 1008, reason: "API key not valid" }, { permiteReintento: true }).accion, "terminar");
});

/* ---------- Ajustes compartidos ---------- */
function almacenFalso() { const d = new Map(); return { getItem: k => d.has(k) ? d.get(k) : null, setItem: (k, v) => d.set(k, String(v)), removeItem: k => d.delete(k) }; }

test("ajustes: guardan y leen modelo, voz y proveedor; fusionan parciales", () => {
  globalThis.localStorage = almacenFalso();
  G.ajustes.guarda({ modelo: "gemini-4-live" });
  G.ajustes.guarda({ voz: "Puck", proveedor: "ollama" });
  assert.deepEqual(G.ajustes.lee(), { modelo: "gemini-4-live", voz: "Puck", proveedor: "ollama" });
  G.ajustes.borra();
  assert.deepEqual(G.ajustes.lee(), {});
});

test("ajustes: ignoran valores no válidos y nunca guardan claves", () => {
  globalThis.localStorage = almacenFalso();
  G.ajustes.guarda({ modelo: "<script>", voz: "Inventada", proveedor: "openai", clave: "AIzaSECRETA", key: "AIzaSECRETA", local: { url: "http://localhost:11434", clave: "x", modelo: "qwen3.5:9b" } });
  const guardado = globalThis.localStorage.getItem(G.ajustes.CLAVE);
  assert.ok(!guardado.includes("AIzaSECRETA"));
  assert.ok(!guardado.includes('"clave"'));
  assert.deepEqual(G.ajustes.lee(), { local: { url: "http://localhost:11434", modelo: "qwen3.5:9b" } });
  globalThis.localStorage.setItem(G.ajustes.CLAVE, "no es json {");
  assert.deepEqual(G.ajustes.lee(), {});
});

test("ajustes: sin almacenamiento disponible no fallan", () => {
  delete globalThis.localStorage;
  assert.deepEqual(G.ajustes.lee(), {});
  assert.equal(G.ajustes.guarda({ modelo: "gemini-4-live" }), false);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("bloqueado"); } });
  assert.deepEqual(G.ajustes.lee(), {});
  delete globalThis.localStorage;
});

test("herramientas: solo gemini-3.8-live las declara bloqueantes", () => {
  const d = [{ name: "x" }];
  assert.deepEqual(G.conComportamiento(d, "gemini-3.8-live"), [{ name: "x", behavior: "BLOCKING" }]);
  for (const m of ["gemini-3.8-live-extended-thinking", "gemini-3.1-flash-live-preview", "gemini-2.5-flash-native-audio-preview-12-2025", "gemini-4-live", "gemini-live-1"])
    assert.deepEqual(G.conComportamiento(d, m), d, m);
  assert.equal(d[0].behavior, undefined, "no modifica la declaración original");
});
