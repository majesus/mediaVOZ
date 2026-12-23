const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../../cuota.js");
const C = globalThis.Cuota;

const Q = "You exceeded your current quota, please check your plan and billing details.";

test("cierre 1011 por cuota no es reintentable", () => {
  const d = C.cierre(1011, Q, { modelo: "gemini-3.8-live" });
  assert.equal(d.tipo, "cuota");
  assert.equal(d.cuota, true);
  assert.equal(d.reintentable, false);
  assert.match(d.titulo, /gemini-3\.8-live/);
  assert.equal(d.detalle, Q);
});

test("cierre por cupo diario se distingue del límite por minuto", () => {
  const d = C.cierre(1011, "Quota exceeded for metric: requests per day (RPD) limit: 20");
  assert.equal(d.tipo, "cuota-dia");
  assert.equal(d.reintentable, false);
});

test("1011 sin mensaje es un error transitorio reintentable", () => {
  const d = C.cierre(1011, "");
  assert.equal(d.tipo, "proveedor");
  assert.equal(d.reintentable, true);
  assert.equal(d.cuota, false);
});

test("clasificación de otros cierres", () => {
  assert.equal(C.cierre(1006, "").tipo, "red");
  assert.equal(C.cierre(1006, "").reintentable, true);
  assert.equal(C.cierre(1007, "").tipo, "datos");
  assert.equal(C.cierre(1008, "").tipo, "clave");
  assert.equal(C.cierre(1008, "").reintentable, false);
  assert.equal(C.cierre(1008, "API key not valid").tipo, "clave");
  assert.equal(C.cierre(1000, "").tipo, "otro");
  assert.equal(C.cierre(1007, "model not found").tipo, "modelo");
});

test("respuestas HTTP", () => {
  assert.equal(C.http(429, "").tipo, "cuota");
  assert.equal(C.http(429, "Quota exceeded: per day").tipo, "cuota-dia");
  assert.equal(C.http(403, "PERMISSION_DENIED").tipo, "clave");
  assert.equal(C.http(401, "").tipo, "clave");
  assert.equal(C.http(404, "").tipo, "modelo");
  assert.equal(C.http(503, "").tipo, "proveedor");
  assert.equal(C.http(400, "bad").tipo, "otro");
});

test("espera sugerida por Google", () => {
  assert.equal(C.esperaDe('{"retryDelay": "37s"}'), 37000);
  assert.equal(C.esperaDe("Please retry in 12.2s."), 12200);
  assert.equal(C.esperaDe("sin dato"), null);
  assert.equal(C.http(429, "Please retry in 20s").espera, 20000);
  assert.equal(C.http(429, "").espera, 60000);
});

test("pausa global: se acumula el máximo y se levanta", () => {
  C.levanta();
  assert.equal(C.enPausa(), 0);
  C.pausa(60000, "motivo A");
  assert.ok(C.enPausa() > 59000);
  assert.equal(C.motivoPausa(), "motivo A");
  C.pausa(1000, "motivo B");
  assert.equal(C.motivoPausa(), "motivo A", "una pausa más corta no sustituye a la vigente");
  C.levanta();
  assert.equal(C.enPausa(), 0);
  assert.equal(C.motivoPausa(), "");
});

test("texto plano del diagnóstico incluye el detalle íntegro", () => {
  const t = C.texto(C.cierre(1011, Q, { modelo: "m", fase: "durante la conversación" }));
  assert.ok(t.includes(Q));
  assert.ok(t.includes("WebSocket 1011"));
});

test("un tiempo agotado del proveedor no se confunde con un límite de cuota", () => {
  const d = C.cierre(1011, "Deadline exceeded");
  assert.equal(d.tipo, "proveedor");
  assert.equal(d.reintentable, true);
  assert.equal(C.http(504, "DEADLINE_EXCEEDED: Deadline exceeded").tipo, "proveedor");
});
