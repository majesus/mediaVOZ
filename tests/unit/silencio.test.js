const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
require("../../silencio.js");
const { Silencio } = globalThis;

function monta(extra = {}) {
  const envios = [], avisos = [];
  let cerrado = 0;
  const S = Silencio.crea({
    espera1: () => 10, espera2: () => 5,
    activo: () => true, hablaAgente: () => false,
    envia: t => envios.push(t), alAviso: e => avisos.push(e), alCerrar: () => cerrado++,
    ...extra
  });
  return { S, envios, avisos, cerrado: () => cerrado };
}

test("silencio prolongado: pregunta, se despide y cierra", () => {
  mock.timers.enable({ apis: ["Date", "setInterval"] });
  try {
    const m = monta();
    mock.timers.tick(1500); m.S.tick();
    mock.timers.tick(11000); m.S.tick();
    assert.deepEqual(m.avisos, [1]);
    mock.timers.tick(6000); m.S.tick();
    assert.deepEqual(m.avisos, [1, 2]);
    assert.equal(m.envios[0], Silencio.AVISO1);
    assert.equal(m.envios[1], Silencio.AVISO2);
    mock.timers.tick(16000); m.S.tick();
    assert.equal(m.cerrado(), 1);
    m.S.detiene();
  } finally { mock.timers.reset(); }
});

test("si la persona habla, se reinicia la cuenta", () => {
  mock.timers.enable({ apis: ["Date", "setInterval"] });
  try {
    const m = monta();
    mock.timers.tick(1500);
    mock.timers.tick(8000); m.S.voz(); m.S.tick();
    mock.timers.tick(8000); m.S.tick();
    assert.deepEqual(m.avisos, []);
    m.S.detiene();
  } finally { mock.timers.reset(); }
});

test("con espera1 a 0 el control está desactivado", () => {
  mock.timers.enable({ apis: ["Date", "setInterval"] });
  try {
    const m = monta({ espera1: () => 0 });
    mock.timers.tick(120000); m.S.tick();
    assert.deepEqual(m.avisos, []);
    m.S.detiene();
  } finally { mock.timers.reset(); }
});
