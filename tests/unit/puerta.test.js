const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../../puerta.js");
const { Puerta } = globalThis;

const TAM = 640; // 20 ms a 16 kHz, 16 bits
function trama(amp) {
  const v = new Int16Array(TAM / 2);
  for (let i = 0; i < v.length; i++) v[i] = Math.round(amp * 32767 * Math.sin(i / 3));
  return v.buffer;
}
const esSilencio = b => new Int16Array(b).every(x => x === 0);
const total = piezas => piezas.reduce((n, b) => n + b.byteLength, 0);

test("el silencio de fondo se sustituye por silencio digital", () => {
  const P = Puerta.crea({});
  for (let i = 0; i < 20; i++) {
    const out = P.proceso(trama(0.002), false);
    assert.equal(out.length, 1);
    assert.ok(esSilencio(out[0]));
  }
  assert.equal(P.abierta, false);
});

test("la voz abre la puerta y recupera el audio previo", () => {
  const P = Puerta.crea({});
  for (let i = 0; i < 10; i++) P.proceso(trama(0.002), false);
  let abierta = false, salida = 0;
  for (let i = 0; i < 10 && !abierta; i++) {
    const out = P.proceso(trama(0.3), false);
    salida += total(out);
    abierta = P.abierta;
  }
  assert.equal(abierta, true);
  assert.ok(salida > TAM, "al abrir se envía también el audio previo");
});

test("la puerta exige más voz mientras habla el asistente (anti-eco)", () => {
  const A = Puerta.crea({}), B = Puerta.crea({});
  let ta = 0, tb = 0;
  while (!A.abierta && ta < 50) { A.proceso(trama(0.3), false); ta++; }
  while (!B.abierta && tb < 50) { B.proceso(trama(0.3), true); tb++; }
  assert.ok(tb > ta);
});

test("ruido continuo: se fuerza el cierre tras el turno máximo", () => {
  let forzado = 0;
  const P = Puerta.crea({ maxTurno: 50, alForzar: () => forzado++ });
  const hasta = Date.now() + 400;
  while (Date.now() < hasta) P.proceso(trama(0.3), false);
  assert.equal(forzado >= 1, true);
  assert.equal(P.forzados >= 1, true);
});

test("regresión: la voz de un micrófono de portátil (RMS ≈ 0,012) abre la puerta tras un silencio de sala", () => {
  const P = Puerta.crea({});
  for (let i = 0; i < 40; i++) P.proceso(trama(0.003), false);
  let salida = 0;
  for (let i = 0; i < 30; i++) salida += P.proceso(trama(0.017), false).filter(b => !esSilencio(b)).length;
  assert.ok(salida > 0, "la puerta no dejó pasar voz de nivel bajo");
  assert.equal(P.abierta, true);
});

test("la puerta expone el último nivel y el umbral vigente (para el indicador de voz)", () => {
  const P = Puerta.crea({});
  P.proceso(trama(0.05), false);
  assert.ok(P.ultimo > 0.03 && P.umbral > 0);
});
