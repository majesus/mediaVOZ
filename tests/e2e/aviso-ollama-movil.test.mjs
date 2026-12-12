import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { lanza, servidor } from "./helpers.mjs";

let srv, nav;
before(async () => { srv = await servidor(); nav = await lanza(); });
after(async () => { await nav?.close(); await srv?.cierra(); });
const android="Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36";
const desktop="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36";
const modos=[
  {path:"/entrevistador-voz/entrevistador.html",config:"#btnCfg",local:"#cfgLocal",after:"ollama"},
  {path:"/piloto-empresas.html",config:"#settings",local:"#provIr",after:"google"}
];
const dialog=p=>p.getByRole("dialog",{name:"Ollama en móvil o tableta"});

for(const mode of modos){
  test(`Ollama pide confirmación solo al elegirlo en Android · ${mode.path}`,async()=>{
    const c=await nav.newContext({userAgent:android,viewport:{width:320,height:640},isMobile:true,hasTouch:true});
    try{
      const p=await c.newPage(), requests=[], errors=[];
      p.on("request",r=>{if(/:(11434|8000|8001)\//.test(r.url()))requests.push(r.url());});
      p.on("pageerror",e=>errors.push(e.message));
      await p.goto(srv.url+mode.path);
      assert.equal(await dialog(p).isVisible(),false);
      await p.click(mode.config);
      assert.equal(await dialog(p).isVisible(),false);
      const before=await p.evaluate(()=>({...localStorage}));
      await p.selectOption("#prov","ollama");
      assert.equal(await dialog(p).isVisible(),true);
      assert.equal(await p.locator("#prov").inputValue(),"google");
      assert.equal(await p.locator(mode.local).isVisible(),false);
      assert.match(await dialog(p).innerText(),/misma red wifi/);
      assert.equal(await dialog(p).evaluate(e=>e.matches(":modal")&&e.scrollWidth<=e.clientWidth),true);
      await p.keyboard.press("Escape");
      await dialog(p).waitFor({state:"hidden"});
      await p.waitForFunction(()=>document.activeElement?.id==="prov");
      assert.equal(await p.locator("#config").isVisible(),true);
      assert.deepEqual(await p.evaluate(()=>({...localStorage})),before);
      await p.selectOption("#prov","ollama");
      await dialog(p).getByRole("button",{name:"Volver a la configuración"}).click();
      await dialog(p).waitFor({state:"hidden"});
      assert.deepEqual(await p.evaluate(()=>({...localStorage})),before);
      await p.selectOption("#prov","ollama");
      await dialog(p).getByRole("button",{name:"Ya tengo el servidor en este dispositivo"}).click();
      assert.equal(await p.locator("#prov").inputValue(),mode.after);
      assert.equal(await p.locator(mode.local).isVisible(),true);
      assert.deepEqual(requests,[]);
      assert.deepEqual(errors,[]);
    }finally{await c.close();}
  });
}
test("un escritorio estrecho conserva Ollama sin aviso",async()=>{
  const c=await nav.newContext({userAgent:desktop,viewport:{width:390,height:700}});
  try{
    const p=await c.newPage();
    await p.goto(srv.url+modos[0].path);
    await p.click(modos[0].config);
    await p.selectOption("#prov","ollama");
    assert.equal(await dialog(p).isVisible(),false);
    assert.equal(await p.locator("#cfgLocal").isVisible(),true);
  }finally{await c.close();}
});
test("iPad en modo de escritorio se detecta incluso a 1024 px",async()=>{
  const c=await nav.newContext({userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15",viewport:{width:1024,height:768},hasTouch:true});
  try{
    await c.addInitScript(()=>{Object.defineProperty(navigator,"platform",{get:()=>"MacIntel"}); Object.defineProperty(navigator,"maxTouchPoints",{get:()=>5});});
    const p=await c.newPage();
    await p.goto(srv.url+modos[0].path);
    await p.click(modos[0].config);
    await p.selectOption("#prov","ollama");
    assert.equal(await dialog(p).isVisible(),true);
  }finally{await c.close();}
});
