import {before,after,test} from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import {servidor,lanza} from "./helpers.mjs";
let srv,b;
before(async()=>{srv=await servidor();b=await lanza();});
after(async()=>{await b?.close();await srv?.cierra();});

/* .docx mínimo: un ZIP con word/document.xml comprimido con deflate. */
function docx(xml){
  const datos=zlib.deflateRawSync(Buffer.from(xml)), n=Buffer.from("word/document.xml");
  const loc=Buffer.alloc(30);loc.writeUInt32LE(0x04034b50,0);loc.writeUInt16LE(8,8);loc.writeUInt32LE(datos.length,18);loc.writeUInt32LE(xml.length,22);loc.writeUInt16LE(n.length,26);
  const cd=Buffer.alloc(46);cd.writeUInt32LE(0x02014b50,0);cd.writeUInt16LE(8,10);cd.writeUInt32LE(datos.length,20);cd.writeUInt32LE(xml.length,24);cd.writeUInt16LE(n.length,28);
  const fin=Buffer.alloc(22);fin.writeUInt32LE(0x06054b50,0);fin.writeUInt16LE(1,8);fin.writeUInt16LE(1,10);fin.writeUInt32LE(cd.length+n.length,12);fin.writeUInt32LE(loc.length+n.length+datos.length,16);
  return Buffer.concat([loc,n,datos,cd,n,fin]);
}
const ENUNCIADO="Aceites del Sur duda entre exportar a México o abrir una tienda online. Pregunta 1: ¿qué opción recomienda?";
const ANEXO="# Ventas\n\nEn 2024 las ventas fueron de 3,2 millones de euros; el canal online supuso el 8 %.\n\n# Plantilla\n\nLa plantilla es de 45 personas.";

async function abrir(t){
  const c=await b.newContext({permissions:["microphone"],acceptDownloads:true});t.after(()=>c.close());
  await c.addInitScript(()=>{
    window.sockets=[];
    window.WebSocket=class{
      static OPEN=1;
      constructor(){sockets.push(this);this.readyState=0;this.bufferedAmount=0;this.sent=[];setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.();}},15);}
      send(raw){const j=JSON.parse(raw);this.sent.push(j);if(j.setup)setTimeout(()=>this.onmessage?.({data:JSON.stringify({setupComplete:{}})}),15);}
      close(){this.readyState=3;}
    };
    window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
    Object.defineProperty(window,"speechSynthesis",{value:{getVoices:()=>[],speak(u){setTimeout(()=>u.onend?.(),5);},cancel(){}},configurable:true});
  });
  const pdf=[];
  await c.route("**/auth_tokens",r=>r.fulfill({json:{name:"auth_tokens/prueba"}}));
  await c.route("**/*:generateContent",r=>{const j=r.request().postDataJSON();pdf.push(j);
    return r.fulfill({json:{candidates:[{content:{parts:[{text:"# Anexo PDF\n\nEl margen bruto fue del 31 %."}]}}]}});});
  await c.route("http://127.0.0.1:11434/api/tags",r=>r.fulfill({json:{models:[{name:"qwen3.5:9b"}]}}));
  await c.route("http://127.0.0.1:8001/v1/audio/transcriptions",r=>r.fulfill({json:{text:"¿Cuánto vendieron online?"}}));
  const chats=[];
  await c.route("http://127.0.0.1:11434/api/chat",r=>{chats.push(r.request().postDataJSON());
    return r.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({message:{content:"Vamos con el caso."},done:false})+"\n"+JSON.stringify({done:true})+"\n"});});
  const p=await c.newPage();p.setDefaultTimeout(8000);
  const errores=[];p.on("pageerror",e=>errores.push(e.message));t.after(()=>assert.deepEqual(errores,[]));
  await p.goto(srv.url+"/entrevistador-voz/entrevistador.html");
  return {p,pdf,chats};
}
const config=async p=>{const cerrar=p.locator("#config .config-close");await (await cerrar.isVisible()?cerrar:p.locator("#btnCfg")).click();};
const setup=p=>p.evaluate(()=>sockets.at(-1).sent.find(x=>x.setup).setup);
const empieza=async(p,gemini=true)=>{
  if(gemini)await p.fill("#clave","CLAVE_SOLO_PRUEBA");
  await p.check("#consent");await p.click("#ini");
  if(gemini)await p.waitForFunction(()=>/En directo/.test(document.querySelector("#txtEstado").textContent));
};

test("caso práctico con Gemini: enunciado y material en las instrucciones, herramienta de consulta y apertura como aviso",async t=>{
  const {p}=await abrir(t);
  await config(p);
  assert.ok(await p.locator("#bloqueCaso").isHidden());
  await p.selectOption("#caso","casopractico");
  assert.ok(await p.locator("#bloqueCaso").isVisible());
  assert.equal(await p.inputValue("#sil1"),"0","en clase no se pregunta si siguen ahí");
  assert.equal(await p.inputValue("#dur"),"45");
  await p.fill("#enunciado",ENUNCIADO);
  await p.locator("#archivoBase").setInputFiles([
    {name:"anexo-ventas.md",mimeType:"text/markdown",buffer:Buffer.from(ANEXO)},
    {name:"lectura.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
     buffer:docx('<w:document><w:body><w:p><w:r><w:t>La exportación exige un socio local en México.</w:t></w:r></w:p></w:body></w:document>')}
  ]);
  await p.waitForFunction(()=>/2 documentos/.test(document.querySelector("#resultadoBase").textContent));
  assert.ok(await p.locator("#usarBase").isChecked(),"en un caso práctico la documentación se activa al cargarla");
  assert.equal(await p.locator("#listaBase li").count(),2);
  assert.match(await p.textContent("#prev"),/ENUNCIADO DEL CASO[\s\S]*Aceites del Sur/);
  await config(p);await empieza(p);

  const s=await setup(p), txt=s.systemInstruction.parts[0].text;
  assert.match(txt,/PAPEL: resuelves el caso CON el grupo/);
  assert.match(txt,/Aceites del Sur/);
  assert.match(txt,/MATERIAL DEL CASO ACTIVADO/);
  assert.match(txt,/anexo-ventas\.md/); assert.match(txt,/socio local en México/);
  assert.match(txt,/CONVERSACIÓN POR VOZ/);
  assert.deepEqual(s.tools,[{functionDeclarations:[{...await p.evaluate(()=>BaseDocumental.herramienta()),behavior:"BLOCKING"}]}],"solo la consulta de documentación, bloqueante con gemini-3.8-live; sin búsqueda web");
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.startOfSpeechSensitivity,undefined,"con la puerta de ruido, sensibilidad por defecto como en Live Lab");
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.silenceDurationMs,1200);
  assert.ok(s.sessionResumption&&s.contextWindowCompression);

  const textos=await p.evaluate(()=>sockets.at(-1).sent.filter(x=>x.realtimeInput?.text).map(x=>x.realtimeInput.text));
  assert.equal(textos.length,1); assert.match(textos[0],/^\[Aviso del sistema, no es la persona\] Comienza ahora/);

  await p.evaluate(()=>sockets.at(-1).onmessage({data:JSON.stringify({toolCall:{functionCalls:[{id:"c1",name:"consultar_documentacion",args:{consulta:"ventas online 2024"}}]}})}));
  await p.waitForFunction(()=>sockets.at(-1).sent.some(x=>x.toolResponse));
  const r=await p.evaluate(()=>sockets.at(-1).sent.find(x=>x.toolResponse).toolResponse.functionResponses[0]);
  assert.equal(r.id,"c1"); assert.equal(r.name,"consultar_documentacion");
  assert.equal(r.response.pasajes[0].documento,"anexo-ventas.md"); assert.match(r.response.pasajes[0].texto,/3,2 millones/);

  await p.click("#fin");
  assert.ok(await p.locator("#usarBase").isChecked(),"la documentación sigue activada para la siguiente sesión del caso");
  await p.click("#archivoEstudio summary");
  const [f]=await Promise.all([p.waitForEvent("download"),p.click("#descFicha")]);
  const ficha=JSON.parse(await (await import("node:fs/promises")).readFile(await f.path(),"utf8"));
  assert.equal(ficha.configuracion.baseDocumental.documentos,2);
  assert.equal(ficha.configuracion.casoPractico.papel,"colaborativo");
  assert.doesNotMatch(JSON.stringify(ficha),/3,2 millones|Aceites del Sur/);

  await config(p);await p.selectOption("#papelIA","socratico");await p.check("#busquedaWeb");await config(p);await empieza(p);
  const s2=await setup(p);
  assert.match(s2.systemInstruction.parts[0].text,/No des la solución/);
  assert.ok(s2.tools.some(x=>x.googleSearch),"búsqueda web solo si se permite");
});

test("PDF: exige la clave y, con ella, se convierte a texto con Gemini",async t=>{
  const {p,pdf}=await abrir(t);
  await config(p);await p.selectOption("#caso","casopractico");
  const archivo={name:"anexo.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 contenido")};
  await p.locator("#archivoBase").setInputFiles(archivo);
  await p.waitForFunction(()=>/clave de Gemini/.test(document.querySelector("#resultadoBase").textContent));
  assert.equal(pdf.length,0);
  await config(p);await p.fill("#clave","CLAVE_SOLO_PRUEBA");await config(p);
  await p.locator("#archivoBase").setInputFiles(archivo);
  await p.waitForFunction(()=>/anexo\.pdf · /.test(document.querySelector("#resultadoBase").textContent));
  assert.equal(pdf.length,1);
  assert.equal(pdf[0].contents[0].parts[0].inlineData.mimeType,"application/pdf");
  assert.equal(Buffer.from(pdf[0].contents[0].parts[0].inlineData.data,"base64").toString(),"%PDF-1.4 contenido");
  assert.match(await p.textContent("#textoBase"),/margen bruto fue del 31 %/);
});

test("entrevista: apertura como aviso del sistema y, sin filtro de ruido, sensibilidad baja",async t=>{
  const {p}=await abrir(t);
  await config(p);await p.selectOption("#ruido","off");
  assert.ok(await p.locator("#bloqueCaso").isHidden());
  await config(p);await empieza(p);
  const s=await setup(p);
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.startOfSpeechSensitivity,"START_SENSITIVITY_LOW");
  assert.equal(s.tools,undefined,"sin documentación no se declaran herramientas");
  assert.match(s.systemInstruction.parts[0].text,/CONVERSACIÓN POR VOZ/);
  const t0=await p.evaluate(()=>sockets.at(-1).sent.find(x=>x.realtimeInput?.text).realtimeInput.text);
  assert.match(t0,/^\[Aviso del sistema, no es la persona\].*Salude brevemente/);
});

test("caso práctico con Ollama: el material llega al chat local y se amplía la ventana de contexto",async t=>{
  const {p,chats}=await abrir(t);
  await config(p);await p.selectOption("#prov","ollama");await p.fill("#olUrl","http://127.0.0.1:11434");
  await p.selectOption("#sttTipo","http");await p.fill("#sttUrl","http://127.0.0.1:8001/v1");
  await p.selectOption("#caso","casopractico");await p.fill("#enunciado",ENUNCIADO);
  await p.locator("#archivoBase").setInputFiles({name:"anexo-ventas.md",mimeType:"text/markdown",buffer:Buffer.from(ANEXO+"\n\n"+"Detalle de mercado. ".repeat(400))});
  await p.waitForFunction(()=>/anexo-ventas\.md · /.test(document.querySelector("#resultadoBase").textContent));
  await config(p);await empieza(p,false);
  await p.waitForFunction(()=>document.querySelector("#log").textContent.includes("Vamos con el caso"));
  const c=chats[0];
  assert.equal(c.messages[0].role,"system");
  assert.match(c.messages[0].content,/MATERIAL DEL CASO ACTIVADO[\s\S]*3,2 millones/);
  assert.ok(c.options?.num_ctx>=8192,"ventana de contexto ampliada");
  assert.match(c.messages[1].content,/^\[Aviso del sistema, no es la persona\]/);
  await p.click("#fin");
});
