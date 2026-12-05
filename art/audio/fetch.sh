#!/bin/bash
# Downloads the open-licensed audio the sound design is built from into ~/.cache/mecha-nfc-build/audio-raw (about 85 MB, build time only).
# Re-running skips files that exist. Licences and credits: art/audio/SOURCES.md. Checksums: art/audio/sources.sha256.
set -e
RAW="${RAW:-$HOME/.cache/mecha-nfc-build/audio-raw}"; UA="Mozilla/5.0 (Macintosh) mecha-nfc-audio-fetch"
get() { mkdir -p "$RAW/$1"; f="$RAW/$1/$(basename "${2%%\?*}" | sed 's/%20/_/g')"; [ -s "$f" ] || curl -sSL -m 600 --retry 2 -A "$UA" -o "$f" "$2"; }
OGA=https://opengameart.org/sites/default/files
get music "$OGA/ai_fight_120bpm.ogg"; get music "$OGA/night_club_chill_100bpm.ogg"
get kenney-interface https://kenney.nl/media/pages/assets/interface-sounds/fa43c1dd4d-1677589452/kenney_interface-sounds.zip
get kenney-impact https://kenney.nl/media/pages/assets/impact-sounds/87b4ddecda-1677589768/kenney_impact-sounds.zip
get kenney-casino https://kenney.nl/media/pages/assets/casino-audio/2472606a04-1721639069/kenney_casino-audio.zip
get starninjas "$OGA/sword_-_starninjas_1.zip"; get starninjas "$OGA/sword_clash_-_starninjas_0.zip"
get rubberduck "$OGA/25-CC0-bang-sfx.zip"; get joth "$OGA/UISoundEffects.zip"
get littlerobot "$OGA/Sci-Fi%20Sound%20Library.zip"
for u in https://cdn.freesound.org/previews/136/136542_1206321-hq.mp3 https://cdn.freesound.org/previews/160/160421_2643065-hq.mp3 https://cdn.freesound.org/previews/169/169994_2747497-hq.mp3 \
         https://cdn.freesound.org/previews/770/770200_6523125-hq.mp3 https://cdn.freesound.org/previews/240/240640_4297595-hq.mp3 https://cdn.freesound.org/previews/254/254378_1749746-hq.mp3; do get freesound "$u"; done
for u in https://cdn.freesound.org/previews/202/202094_3756348-hq.mp3 https://cdn.freesound.org/previews/758/758633_2522180-hq.mp3 https://cdn.freesound.org/previews/705/705073_7943867-hq.mp3; do get freesound/poison "$u"; done
for d in kenney-interface kenney-impact kenney-casino starninjas rubberduck joth littlerobot; do mkdir -p "$RAW/x/$d"; for z in "$RAW/$d"/*.zip; do unzip -q -o -d "$RAW/x/$d" "$z"; done; done
( cd "$RAW" && find music kenney-* starninjas rubberduck joth littlerobot freesound -type f ! -name '*.html' | sort | xargs shasum -a 256 ) > "$(dirname "$0")/sources.sha256"
echo "audio sources ready in $RAW"
