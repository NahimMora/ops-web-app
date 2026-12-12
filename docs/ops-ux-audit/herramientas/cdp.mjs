// Controlador mínimo CDP (Node 22, WebSocket global) sobre Chrome headless. Solo navega y fotografía.
import { spawn } from "node:child_process";
import fs from "node:fs";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
export const SHOTS = "./shots";

export async function launch(output = SHOTS) {
  const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, "--user-data-dir=./chrome-profile", "--no-first-run", "--disable-gpu", "--hide-scrollbars=false", "about:blank"], { stdio: "ignore" });
  let ws;
  for (let i = 0; i < 40; i++) {
    try { const t = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); ws = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; if (ws) break; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  const sock = new WebSocket(ws);
  await new Promise((r) => (sock.onopen = r));
  let id = 0; const pending = new Map();
  sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (d) => (d.error ? rej(new Error(d.error.message)) : res(d.result))); sock.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description ?? "")); return r.result.value; };
  const viewport = (w, h, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile, screenWidth: w, screenHeight: h });
  const shot = async (name, full = false) => {
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(full ? { fromSurface: true } : {}) });
    fs.writeFileSync(`${output}/${name}.png`, Buffer.from(r.data, "base64")); return name;
  };
  const goto = async (url) => { await send("Page.navigate", { url }); await sleep(1500); };
  const close = async () => { try { await send("Browser.close"); } catch {} proc.kill(); };
  return { send, ev, viewport, shot, goto, sleep, close };
}
