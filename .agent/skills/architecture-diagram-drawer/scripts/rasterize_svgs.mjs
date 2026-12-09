#!/usr/bin/env node
/**
 * Zero-dependency SVG-to-PNG rasterizer using headless Edge/Chrome over CDP (Node.js 22+).
 * Usage: node rasterize_svgs.mjs <input_svg_dir> <output_png_dir> [--scale 2]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node rasterize_svgs.mjs <input_svg_dir> <output_png_dir> [--scale 2]');
  process.exit(1);
}

const SVG_DIR = path.resolve(args[0]);
const OUT_DIR = path.resolve(args[1]);
const scaleIdx = args.indexOf('--scale');
const SCALE = scaleIdx >= 0 && args[scaleIdx + 1] ? Number(args[scaleIdx + 1]) : 2;

function findBrowser() {
  if (process.env.DIAGRAM_BROWSER && fs.existsSync(process.env.DIAGRAM_BROWSER)) {
    return process.env.DIAGRAM_BROWSER;
  }
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium/Edge/Chrome browser found. Set DIAGRAM_BROWSER env var.');
}

const BROWSER = findBrowser();
fs.mkdirSync(OUT_DIR, { recursive: true });
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'arch-svg-cdp-'));
const svgFiles = fs.readdirSync(SVG_DIR).filter(f => f.toLowerCase().endsWith('.svg')).sort();

if (!svgFiles.length) {
  console.log('No .svg files found in', SVG_DIR);
  process.exit(0);
}

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.slice(1));
  const full = path.join(SVG_DIR, name);
  if (fs.existsSync(full)) {
    const svg = fs.readFileSync(full, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:0;background:#fff;}svg{display:block;}</style></head><body>${svg}</body></html>`);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const httpPort = server.address().port;
const cdpPort = 9400 + Math.floor(Math.random() * 400);

const browserProc = spawn(BROWSER, [
  '--headless=new',
  `--remote-debugging-port=${cdpPort}`,
  '--remote-debugging-address=127.0.0.1',
  '--remote-allow-origins=*',
  `--user-data-dir=${PROFILE_DIR}`,
  '--window-size=1400,1000',
  '--disable-gpu',
  '--no-sandbox',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitCdp() {
  for (let i = 0; i < 45; i++) {
    for (const host of ['127.0.0.1', '[::1]']) {
      try {
        const r = await fetch(`http://${host}:${cdpPort}/json`);
        const t = (await r.json()).find(x => x.type === 'page');
        if (t?.webSocketDebuggerUrl) return t.webSocketDebuggerUrl;
      } catch {}
    }
    await sleep(200);
  }
  throw new Error('Browser CDP did not start in time.');
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.m = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = e => {
      const d = JSON.parse(e.data);
      if (d.id && this.m.has(d.id)) {
        const { res, rej } = this.m.get(d.id);
        this.m.delete(d.id);
        if (d.error) rej(new Error(d.error.message)); else res(d.result);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.m.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

try {
  const wsUrl = await waitCdp();
  const cdp = new CDP(wsUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  for (const f of svgFiles) {
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/${encodeURIComponent(f)}` });
    await sleep(160);
    const ev = await cdp.send('Runtime.evaluate', {
      expression: '(() => { const s = document.querySelector("svg"); const r = s.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) }; })()',
      returnByValue: true,
    });
    const { w, h } = ev.result.value;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: SCALE, mobile: false });
    await sleep(50);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    const outPng = path.join(OUT_DIR, f.replace(/\.svg$/i, '.png'));
    fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
    console.log(`OK ${path.basename(outPng)} (${w}x${h} @${SCALE}x)`);
  }
  cdp.close();
} finally {
  server.close();
  try { browserProc.kill(); } catch {}
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
}
