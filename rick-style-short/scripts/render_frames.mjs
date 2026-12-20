#!/usr/bin/env node
// Low-memory single-worker Playwright + SwiftShader renderer with --resume support.
// Tuned specifically for Linux 64-bit, AMD EPYC 2 cores (1 thread/core), 8 GB RAM, ZERO GPU.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from '../engine/node_modules/playwright-core/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENGINE_DIR = path.join(ROOT, 'engine');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { mode: 'final', outDir: path.join(ROOT, 'build', 'frames'), width: 720, height: 1280, fps: 24, story: null, resume: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--mode') out.mode = args[++i];
    else if (args[i] === '--out-dir') out.outDir = path.resolve(args[++i]);
    else if (args[i] === '--width') out.width = parseInt(args[++i], 10);
    else if (args[i] === '--height') out.height = parseInt(args[++i], 10);
    else if (args[i] === '--fps') out.fps = parseInt(args[++i], 10);
    else if (args[i] === '--story') out.story = path.resolve(args[++i]);
    else if (args[i] === '--resume') out.resume = true;
  }
  return out;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function startServer(baseDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0];
      const fp = path.join(baseDir, clean === '/' ? 'index.html' : clean);
      if (fp.startsWith(baseDir) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  const opts = parseArgs();
  fs.mkdirSync(opts.outDir, { recursive: true });
  const storyData = opts.story ? JSON.parse(fs.readFileSync(opts.story, 'utf-8')) : { duration: 15 };
  const duration = storyData.duration || 15;

  const timestamps = [];
  if (opts.mode === 'clay' || opts.mode === 'still') {
    for (let i = 0; i < 4; i++) timestamps.push(Number(((i / 3) * Math.max(0.1, duration - 0.1)).toFixed(3)));
  } else {
    const step = 1 / opts.fps;
    for (let t = 0; t < duration; t += step) timestamps.push(t);
  }

  // Skip already-rendered frames if --resume is active
  const pending = timestamps
    .map((t, idx) => ({ idx, t, file: path.join(opts.outDir, `frame_${String(idx).padStart(5, '0')}.png`) }))
    .filter((item) => !(opts.resume && fs.existsSync(item.file) && fs.statSync(item.file).size > 1000));

  if (pending.length === 0) {
    console.log(`All ${timestamps.length} frames already rendered in ${opts.outDir}`);
    return;
  }

  const { server, port } = await startServer(ENGINE_DIR);
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage', // prevents /dev/shm crashes inside Linux containers!
      '--no-sandbox',
    ],
  });

  // Collect browser console/page errors so a broken frame fails the render loudly
  // instead of being silently encoded into the MP4.
  const pageErrors = [];

  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height } });
    page.on('console', (msg) => {
      const type = msg.type();
      const text = msg.text();
      if (type === 'error') {
        pageErrors.push(`CONSOLE ERROR: ${text}`);
        console.error(`[browser console error] ${text}`);
      } else if (type === 'warning') {
        console.warn(`[browser console warning] ${text}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`PAGE ERROR: ${err.message}`);
      console.error(`[page error] ${err.message}`);
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?mode=${opts.mode}&w=${opts.width}&h=${opts.height}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__READY__ === true, { timeout: 30000 });
    await page.evaluate((data) => window.__loadStory(data), storyData);

    for (let k = 0; k < pending.length; k++) {
      const item = pending[k];
      await page.evaluate((sec) => window.__renderAtTime(sec), item.t);
      await page.screenshot({ path: item.file, type: 'png' });
      if (k % 24 === 0 || pending.length <= 8) {
        console.log(`Frame ${item.idx + 1}/${timestamps.length} (${item.t.toFixed(2)}s)`);
      }
    }
    console.log(`Rendered ${pending.length} frames (total ${timestamps.length}) in ${opts.outDir}`);

    if (pageErrors.length > 0) {
      throw new Error(`Render failed with ${pageErrors.length} browser/page error(s):\n${pageErrors.join('\n')}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
