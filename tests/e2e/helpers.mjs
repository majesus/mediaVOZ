import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".md": "text/markdown" };

export function servidor() {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const f = path.join(RAIZ, u.endsWith("/") ? u + "index.html" : u);
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("no"); }
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(res);
    }).listen(0, "127.0.0.1", () => ok({ url: "http://127.0.0.1:" + s.address().port, cierra: () => new Promise(r => s.close(r)) }));
  });
}

export const lanza = () => chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
});

/* Simula la API de Google: el endpoint de tokens responde y el WebSocket se cierra con el código y el motivo indicados. */
export async function simulaGoogle(ctx, { code = 1011, reason = "", cierraTras = 150 } = {}) {
  const peticiones = { tokens: 0 };
  await ctx.route("**/auth_tokens", r => { peticiones.tokens++; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: "auth_tokens/prueba" }) }); });
  await ctx.addInitScript(({ code, reason, cierraTras }) => {
    window.__sockets = 0;
    window.WebSocket = class {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      constructor() { window.__sockets++; this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); setTimeout(() => { this.readyState = 3; this.onclose && this.onclose({ code, reason }); }, cierraTras); }, 40); }
      send() {} close() {}
    };
  }, { code, reason, cierraTras });
  return peticiones;
}

export const CUOTA = "You exceeded your current quota, please check your plan and billing details.";
