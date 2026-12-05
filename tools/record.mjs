#!/usr/bin/env node
// Deterministic gameplay recorder: node tools/record.mjs <game.html> <out.mp4> [options]
//   --story tools/demo-story.mjs   storyboard module (exports SAVE, SEED, story(S))
//   --size 844x390 --scale 2       CSS viewport (a phone in landscape) and device pixel ratio -> 1688x780 video
//   --fps 30                       video frame rate (the world is stepped at 60 Hz of virtual time)
//   --test 12                      stop after 12 s of story (quick look)   --dump 60  save every 60th frame as JPEG
// First principles: the page only ever sees the virtual clock (tools/vclock.js), so a recording is a pure function
// of (build, save, seed, storyboard): same inputs, same video, independent of machine speed. Video = one screenshot
// per frame step piped into ffmpeg. Audio = the game's recorded clips and music rendered by an OfflineAudioContext scheduled
// by the same virtual clock, then muxed. Input goes through real mouse events on real DOM elements.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {launch, parseArgs, address, delay} from './shot.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';
const audioCredit = 'Audio: Sci-Fi Sound Effects Library by Little Robot Sound Factory (littlerobotsoundfactory.com), CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), edited. Music by Alexander Ehlers, T&T Free Cyberpunk Pack 2 (CC0). Other SFX credits: art/audio/SOURCES.md.';

// Resolve errors as data so an encoder that fails during capture cannot produce an unhandled rejection.
const completion = child => new Promise(resolve => {
  child.once('error', error => resolve({error}));
  child.once('close', (code, signal) => resolve({code, signal}));
});
const requireSuccess = (result, label) => {
  if (result.error) throw new Error(label + ': ' + result.error.message);
  if (result.code !== 0) throw new Error(label + ' exited ' + result.code + (result.signal ? ' (' + result.signal + ')' : ''));
};

function wavFromChannels(l, r, rate) {
  const n = l.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(l[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(r[i] * 32767))), 46 + i * 4);
  }
  return buf;
}

const audioShim = seconds => `(() => {
  const SR = 44100;
  class RecCtx extends OfflineAudioContext {
    constructor() { super({numberOfChannels: 2, length: Math.ceil(SR * ${seconds}), sampleRate: SR}); window.__recCtx = this; }
    get currentTime() { return window.__vc.now / 1000; }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  window.AudioContext = RecCtx; window.webkitAudioContext = RecCtx;
  // An offline context renders only at the end, so 'ended' would never fire during play and the engine's voice
  // cap would fill up: deliver it on the virtual clock at the time the source is scheduled to stop.
  const stop = AudioScheduledSourceNode.prototype.stop;
  AudioScheduledSourceNode.prototype.stop = function (when) {
    stop.call(this, when);
    window.setTimeout(() => { try { this.dispatchEvent(new Event('ended')); } catch (e) {} }, Math.max(0, ((when || 0) - window.__vc.now / 1000) * 1000));
  };
})();`;

const seedShim = save => `try { localStorage.setItem('mecha_nfc_demo_v3', ${JSON.stringify(JSON.stringify(save))}); localStorage.setItem('mecha_coach_v1', '1'); } catch (e) {}`;

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const [input, out] = a._;
  if (!input || !out) { console.error('usage: node tools/record.mjs <game.html> <out.mp4> [--story file] [--size 844x390] [--scale 2] [--fps 30] [--test s] [--dump n]'); process.exit(1); }
  const storyFile = path.resolve(a.story || path.join(here, 'demo-story.mjs'));
  const {SAVE, SEED = 1, story, MAX_SECONDS = 150} = await import(pathToFileURL(storyFile).href);
  const size = a.size || '844x390', scale = +(a.scale || 2), fps = +(a.fps || 30), stepMs = 1000 / 60, every = Math.round(60 / fps);
  const testLimit = a.test ? +a.test * 1000 : Infinity;
  if (!Number.isFinite(fps) || fps <= 0 || 60 % fps !== 0) throw new Error('--fps must be a positive divisor of 60');
  if (!Number.isFinite(scale) || scale <= 0 || !(testLimit > 0)) throw new Error('invalid --scale or --test');
  const [W, H] = size.split('x').map(Number);
  if (![W, H, W * scale, H * scale].every(Number.isInteger) || W <= 0 || H <= 0 || W * scale % 2 || H * scale % 2) throw new Error('video dimensions must be positive even integers');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-')), videoOnly = path.join(tmp, 'video.mp4'), wavPath = path.join(tmp, 'audio.wav');
  const dumpDir = a.dump ? path.resolve(out + '.frames') : null;
  if (dumpDir) fs.mkdirSync(dumpDir, {recursive: true});

  const candidate = path.join(path.dirname(path.resolve(out)), '.' + path.basename(out) + '.' + process.pid + '.partial.mp4');
  let browser, ff;
  try {
  const launched = await launch(size), page = launched.page;
  browser = launched.browser;
  await page.setViewport({width: W, height: H, deviceScaleFactor: scale, hasTouch: false});
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.evaluateOnNewDocument(fs.readFileSync(path.join(here, 'vclock.js'), 'utf8'));
  await page.evaluateOnNewDocument(audioShim(MAX_SECONDS));
  await page.evaluateOnNewDocument(seedShim(SAVE));
  await page.goto(address(input) + (a.query || ''));

  // Warm-up (not recorded): let async GPU work (shader compile, card images) settle while virtual time runs.
  for (let i = 0; i < 420; i++) { await page.evaluate(d => window.__vc.step(d), stepMs); if (i % 4 === 0) await delay(12); }
  await page.waitForFunction(() => !!window.__mecha, {timeout: 20000});
  // The recording context needs no user gesture: unlock the engine now and wait for the clips to decode, so the music starts on the first frame.
  await page.evaluate(async () => { if (window.SFX) { SFX.unlock(); await SFX.ready(); } });
  await page.evaluate(seed => window.__vc.reseed(seed), SEED);
  await delay(300);

  ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoOnly], {stdio: ['pipe', 'inherit', 'inherit']});
  const ffDone = completion(ff);
  let pipeError; ff.stdin.on('error', error => { pipeError = error; });
  const vt0 = await page.evaluate(() => window.__vc.now);
  let frame = 0, captured = 0;

  const S = {
    page, get t() { return frame * stepMs; }, errors,
    async frame1() {
      await page.evaluate(d => window.__vc.step(d), stepMs);
      frame++;
      if (frame % every === 0) {
        const buf = await page.screenshot({type: 'jpeg', quality: 92});
        if (pipeError) throw pipeError;
        await new Promise((res, rej) => ff.stdin.write(buf, error => error ? rej(error) : res()));
        captured++;
        if (dumpDir && captured % +a.dump === 0) fs.writeFileSync(path.join(dumpDir, 'f' + String(captured).padStart(5, '0') + '.jpg'), buf);
      }
      if (frame * stepMs >= testLimit) throw new Error('__limit__');
    },
    async adv(ms) { for (let n = Math.max(1, Math.round(ms / stepMs)); n > 0; n--) await S.frame1(); },
    async until(fn, maxMs = 6000, ...args) {
      for (let waited = 0; waited < maxMs; waited += 100) {
        if (await page.evaluate(fn, ...args)) return true;
        await S.adv(100);
      }
      return false;
    },
    async eval(fn, ...args) { return page.evaluate(fn, ...args); },
    async center(sel) {
      return page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height]; }, sel);
    },
    async tap(x, y) {                       // real pointer events + a visible touch ripple
      await page.evaluate((x, y) => {
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;left:' + x + 'px;top:' + y + 'px;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid rgba(255,255,255,.92);background:rgba(110,240,255,.28);box-shadow:0 0 14px rgba(110,240,255,.7);pointer-events:none;z-index:99999;opacity:0';
        document.body.append(d);
        d.animate([{transform: 'scale(.35)', opacity: 1}, {transform: 'scale(1.5)', opacity: 0}], {duration: 460, easing: 'ease-out', fill: 'forwards'});
        setTimeout(() => d.remove(), 520);
      }, x, y);
      await page.mouse.move(x, y);
      await S.adv(70);
      await page.mouse.down(); await S.adv(50); await page.mouse.up();
    },
    async click(sel, opts = {}) {
      if (opts.wait) await S.until(s => !!document.querySelector(s), opts.wait, sel);
      const c = await S.center(sel);
      if (!c) throw new Error('no element ' + sel);
      await S.tap(c[0] + (opts.dx || 0), c[1] + (opts.dy || 0));
    },
  };

  let ended = 'story', storyError;
  try { await story(S); } catch (e) { if (e.message === '__limit__') ended = 'limit'; else storyError = e; }
  ff.stdin.end(); requireSuccess(await ffDone, 'frame encoder');
  if (storyError) throw new Error('story failed: ' + storyError.message);
  if (!captured) throw new Error('story captured no frames');
  if (errors.length) throw new Error('page errors: ' + errors.slice(0, 5).join('; '));

  // Audio: render the offline timeline the game scheduled on the virtual clock.
  let haveAudio = false;
  try {
    const durS = (vt0 + frame * stepMs) / 1000 + 1;
    const rendered = await page.evaluate(async () => {
      if (!window.__recCtx) return null;
      const buf = await window.__recCtx.startRendering();
      const l = buf.getChannelData(0), r = buf.getChannelData(1), n = l.length, bytes = new Uint8Array(n * 4);
      const dv = new DataView(bytes.buffer);
      let peak = 0;
      for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); dv.setInt16(i * 4, Math.max(-32768, Math.min(32767, Math.round(l[i] * 32767))), true); dv.setInt16(i * 4 + 2, Math.max(-32768, Math.min(32767, Math.round(r[i] * 32767))), true); }
      let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return {b64: btoa(s), peak};
    });
    if (rendered) {
      if (!(rendered.peak > 0.0001)) throw new Error('audio timeline is silent');
      const pcm = Buffer.from(rendered.b64, 'base64'), keep = Math.min(pcm.length, Math.ceil(44100 * durS) * 4);
      const hdr = wavFromChannels(new Float32Array(0), new Float32Array(0), 44100).subarray(0, 44);
      hdr.writeUInt32LE(36 + keep, 4); hdr.writeUInt32LE(keep, 40);
      fs.writeFileSync(wavPath, Buffer.concat([hdr, pcm.subarray(0, keep)]));
      haveAudio = true;
    }
  } catch (e) { throw new Error('audio render failed: ' + e.message); }
  if (!haveAudio) throw new Error('recording has no audio timeline');
  await browser.close();

  const dur = frame * stepMs / 1000, fadeAt = Math.max(0, dur - 1.2);
  const args = ['-y', '-loglevel', 'error', '-i', videoOnly];
  if (haveAudio) args.push('-ss', String(vt0 / 1000), '-i', wavPath);
  args.push('-vf', `fade=t=in:st=0:d=0.4,fade=t=out:st=${fadeAt.toFixed(2)}:d=1.2`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p');
  if (haveAudio) args.push('-af', `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeAt.toFixed(2)}:d=1.2`, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push('-metadata', 'comment=' + audioCredit, '-movflags', '+faststart', candidate);
  requireSuccess(await completion(spawn(FFMPEG, args, {stdio: 'inherit'})), 'audio/video mux');
  const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', candidate], {encoding: 'utf8'}));
  const video = probe.streams.find(s => s.codec_type === 'video'), audio = probe.streams.find(s => s.codec_type === 'audio');
  const expectedDuration = captured / fps;
  if (!video || video.codec_name !== 'h264' || video.width !== W * scale || video.height !== H * scale || !audio || audio.codec_name !== 'aac' || !Number.isFinite(+probe.format.duration) || Math.abs(+probe.format.duration - expectedDuration) > 0.2) throw new Error('encoded video failed stream/duration verification');
  if (errors.length) throw new Error('page errors: ' + errors.slice(0, 5).join('; '));
  fs.renameSync(candidate, path.resolve(out));
  console.log(JSON.stringify({out: path.resolve(out), seconds: +expectedDuration.toFixed(2), frames: captured, fps, size: `${W * scale}x${H * scale}`, audio: haveAudio, ended, errors: [], audioCredit}));
  } finally {
    if (ff && ff.exitCode === null && ff.signalCode === null) { ff.stdin.destroy(); ff.kill(); }
    await browser?.close().catch(() => {});
    fs.rmSync(candidate, {force: true});
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
