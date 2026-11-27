// 用 CDP 在真实手机视口截图：node _probe/devshot.mjs <url> <out.png> [w] [h] [waitMs]
// 旧版 --headless --window-size 只裁图不改视口，新版 headless 视口固定 500，
// 所以窄屏布局必须走 Emulation.setDeviceMetricsOverride。
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const url = process.argv[2] || "http://127.0.0.1:8137/";
const out = process.argv[3] || "_probe/out/devshot.png";
const W = parseInt(process.argv[4] || "390", 10);
const H = parseInt(process.argv[5] || "844", 10);
const WAIT = parseInt(process.argv[6] || "7000", 10);
const PORT = 9333;

const CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const bin = CANDIDATES.find((p) => fs.existsSync(p));
if (!bin) { console.error("找不到 Chrome/Edge"); process.exit(1); }

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lr-cdp-"));
const child = spawn(bin, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(pathname, method = "GET") {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}${pathname}`, { method });
      if (r.ok) return await r.json();
    } catch { /* 还没起来 */ }
    await sleep(150);
  }
  throw new Error("CDP 端口没起来");
}

let ws;
try {
  const ver = await json("/json/version");
  const target = await json(`/json/new?${encodeURIComponent(url)}`, "PUT");
  await sleep(400);
  ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    }
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: W, height: H, deviceScaleFactor: 2, mobile: true,
  });
  await send("Page.navigate", { url });
  const expr = process.argv[7];
  let extra = null, exprOut = null;
  if (expr) {
    await sleep(Math.max(600, WAIT >> 1));
    const r0 = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    exprOut = r0 && r0.result ? r0.result.value : null;
    await sleep(Math.max(600, WAIT >> 1));
  } else {
    await sleep(WAIT);
  }
  const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
  const info = await send("Runtime.evaluate", {
    expression: "JSON.stringify({w:innerWidth,h:innerHeight,u:getComputedStyle(document.querySelector('#stage')).getPropertyValue('--u')})",
    returnByValue: true,
  });
  if (expr) {
    const r = await send("Runtime.evaluate", {
      expression: "JSON.stringify({ui:document.body.dataset.ui, on:[...document.querySelectorAll('.screen.on')].map(e=>e.id), cards:(window.__loop&&__loop.game)?__loop.game.cells.filter(c=>c.card).length:-1, hand:(window.__loop&&__loop.game)?__loop.game.pile.hand.length:-1})",
      returnByValue: true,
    });
    extra = r.result && r.result.value;
  }
  console.log(JSON.stringify({ out, viewport: `${W}x${H}`, page: info.result.value, bin: path.basename(bin), exprOut, extra }, null, 2));
  console.log(ver.Browser);
} finally {
  try { ws && ws.close(); } catch {}
  child.kill();
  await sleep(600);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome 可能还占着目录 */ }
}
