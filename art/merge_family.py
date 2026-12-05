#!/usr/bin/env python3
"""Merge art/<family>/pieces/*.json fragments ({"pieces":{...},"anchors":{...}}) into <family>.json + manifest.json.

    python3 art/merge_family.py <family> [--out DIR]     # family = a directory art/<family>/ with pieces/*.json

The fragments are written by the family's Blender recipes (build_*.py). The merged file is what src/3d/parts/<family>.js bundles
through src/3d/parts/meshset.js. Venom has one more step after the merge: node art/venom/bake_fit.mjs (see art/README.md).
`--out DIR` writes the two files there instead of next to the fragments (used to check that a merge is reproducible).
"""
import json, glob, os, sys
ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
UNITS = "rig joint-local units, +Y up, +Z forward (character front), +X = character left"
argv = sys.argv[1:]
out_dir = argv.pop(argv.index('--out') + 1) if '--out' in argv else None
if '--out' in argv: argv.remove('--out')
fam = argv[0] if len(argv) == 1 else ''
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), fam)
if not fam or not os.path.isdir(os.path.join(here, 'pieces')):
    sys.exit(__doc__)
out_dir = out_dir or here
pieces, anchors = {}, {}
for f in sorted(glob.glob(os.path.join(here, 'pieces', '*.json'))):
    d = json.load(open(f))
    for k, v in d.get('pieces', {}).items():
        assert k not in pieces, 'duplicate piece ' + k
        pieces[k] = v
    anchors.update(d.get('anchors', {}))
total = sum(p.get('tris', 0) for p in pieces.values())
out = {"version": 1, "units": UNITS, "roles": ROLES, "pieces": pieces, "anchors": anchors, "stats": {"totalTris": total}}
text = json.dumps(out, separators=(',', ':'))
os.makedirs(out_dir, exist_ok=True)
open(os.path.join(out_dir, fam + '.json'), 'w').write(text)
json.dump({"pieces": {k: {"tris": v.get('tris'), "joint": v.get('joint'), "part": v.get('part')} for k, v in pieces.items()},
           "totalTris": total, "jsonBytes": len(text)}, open(os.path.join(out_dir, 'manifest.json'), 'w'), indent=1)
print(fam + ': merged', len(pieces), 'pieces,', total, 'tris,', len(text), 'bytes')
