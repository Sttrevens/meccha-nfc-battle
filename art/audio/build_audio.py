#!/usr/bin/env python3
"""Sound design for Mecha NFC Battle: real recordings (CC0 / CC-BY) layered, pitched and trimmed into the game's sound list.

    uv run --with numpy --with scipy python3 art/audio/build_audio.py

Inputs: the packs downloaded by art/audio/fetch.sh into ~/.cache/mecha-nfc-build/audio-raw (see art/audio/SOURCES.md).
Outputs: art/audio/dist/*.mp3 (individual clips), art/audio/audio-data.js (base64 bundle the game inlines),
         art/audio/manifest.json (every clip with its source files and measured loudness),
         art/audio/reel.mp3 (all sounds in order, for listening).
Deterministic: no randomness, every variant is a fixed recipe over fixed files.
"""
import base64, glob, json, os, subprocess, sys
import numpy as np
from scipy import signal

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.expanduser('~/.cache/mecha-nfc-build/audio-raw')
DIST = os.path.join(HERE, 'dist')
os.makedirs(DIST, exist_ok=True)

# ------------------------------------------------------------------ file index
INDEX = {}
for root in ('x', 'freesound', 'music'):
    for dp, _, fs in os.walk(os.path.join(RAW, root)):
        if '__MACOSX' in dp: continue
        for f in fs:
            if f.startswith('._') or not f.lower().endswith(('.ogg', '.wav', '.mp3')): continue
            INDEX.setdefault(f, os.path.join(dp, f))
def F(name):
    if name in INDEX: return INDEX[name]
    hits = [v for k, v in INDEX.items() if k.startswith(name)]
    if len(hits) != 1: raise SystemExit(f'ambiguous or missing source {name!r}: {hits[:3]}')
    return hits[0]

USED = {}   # clip -> source basenames (for the manifest)
def load(name, stereo=False):
    p = F(name)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2' if stereo else '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    x = np.frombuffer(r.stdout, dtype=np.float32).copy()
    return x.reshape(-1, 2) if stereo else x

# ------------------------------------------------------------------ DSP helpers (mono float, 44.1 kHz)
def sl(x, t0=0.0, t1=None):
    a = int(t0 * SR); b = len(x) if t1 is None else min(len(x), int(t1 * SR))
    return x[a:b].copy()
def fade(x, fi=0.004, fo=0.04):
    x = x.copy(); n = len(x)
    a = min(n, int(fi * SR)); b = min(n, int(fo * SR))
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b: x[n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x
def db(x, d): return x * (10 ** (d / 20))
def filt(x, kind, fc, order=2):
    sos = signal.butter(order, fc / (SR / 2), btype=kind, output='sos')
    return signal.sosfilt(sos, x).astype(np.float32)
def lp(x, fc): return filt(x, 'lowpass', fc)
def hp(x, fc): return filt(x, 'highpass', fc)
def pitch(x, semi):
    """Resample: pitch and speed change together (what a sampler does)."""
    r = 2 ** (semi / 12)
    n = int(len(x) / r)
    return np.interp(np.arange(n) * r, np.arange(len(x)), x).astype(np.float32)
def rev(x): return x[::-1].copy()
def mix(layers, tail=0.0):
    """layers: (x, start_seconds, gain_db). A negative start (a lead-in before the first transient) shifts the whole mix later."""
    t0 = min(0.0, min(t for _, t, _ in layers))
    n = max(int(round((t - t0) * SR)) + len(x) for x, t, _ in layers) + int(tail * SR)
    out = np.zeros(n, dtype=np.float32)
    for x, t, g in layers:
        a = int(round((t - t0) * SR)); out[a:a + len(x)] += db(x, g)
    return out
def loud(x, win=0.3):
    w = max(1, int(win * SR))
    if len(x) <= w: return 20 * np.log10(np.sqrt(np.mean(x * x)) + 1e-9)
    c = np.cumsum(np.concatenate([[0], x * x])); m = (c[w:] - c[:-w]) / w
    return 20 * np.log10(np.sqrt(m.max()) + 1e-9)
def soft(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive) if drive > 0 else x
def finish(x, target, cap=-2.5):
    """Trim silence, set the loudest-300ms RMS to `target` dBFS, soft-limit anything that would exceed `cap` dBFS (leaves room for the MP3 overshoot)."""
    x = x - np.mean(x[: int(0.01 * SR)]) if len(x) > 1000 else x
    a = np.abs(x); idx = np.where(a > 10 ** (-60 / 20) * a.max())[0]
    x = x[idx[0]: idx[-1] + 1] if len(idx) else x
    x = db(x, target - loud(x))
    pk = 20 * np.log10(np.max(np.abs(x)) + 1e-9)
    if pk > cap:
        ceiling = 10 ** (cap / 20)
        x = ceiling * np.tanh(x / ceiling)       # smooth, not a hard clip
    return x.astype(np.float32)

# ------------------------------------------------------------------ transient-aware building blocks
def onset(x, rel_db=-26.0):
    """Index of the first sample whose 1 ms envelope reaches rel_db below the clip's peak: where the sound really starts."""
    w = max(1, int(0.001 * SR)); e = np.sqrt(np.convolve(x * x, np.ones(w) / w, mode='same'))
    idx = np.where(e >= e.max() * 10 ** (rel_db / 20))[0]
    return int(idx[0]) if len(idx) else 0
def T(x, pre=0.0015):
    """Trim the clip so its onset sits `pre` seconds after sample 0: layers built from T() clips hit together instead of smearing."""
    o = max(0, onset(x) - int(pre * SR)); return x[o:].copy()
def peak_at(x):
    return int(np.argmax(np.abs(x)))
def aligned(layers, tail=0.0):
    """Like mix(), but every layer's transient lands at its start time: layers = (x, start_s, gain_db). Start times are relative to the first layer's onset."""
    return mix([(T(x), t, g) for x, t, g in layers], tail)
def sat(x, drive=1.4):
    """Gentle tape-style saturation: glues layers into one object and tames layer peaks without clipping."""
    return (np.tanh(x * drive) / np.tanh(drive)).astype(np.float32)
def shelf_cut(x, fc=14000):
    return lp(x, fc)                           # removes the brittle top of the MP3 previews and synthetic samples
def decay(x, t60, t0=0.0):
    """Natural exponential tail: the clip fades the way a resonance does (t60 = seconds to -60 dB after t0) instead of an edit-style fade."""
    n = np.arange(len(x)) / SR; env = np.where(n < t0, 1.0, 10 ** (-3.0 * (n - t0) / t60)); return (x * env).astype(np.float32)
def body(x, lo, hi):
    return hp(lp(x, hi), lo)

# ------------------------------------------------------------------ the sound list
# Structure of a contact sound: a transient (the first millisecond that tells the ear what material was hit), a body (the weight),
# an optional sub (the felt part) and a tail (the room does the rest: the engine adds a reverb send per arena). Layers are onset-aligned,
# glued with light saturation, and every combat sound has more variants than the ear can memorise.
SFX = {}      # name -> list of (samples, source list)
def add(name, x, srcs, target=-16.0, **kw):
    SFX.setdefault(name, []).append((finish(x, target, **kw), srcs))

K = lambda n: load(n + '.ogg')
# --- interface: scan confirmation and equip click only. Plain UI taps, round ticks and error blips were removed on purpose: they never sounded better than silence.
for n in ('confirmation_001', 'confirmation_003'):
    add('scan_ok', fade(lp(K(n), 11000), 0.003, 0.25), [n], -21)
for sw, mt in (('switch_003', 'impactMetal_light_001'), ('toggle_002', 'impactMetal_light_003'), ('switch_005', 'impactPlate_light_002')):
    add('equip', sat(aligned([(fade(lp(K(sw), 9000), 0.001, 0.08), 0, -3), (fade(K(mt), 0.001, 0.2), 0.012, -1), (lp(K('impactMetal_heavy_001'), 500), 0.0, -9)], 0.2), 1.2), [sw, mt], -19)
# --- cards
for a, b in (('card-slide-3', 'card-place-2'), ('card-slide-5', 'card-place-3'), ('card-slide-1', 'card-place-1')):
    add('reveal', mix([(K(a), 0, -3), (K(b), 0.17, -2)], 0.25), [a, b], -21)
pick = fade(sl(load('Item Pickup.mp3'), 0, 0.68), 0.002, 0.2)
for a, b in (('card-slide-3', 'card-place-2'), ('card-slide-8', 'card-place-1')):
    add('reveal_rare', mix([(K(a), 0, -4), (K(b), 0.15, -3), (db(pitch(pick, 3), 28), 0.24, 0)], 0.6), [a, b, 'Item Pickup.mp3'], -19)
# --- blades: real knife recordings are the transient; a whoosh sweeps into it; a thump gives it weight
whoosh = db(fade(load('240640_4297595-hq.mp3'), 0.002, 0.15), 22)
for i, n in enumerate(['sword.%d.ogg' % k for k in (4, 6, 1, 2, 7, 3)]):
    s_ = hp(pitch(fade(sl(load(n), 0, 1.0), 0.002, 0.3), -2 - (i % 3)), 100)
    th = lp(K('impactPunch_medium_00%d' % (i % 5)), 800)
    add('slash', sat(aligned([(s_, 0, 0), (pitch(whoosh, -1 - i * 0.4), -0.05, -6), (th, 0.006, -8)], 0.3), 1.25), [n, 'MissCellany whoosh', 'impactPunch_medium'], -14)
for i, n in enumerate(('sword.9.ogg', 'sword.10.ogg', 'sword.8.ogg')):
    s_ = hp(pitch(fade(sl(load(n), 0, 1.4), 0.002, 0.5), -5), 80)
    add('slash_big', sat(aligned([(s_, 0, 0), (pitch(whoosh, -4), -0.08, -3), (lp(load('bang_09.ogg'), 650), 0.02, -6), (K('impactMetal_heavy_00%d' % (i * 2)), 0.01, -6)], 0.5), 1.3), [n, 'bang_09', 'impactMetal_heavy'], -12)
# --- shots: weapons are physical (cannon and discharge recordings) with a synthetic laser only as an accent, never the main body
LR = lambda i: load('Laser_%02d.mp3' % i)
for i in (1, 2, 4):
    c = load('cannon_0%d.ogg' % i)
    add('shot_thermal', sat(aligned([(c, 0, 0), (db(pitch(fade(sl(LR(0 if i != 2 else 2), 0, 1.2), 0.002, 0.4), -5), -10), 0.0, 0), (lp(load('bang_0%d.ogg' % (i + 3)), 700), 0.005, -7)], 0.35), 1.2), ['cannon_0%d' % i, 'Laser accent', 'bang'], -15)
zap = fade(sl(load('136542_1206321-hq.mp3'), 0, 0.75), 0.002, 0.25)
for i, sh in enumerate((1, 3, 8)):
    add('shot_electric', sat(aligned([(pitch(zap, i - 1), 0, 0), (db(fade(sl(LR(sh), 0, 1.2), 0.002, 0.35), -6), 0.01, 0), (db(fade(whoosh, 0.002, 0.1), 0), -0.02, -8)], 0.3), 1.2), ['JoelAudio zap', 'Laser_%02d' % sh], -15)
for i, (pz, sh) in enumerate((('202094_3756348-hq.mp3', 5), ('758633_2522180-hq.mp3', 9), ('202094_3756348-hq.mp3', 6))):
    sp = lp(fade(sl(load(pz), 0.3 + 0.1 * i, 1.0 + 0.1 * i), 0.01, 0.3), 5000)
    add('shot_chem', sat(aligned([(db(sp, 8), 0, 0), (db(lp(pitch(fade(sl(LR(sh), 0, 1.2), 0.002, 0.4), -2), 3200), -8), 0.0, 0), (lp(load('bang_0%d.ogg' % (i + 1)), 900), 0.0, -9)], 0.3), 1.2), [pz, 'Laser accent', 'bang'], -15)
for i, n in enumerate(('cannon_02.ogg', 'cannon_01.ogg', 'cannon_05.ogg')):
    add('shot_big', sat(aligned([(load(n), 0, 0), (pitch(fade(sl(LR(2), 0, 1.5), 0.002, 0.5), -7), 0.01, -6), (lp(load('bang_03.ogg'), 200), 0.0, -3)], 0.5), 1.3), [n, 'Laser_02', 'bang_03'], -12)
bolt = fade(sl(load('136542_1206321-hq.mp3'), 0, 0.75), 0.002, 0.25)
for s in (0, 1.5, -1.5):
    add('bolt', pitch(bolt, s), ['JoelAudio zap'], -14)
add('bolt_big', sat(aligned([(bolt, 0, 0), (pitch(bolt, -4), 0.12, -2), (fade(sl(load('160421_2643065-hq.mp3'), 0.3, 1.3), 0.01, 0.4), 0.05, -5)], 0.3), 1.2), ['JoelAudio zap', 'BigKahuna360 shock'], -12)
add('stun', sat(aligned([(fade(sl(load('160421_2643065-hq.mp3'), 0.45, 1.5), 0.01, 0.35), 0, 0), (bolt, 0, -7)], 0.2), 1.2), ['BigKahuna360 shock', 'JoelAudio zap'], -17)
# --- impacts: transient (metal tick) + body (punch) + sub (felt) + a short ring; seven variants, strength-shaped in the engine
for i in range(7):
    tick_ = hp(T(K('impactMetal_light_00%d' % (i % 5))), 1500)
    punch = T(K('impactPunch_medium_00%d' % (i % 5)))
    sub = lp(T(K('impactPunch_heavy_00%d' % ((i + 2) % 5))), 200)
    ring = decay(body(T(K('impactPlate_medium_00%d' % (i % 5))), 400, 6000), 0.35)
    add('hit', sat(aligned([(tick_, 0, -4), (punch, 0.003, -1), (sub, 0.006, -4), (ring, 0.012, -11)], 0.1), 1.3), ['impactMetal_light', 'impactPunch_medium', 'impactPunch_heavy', 'impactPlate_medium'], -13)
for i in range(4):
    cl = lp(pitch(fade(sl(load('sword_clash.%d.ogg' % (i + 1)), 0, 0.9), 0.001, 0.4), -2), 7500)
    add('counter', sat(aligned([(K('impactPunch_heavy_00%d' % i), 0, 0), (K('impactMetal_heavy_00%d' % (i + 1)), 0.002, -3), (cl, 0.004, -6), (lp(load('bang_09.ogg'), 500), 0.0, -6), (decay(body(K('impactPlate_heavy_00%d' % i), 300, 5000), 0.5), 0.012, -9)], 0.3), 1.3),
        ['impactPunch_heavy', 'impactMetal_heavy', 'sword_clash', 'bang_09', 'impactPlate_heavy'], -11)
for i in range(4):
    cl = lp(pitch(fade(sl(load('sword_clash.%d.ogg' % (i + 4)), 0, 0.8), 0.001, 0.4), -5), 1800)
    add('resist', sat(aligned([(cl, 0, -1), (K('impactPlate_heavy_00%d' % (i + 1)), 0.002, -3)], 0.2), 1.2), ['sword_clash', 'impactPlate_heavy'], -16)
shield = load('254378_1749746-hq.mp3')
for t0 in (40, 95, 150):
    ex = fade(sl(shield, t0, t0 + 0.9), 0.12, 0.4)
    cl = lp(pitch(fade(sl(load('sword_clash.%d.ogg' % (7 + (t0 > 50))), 0, .5), 0.001, .2), 2), 4000)
    add('guard', sat(aligned([(cl, 0, -4), (ex, 0.0, 0)], 0.1), 1.2), ['Eevan shield', 'sword_clash'], -15)
# --- status
for n, a, b in [('202094_3756348-hq.mp3', 0.45, 1.15), ('202094_3756348-hq.mp3', 0.9, 1.6), ('758633_2522180-hq.mp3', 0.3, 1.2), ('705073_7943867-hq.mp3', 0.0, 0.8), ('705073_7943867-hq.mp3', 5.0, 5.8)]:
    add('poison', lp(fade(sl(load(n), a, b), 0.02, 0.3), 5500), [n], -19)
hl = fade(sl(load('Ability Learn.mp3'), 0, 1.6), 0.005, 0.5)
add('heal', hl, ['Ability Learn.mp3'], -17)
add('heal', pitch(hl, 2), ['Ability Learn.mp3 +2'], -17)
# --- big moments: the main blast is a stack (ignition crack, low blast, cannon body, sub) with the power-down as its tail; ko_pop is the secondary cook-off
for i, (a, c) in enumerate((('bang_03.ogg', 'cannon_02.ogg'), ('bang_06.ogg', 'cannon_01.ogg'))):
    pd = lp(fade(sl(load('169994_2747497-hq.mp3'), 0, 2.4), 0.05, 1.2), 500)
    blast = sat(aligned([(hp(load('bang_07.ogg'), 900), 0, -3), (load(a), 0.0, 0), (load(c), 0.012, -3), (lp(load('bang_03.ogg'), 140), 0.0, -3)], 0), 1.3)
    add('ko', mix([(blast, 0, 0), (pd, 0.2, -3)], 0.3), [a, c, 'bang_07', 'Power Down'], -10)
for i, (a, c) in enumerate((('bang_01.ogg', 'cannon_03.ogg'), ('bang_02.ogg', 'shot_02.ogg'), ('bang_04.ogg', 'cannon_04.ogg'), ('bang_05.ogg', 'shot_01.ogg'))):
    add('ko_pop', sat(aligned([(pitch(load(a), 2 - i * 0.7), 0, 0), (db(pitch(load(c), 3), -4), 0.004, 0)], 0.15), 1.3), [a, c], -13)
ch = fade(rev(sl(load('WarpDrive_00.mp3'), 0, 1.6)), 0.05, 0.003)
add('overdrive_charge', ch, ['WarpDrive_00 reversed'], -14)
boom = sl(load('770200_6523125-hq.mp3'), 1.95, 5.2)
add('overdrive_hit', sat(aligned([(fade(boom, 0.002, 1.2), 0, 0), (load('bang_03.ogg'), 0, -2), (load('cannon_02.ogg'), 0.004, -4), (lp(load('bang_07.ogg'), 900), 0.02, -5)], 0.4), 1.3), ['deep_ slam/boom', 'bang_03', 'cannon_02', 'bang_07'], -9)
# --- stingers
add('levelup', fade(sl(load('Level Up.mp3'), 0, 2.7), 0.004, 0.7), ['Level Up.mp3'], -15)
add('victory', fade(load('Jingle_Win_00.mp3'), 0.004, 0.25), ['Jingle_Win_00.mp3'], -13)
add('defeat', fade(sl(load('Jingle_Lose_00.mp3'), 0, 3.6), 0.004, 0.8), ['Jingle_Lose_00.mp3'], -17)

# ------------------------------------------------------------------ music (stereo loops cut on bar lines)
def music_loop(src, bpm, bars_n, label, rms_target=-20.0, pad=1.0, blend=0.5):
    x = load(src, stereo=True)                       # (n, 2)
    bar = 60 / bpm * 4; L = bars_n * bar; Ln = int(round(L * SR))
    mono = x.mean(1); hop = 1024
    n = (len(mono) - 2048) // hop
    spec = np.stack([np.log1p(np.abs(np.fft.rfft(mono[i * hop:i * hop + 2048] * np.hanning(2048)))[:600] * 50) for i in range(n)])
    spec /= (np.linalg.norm(spec, axis=1, keepdims=True) + 1e-9)
    fps = SR / hop; w = int(4 * bar * fps)
    energy = np.array([np.sqrt(np.mean(mono[i * hop:(i + 1) * hop] ** 2)) for i in range(n)])
    med = np.median(energy); best = None
    for k in range(1, int((len(x) / SR - L - 8 * bar) / (bar * 8))):
        s0 = k * 8 * bar
        if s0 < 8 * bar: continue
        sf = int(s0 * fps); ef = int((s0 + L) * fps)
        if ef + w >= n: break
        a_end, a_pre = spec[ef - w:ef], spec[sf - w:sf]
        a_start, a_post = spec[sf:sf + w], spec[ef:ef + w]
        seam = ((a_end * a_pre).sum(1).mean() + (a_start * a_post).sum(1).mean()) / 2
        body = energy[sf:ef].mean() / (med + 1e-9)
        score = seam + 0.02 * min(body, 1.3)
        if best is None or score > best[0]: best = (score, s0, seam, body)
    _, s0, seam, body = best
    a = int(round(s0 * SR))
    seg = x[a:a + Ln].copy()
    X = int(blend * SR); tail = x[a + Ln:a + Ln + X]
    t = np.linspace(0, np.pi / 2, X)[:, None]
    seg[:X] = seg[:X] * np.sin(t) + tail * np.cos(t)             # the song's own continuation fades out over the restart
    P = int(pad * SR)
    full = np.concatenate([seg[-P:], seg, seg[:P]])              # padding on both sides absorbs the codec delay
    full = full * (10 ** ((rms_target - 20 * np.log10(np.sqrt(np.mean(full ** 2)) + 1e-9)) / 20))
    pk = np.max(np.abs(full))
    if pk > 0.89: full = full * 0.89 / pk
    path = os.path.join(DIST, f'music_{label}.mp3')
    p = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', '-joint_stereo', '1', path],
                       input=full.astype(np.float32).tobytes(), capture_output=True)
    if p.returncode: raise SystemExit(p.stderr.decode())
    info = dict(file=os.path.basename(path), src=src, bpm=bpm, bars=bars_n, seam=round(float(seam), 4), body=round(float(body), 3), start_s=round(float(s0), 3),
                loopStart=round(pad, 4), loopEnd=round(pad + L, 4), seconds=round(len(full) / SR, 2), bytes=os.path.getsize(path))
    return info, path

# ------------------------------------------------------------------ encode + bundle
def mp3(x, path, br='80k'):
    p = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, path], input=x.astype(np.float32).tobytes(), capture_output=True)
    if p.returncode: raise SystemExit(p.stderr.decode())

def main():
    for f in glob.glob(os.path.join(DIST, '*.mp3')): os.remove(f)
    bundle = {'v': 1, 'sfx': {}, 'music': {}}
    manifest = {'sfx': {}, 'music': {}}
    reel = []
    for name, vs in SFX.items():
        bundle['sfx'][name] = []; manifest['sfx'][name] = []
        for i, (x, srcs) in enumerate(vs):
            path = os.path.join(DIST, f'{name}_{i}.mp3'); mp3(x, path)
            bundle['sfx'][name].append(base64.b64encode(open(path, 'rb').read()).decode())
            manifest['sfx'][name].append(dict(file=os.path.basename(path), seconds=round(len(x) / SR, 3), rms300_db=round(float(loud(x)), 1), peak_db=round(float(20 * np.log10(np.max(np.abs(x)) + 1e-9)), 1), sources=srcs, bytes=os.path.getsize(path)))
            reel.append((name, i, x))
    for label, src, bpm, bars_n in (('menu', 'night_club_chill_100bpm.ogg', 100, 24), ('battle', 'ai_fight_120bpm.ogg', 120, 32)):
        info, path = music_loop(src, bpm, bars_n, label)
        bundle['music'][label] = dict(b=base64.b64encode(open(path, 'rb').read()).decode(), ls=info['loopStart'], le=info['loopEnd'])
        manifest['music'][label] = info
    with open(os.path.join(HERE, 'audio-data.js'), 'w') as f:
        f.write('/* generated by art/audio/build_audio.py: do not edit */\nwindow.MECHA_AUDIO=' + json.dumps(bundle, separators=(',', ':')) + ';\n')
    json.dump(manifest, open(os.path.join(HERE, 'manifest.json'), 'w'), indent=1)
    # listening reel: every clip, 0.6 s apart, level as the game plays it
    parts = []
    for name, i, x in reel: parts += [x, np.zeros(int(0.7 * SR), dtype=np.float32)]
    mp3(np.concatenate(parts), os.path.join(HERE, 'reel.mp3'), '96k')
    total = sum(os.path.getsize(os.path.join(DIST, f)) for f in os.listdir(DIST))
    print(json.dumps({'sounds': {k: len(v) for k, v in SFX.items()}, 'clips': len(reel), 'dist_bytes': total, 'music': {k: (v['start_s'], v['seam'], v['seconds']) for k, v in manifest['music'].items()}}))
if __name__ == '__main__':
    main()
