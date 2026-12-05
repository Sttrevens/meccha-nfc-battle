#!/usr/bin/env node
// Export the card designs as PNG: node tools/cards.mjs <game.html> <outDir> [--scale 3] [--tier 0]
//   <outDir>/front-<id>.png   the card face exactly as the game draws it on the reveal screen (18 parts)
//   <outDir>/back.png         the card back (the reveal screen before the flip)
//   <outDir>/sheet-fronts.png all fronts in one sheet;  <outDir>/pair.png one front and the back side by side
// The game itself renders the cards (reveal overlay, real 3D art, real data), so the PNGs cannot drift from the product.
import fs from 'node:fs';
import path from 'node:path';
import {launch, parseArgs, address, delay, consoleChecks} from './shot.mjs';

const a = parseArgs(process.argv.slice(2)), [file, outDir] = a._;
if (!file || !outDir) { console.error('usage: node tools/cards.mjs <game.html> <outDir> [--scale 3]'); process.exit(1); }
const scale = +(a.scale || 3), out = path.resolve(outDir);
fs.mkdirSync(out, {recursive: true});
const IDS = ['w1','w2','w3','w4','w5','w6','w7','w8','w9','h1','h2','h3','t1','t2','t3','l1','l2','l3'];
const {browser, page} = await launch('1280x720');
const messages = consoleChecks(page);
const assertPage = () => { if (messages.length) throw new Error('card export page errors: ' + messages.slice(0, 5).map(m => m.text).join('; ')); };
try {
await page.setViewport({width: 1280, height: 720, deviceScaleFactor: scale});
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('mecha_coach_v1', '1'); } catch (e) {} });
await page.goto(address(file) + '?cards=1');
await page.waitForFunction(() => !!window.__mecha, {timeout: 20000}); await delay(3500);
assertPage();
await page.evaluate(() => { window.__mecha.goRoot('hub'); });
const shotCard = async (name) => {
  const el = await page.$('.rv-card .flip');
  if (!el) throw new Error('card export has no card element: ' + name);
  const box = await el.boundingBox();
  if (!box || !box.width || !box.height) throw new Error('card export has no visible card: ' + name);
  assertPage();
  const pad = 14;                                              // a little air for the card's glow
  await page.screenshot({path: path.join(out, name), omitBackground: false, clip: {x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad}});
};
let backDone = false;
for (const id of IDS) {
  await page.evaluate(id => { const m = window.__mecha; document.querySelector('#ov-reveal').classList.remove('show'); m.queueReveal(id, 'NEW CARD'); }, id);
  await delay(250);
  await page.evaluate(() => { const f = document.querySelector('#rv-flip'); clearTimeout(window.__mecha.REV.flipT); f.classList.remove('on'); });
  await delay(900);
  if (!backDone) { await page.evaluate(() => document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; })); await shotCard('back.png'); backDone = true; }   // looping animations are frozen at their first frame so the export is deterministic
  await page.evaluate(() => document.querySelector('#rv-flip').classList.add('on'));
  await delay(1700);                                           // flip finished, 3D art generated and faded in
  await shotCard(`front-${id}.png`);
  await page.evaluate(() => { const m = window.__mecha; m.REV.queue.length = 0; m.REV.busy = false; m.REV.cur = null; document.querySelector('#ov-reveal').classList.remove('show'); });
  await delay(150);
}
// Contact sheet and front/back pair, composed by the browser from the exported PNGs (no image libraries needed).
const compose = async (name, html, w, h) => {
  const f = path.join(out, '_' + name + '.html');
  fs.writeFileSync(f, `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#07061a;font:600 18px system-ui;color:#7fe}img{display:block}</style>${html}`);
  await page.setViewport({width: w, height: h, deviceScaleFactor: 1});
  try {
    await page.goto('file://' + f);
    await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), {timeout: 10000});
    assertPage();
    await page.screenshot({path: path.join(out, name)});
  } finally { fs.unlinkSync(f); }
};
const cell = id => `<div style="width:420px;height:640px;display:flex;align-items:center;justify-content:center"><img src="front-${id}.png" style="max-width:420px;max-height:640px"></div>`;
await compose('sheet-fronts.png', `<div style="display:grid;grid-template-columns:repeat(6,420px);gap:14px;padding:14px;width:max-content">${IDS.map(cell).join('')}</div>`, 6 * 420 + 7 * 14, 3 * 640 + 4 * 14);
await compose('pair.png', `<div style="display:flex;gap:40px;padding:30px;align-items:flex-start;width:max-content"><img src="front-w3.png" style="height:760px"><img src="back.png" style="height:760px;width:auto"></div>`, 2 * 560 + 100, 820);
assertPage();
const files = ['back.png', ...IDS.map(id => `front-${id}.png`), 'sheet-fronts.png', 'pair.png'];
for (const name of files) if (!fs.statSync(path.join(out, name)).size) throw new Error('empty export: ' + name);
console.log(JSON.stringify({out, files: files.length, errors: []}));
} finally { await browser.close(); }
