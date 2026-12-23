import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { servidor, lanza } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav.close(); await srv.cierra(); });

const PAGINAS = ["/index.html", "/asistente/asistente.html", "/piloto-empresas.html", "/entrevistador-voz/entrevistador.html", "/privacidad.html"];

for (const pagina of PAGINAS) {
  test(`${pagina}: sin errores de CSP ni de script`, async () => {
    const ctx = await nav.newContext({ permissions: ["microphone"] });
    const p = await ctx.newPage(); const mal = [];
    p.on("console", m => { if (/Content Security Policy|Refused to|Failed to load/i.test(m.text())) mal.push(m.text().slice(0, 160)); });
    p.on("pageerror", e => mal.push("ERR " + e.message));
    await p.goto(srv.url + pagina);
    await p.waitForTimeout(800);
    assert.deepEqual(mal, []);
    await ctx.close();
  });

  test(`${pagina}: declara CSP y no carga recursos de terceros`, async () => {
    const html = fs.readFileSync(path.join(process.cwd(), pagina), "utf8");
    assert.match(html, /http-equiv="Content-Security-Policy"/);
    assert.match(html, /name="referrer" content="no-referrer"/);
    /* Solo recursos que carga la propia página: se excluyen los scripts en línea (contienen la plantilla del informe descargable). */
    const marcado = html.replace(/<script>[\s\S]*?<\/script>/g, "");
    const externos = [...marcado.matchAll(/<(?:script|img|link)[^>]+(?:src|href)="(https?:\/\/[^"]+)"/g)].map(m => m[1]).filter(u => !/github\.com|ai\.google\.dev/.test(u));
    assert.deepEqual(externos, []);
  });
}

test("el worklet de audio carga con la CSP vigente (Live Lab)", async () => {
  const ctx = await nav.newContext({ permissions: ["microphone"] });
  const p = await ctx.newPage(); const mal = [];
  p.on("console", m => { if (/worklet/i.test(m.text())) mal.push(m.text().slice(0, 100)); });
  await ctx.route("**/auth_tokens", r => r.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"API key not valid"}}' }));
  await p.goto(srv.url + "/piloto-empresas.html");
  await p.evaluate(() => { document.getElementById("key").value = "AIzaPRUEBA"; });
  await p.click("#start"); await p.waitForTimeout(1500);
  assert.deepEqual(mal, []);
  await ctx.close();
});

test("entrevistador: el inicio exige confirmar el consentimiento", async () => {
  const ctx = await nav.newContext(); const p = await ctx.newPage();
  await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
  assert.equal(await p.isDisabled("#ini"), true);
  await p.check("#consent"); assert.equal(await p.isDisabled("#ini"), false);
  await p.uncheck("#consent"); assert.equal(await p.isDisabled("#ini"), true);
  await ctx.close();
});

test("enlaces internos de la presentación y la política de privacidad existen", async () => {
  for (const f of ["index.html", "asistente/asistente.html", "privacidad.html", "entrevistador-voz/entrevistador.html", "piloto-empresas.html"]) {
    const html = fs.readFileSync(path.join(process.cwd(), f), "utf8");
    for (const m of html.matchAll(/href="([^"#:?]+)(?:[?#][^"]*)?"/g)) {
      const destino = path.join(process.cwd(), path.dirname(f), m[1]);
      if (/^(data|mailto)/.test(m[1])) continue;
      assert.ok(fs.existsSync(destino), `${f} enlaza a ${m[1]}, que no existe`);
    }
  }
});

test("la presentación no desborda horizontalmente en móvil", async () => {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage();
  for (const pagina of ["/index.html", "/privacidad.html"]) {
    await p.goto(srv.url + pagina);
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(ancho <= 390, `${pagina} desborda: ${ancho}px`);
  }
  await ctx.close();
});
