// Generate nfc-writer.html: an English, offline NFC tag writer for the 18 game cards.
// Card ids/names/slots/rarity are read from the CURRENT build (or src/core.js) and
// embedded, so the page cannot drift from the game. Regenerate after card changes:
//   node tools/make-writer.js <built index.html | src dir> <out nfc-writer.html>
const fs = require('fs'), path = require('path'), vm = require('vm');
const [, , src, out] = process.argv;
if (!src || !out) { console.error('usage: node tools/make-writer.js <built html | src dir> <out html>'); process.exit(1); }
const ctx = { module: { exports: {} }, console }; vm.createContext(ctx);
const code = fs.statSync(src).isDirectory()
  ? fs.readFileSync(path.join(src, 'core.js'), 'utf8')
  : [...fs.readFileSync(src, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
vm.runInContext(code, ctx);
const parts = ctx.module.exports.PARTS.map(p => ({ id: p.id, no: p.no, name: p.name, slot: p.slot, rarity: p.rarity }));
if (parts.length !== 18) { console.error('expected 18 parts, got ' + parts.length); process.exit(1); }
if (/[一-鿿]/.test(JSON.stringify(parts))) { console.error('part table is not English'); process.exit(1); }
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>NFC Tag Writer</title>
<style>
  :root{--bg:#040309;--pn:#0e0a1f;--cy:#19f0ff;--mg:#ff2bd6;--ln:rgba(25,240,255,.28);--ln2:rgba(25,240,255,.6);--ok:#7dffa0;--bad:#ff5d6c;--tx:#eaf6ff;--dim:#93a3c8}
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
  html{font-size:10px}
  body{background:var(--bg);color:var(--tx);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC","Microsoft YaHei","Helvetica Neue",sans-serif;line-height:1.5;padding:1.6rem 1.4rem 4rem;max-width:76rem;margin:0 auto}
  h1{font-size:2rem;letter-spacing:.18em;color:var(--cy);text-shadow:0 0 1.2rem rgba(25,240,255,.5)}
  h1 i{font-style:normal;color:var(--mg);text-shadow:0 0 1.2rem rgba(255,43,214,.5)}
  .lead{color:var(--dim);font-size:1.3rem;margin:.4rem 0 1.6rem}
  section{border:1px solid var(--ln);background:var(--pn);padding:1.2rem 1.4rem;margin-bottom:1.2rem;clip-path:polygon(0 0,calc(100% - .9rem) 0,100% .9rem,100% 100%,.9rem 100%,0 calc(100% - .9rem))}
  label.t{display:block;font-size:1.2rem;color:var(--cy);font-weight:700;letter-spacing:.14em;margin-bottom:.6rem}
  input[type=text]{width:100%;padding:1rem;border:1px solid var(--ln);background:#07060f;color:var(--tx);font:1.3rem ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
  small{display:block;color:var(--dim);font-size:1.2rem;margin-top:.6rem}
  #base-msg.bad{color:var(--bad)}
  #env{font-size:1.3rem}
  #env.ok{color:var(--ok)} #env.bad{color:var(--bad)}
  #cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:.8rem}
  .cw{border:1px solid var(--ln);background:#07060f;display:flex;flex-direction:column;clip-path:polygon(.6rem 0,100% 0,100% calc(100% - .6rem),calc(100% - .6rem) 100%,0 100%,0 .6rem)}
  .cw.rare{border-color:rgba(255,43,214,.55)} .cw.rare .c b{color:var(--mg)}
  .cw.on{border-color:var(--cy);box-shadow:inset 0 0 0 1px var(--cy);background:rgba(25,240,255,.1)}
  .cw.done{opacity:.55} .cw.done .c b::after{content:" · WRITTEN";color:var(--ok)}
  .c{display:block;width:100%;border:0;background:none;padding:.8rem 1rem;text-align:left;color:var(--tx);font:inherit;font-size:1.3rem;cursor:pointer}
  .c:disabled{cursor:default;opacity:.8}
  .c b{display:block;font-size:1.2rem;letter-spacing:.08em;color:var(--cy)}
  .c .meta{color:var(--dim);font-size:1.1rem;letter-spacing:.1em;text-transform:uppercase}
  .c .lnk{display:block;margin-top:.4rem;font:1.1rem ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dim);word-break:break-all}
  .c:focus-visible,.cp:focus-visible,button.b:focus-visible,input:focus-visible{outline:2px solid var(--cy);outline-offset:2px}
  .cp{margin:0 1rem .8rem;align-self:flex-start;padding:.4rem 1rem;border:1px solid var(--ln2);background:rgba(25,240,255,.08);color:var(--cy);font-size:1.1rem;font-weight:700;letter-spacing:.12em;cursor:pointer}
  .row{display:flex;flex-wrap:wrap;gap:.8rem;align-items:center}
  button.b{padding:1.1rem 2rem;border:1px solid var(--cy);background:rgba(25,240,255,.12);color:var(--cy);font-weight:700;font-size:1.4rem;letter-spacing:.12em;cursor:pointer;clip-path:polygon(.6rem 0,100% 0,100% calc(100% - .6rem),calc(100% - .6rem) 100%,0 100%,0 .6rem)}
  button.b.pri{background:var(--cy);color:#03141c}
  button.b:disabled{opacity:.4}
  #state{font-size:1.4rem;font-weight:700;letter-spacing:.1em}
  #state.writing{color:var(--cy)} #state.written{color:var(--ok)} #state.failed{color:var(--bad)}
  #log{white-space:pre-wrap;font:1.2rem/1.7 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dim);max-height:24rem;overflow:auto}
</style>
</head>
<body>
<h1>NFC <i>TAG WRITER</i></h1>
<p class="lead">Each tag stores one card link. A tap on the tag opens the game with that card.</p>

<section id="env">Checking Web NFC…</section>

<section>
  <label class="t" for="base">GAME URL</label>
  <input type="text" id="base" autocomplete="off" spellcheck="false" placeholder="https://example.com/index.html">
  <small>Tags store this URL plus ?card=CARD-ID. Empty uses index.html next to this page.</small>
  <small id="base-msg"></small>
</section>

<section>
  <label class="t">CARDS · 18</label>
  <div id="cards"></div>
</section>

<section>
  <div class="row">
    <button class="b pri" id="write">WRITE TAG</button>
    <button class="b" id="cancel" disabled>CANCEL</button>
    <span id="state">READY</span>
  </div>
  <small>Tap WRITE TAG, then hold one tag to the phone until WRITTEN shows. CANCEL aborts a pending write. COPY LINK on a card puts its link on the clipboard for any other writer app.</small>
</section>

<section><pre id="log">Ready.</pre></section>

<script>
const PARTS = ${JSON.stringify(parts)};
let sel = 0, busy = false, writeCtl = null;
const done = new Set();
const $ = s => document.querySelector(s);
const log = m => { const l = $('#log'); l.textContent = new Date().toTimeString().slice(0, 8) + '  ' + m + '\\n' + l.textContent; };
const state = (m, cls) => { const s = $('#state'); s.textContent = m; s.className = cls || ''; };

const storeOk = (() => { try { const k = 'nfcw.probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } })();
function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function recall(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function defaultBase() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.pathname = u.pathname.replace(/[^/]*$/, '') + 'index.html'; return u.href; }
function parseHttpUrl(v) { try { const u = new URL(v); return (u.protocol === 'https:' || u.protocol === 'http:') ? u : null; } catch (e) { return null; } }
function baseInvalid() { const raw = $('#base').value.trim(); return !!raw && !parseHttpUrl(raw); }
function base() {                                   // never throws: an invalid entry falls back to the default and is never stored
  const raw = $('#base').value.trim();
  if (!raw) return defaultBase();
  const u = parseHttpUrl(raw);
  return u ? u.href : defaultBase();
}
function urlFor(id) { const u = new URL(base(), location.href); u.search = ''; u.hash = ''; return u.href + '?card=' + id; }

function env() {
  const e = $('#env');
  if (!window.isSecureContext) { e.textContent = 'Android Chrome over https is required.'; e.className = 'bad'; }
  else if (!('NDEFReader' in window)) { e.textContent = 'Android Chrome over https is required.'; e.className = 'bad'; }
  else { e.textContent = 'Web NFC ready.'; e.className = 'ok'; }
}
function render() {
  $('#cards').innerHTML = PARTS.map((p, i) =>
    '<div class="cw' + (p.rarity === 'rare' ? ' rare' : '') + (i === sel ? ' on' : '') + (done.has(p.id) ? ' done' : '') + '">' +
    '<button type="button" class="c" data-i="' + i + '"' + (busy ? ' disabled' : '') + '>' +
    '<b>' + p.no + ' · ' + p.name + '</b>' +
    '<span class="meta">' + p.slot + ' · ' + p.rarity + '</span>' +
    '<span class="lnk">' + urlFor(p.id) + '</span>' +
    '</button>' +
    '<button type="button" class="cp" data-cp="' + i + '">COPY LINK</button>' +
    '</div>').join('');
}
async function writeTag() {
  if (busy) return;
  if (!('NDEFReader' in window)) { state('UNSUPPORTED BROWSER', 'failed'); log('Android Chrome over https is required.'); return; }
  if (baseInvalid()) { state('FIX GAME URL', 'failed'); log('Enter a full https:// URL.'); return; }
  const idx = sel, p = PARTS[idx], url = urlFor(p.id);
  busy = true; writeCtl = new AbortController();
  $('#write').disabled = true; $('#cancel').disabled = false; render();   // tiles are disabled: selection locks while a write is pending
  state('WRITING', 'writing'); log('Hold the tag to the phone: ' + p.no + ' ' + p.name + '  ' + url);
  try {
    await new NDEFReader().write({ records: [{ recordType: 'url', data: url }] }, { overwrite: true, signal: writeCtl.signal });
    done.add(p.id); state('WRITTEN', 'written'); log('Written: ' + p.no + ' ' + p.name);
    if (sel === idx && sel < PARTS.length - 1) sel++;                     // advance from the card actually written
  } catch (e) {
    if (e && e.name === 'AbortError') { state('READY'); log('Cancelled.'); }
    else { state('FAILED', 'failed'); log('Write failed: ' + (e && e.name === 'NotAllowedError' ? 'NFC permission denied, or the page is not in front' : (e && e.message) || e)); }
  }
  busy = false; writeCtl = null;
  $('#write').disabled = false; $('#cancel').disabled = true; render();
}
async function copyLink(i) {
  const text = urlFor(PARTS[i].id);
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('clipboard unavailable');
    await navigator.clipboard.writeText(text);
    log('Copied: ' + text);
  } catch (e) {
    $('#log').textContent = text + '\\n' + $('#log').textContent;         // the link first...
    log('Clipboard blocked. The link is listed below.');                  // ...then the note lands above it, pointing down
  }
}
function onBaseInput() {
  const raw = $('#base').value.trim();
  const msg = $('#base-msg');
  if (baseInvalid()) {
    msg.textContent = 'Enter a full https:// URL'; msg.className = 'bad';
  } else {
    store('nfcw.base', raw);                                              // only a parseable http(s) URL (or empty) is persisted
    msg.textContent = storeOk ? 'Saved on this device.' : 'Storage blocked. URL is not saved.';
    msg.className = storeOk ? '' : 'bad';
  }
  render();
}
{
  const saved = recall('nfcw.base');
  if (saved && !parseHttpUrl(saved)) store('nfcw.base', '');              // scrub dead values persisted by older versions
  $('#base').value = saved && parseHttpUrl(saved) ? saved : '';            // empty input = the default (sibling index.html)
  onBaseInput();
}
$('#base').addEventListener('input', onBaseInput);
$('#base').addEventListener('change', onBaseInput);
$('#cards').addEventListener('click', e => {
  const cp = e.target.closest('.cp'); if (cp) { copyLink(+cp.dataset.cp); return; }
  const c = e.target.closest('.c'); if (!c || busy) return;
  sel = +c.dataset.i; render();
});
$('#write').onclick = writeTag;
$('#cancel').onclick = () => { if (writeCtl) writeCtl.abort(); };
env();
</script>
</body>
</html>
`;
fs.writeFileSync(out, html);
console.log('wrote', out, Buffer.byteLength(html), 'bytes,', parts.length, 'parts');
