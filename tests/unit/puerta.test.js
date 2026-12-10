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

/* ---------- Guardia anti-eco ---------- */
test("guardia: el eco del asistente (nivel moderado) no sale mientras suena; la voz fuerte sostenida sí interrumpe", () => {
  const G = Puerta.guardia({ sensibilidad: "medium" });
  let t = 1000, enviado = 0;
  for (let i = 0; i < 20; i++) { enviado += G.proceso(trama(0.03), true, t).filter(b => !esSilencio(b)).length; t += 20; }
  assert.equal(enviado, 0, "el eco no debe enviarse");
  let voz = 0;
  for (let i = 0; i < 20; i++) { voz += G.proceso(trama(0.12), true, t).filter(b => !esSilencio(b)).length; t += 20; }
  assert.ok(voz > 0, "una voz fuerte debe poder interrumpir");
  assert.equal(G.abierta, true);
});

test("guardia: sin reproducción pasa todo, y se conserva el comienzo si la persona ya hablaba al terminar el asistente", () => {
  const G = Puerta.guardia({});
  let t = 0;
  for (let i = 0; i < 5; i++) { G.proceso(trama(0.1), true, t); t += 20; }   // voz fuerte durante la reproducción, aún sin abrir
  G.abierta = false;
  const piezas = G.proceso(trama(0.1), false, t + 400);
  assert.ok(piezas.length >= 1 && !esSilencio(piezas[piezas.length - 1]));
  assert.equal(G.proceso(trama(0.02), false, t + 420).length, 1);
});

test("guardia: con la interrupción desactivada envía silencio mientras suena el asistente", () => {
  const G = Puerta.guardia({ interrumpe: false });
  assert.ok(G.proceso(trama(0.5), true, 0).every(esSilencio));
});
