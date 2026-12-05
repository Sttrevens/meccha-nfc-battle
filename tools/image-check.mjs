#!/usr/bin/env node
// Card-image conformance: node tools/image-check.mjs <game.html>
// A part picture must be the whole part, framed with a margin, and identical at every device pixel ratio.
// (Regression for the truncated card art: the capture buffer used to depend on the live canvas size, so retina phones cut the picture.)
import {launch, address, delay} from './shot.mjs';

const file = process.argv[2];
if (!file) { console.error('usage: node tools/image-check.mjs <game.html>'); process.exit(1); }
const IDS = ['w1','w2','w3','w4','w5','w6','w7','w8','w9','h1','h2','h3','t1','t2','t3','l1','l2','l3'];
const fails = [], rows = [];

for (const dpr of [1, 2, 3]) {
  const {browser, page} = await launch('844x390');
  await page.setViewport({width: 844, height: 390, deviceScaleFactor: dpr});
  await page.goto(address(file)); await delay(3000);
  const res = await page.evaluate(async (ids) => {
    MECHA3D.init({quality: 'high'});
    const out = [];
    for (const [size, aspect] of [[256, 3 / 2], [512, 4 / 3]]) for (const tier of [0, 2]) for (const id of ids) {
      const url = await MECHA3D.partImage(id, tier, {size, aspect});
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, bg = [d[0], d[1], d[2]];
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, solid = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (d[i + 3] < 250) continue;
        solid++;
        if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
      out.push({id, tier, aspect, size, w: c.width, h: c.height, solid: solid / (c.width * c.height), box: [x0 / c.width, y0 / c.height, (x1 + 1) / c.width, (y1 + 1) / c.height]});
    }
    return out;
  }, IDS);
  rows.push(res);
  await browser.close();
}

for (let k = 0; k < rows[0].length; k++) {
  const r = rows[0][k], tag = `${r.id} t${r.tier} ${r.size}px ${r.aspect.toFixed(2)}`;
  for (const dprRows of rows) {
    const q = dprRows[k];
    if (q.w !== r.w || q.h !== r.h) fails.push(`${tag}: size differs across pixel ratios (${r.w}x${r.h} vs ${q.w}x${q.h})`);
    if (q.solid < 0.995) fails.push(`${tag}: ${(100 * (1 - q.solid)).toFixed(1)}% of the picture is transparent (capture clipped)`);
    const [x0, y0, x1, y1] = q.box, m = Math.min(x0, y0, 1 - x1, 1 - y1);
    if (!(x1 > x0 && y1 > y0)) fails.push(`${tag}: empty picture`);
    else if (m < 0.01) fails.push(`${tag}: content touches the frame edge (margin ${(100 * m).toFixed(1)}%)`);
  }
  const b0 = r.box, b1 = rows[rows.length - 1][k].box;
  if (b0.some((v, i) => Math.abs(v - b1[i]) > 0.02)) fails.push(`${tag}: framing differs between pixel ratio 1 and 3`);
}
const uniq = [...new Set(fails)];
console.log(JSON.stringify({images: rows[0].length * rows.length, failing: uniq.length, fails: uniq.slice(0, 12)}));
process.exitCode = uniq.length ? 1 : 0;
