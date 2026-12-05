# Audio sources and licences

Everything in the game's audio is a recording or a recorded composition by a named author under an open licence. The source clips and compositions are not AI-generated; the playback engine adds generated room reflections.
`fetch.sh` downloads the originals (about 85 MB, build time only), `build_audio.py` layers, pitches, trims and encodes them into `dist/` and `audio-data.js` (about 3.68 MB, including base64; about 2.76 MB of encoded clips and music, inlined into the game), `sources.sha256` pins every downloaded file, `manifest.json` lists every clip with its source files and measured level, `reel.mp3` plays every clip in order for listening.

## Music (CC0)
- **Alexander Ehlers, "T&T Free Cyberpunk Pack 2"**, https://opengameart.org/content/t-t-free-cyberpunk-pack-2, CC0. `night_club_chill_100bpm` (menu and hangar bed, 24 bars from 96 s) and `ai_fight_120bpm` (battle bed, 32 bars from 112 s). Both are cut on bar lines at a phrase boundary; the song's own continuation is cross-faded over the loop restart; 1 s of codec padding on each side; loop points are stored in the data.

## Sound effects
| Source | Licence | Used for |
|---|---|---|
| Kenney, Interface Sounds, Impact Sounds, Casino Audio (kenney.nl) | CC0 | scan confirmation, equip, hit and counter bodies, card sounds |
| StarNinjas, 20 Sword Sound Effects (OpenGameArt) | CC0 | slash, counter and resist metal (recorded knives) |
| rubberduck, 25 CC0 bang / firework SFX (OpenGameArt) | CC0 | explosions, cannons: ko, overdrive hit, big shots (recorded fireworks and cannon) |
| Joth, 7 Assorted Sound Effects (OpenGameArt) | CC0 | level up, heal, item pickup sparkle |
| Freesound: JoelAudio 136542, BigKahuna360 160421, peepholecircus 169994, deep_ 770200, MissCellany 240640, Eevan 254378, spookymodem 202094, Andrastos87 758633, DustyWind 705073 | CC0 each (verified on its page) | electric zap, stun, power-down, riser/boom, whoosh, shield, poison bubbling |
| **Little Robot Sound Factory, Sci-Fi Sound Effects Library** (OpenGameArt) | **CC BY 3.0** | lasers, victory, defeat and warp-drive (charge) sounds. Credit required: shown in Settings. Sounds were edited (trimmed, layered, pitch-shifted, reversed). |

Freesound originals need a login, so the 128 kbps previews are used; the layers are then re-encoded.

## Credits text (shown in Settings)
AUDIO: Sci-Fi Sound Effects Library by Little Robot Sound Factory (littlerobotsoundfactory.com), CC BY 3.0, edited. Music by Alexander Ehlers, T&T Free Cyberpunk Pack 2 (CC0). Sound effects by Kenney, StarNinjas, rubberduck, Joth and the Freesound artists JoelAudio, BigKahuna360, peepholecircus, deep_, MissCellany, Eevan, spookymodem, Andrastos87, DustyWind (CC0).

## Rebuild
```
./art/audio/fetch.sh
uv run --with numpy --with scipy python3 art/audio/build_audio.py
node tools/build.js index.html
node tools/audio-check.mjs index.html
```

There are deliberately no sounds for plain UI taps, round ticks or invalid-action blips: the interface is silent except for scan confirmation, equip, card flips and combat.
