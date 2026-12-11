#!/usr/bin/env bash
# Headless iOS Simulator helpers for the Swift package. Never opens Simulator.app.
#   scripts/swift-sim.sh newest            print the device type and runtime of the newest available iPhone
#   scripts/swift-sim.sh capture [outdir]  build the gallery app, create and boot a simulator of that type headless,
#                                          screenshot orrery and riot in light and dark: top, scrolled to the end, sheet open,
#                                          then delete the simulator
# Captures are evidence, not a gate: glass renders differently across Xcode versions.
set -euo pipefail
cd "$(dirname "$0")/.."

# The newest iPhone: newest iOS runtime, then highest model number. Prints "<device type id> <runtime id>".
newest() {
  xcrun simctl list -j devices available | python3 -I -c '
import json, re, sys
best = None
for rt, ds in json.load(sys.stdin)["devices"].items():
    m = re.search(r"iOS-(\d+)-(\d+)", rt)
    if not m:
        continue
    for d in ds:
        n = re.match(r"iPhone (\d+)", d["name"])
        if n:
            key = ((int(m.group(1)), int(m.group(2))), int(n.group(1)), "Pro Max" not in d["name"], d["name"])
            if best is None or key > best[0]:
                best = (key, d["deviceTypeIdentifier"], rt)
if best is None:
    sys.exit("no available iPhone simulator")
print(best[1], best[2])
'
}

capture() {
  local out="${1:-swift-snapshots}"
  mkdir -p "$out"
  local type runtime derived app
  read -r type runtime < <(newest)
  # A simulator of its own, deleted on exit: other sessions on this Mac may be using the existing ones.
  UDID="$(xcrun simctl create "OrreryUI capture $$" "$type" "$runtime")"
  trap 'xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true; xcrun simctl delete "$UDID" >/dev/null 2>&1 || true' EXIT
  echo "simulator: ${type##*.} on ${runtime##*.} ($UDID)"
  xcodegen generate --spec swift/GalleryApp/project.yml --quiet
  derived="$(mktemp -d)"
  xcodebuild build -quiet -project swift/GalleryApp/OrreryGalleryApp.xcodeproj -scheme OrreryGalleryApp \
    -destination "id=$UDID" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO
  app="$(find "$derived/Build/Products" -maxdepth 2 -name OrreryGalleryApp.app | head -1)"
  xcrun simctl boot "$UDID"
  xcrun simctl bootstatus "$UDID" >/dev/null
  xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100
  xcrun simctl install "$UDID" "$app"
  local id=design.seansmith.orrery.gallery
  for shot in "orrery light" "orrery dark" "riot light" "riot dark"; do
    set -- $shot
    xcrun simctl ui "$UDID" appearance "$2"
    for view in top end sheet; do
      xcrun simctl launch --terminate-running-process "$UDID" "$id" -brand "$1" -appearance "$2" \
        -scroll "$view" -sheet "$([ "$view" = sheet ] && echo YES || echo NO)" >/dev/null
      sleep 8
      local name="$1-$2-$view"
      xcrun simctl io "$UDID" screenshot --type=png "$out/$name.png" >/dev/null 2>&1
      echo "$out/$name.png"
    done
  done
}

case "${1:-}" in
  newest) newest ;;
  capture) shift; capture "$@" ;;
  *) echo "usage: scripts/swift-sim.sh newest | capture [outdir]" >&2; exit 2 ;;
esac
