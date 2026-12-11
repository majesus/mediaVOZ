import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lanza, servidor } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav?.close(); await srv?.cierra(); });

const modos = [
  { href: "/piloto-empresas.html", boton: "#settings", campo: "#key", ultimo: "#resetPrompt" },
  { href: "/entrevistador-voz/entrevistador.html", boton: "#btnCfg", campo: "#rol", ultimo: "#gcfg" }
];
const cerca = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} debería coincidir con ${b}`);

test("el CSS y el controlador compartidos se sincronizan con el HTML independiente", () => {
  execFileSync(process.execPath, ["scripts/sincroniza.mjs", "--comprueba"]);
});

for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 740 }, { width: 1280, height: 820 }]) {
  test(`los dos modos comparten el panel lateral a ${viewport.width} px`, async () => {
    const movil = viewport.width < 600;
    const c = await nav.newContext({ viewport, isMobile: movil, hasTouch: movil, reducedMotion: "reduce" });
    try {
      const firmas = [];
      for (const { href, boton, campo, ultimo } of modos) {
        const p = await c.newPage();
        const errores = [];
        p.on("pageerror", e => errores.push(e.stack || e.message));
        await p.goto(srv.url + href);
        const b = p.locator(boton), d = p.getByRole("dialog", { name: "Configuración" }), cerrar = d.getByRole("button", { name: "Cerrar ×" });
        assert.equal(await d.isVisible(), false);
        const fondo = await p.locator("main").boundingBox();
        await b.click();
        await cerrar.waitFor({ state: "visible" });
        assert.equal(await b.getAttribute("aria-expanded"), "true");
        const medidas = await d.evaluate(e => {
          const r=e.getBoundingClientRect(), s=getComputedStyle(e);
          const f=e.querySelector("select"), h=e.querySelector("h2");
          return { right:r.right, top:r.top, width:r.width, screen:innerWidth, height:r.height,
            viewHeight:innerHeight, xOverflow:e.scrollWidth>e.clientWidth, modal:e.matches(":modal"),
            estilos:[s.backgroundColor,s.borderTopWidth,s.borderTopColor,s.boxShadow,getComputedStyle(h).fontSize,getComputedStyle(f).fontSize] };
        });
        cerca(medidas.screen, viewport.width); cerca(medidas.top, 0); cerca(medidas.right, medidas.screen); cerca(medidas.width, Math.min(560, medidas.screen));
        cerca(medidas.height, medidas.viewHeight);
        assert.equal(medidas.xOverflow, false);
        assert.equal(medidas.modal, movil);
        const fondoAbierto=await p.locator("main").boundingBox();
        cerca(fondoAbierto.width, fondo.width);
        firmas.push(medidas.estilos);
        assert.equal(await cerrar.evaluate(e => e === document.activeElement), true);
        if (movil) {
          await p.keyboard.press("Shift+Tab");
          assert.equal(await p.evaluate(() => document.activeElement === document.body || document.querySelector("#config").contains(document.activeElement)), true);
        }
        await p.locator(campo).fill("Ajuste de prueba");
        await p.locator(ultimo).scrollIntoViewIfNeeded();
        assert.ok(await d.evaluate(e => e.scrollTop > 0));
        cerca((await cerrar.boundingBox()).y, 17);
        await cerrar.click();
        assert.equal(await d.isVisible(), false);
        assert.equal(await b.evaluate(e => e === document.activeElement), true);
        assert.equal(await b.getAttribute("aria-expanded"), "false");
        await b.click();
        assert.equal(await p.locator(campo).inputValue(), "Ajuste de prueba");
        assert.equal(await d.evaluate(e => e.scrollTop), 0);
        await p.keyboard.press("Escape");
        assert.equal(await d.isVisible(), false);
        assert.equal(await b.evaluate(e => e === document.activeElement), true);
        assert.deepEqual(errores, []);
        await p.close();
      }
      assert.deepEqual(firmas[0], firmas[1]);
    } finally { await c.close(); }
  });
}

test("Ollama mantiene sus campos, sin desbordamiento, y su ayuda cierra antes que los ajustes", async () => {
  const c = await nav.newContext({ viewport:{ width: 320, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    const p = await c.newPage();
    await p.goto(srv.url + modos[1].href);
    await p.click("#btnCfg");
    await p.selectOption("#prov", "ollama");
    assert.equal(await p.isVisible("#cfgLocal"), true);
    assert.equal(await p.isVisible("#filaGemini"), false);
    const dir=await p.locator("#olUrl").boundingBox(), modelo=await p.locator("#olModelo").boundingBox();
    cerca(dir.x, modelo.x); assert.ok(modelo.y > dir.y + dir.height);
    assert.equal(await p.locator("#config").evaluate(e => e.scrollWidth > e.clientWidth), false);
    await p.click("#ayAbre");
    assert.equal(await p.isVisible("#ayudaOllama"), true);
    await p.keyboard.press("Escape");
    assert.equal(await p.isVisible("#ayudaOllama"), false);
    assert.equal(await p.isVisible("#config"), true);
    await p.click(".config-close");
    assert.equal(await p.isVisible("#config"), false);
  } finally { await c.close(); }
});

test("Live Lab lleva a la clave dentro del panel al iniciar sin credencial en móvil", async () => {
  const p = await nav.newPage({ viewport:{ width:390, height:740 }, isMobile:true, hasTouch:true });
  p.setDefaultTimeout(4000);
  try {
    await p.goto(srv.url + modos[0].href);
    await p.click("#start");
    assert.equal(await p.isVisible("#config"), true);
    assert.equal(await p.locator("#key").evaluate(e => e === document.activeElement), true);
    await p.click(".config-close");
    assert.equal(await p.isVisible("#config"), false);
  } finally { await p.close(); }
});
