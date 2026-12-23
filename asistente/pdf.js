/* Lectura de PDF en el propio navegador con pdf.js (vendor/pdfjs, Apache-2.0). Conserva el número de página de cada fragmento. */
(function(root){
"use strict";
let lib=null;
const base=new URL("../vendor/pdfjs/",document.currentScript.src);
async function carga(){
  if(lib)return lib;
  try{ lib=await import(new URL("pdf.min.mjs",base)); }catch{ throw Error("No se pudo cargar el lector de PDF. Abra la aplicación desde la web o con un servidor local, no como archivo suelto."); }
  lib.GlobalWorkerOptions.workerSrc=new URL("pdf.worker.min.mjs",base).href; return lib;
}
/* Une los fragmentos en líneas y párrafos a partir de su posición vertical. */
function compone(items){
  let out="", y=null, alto=0;
  for(const i of items){
    if(typeof i.str!=="string")continue; const yy=i.transform[5], h=Math.abs(i.height)||alto||10;
    if(y!==null&&i.str.trim()){ const salto=Math.abs(y-yy); if(salto>h*1.9||yy>y+h*2)out=out.replace(/\s+$/,"")+"\n\n"; else if(salto>h*0.5&&!/\n$/.test(out))out+="\n"; }
    out+=i.str; if(i.hasEOL)out+="\n"; if(i.str.trim()){y=yy;alto=h;}
  }
  /* Palabras partidas por guion al final de línea; las líneas de un mismo párrafo se unen. */
  return out.replace(/(\p{L})[-\u00ad]\n(\p{Ll})/gu,"$1$2").split(/\n{2,}/).map(p=>p.replace(/[ \t]*\n[ \t]*/g," ").replace(/ {2,}/g," ").trim()).filter(Boolean).join("\n\n");
}
async function extrae(bytes,alAvanzar){
  const L=await carga(); const tarea=L.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true,disableFontFace:true}); let pdf;
  try{ pdf=await tarea.promise; }catch(e){ throw Error(e?.name==="PasswordException"?"El PDF está protegido con contraseña.":"El PDF está dañado o no se puede leer."); }
  const out=[]; let n=0;
  try{ for(let i=1;i<=pdf.numPages;i++){ alAvanzar?.(i,pdf.numPages); const p=await pdf.getPage(i), t=compone((await p.getTextContent()).items); n+=t.length; if(t)out.push(root.BaseDocumental.marcaPagina(i)+"\n"+t); p.cleanup(); } }
  finally{ tarea.destroy().catch(()=>{}); }
  if(n<pdf.numPages*25)throw Object.assign(Error("El PDF no contiene texto seleccionable: parece escaneado."),{escaneado:true});
  return out.join("\n\n");
}
root.LectorPdf={extrae,compone};
})(window);
