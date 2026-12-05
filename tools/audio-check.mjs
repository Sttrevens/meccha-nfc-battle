// Audio regression for src/audio.js and the recorded clips (headless Chrome against a built html):
//   1. every clip decodes: sane duration, peak below clipping, loud enough, no NaN;
//   2. every sound name the game emits resolves to at least one clip (including big / element / rarity variants);
//   3. each music bed decodes, its loop points lie inside the file with codec padding on both sides, and the loop seam is
//      continuous (the jump between the last sample before loopEnd and the first after loopStart is within normal sample-to-sample motion);
//   4. an engine over an OfflineAudioContext plays everything, honours the voice cap, switches the music bed on combat and back, and renders non-silent audio;
//   5. a blocked AudioContext (factory throws) never breaks play() / unlock();
//   6. the live window.SFX stays locked before the first gesture; real ordinary UI navigation emits no SFX.
// These checks verify decoding, levels and routing; they do not judge the subjective quality of the sound.
// usage: node tools/audio-check.mjs <built html>
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {launch, address, parseArgs, consoleChecks} from './shot.mjs';
const args = parseArgs(process.argv.slice(2)), target = args._[0];
if (!target) throw Error('usage: node tools/audio-check.mjs <built html>');
const {browser, page, angle} = await launch('844x390');
const messages = consoleChecks(page);
try {
  await page.evaluateOnNewDocument(() => localStorage.setItem('mecha_coach_v1', '1'));
  await page.goto(address(target), {waitUntil: 'load'});
  const result = await page.evaluate(async () => {
    const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
    if (!window.SFX || !window.SFX_LAB || !window.MECHA_AUDIO) return {fails: ['window.SFX / SFX_LAB / MECHA_AUDIO missing']};
    const D = window.MECHA_AUDIO, SR = 44100;
    for (const name of ['ui_tap', 'round', 'error']) ok(!Object.hasOwn(D.sfx, name), 'removed sound still embedded: ' + name);
    const toBuf = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
    const dec = (ctx, b) => new Promise((res, rej) => { const p = ctx.decodeAudioData(toBuf(b), res, rej); if (p && p.then) p.then(res, rej); });
    const dctx = new OfflineAudioContext(2, SR, SR);
    const metrics = {};
    // 1. clips
    const NAMES = ['scan_ok', 'equip', 'reveal', 'reveal_rare', 'slash', 'slash_big', 'shot_thermal', 'shot_electric', 'shot_chem', 'shot_big', 'bolt', 'bolt_big', 'stun',
      'hit', 'counter', 'resist', 'guard', 'poison', 'heal', 'ko', 'ko_pop', 'overdrive_charge', 'overdrive_hit', 'levelup', 'victory', 'defeat'];
    let total = 0, bytes = 0;
    for (const name of NAMES) {
      const list = D.sfx[name]; ok(list && list.length, 'no clips for ' + name); if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        bytes += list[i].length * 0.75;
        let buf; try { buf = await dec(dctx, list[i]); } catch (e) { fails.push(name + '#' + i + ' failed to decode'); continue; }
        const d = buf.getChannelData(0); let pk = 0, sum = 0, nan = false;
        for (let k = 0; k < d.length; k++) { const v = d[k]; if (v !== v) { nan = true; break; } pk = Math.max(pk, Math.abs(v)); sum += v * v; }
        const rms = Math.sqrt(sum / d.length);
        ok(!nan, name + '#' + i + ' has NaN'); ok(buf.duration > 0.008 && buf.duration < 5, name + '#' + i + ' duration ' + buf.duration.toFixed(3));
        ok(pk > 0.03 && pk < 0.995, name + '#' + i + ' peak ' + pk.toFixed(3)); ok(rms > 0.004, name + '#' + i + ' too quiet (rms ' + rms.toFixed(4) + ')');
        total++;
      }
    }
    metrics.clips = total; metrics.sfxKB = Math.round(bytes / 1024);
    // 3. music
    metrics.music = {};
    const tracks = {};
    for (const k of ['menu', 'battle']) {
      const m = D.music[k]; ok(m, 'no music bed ' + k); if (!m) continue;
      bytes += m.b.length * 0.75;
      const buf = await dec(dctx, m.b); tracks[k] = {buf, ls: m.ls, le: m.le};
      ok(m.ls >= 0.5 && m.le <= buf.duration - 0.5 && m.le - m.ls > 30, k + ' loop points ' + m.ls + '..' + m.le + ' in ' + buf.duration.toFixed(2));
      let worst = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c), a = Math.round(m.le * SR) - 1, b = Math.round(m.ls * SR);
        let motion = 0; for (let i = -400; i < 0; i++) motion += Math.abs(d[a + i] - d[a + i - 1]); motion /= 400;
        worst = Math.max(worst, Math.abs(d[b] - d[a]) / (motion + 1e-6));
      }
      ok(worst < 8, k + ' loop seam jump is ' + worst.toFixed(1) + 'x the local sample motion');
      metrics.music[k] = {seconds: +buf.duration.toFixed(2), loop: [m.ls, m.le], seam: +worst.toFixed(2), KB: Math.round(m.b.length * 0.75 / 1024)};
    }
    metrics.totalAudioKB = Math.round(bytes / 1024);
    ok(bytes < 3.6e6, 'audio payload is ' + (bytes / 1e6).toFixed(2) + ' MB (budget 3.6 MB)');
    // 2/4. engine over an offline context
    const L = 24, ctx = new OfflineAudioContext(2, SR * L, SR), eng = window.SFX_LAB.createEngine({ctx});
    await eng.ready();
    let st = eng.state(); ok(st.clips === total, 'engine decoded ' + st.clips + ' of ' + total + ' clips'); ok(st.tracks.length === 2, 'engine tracks ' + st.tracks);
    for (const name of ['ui_tap', 'round', 'error']) eng.play(name);
    ok(eng.state().started === 0, 'removed UI / round / error names still start voices');
    for (const sp of ['acid', 'storm', 'lava', 'menu', 'nonsense']) { try { eng.setSpace(sp); } catch (e) { fails.push('setSpace(' + sp + ') threw: ' + e.message); } }
    eng.setSpace('acid');
    eng.startMusic(); let st0 = eng.state(); ok(st0.track === 'menu' && st0.musicPlaying, 'menu bed did not start: ' + JSON.stringify(st0));
    for (const n of ['slash', 'shot', 'bolt', 'hit', 'counter', 'resist', 'guard', 'poison', 'heal', 'stun', 'ko', 'overdrive_charge', 'overdrive_hit', 'levelup', 'victory', 'defeat', 'reveal', 'equip', 'scan_ok', 'ko_pop'])
      for (const o of [{}, {big: true}, {element: 'thermal', power: 0.1}, {element: 'electric', side: 'p', power: 1}, {element: 'chem', side: 'e', power: 0.5}, {rarity: 'rare'}]) { eng.play(n, o); }
    st = eng.state(); ok(st.voices <= 16, 'voice cap exceeded: ' + st.voices); ok(st.started >= 10, 'too few sounds started: ' + st.started);
    ctx.suspend(8).then(() => { eng.play('slash', {element: 'thermal'}); eng.play('hit', {}); eng.pump(); const s2 = eng.state(); if (s2.track !== 'battle') fails.push('combat did not switch to the battle bed: ' + s2.track); ctx.resume(); });
    ctx.suspend(20).then(() => { eng.play('victory'); eng.pump(); ctx.resume(); });
    const out = await ctx.startRendering(), d0 = out.getChannelData(0);
    let pk = 0, nan = false; for (let i = 0; i < d0.length; i += 3) { const v = d0[i]; if (v !== v) { nan = true; break; } pk = Math.max(pk, Math.abs(v)); }
    ok(!nan, 'engine render has NaN'); ok(pk > 0.05, 'engine render is silent'); ok(pk < 1.0001, 'engine render clips (' + pk.toFixed(3) + ')');
    metrics.enginePeak = +pk.toFixed(3);
    // 5. blocked context
    const bad = window.SFX_LAB.createEngine({ctxFactory() { throw new Error('blocked'); }});
    try { bad.unlock(); bad.play('hit'); bad.startMusic(); } catch (e) { fails.push('blocked context threw: ' + e.message); }
    // 6. live engine before a gesture
    const live = window.SFX.state(); ok(!live.unlocked && live.ctxState === 'idle', 'live engine should be locked before a gesture: ' + JSON.stringify(live));
    return {fails, metrics};
  });
  // Real pointer clicks through ordinary UI routes must emit no SFX, even after audio is unlocked.
  // Music may play: this measures one-shot voices and emitted sound names, not the background bed.
  await page.evaluate(() => {
    window.__audioClicks = [];
    const play = window.SFX.play;
    window.SFX.play = function (name, options) { window.__audioClicks.push(name); return play.call(this, name, options); };
  });
  await page.click('#btn-start');
  await page.evaluate(() => window.SFX.ready());
  const beforeClicks = await page.evaluate(() => window.SFX.state().started);
  const navigation = ['[data-go="rules"]', '#s-rules [data-back]', '[data-go="hangar"]', '[data-tab="head"]', '#s-hangar [data-back]', '#tile-scan', '#s-scan [data-back]', '#hub-sortie'];
  for (const selector of navigation) { await page.waitForSelector(selector, {visible: true}); await page.click(selector); }
  const clicks = await page.evaluate(() => ({names: window.__audioClicks, started: window.SFX.state().started}));
  if (clicks.names.length || clicks.started !== beforeClicks) result.fails.push('ordinary UI navigation emitted sound: ' + JSON.stringify(clicks));
  result.metrics = result.metrics || {};
  result.metrics.silentUiClicks = navigation.length + 1;
  // Assert both the generated manifest and files are clear of deleted assets, not just the browser payload.
  const manifest = JSON.parse(fs.readFileSync(new URL('../art/audio/manifest.json', import.meta.url), 'utf8'));
  const distFiles = fs.readdirSync(fileURLToPath(new URL('../art/audio/dist/', import.meta.url)));
  for (const name of ['ui_tap', 'round', 'error']) {
    if (Object.hasOwn(manifest.sfx, name) || distFiles.some(f => f.startsWith(name + '_'))) result.fails.push('removed asset remains on disk: ' + name);
  }
  const bad = messages.filter(m => !/Autoplay|AudioContext was not allowed/i.test(m.text));
  const failed = result.fails.length + bad.length;
  console.log(JSON.stringify({angle, failed, fails: result.fails.slice(0, 12), metrics: result.metrics, console: bad.slice(0, 3)}));
  process.exitCode = failed ? 1 : 0;
} finally { await browser.close(); }
