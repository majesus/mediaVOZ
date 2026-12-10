const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
require("../../cuota.js");
require("../../informe-swiss.js");
const I = globalThis.InformeSwiss;
const C = globalThis.Cuota;

const realFetch = globalThis.fetch;
let llamadas;
function simula(respuestas) {
  llamadas = [];
  globalThis.fetch = async (url) => {
    llamadas.push(String(url));
    const r = respuestas[Math.min(llamadas.length - 1, respuestas.length - 1)];
    return new Response(JSON.stringify(r.cuerpo), { status: r.status, headers: { "Content-Type": "application/json" } });
  };
}
const ok = datos => ({ status: 200, cuerpo: { candidates: [{ content: { parts: [{ text: JSON.stringify(datos) }] } }] } });
const err = (status, message = "") => ({ status, cuerpo: { error: { message } } });
beforeEach(() => C.levanta());
afterEach(() => { globalThis.fetch = realFetch; });

test("utilidades", () => {
  assert.equal(I.slug("Test de Yogures · Ñandú"), "test-de-yogures-nandu");
  assert.equal(I.esc('<a href="x">&</a>'), "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
  assert.equal(I.norm("  ÁRBOL, grande! "), "arbol grande");
});

test("construyeMd numera solo las secciones presentes y marca citas no literales", () => {
  const md = I.construyeMd(
    { resumen: "Resumen.", hallazgos: [], citas: [{ t: "me gusta", lit: true }, { t: "inventada", lit: false }], valoraciones: [], alertas: [], seguimiento: "Revisar." },
    { titulo: "Estudio", turnos: [{ quien: "Persona", t: "00:01", texto: "me gusta" }] }
  );
  assert.match(md, /## 01 · Resumen/);
  assert.match(md, /## 02 · Citas literales/);
  assert.match(md, /## 03 · Seguimiento sugerido/);
  assert.doesNotMatch(md, /Hallazgos/);
  assert.match(md, /«inventada» \*\(no coincide literalmente/);
  assert.match(md, /Anexo · Transcripción/);
});

test("construyeHtml escapa el contenido de la conversación", () => {
  const html = I.construyeHtml(
    { resumen: "<img src=x onerror=alert(1)>", hallazgos: [], citas: [], valoraciones: [], alertas: [], seguimiento: "" },
    { titulo: "<script>alert(1)</script>", turnos: [{ quien: "Persona", t: "00:01", texto: "<b>hola</b>" }] }
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<b>hola<\/b>/);
});

test("pideInforme marca como literales solo las citas presentes en lo dicho por la persona", async () => {
  simula([ok({ resumen: "r", hallazgos: [], citas: ["me parece caro", "Frase inventada", "la verdad Otro tema", "Me parece caro"], valoraciones: [], alertas: [], seguimiento: "s" })]);
  const { informe } = await I.pideInforme({
    modelo: "gemini-3.8-flash", clave: "k",
    turnos: [{ quien: "Persona", t: "00:01", texto: "Sinceramente me parece caro, la verdad" }, { quien: "IA", t: "00:05", texto: "Frase inventada" }, { quien:"Persona", t:"00:06", texto:"Otro tema" }]
  });
  assert.deepEqual(informe.citas.map(c => c.lit), [true, false, false, false]);
  assert.equal(informe.citas[0].tiempo, "00:01");
});

test("llamaTexto: un 429 auxiliar no prueba otros modelos y registra la pausa", async () => {
  simula([err(429, "Quota exceeded. Please retry in 30s")]);
  await assert.rejects(
    I.llamaTexto("gemini-3.8-flash", "k", "p", {}, { auxiliar: true }),
    e => e.cuota === true && e.status === 429 && e.diag.tipo === "cuota"
  );
  assert.equal(llamadas.length, 1);
  assert.ok(C.enPausa() > 29000 && C.enPausa() <= 30000);
});

test("llamaTexto: ante 503 prueba como máximo dos modelos alternativos", async () => {
  simula([err(503, "overloaded")]);
  await assert.rejects(I.llamaTexto("gemini-3.8-flash", "k", "p", {}, {}), /overloaded/);
  assert.equal(llamadas.length, 3, "el modelo elegido más dos alternativas");
});

test("llamaTexto: se recupera con el primer modelo alternativo", async () => {
  simula([err(503, "overloaded"), ok({ claves: [] })]);
  const r = await I.llamaTexto("gemini-3.5-flash-lite", "k", "p", {}, {});
  assert.deepEqual(r.datos, { claves: [] });
  assert.equal(llamadas.length, 2);
  assert.notEqual(r.modelo, "gemini-3.5-flash-lite");
});
