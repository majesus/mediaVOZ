import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { lanza, servidor } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav?.close(); await srv?.cierra(); });

for (const width of [320, 390, 1280]) {
  test(`los archivos van con su función y conservan sus acciones · ${width}px`, async () => {
    const mobile = width < 600;
    const c = await nav.newContext({viewport:{width,height:740},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
    try {
      const p=await c.newPage(), errors=[];
      p.setDefaultTimeout(6000);
      p.on("pageerror", e=>errors.push(e.message));
      await p.goto(srv.url + "/entrevistador-voz/entrevistador.html");
      await p.click("#btnCfg");
      const d=p.locator("#config");
      assert.deepEqual(await d.locator("#datos,#cargar,#baseDoc,#dprot,#prev,#archivosCfg,#gcfg,#lcfg").evaluateAll(els=>els.map(e=>e.id)),
        ["datos","cargar","baseDoc","dprot","prev","archivosCfg","gcfg","lcfg"]);
      assert.equal(await d.evaluate(e=>e.scrollWidth<=e.clientWidth),true);
      assert.equal(await p.locator("#archivosCfg").evaluate(e=>e.scrollWidth<=e.clientWidth),true);
      const append=await Promise.all([p.waitForEvent("filechooser"),p.click("#cargar")]).then(xs=>xs[0]);
      await append.setFiles({name:"datos-ficticios.txt",mimeType:"text/plain",buffer:Buffer.from("Horario de prueba: nueve.")});
      await p.waitForFunction(()=>document.querySelector("#datos").value.includes("Horario de prueba: nueve."));
      assert.equal(await p.locator("#usarBase").isChecked(),false);
      assert.equal(await p.locator("#protocolo").inputValue(),"");
      await p.locator("#clave").evaluate(e=>{e.value="clave-ficticia-no-exportar";});
      const [saved]=await Promise.all([p.waitForEvent("download"),p.click("#gcfg")]);
      assert.equal(saved.suggestedFilename(),"configuracion-entrevista.json");
      const json=await readFile(await saved.path(),"utf8");
      assert.equal(json.includes("clave-ficticia-no-exportar"),false);
      assert.match(JSON.parse(json).datos,/Horario de prueba/);
      const open=await Promise.all([p.waitForEvent("filechooser"),p.click("#lcfg")]).then(xs=>xs[0]);
      await open.setFiles({name:"ajustes.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({datos:"Otro ajuste ficticio"}))});
      await p.waitForFunction(()=>document.querySelector("#datos").value==="Otro ajuste ficticio");
      assert.equal(await p.locator("#clave").inputValue(),"clave-ficticia-no-exportar");
      assert.deepEqual(errors,[]);
    } finally { await c.close(); }
  });
}
