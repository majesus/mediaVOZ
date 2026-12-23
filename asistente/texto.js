/* Presentación y exportación de respuestas. El Markdown del modelo se convierte en nodos del DOM con createElement y textContent:
   nunca se interpreta HTML. Las citas [D1] se convierten en botones que abren la fuente. */
(function(root){
"use strict";
const nodo=typeof module!=="undefined"&&module.exports;
const F=nodo?require("./fuentes.js"):root.Fuentes, RE_CITA=/\[((?:[DAWE]\d{1,6})(?:\s*[,;]\s*[DAWE]\d{1,6})*)\]/;
/* ── Análisis: Markdown → árbol {e:etiqueta, h:hijos, …}. Es puro y se prueba sin navegador. ── */
const INLINE=/(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*(?!\s)([^*\n]+?)\*(?!\w)|\[((?:[DAWE]\d{1,6})(?:\s*[,;]\s*[DAWE]\d{1,6})*)\](?!\()|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"«»)\]]+[^\s<>"«»)\].,;:!?])/g;
function enLinea(t){
  const out=[]; let p=0;
  for(const m of String(t).matchAll(INLINE)){
    if(m.index>p)out.push(t.slice(p,m.index));
    if(m[2]!==undefined)out.push({e:"code",h:[m[2].trim()]});
    else if(m[3]!==undefined||m[4]!==undefined)out.push({e:"strong",h:enLinea(m[3]??m[4])});
    else if(m[5]!==undefined)out.push({e:"em",h:enLinea(m[5])});
    else if(m[6]!==undefined)out.push({e:"cita",ids:m[6].split(/\s*[,;]\s*/)});
    else if(m[7]!==undefined)out.push({e:"a",href:m[8],h:enLinea(m[7])});
    else out.push({e:"a",href:m[9],h:[m[9]]});
    p=m.index+m[0].length;
  }
  if(p<t.length)out.push(t.slice(p)); return out;
}
const LI=/^(\s*)(?:([-*+•])|(\d{1,3})[.)])\s+(.*)$/;
function analiza(md){
  const L=String(md||"").replace(/\r\n?/g,"\n").split("\n"), out=[]; let i=0;
  const celdas=l=>l.trim().replace(/^\||\|$/g,"").split(/(?<!\\)\|/).map(c=>enLinea(c.trim().replace(/\\\|/g,"|")));
  const sep=l=>/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l||"")&&l.includes("-");
  while(i<L.length){
    const l=L[i]; if(!l.trim()){i++;continue;}
    let m=/^\s*(```|~~~)/.exec(l);
    if(m){ const c=[]; i++; while(i<L.length&&!L[i].trim().startsWith(m[1]))c.push(L[i++]); i++; out.push({e:"pre",h:[c.join("\n")]}); continue; }
    m=/^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(l); if(m){ out.push({e:"h"+Math.min(6,Math.max(3,m[1].length+1)),h:enLinea(m[2])}); i++; continue; }
    if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)){ out.push({e:"hr"}); i++; continue; }
    if(l.includes("|")&&sep(L[i+1])){ const cab=celdas(l), filas=[]; i+=2; while(i<L.length&&L[i].includes("|")&&L[i].trim())filas.push(celdas(L[i++])); out.push({e:"table",cab,filas}); continue; }
    if(/^\s*>/.test(l)){ const c=[]; while(i<L.length&&/^\s*>/.test(L[i]))c.push(L[i++].replace(/^\s*>\s?/,"")); out.push({e:"blockquote",h:analiza(c.join("\n"))}); continue; }
    if(LI.test(l)){ const r=lista(i); out.push(r.nodo); i=r.i; continue; }
    const c=[l]; i++; while(i<L.length&&L[i].trim()&&!LI.test(L[i])&&!/^\s*(#{1,6}\s|>|```|~~~)/.test(L[i])&&!(L[i].includes("|")&&sep(L[i+1])))c.push(L[i++]);
    out.push({e:"p",h:c.flatMap((x,k)=>k?[{e:"br"},...enLinea(x.trim())]:enLinea(x.trim()))});
  }
  function lista(i){
    const a=LI.exec(L[i]), sang=a[1].length, ord=!!a[3], n={e:ord?"ol":"ul",...(ord&&a[3]!=="1"?{start:Number(a[3])}:{}),h:[]};
    while(i<L.length){
      if(!L[i].trim()){ const s=LI.exec(L[i+1]||""); if(s&&s[1].length>=sang&&(s[1].length>sang||!!s[3]===ord)){i++;continue;} break; }
      const m=LI.exec(L[i]);
      if(m){ if(m[1].length<sang)break; if(m[1].length>=sang+2&&n.h.length){ const r=lista(i); n.h.at(-1).h.push(r.nodo); i=r.i; continue; } if(!!m[3]!==ord)break; n.h.push({e:"li",h:enLinea(m[4])}); i++; continue; }
      if(/^\s+/.test(L[i])&&n.h.length){ n.h.at(-1).h.push({e:"br"},...enLinea(L[i].trim())); i++; continue; } break;
    }
    return {nodo:n,i};
  }
  return out;
}
/* ── Árbol → DOM ── */
const PERMITIDAS=new Set(["p","h3","h4","h5","h6","ul","ol","li","strong","em","code","pre","blockquote","hr","br"]);
function dom(arbol,o,doc=document){
  const fr=doc.createDocumentFragment();
  let omite=0; /* puntuación ya colocada junto a la cita anterior */
  for(const [k,n] of arbol.entries()){
    if(typeof n==="string"){ fr.append(n.slice(omite)); omite=0; continue; }
    if(n.e==="cita"){ for(const id of n.ids){ const f=o.fuente(id), b=doc.createElement(f?"button":"span"); b.className="cita"+(f?" cita-"+id[0]:" cita-falsa"); b.textContent=id;
        if(f){ b.type="button"; b.title=F.citaBreve&&f.tipo==="academica"?F.citaBreve(f):f.titulo+(f.pagina?", p. "+f.pagina:""); b.setAttribute("aria-label","Ver fuente "+id+": "+b.title); b.onclick=()=>o.abre(id); } else b.title="La respuesta cita una fuente que no existe"; fr.append(b); }
      /* La puntuación que sigue a la cita no debe quedar sola en la línea siguiente. */
      const s=arbol[k+1], m=typeof s==="string"&&s.match(/^[.,;:)»?!]+/); if(m&&fr.lastChild){ const g=doc.createElement("span"); g.className="junto"; g.append(fr.lastChild,m[0]); fr.append(g); omite=m[0].length; } continue; }
    if(n.e==="a"){ const u=F.urlSegura(n.href), a=doc.createElement(u?"a":"span"); if(u){a.href=u;a.target="_blank";a.rel="noopener noreferrer";} a.append(dom(n.h,o,doc)); fr.append(a); continue; }
    if(n.e==="table"){ const c=doc.createElement("div"), t=doc.createElement("table"), th=t.createTHead().insertRow(), tb=t.createTBody(); c.className="tabla"; c.tabIndex=0; c.setAttribute("role","region"); c.setAttribute("aria-label","Tabla");
      for(const x of n.cab){ const h=doc.createElement("th"); h.scope="col"; h.append(dom(x,o,doc)); th.append(h); } for(const f of n.filas){ const r=tb.insertRow(); for(const x of f)r.insertCell().append(dom(x,o,doc)); } c.append(t); fr.append(c); continue; }
    if(!PERMITIDAS.has(n.e))continue;
    const el=doc.createElement(n.e); if(n.start)el.start=n.start; if(n.h)el.append(dom(n.h,o,doc)); fr.append(el);
  }
  return fr;
}
/* ── Exportación ── */
const esc=t=>String(t??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function html(arbol){
  return arbol.map(n=>typeof n==="string"?esc(n):n.e==="cita"?'<sup class="c">'+n.ids.map(i=>'<a href="#f-'+i+'">'+i+"</a>").join(", ")+"</sup>":n.e==="a"?(F.urlSegura(n.href)?'<a href="'+esc(F.urlSegura(n.href))+'" rel="noopener noreferrer">'+html(n.h)+"</a>":html(n.h))
    :n.e==="table"?'<div class="tabla"><table><thead><tr>'+n.cab.map(c=>"<th>"+html(c)+"</th>").join("")+"</tr></thead><tbody>"+n.filas.map(f=>"<tr>"+f.map(c=>"<td>"+html(c)+"</td>").join("")+"</tr>").join("")+"</tbody></table></div>"
    :n.e==="hr"||n.e==="br"?"<"+n.e+">":PERMITIDAS.has(n.e)?"<"+n.e+(n.start?' start="'+n.start+'"':"")+">"+html(n.h||[])+"</"+n.e+">":"").join("");
}
const usadas=(turnos,fuente)=>[...new Set(turnos.flatMap(t=>t.fuentes||[]))].map(fuente).filter(Boolean);
const AVISO="Documento generado con asistencia de inteligencia artificial. Contraste las afirmaciones con las fuentes antes de utilizarlo.";
const quien=t=>t.rol==="persona"?"Consulta":"Respuesta";
function exportaMd({titulo,servicio,turnos,fuente,fecha=new Date()}){
  const fs=usadas(turnos,fuente);
  return ["# "+titulo,"",servicio+" · "+fecha.toLocaleString("es-ES",{dateStyle:"long",timeStyle:"short"}),"",...turnos.flatMap(t=>["## "+quien(t),"",t.texto.trim(),""]),
    ...(fs.length?["## Fuentes","",...fs.map(f=>"- **["+f.id+"]** "+F.apaMd(f)),""]:[]),"---","","*"+AVISO+"*",""].join("\n");
}
const CSS="body{margin:0;background:#fff;color:#171717;font:16px/1.6 Helvetica,Arial,sans-serif}main{max-width:46rem;margin:0 auto;padding:48px 20px 80px}h1{font-size:34px;letter-spacing:-.04em;line-height:1.1;border-top:6px solid #c91820;padding-top:24px}h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#c91820;border-top:1px solid #d6d6d6;padding-top:20px;margin-top:36px}.q{font-size:19px}.m{color:#666}.c{font-size:11px}.c a,a{color:#c91820}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;vertical-align:top;border-top:1px solid #d6d6d6;padding:8px 10px 8px 0}.tabla{overflow-x:auto}pre{white-space:pre-wrap;background:#f5f5f3;padding:12px}blockquote{margin:0;padding-left:14px;border-left:3px solid #c91820}li{margin:.3em 0}@media print{main{padding:0;max-width:none}}";
function exportaHtml({titulo,servicio,turnos,fuente,fecha=new Date()}){
  const fs=usadas(turnos,fuente);
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(titulo)+"</title><style>"+CSS+"</style></head><body><main><h1>"+esc(titulo)+'</h1><p class="m">'+esc(servicio+" · "+fecha.toLocaleString("es-ES",{dateStyle:"long",timeStyle:"short"}))+"</p>"
    +turnos.map(t=>"<h2>"+quien(t)+"</h2>"+(t.rol==="persona"?'<p class="q">'+esc(t.texto).replace(/\n/g,"<br>")+"</p>":html(analiza(t.texto)))).join("")
    +(fs.length?"<h2>Fuentes</h2>"+fs.map(f=>'<p id="f-'+f.id+'"><strong>'+f.id+"</strong> "+F.apa(f).map(x=>x.i?"<em>"+esc(x.t)+"</em>":esc(x.t)).join("")+"</p>").join(""):"")+'<p class="m">'+esc(AVISO)+"</p></main></body></html>";
}
/* Texto para lectura en voz alta: sin marcas, tablas ni identificadores. */
const hablado=t=>String(t).replace(new RegExp(RE_CITA.source,"g"),"").replace(/```[\s\S]*?```/g," ").replace(/^\s*\|.*$/gm,"").replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replace(/https?:\/\/\S+/g,"").replace(/^#{1,6}\s+(.*)$/gm,"$1.").replace(/^\s*(?:[-*+•]|\d+[.)])\s+/gm,"").replace(/[*_`>#]+/g,"").replace(/ +([.,;:])/g,"$1").replace(/[ \t]+/g," ").replace(/\n{2,}/g,"\n").trim();
const api={analiza,enLinea,dom,html,exportaMd,exportaHtml,hablado,esc,usadas};
if(nodo)module.exports=api; else root.TextoAsistente=api;
})(typeof window!=="undefined"?window:globalThis);
