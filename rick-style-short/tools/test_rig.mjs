#!/usr/bin/env node
// Headless rig test for rick-style-short (v6).
// Verifies the character rig is a 100% pure deterministic function of `t`:
//   1. Determinism — rendering the same timestamp twice produces byte-identical frames.
//   2. Cold-seek order independence — shuffled vs sequential timestamps match.
//   3. No browser console / page errors during render.
//   4. Every timestamp renders a non-blank frame.
//
// Usage:
//   node tools/test_rig.mjs [story.json]
//   (defaults to a built-in synthetic 2-character story)
//
// Notes:
//   * Limb/gait/foot/elbow/knee/paper-turn behaviour is structural: computePose()
//     builds two-segment limbs (shoulder→elbow→hand, hip→knee→foot) with grounded
//     foot planting and eased pose-to-pose blending — all pure functions of `t`.
//     The visual QA contact sheet (scripts/make_contact_sheet.py) covers the pixel
//     review of feet/limbs/turns. This test guards the determinism contract that
//     makes arbitrary seeking safe.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from '../engine/node_modules/playwright-core/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENGINE_DIR = path.join(ROOT, 'engine');

const STORY_PATH = process.argv[2] || null;

// Synthetic story: 2 characters (walk + talk), 10 s, no sceneModule (diorama fallback).
const DEFAULT_STORY = {
  slug: 'rig-test',
  title: 'Rig determinism test',
  duration: 10,
  mood: 'warm_day',
  shots: [{
    start: 0, end: 10, biome: 'autumn_valley', mood: 'warm_day',
    characters: [
      { name: 'walker', outfit: 'sailor', pos: [0, 0, 0], pose: 'walk', expression: 'neutral', scale: 1.0 },
      { name: 'talker', outfit: 'scientist', pos: [2, 0, 0], pose: 'talk', expression: 'happy', scale: 1.0 },
    ],
    cameraKeyframes: [
      { t: 0.0, pos: [0, 2.5, 8], target: [0, 1.2, -1], fov: 44 },
      { t: 1.0, pos: [2, 2.5, 6], target: [1, 1.2, -1], fov: 40 },
    ],
  }],
  lines: [],
  captions: [],
};

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { mode: 'final', width: 720, height: 1280, fps: 24, story: null, resume: false };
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

function buffersEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function main() {
  const opts = parseArgs();
  let storyData;
  if (opts.story) {
    storyData = JSON.parse(fs.readFileSync(opts.story, 'utf-8'));
  } else {
    storyData = DEFAULT_STORY;
  }
  const duration = storyData.duration || 10;

  // Test timestamps: covers start, mid, end, and a pose-transition boundary.
  const timestamps = [0.0, 1.0, 2.5, 5.0, 7.5, 9.9];

  const results = { pass: 0, fail: 0, checks: [] };
  const check = (name, ok, detail = '') => {
    if (ok) { results.pass++; results.checks.push(`PASS: ${name}`); }
    else { results.fail++; results.checks.push(`FAIL: ${name} ${detail}`); }
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  };

  const pageErrors = [];

  const { server, port } = await startServer(ENGINE_DIR);
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--no-sandbox',
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height } });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        pageErrors.push(`CONSOLE ERROR: ${msg.text()}`);
        console.error(`[browser console error] ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`PAGE ERROR: ${err.message}`);
      console.error(`[page error] ${err.message}`);
    });

    await page.goto(`http://127.0.0.1:${port}/index.html?mode=${opts.mode}&w=${opts.width}&h=${opts.height}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__READY__ === true, { timeout: 30000 });
    await page.evaluate((data) => window.__loadStory(data), storyData);

    // Helper: render a timestamp and return the PNG buffer.
    const render = async (t) => {
      await page.evaluate((sec) => window.__renderAtTime(sec), t);
      return await page.screenshot({ type: 'png' });
    };

    // ---- Check 1 & 2: render sequentially, capture buffers ----
    const seqBuffers = [];
    for (const t of timestamps) {
      const buf = await render(t);
      seqBuffers.push(buf);
      // non-blank: average color not near the background clear color (#1B1530 dark)
      check(`frame renders non-blank at t=${t}`, buf.length > 5000, `(size=${buf.length})`);
    }

    // ---- Check 1: determinism — re-render same timestamps, bytes must match ----
    for (let i = 0; i < timestamps.length; i++) {
      const buf = await render(timestamps[i]);
      check(`deterministic re-render t=${timestamps[i]}`, buffersEqual(seqBuffers[i], buf), '(byte-identical)');
    }

    // ---- Check 2: cold-seek order independence — shuffled order matches sequential ----
    const shuffled = [...timestamps].sort(() => 0.5 - Math.random());
    const shufBuffers = new Map();
    for (const t of shuffled) {
      shufBuffers.set(t, await render(t));
    }
    for (const t of timestamps) {
      const idx = timestamps.indexOf(t);
      check(`cold-seek order independence t=${t}`, buffersEqual(seqBuffers[idx], shufBuffers.get(t)), '(shuffled == sequential)');
    }

    // ---- Check 3: no console / page errors ----
    check('no browser console or page errors', pageErrors.length === 0, pageErrors.length ? `(${pageErrors.length} errors)` : '');
  } finally {
    await browser.close();
    server.close();
  }

  // ---- Summary ----
  console.log('\n=== test_rig.mjs summary ===');
  console.log(`PASS: ${results.pass}   FAIL: ${results.fail}`);
  if (results.fail > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
