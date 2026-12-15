// Records the frames of a CrazyGames preview video from a dev server: real gameplay at real speed, frame by
// frame on a fake clock (exactly 1/30 s of game time per frame), no cursor, no sound. See tools/video/README.md.
// Usage: node tools/video/record.cjs landscape|portrait   (dev server with VITE_ADS=none on $URL)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HERE = __dirname;
const ROOT = path.join(HERE, '..', '..');
const URL = process.env.URL ?? 'http://localhost:5174/';
const orient = process.argv[2] ?? 'landscape';
const VP = orient === 'portrait' ? { width: 1080, height: 1620 } : { width: 1920, height: 1080 };
const OUT = path.join(HERE, 'out', orient);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const T0 = 1800000000000;
const HINTS = JSON.stringify({ cops: true, muscle: true, block: true, crew: true });
const FIRST = JSON.stringify(['city', 'raid', 'lots', 'hire']);
let n = 0;
const marks = {};
const errors = [];

async function open(b, save) {
  const ctx = await b.newContext({ viewport: VP, deviceScaleFactor: 1 });
  await ctx.addInitScript(([sv, hints, first]) => {
    // Headless capture drops tiles of the opaque WebGL layer; keeping the buffer lets each frame be read back.
    const gc = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl' || type === 'webgl2') attrs = { ...(attrs || {}), preserveDrawingBuffer: true };
      return gc.call(this, type, attrs);
    };
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.clear();
    localStorage.setItem('afoo.hints', hints);
    localStorage.setItem('afoo.firstHints', first);
    if (sv) localStorage.setItem('afoo.save', sv);
    // Hover tooltips are help for a resting mouse; a video has no mouse.
    addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '.tip-bubble{display:none!important}';
      document.head.append(st);
    });
  }, [save, HINTS, FIRST]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await p.clock.install({ time: T0 });
  await p.goto(URL);
  for (let i = 0; i < 300; i++) {
    await p.clock.runFor(100);
    await p.waitForTimeout(15);
    if (await p.locator('#tab-desk').count()) break;
    if (await p.locator('#btn-continue').count()) {
      await p.click('#btn-continue');
      await p.waitForTimeout(50);
    }
  }
  await p.mouse.move(0, VP.height - 1);
  return p;
}
const pump = async (p, ms) => { for (let t = 0; t < ms; t += 100) { await p.clock.runFor(100); await p.waitForTimeout(5); } };
async function rec(p, name, frames, act) {
  marks[name] = n;
  for (let f = 0; f < frames; f++) {
    if (act) await act(f);
    await p.clock.runFor(f % 3 === 2 ? 34 : 33);
    const id = String(n++).padStart(5, '0');
    await p.screenshot({ path: `${OUT}/${id}.png` });
    // The game canvas as drawn, for the tiles the screenshot dropped (filled in by fill.py).
    const c = await p.evaluate(() => {
      const el = [...document.querySelectorAll('.stage-slot canvas, #app > canvas, canvas')].find((x) => x.width > 400 && x.offsetParent);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, url: el.toDataURL('image/png') };
    });
    if (c) {
      fs.writeFileSync(`${OUT}/c${id}.png`, Buffer.from(c.url.split(',')[1], 'base64'));
      fs.writeFileSync(`${OUT}/c${id}.json`, JSON.stringify({ x: c.x, y: c.y, w: c.w, h: c.h }));
    }
  }
}
const D = (p, a) => p.evaluate((x) => window.__afoo.dispatch(x), a);
async function deskPoint(p, fx, fy) {
  const r = await p.locator('#stage-office').boundingBox();
  return { x: r.x + r.width * fx, y: r.y + r.height * fy };
}

(async () => {
  // Same rule as playwright.config.ts: use a preinstalled Chromium when the machine has one.
  const pre = '/opt/pw-browsers/chromium';
  const b = await chromium.launch(fs.existsSync(pre) ? { executablePath: pre } : {});
  // Cover: the opening frame is the static cover (1.5 s).
  // The portrait cover is the shipped 800x1200 one, scaled by fill.py (cover.py) to 1080x1620 nearest-neighbour.
  const cover = path.join(ROOT, 'docs', 'store', orient === 'portrait' ? 'cover_portrait_800x1200.png' : 'cover_landscape_1920x1080.png');
  marks.cover = n;
  for (let f = 0; f < 45; f++) fs.copyFileSync(cover, `${OUT}/${String(n++).padStart(5, '0')}.png`);

  // A. The first minutes: a back room, the first visitor gone, hustling the desk for the first dollars.
  const a = await open(b, null);
  {
  await a.click('#tut-skip');
  await pump(a, 800);
  await a.locator('#visit button[data-opt="1"]').click();
  await pump(a, 400);
  await a.locator('#visit-continue').click();
  await pump(a, 2500);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  await rec(a, 'hustle', 100, async (f) => {
    if (f === 38 || f === 72) {
      const btn = a.locator('#biz-protection button.gold').last();
      if (await btn.count()) await btn.click();
      await a.mouse.move(0, VP.height - 1);
    } else if (f % 4 === 1) { const pt = await deskPoint(a, 0.3 + rnd() * 0.4, 0.74 + rnd() * 0.12); await a.mouse.click(pt.x, pt.y); }
  });
  await a.context().close();
  }

  // B. An hour and a half in: the operation, buying ten at a time.
  // A staged save: a greedy-bot run at 95 minutes with a few border blocks handed back to rival families.
  const m = await open(b, fs.readFileSync(path.join(HERE, 'save-video.json'), 'utf8'));
  await pump(m, 1500);
  await m.click('#scene-operation');
  await m.locator('.mode-toggle button').nth(1).click();
  await m.mouse.move(0, VP.height - 1);
  await pump(m, 1200);
  const buy = async (id) => {
    const btn = m.locator(`#biz-${id} button.gold`).last();
    if (await btn.count()) { await btn.scrollIntoViewIfNeeded(); await btn.click(); await m.mouse.move(0, VP.height - 1); }
  };
  await rec(m, 'operation', 120, async (f) => {
    if (f === 18) await buy('protection');
    if (f === 55) await buy('bar');
    if (f === 90) await buy('numbers');
  });

  // C. A visitor walks in: Velvet, in a white suit.
  await m.click('#scene-office');
  await m.mouse.move(0, VP.height - 1);
  await pump(m, 600);
  await D(m, { type: 'debug', debug: { op: 'card', id: 'ch1_velvet_white_suit' } });
  await rec(m, 'visit', 130, async (f) => {
    if (f === 92) { const o = m.locator('#visit button[data-opt="1"]'); if (await o.count()) await o.click(); await m.mouse.move(0, VP.height - 1); }
  });

  // D. The City: a turf war over a rival block.
  const cont = m.locator('#visit-continue');
  if (await cont.count()) await cont.click();
  await pump(m, 1500);
  await m.click('#tab-city');
  await m.mouse.move(0, VP.height - 1);
  await pump(m, 1200);
  let target = null;
  let closeAt = -1;
  await rec(m, 'city', 165, async (f) => {
    // The fight's result comes up as a modal: leave it a second, then back to the map with the new block.
    if (f > 40 && closeAt < 0 && (await m.locator('.modal .px-btn.gold').count())) closeAt = f + 30;
    if (f === closeAt) { await m.locator('.modal .px-btn.gold').first().click(); await m.mouse.move(0, VP.height - 1); }
    if (f === 6) {
      target = await m.evaluate(() => {
        const a = window.__afoo;
        const s = a.S();
        if (s.soldiers < 10) a.dispatch({ type: 'recruitSoldiers', count: 10 });
        for (const id of ['b_5_3', 'b_5_2', 'b_5_4', 'b_6_2', 'b_7_1', 'b_7_0'])
          if (a.dispatch({ type: 'startAttack', blockId: id, soldiers: a.S().soldiers })) return id;
        return null;
      });
    }
  });
  console.log(JSON.stringify({ orient, frames: n, marks, target, errors: errors.slice(0, 8) }));
  await b.close();
})();
