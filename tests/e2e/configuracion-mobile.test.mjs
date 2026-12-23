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

test("botones de configuración del mismo ancho, con margen, también con Ollama y ampliación", async () => {
  for (const width of [320, 390, 540]) {
    const c = await nav.newContext({ viewport:{ width, height:740 }, isMobile:true, hasTouch:true, reducedMotion:"reduce" });
    try {
      for (const { href, boton } of modos) {
        const p = await c.newPage();
        await p.goto(srv.url + href);
        await p.click(boton);
        const acciones = p.locator("#config .config-body button:visible");
        for (const proveedor of ["google", "ollama"]) {
          await p.selectOption("#prov", proveedor);
          assert.ok(await acciones.count() >= 2);
          const medidas = await acciones.evaluateAll(els=>els.map(e=>{
            const r=e.getBoundingClientRect();
            const p=e.closest(".config-body").getBoundingClientRect();
            return [r.width, r.height, p.right-r.right, e.scrollWidth-e.clientWidth];
          }));
          for (const [ancho, alto, margen, desborde] of medidas) {
            cerca(ancho, 224);
            assert.ok(alto >= 44 && margen >= 45 && desborde <= 1, JSON.stringify(medidas));
          }
        }
        if (href.includes("entrevistador")) {
          const caja = await Promise.all(["#cargar", "#gcfg", "#lcfg"].map(id=>p.locator(id).boundingBox()));
          cerca(caja[0].x,caja[1].x);
          cerca(caja[1].x,caja[2].x);
          assert.ok(caja[0].y+caja[0].height < caja[1].y && caja[1].y+caja[1].height < caja[2].y);
        }
        await p.addStyleTag({content:"html {font-size: 24px}"});
        assert.ok(await p.locator("#config").evaluate(e=>e.scrollWidth <= e.clientWidth));
        await p.close();
      }
    } finally { await c.close(); }
  }
});

test("la portada iguala los accesos en móvil sin ocupar todo el ancho", async () => {
  for (const width of [320, 390, 540]) {
    const p = await nav.newPage({ viewport:{ width, height:740 }, isMobile:true, hasTouch:true });
    try {
      await p.goto(srv.url + "/");
      const items = p.locator(".cta .btn");
      const cajas = await items.evaluateAll(links=>links.map(e=>{
        const r=e.getBoundingClientRect();
        const c=e.parentElement.getBoundingClientRect();
        return [r.left,r.right,r.top,r.bottom,c.right-r.right,e.scrollWidth-e.clientWidth];
      }));
      for (const [i,b] of cajas.entries()) {
        const a=cajas[Math.max(0,i-1)]; cerca(a[0],b[0]); cerca(a[1],b[1]);
        assert.ok((i===0||b[2]>a[3]) && b[4]>=15 && b[5]<=1);
      }
      assert.deepEqual(await items.evaluateAll(l=>l.map(e=>e.getAttribute("href"))),["asistente/asistente.html","asistente/asistente.html?espacio=ejemplo","entrevistador-voz/entrevistador.html","piloto-empresas.html"]);
    } finally { await p.close(); }
  }
});

test("Live Lab mantiene la navegación y muestra los controles al elegir cada caso en móvil",async()=>{
  const p=await nav.newPage({viewport:{width:320,height:640}});
  try{
    await p.goto(srv.url+"/piloto-empresas.html");
    for(const a of await p.locator("header a").all()) assert.ok(await a.isVisible());
    for(const b of await p.locator("#cases button").all()){
      await b.click();
      assert.equal(await p.evaluate(()=>document.activeElement.id),"title");
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      for(const id of ["start","pause","stop"]){
        const r=await p.locator("#"+id).boundingBox();
        assert.ok(r.height>=44&&r.y>=0&&r.y+r.height<=640);
      }
    }
  }finally{await p.close()}
});
