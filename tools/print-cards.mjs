#!/usr/bin/env node
// Print-ready card files: node tools/print-cards.mjs <game.html> <outDir>
//   One spec for every card: trim 63x88 mm, 3 mm bleed -> 69x94 mm canvas at 600 dpi (1630x2220 px).
//   The card box (58x83 mm) sits 2.5 mm inside the trim, the bleed is filled with the card background.
//   <outDir>/front-<id>.png (18), back.png, cards-print-69x94mm.pdf (front/back alternating), proof-guides.png (review only)
// The game draws the cards (same markup and CSS as the reveal screen); print-only CSS fixes the size and art window,
// drops screen effects (outer shadows, holo sweep, level tag) and the 3D art is re-rendered at print resolution.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {launch, parseArgs, address, delay, consoleChecks} from './shot.mjs';

const a = parseArgs(process.argv.slice(2)), [file, outDir] = a._;
if (!file || !outDir) { console.error('usage: node tools/print-cards.mjs <game.html> <outDir>'); process.exit(1); }
const out = path.resolve(outDir);
fs.mkdirSync(out, {recursive: true});
const IDS = ['w1','w2','w3','w4','w5','w6','w7','w8','w9','h1','h2','h3','t1','t2','t3','l1','l2','l3'];
const MM = {W: 69, H: 94, bleed: 3, inset: 2.5}, BOX = {x: MM.bleed + MM.inset, w: MM.W - 2 * (MM.bleed + MM.inset), h: MM.H - 2 * (MM.bleed + MM.inset)};
const PX = {W: 1630, H: 2220}, DSF = 4;                      // 69 mm @ 600 dpi = 1630 px; stage is drawn in CSS px x4
const K = PX.W / DSF / MM.W;                                 // CSS px per mm
const css = mm => +(mm * K).toFixed(3);
const BG = '#07051a';
const PRINT_CSS = `
#print-stage{position:fixed;left:0;top:0;z-index:2147483647;width:${PX.W / DSF}px;height:${PX.H / DSF}px;background:${BG};overflow:hidden}
#print-stage .slot{position:absolute;left:${css(BOX.x)}px;top:${css(BOX.x)}px;width:${css(BOX.w)}px;height:${css(BOX.h)}px}
#print-stage .pcard.big{width:100%;height:100%;max-height:none;box-shadow:none;cursor:default}
#print-stage .pcard .pc-art{aspect-ratio:auto;height:${css(BOX.w * 2 / 3)}px;flex:none;min-height:0}
#print-stage .pcard .pc-foot{flex:1 1 0;min-height:0}
#print-stage .pc-lvtag{display:none}
#print-stage .pcard.b2-holo .pc-art::after{display:none}
#print-stage .flip-back{position:absolute;inset:0;transform:none;box-shadow:none}
#print-stage *{animation:none!important;transition:none!important}`;

// PDF: one full-bleed page per PNG, page = 69x94 mm exactly, TrimBox = 63x88 mm. PNG IDAT data is embedded as-is
// (FlateDecode + PNG predictor), so the PDF is lossless and needs no image library.
function writePdf(files, dest) {
  const pt = mm => +(mm * 72 / 25.4).toFixed(3), W = pt(MM.W), H = pt(MM.H), b = pt(MM.bleed);
  const objs = [], add = body => { objs.push(body); return objs.length; };
  const catalog = add(null), tree = add(null), kids = [], images = new Map();   // the back is embedded once, shared by its pages
  for (const f of files) {
    if (!images.has(f)) {
    const buf = fs.readFileSync(f);
    let w = 0, h = 0, idat = [];
    for (let i = 8; i < buf.length;) {
      const len = buf.readUInt32BE(i), type = buf.toString('latin1', i + 4, i + 8), data = buf.subarray(i + 8, i + 8 + len);
      if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[9] !== 2 || data[12] !== 0) throw new Error(f + ': expected 8-bit RGB non-interlaced PNG'); }
      if (type === 'IDAT') idat.push(data);
      i += 12 + len;
    }
    const img = Buffer.concat(idat);
    images.set(f, add([`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${w} >> /Length ${img.length} >>`, img]));
    }
    const im = images.get(f);
    const draw = Buffer.from(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`);
    const cs = add([`<< /Length ${draw.length} >>`, draw]);
    kids.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /BleedBox [0 0 ${W} ${H}] /TrimBox [${b} ${b} ${+(W - b).toFixed(3)} ${+(H - b).toFixed(3)}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${cs} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objs[tree - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const parts = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')], offs = [];
  let pos = parts[0].length;
  const push = x => { const bx = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1'); parts.push(bx); pos += bx.length; };
  objs.forEach((o, i) => {
    offs.push(pos); push(`${i + 1} 0 obj\n`);
    if (Array.isArray(o)) { push(o[0] + '\nstream\n'); push(o[1]); push('\nendstream'); } else push(o);
    push('\nendobj\n');
  });
  const xref = pos;
  push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  fs.writeFileSync(dest, Buffer.concat(parts));
}

const {browser, page} = await launch('1280x720');
const messages = consoleChecks(page);
const assertPage = () => { if (messages.length) throw new Error('print export page errors: ' + messages.slice(0, 5).map(m => m.text).join('; ')); };
const report = {out, cards: [], errors: []};
try {
  await page.setViewport({width: 1280, height: 720, deviceScaleFactor: DSF});
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('mecha_coach_v1', '1'); } catch (e) {} });
  await page.goto(address(file) + '?cards=1');
  await page.waitForFunction(() => !!window.__mecha && !!window.MECHA3D, {timeout: 20000}); await delay(3500);
  assertPage();
  await page.evaluate(cssText => {
    window.__mecha.goRoot('hub');
    const st = document.createElement('style'); st.textContent = cssText; document.head.appendChild(st);
    const stage = document.createElement('div'); stage.id = 'print-stage'; stage.innerHTML = '<div class="slot"></div>'; document.body.appendChild(stage);
  }, PRINT_CSS);
  const cdp = await page.createCDPSession();                  // raw CDP: puppeteer rounds the clip to whole CSS px (407.5 -> 408)
  const shoot = async name => {
    const {data} = await cdp.send('Page.captureScreenshot', {format: 'png', clip: {x: 0, y: 0, width: PX.W / DSF, height: PX.H / DSF, scale: DSF}});
    fs.writeFileSync(path.join(out, name), Buffer.from(data, 'base64'));
  };

  // Back: the reveal screen's back face, copied into the print slot.
  await page.evaluate(() => { const m = window.__mecha; m.queueReveal('w1', 'NEW CARD'); });
  await delay(400);
  await page.evaluate(() => {
    const slot = document.querySelector('#print-stage .slot');
    slot.innerHTML = `<div class="flip-back flip-face">${document.querySelector('#rv-back').innerHTML}</div>`;
  });
  await delay(200);
  assertPage();
  await shoot('back.png');

  for (const id of IDS) {
    await page.evaluate(id => {
      const m = window.__mecha; m.REV.queue.length = 0; m.REV.busy = false; m.REV.cur = null;
      document.querySelector('#ov-reveal').classList.remove('show');
      m.queueReveal(id, 'NEW CARD');
    }, id);
    await delay(300);
    const r = await page.evaluate(async (id, artPx) => {
      const slot = document.querySelector('#print-stage .slot');
      slot.innerHTML = document.querySelector('#rv-front').innerHTML;
      const card = slot.querySelector('.pcard'), art = card.querySelector('.pc-art'), img = card.querySelector('img.gl-img');
      if (!img) throw new Error('no 3D art for ' + id);
      const size = Math.min(1365, Math.ceil(artPx.w / 1.5));       // short side; long side = 1.5x, capture caps at 2048
      const url = await window.MECHA3D.partImage(id, 0, {size, aspect: 1.5});
      if (!url) throw new Error('3D art render failed for ' + id);
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error('art load ' + id)); img.src = url; });
      img.classList.add('on'); art.classList.add('gl3');
      const svg = art.querySelector(':scope > svg'); if (svg) svg.style.visibility = 'hidden';
      const rect = el => { const b = el.getBoundingClientRect(); return {x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2)}; };
      const over = [card, card.querySelector('.pc-foot'), card.querySelector('.pc-blurb'), card.querySelector('.pc-skill'), card.querySelector('.pc-name')]
        .filter(Boolean).filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map(el => el.className);
      const foot = card.querySelector('.pc-foot'), fb = foot.getBoundingClientRect();
      const last = [...foot.children].reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0);
      const fonts = [...card.querySelectorAll('.pc-name,.pc-blurb,.pc-skill,.pc-stats,.tag,.pc-no')].map(el => parseFloat(getComputedStyle(el).fontSize));
      return {card: rect(card), art: rect(art), imgW: img.naturalWidth, over, footFree: +(fb.bottom - parseFloat(getComputedStyle(foot).paddingBottom) - last).toFixed(1), minFont: Math.min(...fonts)};
    }, id, {w: css(BOX.w) * DSF});
    await delay(150);
    assertPage();
    await shoot(`front-${id}.png`);
    report.cards.push({id, ...r});
  }

  // Checks: same box and art window on every front, no overflow, sharp art, readable text.
  const ref = report.cards[0], same = (p, q) => ['x', 'y', 'w', 'h'].every(k => Math.abs(p[k] - q[k]) < .5);
  for (const c of report.cards) {
    if (!same(c.card, ref.card)) report.errors.push(`${c.id}: card box differs`);
    if (!same(c.art, ref.art)) report.errors.push(`${c.id}: art window differs`);
    if (c.over.length) report.errors.push(`${c.id}: overflow in ${c.over.join(', ')}`);
    if (c.footFree < 0) report.errors.push(`${c.id}: text runs past the card bottom`);
    if (c.imgW < c.art.w * DSF) report.errors.push(`${c.id}: art ${c.imgW}px < ${Math.round(c.art.w * DSF)}px output`);
  }
  const pt = px => +(px / K * 72 / 25.4).toFixed(1);
  report.minTextPt = pt(Math.min(...report.cards.map(c => c.minFont)));
  if (report.minTextPt < 7) report.errors.push(`smallest text ${report.minTextPt} pt < 7 pt`);
  report.boxMm = {x: +(ref.card.x / K).toFixed(2), y: +(ref.card.y / K).toFixed(2), w: +(ref.card.w / K).toFixed(2), h: +(ref.card.h / K).toFixed(2)};
  report.artPx = {x: Math.round(ref.art.x * DSF), y: Math.round(ref.art.y * DSF), w: Math.round(ref.art.w * DSF), h: Math.round(ref.art.h * DSF)};
  report.tightestFootPx = Math.min(...report.cards.map(c => c.footFree));
  report.cards = report.cards.map(c => `${c.id}:${c.footFree}`).join(' ');

  // Compose PDF and proof sheet in the browser from the exported PNGs.
  const compose = async (name, html, viewport, pdf) => {
    const f = path.join(out, '_' + name + '.html');
    fs.writeFileSync(f, `<!doctype html><meta charset=utf-8>${html}`);
    try {
      await page.setViewport({...viewport, deviceScaleFactor: 1});
      await page.goto('file://' + f);
      await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), {timeout: 30000});
      if (pdf) await page.pdf({path: path.join(out, name), width: MM.W + 'mm', height: MM.H + 'mm', printBackground: true});
      else await page.screenshot({path: path.join(out, name)});
    } finally { fs.unlinkSync(f); }
  };
  const pages = IDS.flatMap(id => [`front-${id}.png`, 'back.png']);
  const cw = 326, ch = Math.round(cw * MM.H / MM.W), mm = cw / MM.W;
  const guide = (src) => `<div style="position:relative;width:${cw}px;height:${ch}px"><img src="${src}" style="width:100%;height:100%;display:block">
    <div style="position:absolute;left:${MM.bleed * mm}px;top:${MM.bleed * mm}px;right:${MM.bleed * mm}px;bottom:${MM.bleed * mm}px;border:1px solid #ff3040"></div>
    <div style="position:absolute;left:${(MM.bleed + 3) * mm}px;top:${(MM.bleed + 3) * mm}px;right:${(MM.bleed + 3) * mm}px;bottom:${(MM.bleed + 3) * mm}px;border:1px dashed #19f0ff"></div></div>`;
  const cells = [...IDS.map(id => `front-${id}.png`), 'back.png'];
  await compose('proof-guides.png', `<style>body{margin:0;background:#888}</style><div style="display:grid;grid-template-columns:repeat(7,${cw}px);gap:12px;padding:12px;width:max-content">${cells.map(guide).join('')}</div>`, {width: 7 * cw + 8 * 12, height: 3 * ch + 4 * 12}, false);

  for (const f of fs.readdirSync(out).filter(f => /^(front-.+|back)\.png$/.test(f))) {
    execFileSync('sips', ['-s', 'dpiWidth', '600', '-s', 'dpiHeight', '600', path.join(out, f)], {stdio: 'ignore'});
    const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path.join(out, f)]).toString().match(/\d+/g).slice(-2).map(Number);
    if (dims[0] !== PX.W || dims[1] !== PX.H) report.errors.push(`${f}: ${dims.join('x')} != ${PX.W}x${PX.H}`);
  }
  writePdf(pages.map(p => path.join(out, p)), path.join(out, 'cards-print-69x94mm.pdf'));
  const pdf = fs.readFileSync(path.join(out, 'cards-print-69x94mm.pdf')).toString('latin1');
  report.pdfPages = (pdf.match(/\/Type \/Page\b(?!s)/g) || []).length;
  report.pdfMediaBox = (pdf.match(/\/MediaBox \[[^\]]*\]/) || [''])[0];
  if (report.pdfPages !== pages.length) report.errors.push(`pdf has ${report.pdfPages} pages, expected ${pages.length}`);
  assertPage();
} finally { await browser.close(); }
console.log(JSON.stringify(report));
if (report.errors.length) process.exitCode = 1;
