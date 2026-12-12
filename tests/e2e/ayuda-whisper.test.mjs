import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { lanza, servidor } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav?.close(); await srv?.cierra(); });

for (const width of [320, 1280]) {
  test(`ayuda Whisper bajo demanda y sin cambiar ajustes · ${width}px`, async () => {
    const mobile = width === 320;
    const c = await nav.newContext({ viewport: {width,height:640}, isMobile:mobile, hasTouch:mobile, reducedMotion:"reduce" });
    try {
      const p = await c.newPage(), errors=[];
      p.on("pageerror", e => errors.push(e.message));
      await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
      await p.click("#btnCfg");
      const b = p.locator("#whisperAbre"), d=p.getByRole("dialog",{name:"Cómo activar Whisper"});
      assert.equal(await b.isVisible(),false);
      await p.selectOption("#prov","ollama");
      assert.equal(await d.isVisible(),false);
      const state=()=>p.evaluate(()=>({
        values:["prov","olModelo","sttTipo","sttUrl","sttModelo","ttsTipo","modoTurno"].map(id=>document.getElementById(id).value),
        storage:{...localStorage}
      }));
      const previous=await state();
      await b.click();
      assert.equal(await d.isVisible(),true);
      assert.equal(await d.evaluate(e=>e.matches(":modal") && e.scrollWidth<=e.clientWidth),true);
      assert.equal(await d.getByText("Systran/faster-whisper-small",{exact:true}).isVisible(),true);
      assert.equal(await d.getByText("deepdml/faster-whisper-large-v3-turbo-ct2",{exact:true}).isVisible(),true);
      assert.equal(await d.getByText("Systran/faster-whisper-large-v3",{exact:true}).isVisible(),true);
      assert.match(await d.innerText(),/Al acabar el turno/);
      const close=d.getByRole("button",{name:"Cerrar",exact:true});
      assert.equal(await close.evaluate(e=>e===document.activeElement),true);
      await d.locator("summary").click();
      assert.equal(await d.locator("pre").isVisible(),true);
      assert.equal(await d.evaluate(e=>e.scrollWidth<=e.clientWidth),true);
      await p.keyboard.press("Escape");
      assert.equal(await d.isVisible(),false);
      assert.equal(await p.isVisible("#config"),true);
      assert.equal(await b.evaluate(e=>e===document.activeElement),true);
      assert.deepEqual(await state(),previous);
      await b.click();
      await close.click();
      assert.equal(await d.isVisible(),false);
      assert.deepEqual(await state(),previous);
      assert.deepEqual(errors,[]);
    } finally { await c.close(); }
  });
}
