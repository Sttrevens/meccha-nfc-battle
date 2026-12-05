#!/bin/bash
set -euo pipefail
ios_dir="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ios_dir"
device="${MECHA_DEVICE:-}"
team="${MECHA_TEAM:-}"
bundle_id="${MECHA_BUNDLE_ID:-com.fourdgames.mechanfc}"
nfc=0
build_dir="${MECHA_BUILD_DIR:-$HOME/Library/Developer/Xcode/DerivedData/MechaNFC-Local}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --nfc) nfc=1; shift ;;
    --device) device="$2"; shift 2 ;;
    --team) team="$2"; shift 2 ;;
    --bundle-id) bundle_id="$2"; shift 2 ;;
    *) echo "Usage: $0 [--device DEVICE] --team TEAM [--bundle-id ID] [--nfc]"; exit 2 ;;
  esac
done
if [[ -z "$team" ]]; then
  echo "Set your Apple signing team with --team TEAM or MECHA_TEAM." >&2
  exit 2
fi
mkdir -p qa
if [[ -z "$device" ]]; then
  device_list="$(mktemp)"
  trap 'rm -f "$device_list"' EXIT
  xcrun devicectl list devices --json-output "$device_list" >/dev/null
  device="$(python3 - "$device_list" <<'PY'
import json,sys
p=json.load(open(sys.argv[1]))
devices=[d for d in p['result']['devices'] if d.get('connectionProperties',{}).get('tunnelState')=='connected' and d.get('hardwareProperties',{}).get('platform')=='iOS']
if len(devices)!=1:
    raise SystemExit('Choose the iPhone explicitly with --device DEVICE.')
print(devices[0]['hardwareProperties']['udid'])
PY
)"
  rm "$device_list"
  trap - EXIT
fi
cp -X ../index.html MechaNFC/Web/index.html
node tools/bridge.test.cjs
build_options=("CODE_SIGN_ENTITLEMENTS=" "SWIFT_ACTIVE_COMPILATION_CONDITIONS=DEBUG")
if [[ "$nfc" -eq 1 ]]; then
  build_options=("CODE_SIGN_ENTITLEMENTS=MechaNFC/MechaNFC.entitlements" "SWIFT_ACTIVE_COMPILATION_CONDITIONS=DEBUG MECHA_NFC_ENABLED")
fi
xcodebuild -project MechaNFC.xcodeproj -scheme MechaNFC -configuration Debug \
  -destination "id=$device" -derivedDataPath "$build_dir" -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration "DEVELOPMENT_TEAM=$team" "PRODUCT_BUNDLE_IDENTIFIER=$bundle_id" "${build_options[@]}" \
  build >qa/build-install.log 2>&1 || { tail -60 qa/build-install.log; exit 1; }
xcrun devicectl device install app --device "$device" "$build_dir/Build/Products/Debug-iphoneos/MechaNFC.app" --json-output qa/install.json
xcrun devicectl device process launch --device "$device" --terminate-existing "$bundle_id" --json-output qa/launch.json
