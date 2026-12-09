#!/usr/bin/env bash
# Headless evidence for Orbit 7: screenshots (start, play, night, pause, win), a short recording of
# a run, and frame times over 10 s. Runs against a dev server that is already up:
#   npm run dev -- --port 4911 --host 127.0.0.1 &   then   bash example/world/capture.sh http://127.0.0.1:4911
# agent-browser runs headless by default. Output goes to docs/plans/world/.
set -euo pipefail
BASE="${1:-http://127.0.0.1:4873}"
OUT="$(cd "$(dirname "$0")/../.." && pwd)/docs/plans/world"
mkdir -p "$OUT"
export AGENT_BROWSER_SESSION=orbit7-capture
ab() { agent-browser "$@" >/dev/null; }
js() { agent-browser eval --stdin; }

# Hold keys for a while by dispatching key events at the canvas (agent-browser has no key-hold).
hold() { # hold <ms> <key>...
  local ms=$1; shift
  local keys; keys=$(printf '"%s",' "$@"); keys="[${keys%,}]"
  js <<EOF >/dev/null
{
  const c = document.querySelector("canvas");
  for (const key of $keys) c.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  setTimeout(() => { for (const key of $keys) c.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true })); }, $ms);
}
EOF
  ab wait "$ms"
}
goto() { echo "window.__orbit7.goTo($1)" | js >/dev/null; }
ready() {
  for _ in $(seq 1 60); do
    if [ "$(echo 'document.querySelector("[role=status]").textContent.startsWith("Loading") ? "no" : "yes"' | js)" = '"yes"' ]; then return; fi
    sleep 0.5
  done
  echo "scene never loaded" >&2; exit 1
}

ab set viewport 1440 900
ab open "$BASE/world.html?debug"
ready
ab wait 800
ab screenshot "$OUT/start.png"

ab press Enter
ab wait 800
hold 2600 w a
hold 1400 w
ab screenshot "$OUT/play.png"
goto 0
ab wait 1500
ab press j
ab wait 1400
ab screenshot "$OUT/journal.png"
ab press Escape
ab wait 400
ab press Escape
ab wait 900
ab screenshot "$OUT/pause.png"
ab press Escape
ab wait 500
for i in 1 2 3 4; do goto "$i"; ab wait 700; done
ab screenshot "$OUT/night.png"
goto 5
ab wait 2400
ab screenshot "$OUT/win.png"

# A short recording of a run, small so the encoder keeps up with WebGL. The encoder sometimes
# falls behind anyway; each failed attempt is retried, up to three.
record_run() {
  ab set viewport 800 500
  ab open "$BASE/world.html?debug"
  ready
  ab record start "$OUT/run.webm"
  ab wait 800
  ab press Enter
  ab wait 600
  hold 2400 w a
  hold 1600 w d
  goto 0
  ab wait 1400
  ab press j
  ab wait 1600
  ab press Escape
  ab wait 300
  ab press Escape
  ab wait 1400
  ab press Escape
  ab wait 400
  for i in 1 2 3 4 5; do goto "$i"; ab wait 900; done
  ab wait 2400
  ab record stop
}
for attempt in 1 2 3; do
  rm -f "$OUT/run.webm"
  if (record_run) && ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/run.webm" | grep -q '^[0-9]'; then
    echo "recording ok on attempt $attempt"; break
  fi
  agent-browser record stop >/dev/null 2>&1 || true
  echo "recording attempt $attempt failed" >&2
done
ab set viewport 1440 900

# Frame time: a fresh load, walking in a circle, 10 s, at device scale 1 and 2 (an M1 laptop
# screen is 2; the balanced quality setting caps rendering at 1.5).
measure() { # measure <device-scale>
  ab set viewport 1440 900 "$1"
  ab open "$BASE/world.html?debug"
  ready
  ab press Enter
  ab wait 1500
  js <<'EOF' >/dev/null
{
  const c = document.querySelector("canvas");
  for (const key of ["w", "a"]) c.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  window.__orbit7.takeFrameTimes();
}
EOF
  ab wait 10000
  js <<'EOF'
(() => {
  const t = window.__orbit7.takeFrameTimes().slice().sort((a, b) => a - b);
  const q = (p) => t[Math.floor(p * (t.length - 1))];
  const gl = document.createElement("canvas").getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return JSON.stringify({
    seconds: 10,
    frames: t.length,
    medianMs: +q(0.5).toFixed(2),
    p95Ms: +q(0.95).toFixed(2),
    maxMs: +t[t.length - 1].toFixed(2),
    viewport: [innerWidth, innerHeight],
    devicePixelRatio,
    quality: "balanced",
    renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown",
    headless: true,
  });
})()
EOF
}
# Each eval prints a JSON string; parse both and write one array.
{ measure 1; measure 2; } |
  node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>console.log(JSON.stringify(s.trim().split("\n").map((l)=>JSON.parse(JSON.parse(l))),null,2)))' |
  tee "$OUT/frame-time.json"
agent-browser close >/dev/null
