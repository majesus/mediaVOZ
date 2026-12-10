const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../../ondas.js");
const { Ondas } = globalThis;

test("sin señal todas las barras quedan en la altura mínima", () => {
  const h = Ondas.alturas(new Uint8Array(128), 39);
  assert.equal(h.length, 39);
  assert.ok(h.every(x => x === Ondas.MIN));
});

test("con señal la barra central supera a las laterales y nunca excede el máximo", () => {
  const esp = new Uint8Array(128).map((_, i) => i < 10 ? 255 : 20);
  const h = Ondas.alturas(esp, 39);
  assert.ok(h[19] > h[0]);
  assert.ok(h.every(x => x >= Ondas.MIN && x <= Ondas.MAX));
  assert.equal(h[0], h[38], "simétrica");
});

test("el decaimiento suaviza la bajada entre cuadros", () => {
  const alto = new Array(39).fill(60);
  const h = Ondas.alturas(new Uint8Array(128), 39, alto);
  assert.ok(h[0] > Ondas.MIN && h[0] < 60);
});
