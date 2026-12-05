#!/usr/bin/env python3
"""List every downloaded candidate with measured duration, peak, loudness and brightness: python3 catalog.py <pack-dir> [more dirs]"""
import sys, os, subprocess, json
import numpy as np
SR = 22050
def load(path):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    return np.frombuffer(p.stdout, dtype=np.float32)
def stats(x):
    if len(x) == 0: return None
    pk = float(np.max(np.abs(x))); rms = float(np.sqrt(np.mean(x * x)) + 1e-9)
    seg = x[: SR * 3] if len(x) > SR * 3 else x
    n = 1 << int(np.ceil(np.log2(max(len(seg), 256)))); sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)); fr = np.fft.rfftfreq(n, 1 / SR)
    cen = float((sp * fr).sum() / (sp.sum() + 1e-9))
    return dict(dur=len(x) / SR, peak=20 * np.log10(pk + 1e-9), rms=20 * np.log10(rms), centroid=cen)
rows = []
for root in sys.argv[1:]:
    for dp, _, fs in os.walk(root):
        if '__MACOSX' in dp: continue
        for f in sorted(fs):
            if f.lower().endswith(('.wav', '.ogg', '.mp3', '.flac')) and not f.startswith('._'):
                s = stats(load(os.path.join(dp, f)))
                if s: rows.append((os.path.relpath(os.path.join(dp, f), root), s))
for name, s in rows:
    print(f"{name[:58]:58s} {s['dur']:6.2f}s  pk{s['peak']:6.1f}  rms{s['rms']:6.1f}  cen{s['centroid']:6.0f}")
