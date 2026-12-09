# Orbit 7: a three.js world whose whole interface is the Orrery kit

**Answer:** the kit holds up inside an immersive surface. Every overlay, control and HUD action in `example/world.html` is a kit component, and it runs at 60fps headless on an M1 Pro GPU. The kit has seven gaps, listed below. The biggest is that a Menu can't be opened from a hotkey without importing UI SDK directly.

- **Game:** a small grey planetoid. You walk it as a tiny orrery, find six glimmers by their beams, and win when the rings light up. Day and night come from where you stand relative to an orbiting sun. The HUD theme follows the sky: light on the day side, dark on the night side.
- **Kit in use:** Dialog (start, settings, win), Menu (pause), Select (quality, interface), Radio (sound), Switch (day cycle, ambient motion), Tooltip (HUD icons, counter), Tabs in a Card (journal), Button, IconButton, Field.
- **Reduced motion:** both motion switches default off. Glimmer spin, camera sway, fades and the sun's orbit stop; walking still works.
- **Loading:** `three` is a devDependency only. The scene is a lazy chunk (`game-*.js`, 545 kB, 137 kB gzip); the page entry is 12 kB.

## Evidence

| Check | Result |
|---|---|
| `example/world.spec.ts` (headless) | 6 passed: loads with no console errors; start dialog opens and closes by keyboard; Escape pauses, closes the journal first, Resume returns; reduced motion; scripted run reaches the win |
| Frame time, 10 s walking, headless | median 16.7 ms, p95 16.8, max 33.4 (DPR 2); DPR 1 the same. Renderer: ANGLE Metal, Apple M1 Pro. `world/frame-time.json` |
| Screens and recording | `world/start.png`, `play.png`, `journal.png`, `pause.png`, `night.png`, `win.png`, `run.webm` (23.6 s) |
| `npm run typecheck`, `npm run rules:check -- kit example/world example/world.html example/world.spec.ts` | both pass |
| Kit specs (`kit.spec.ts` match, chromium) | 488 passed, 1 flaky (`checkbox` disabled: "Element is outside of the viewport"); that spec then passed 156/156 at `--repeat-each=3` |

Rerun the evidence: `bash example/world/capture.sh http://127.0.0.1:<port>` against a running dev server.

## Kit gaps found

1. **Menu can't be opened by a hotkey through the kit.** A controlled `open` shows the menu but leaves focus on the canvas. UI SDK's `createMenuController().open({ focus: "first" })` works, but the kit doesn't re-export it, and the catalog lists neither `controller` nor `onOpenChange` on `Menu.Root`. The page imports it from `@ui-sdk/react/menu`.
2. **`Dialog.Trigger` has no `render`,** so an IconButton can't open a Dialog. Settings is a hand-controlled Dialog with a hand-set `finalFocus`. `Tooltip.Trigger` already takes `render`.
3. **`Dialog.Close` has no `loading`,** though Button has one (type error). Begin stays enabled and the world fades in once the scene loads.
4. **No non-interactive counter (Chip or Badge).** "3 of 6 glimmers" is a quiet Button that opens the journal. A pure readout has no kit home yet (Chip is in flight).
5. **No HUD or overlay surface, and no Toolbar.** The HUD panels are hand-styled divs (page fill, line border, panel radius). Card's padding and layer-1 fill are too heavy for a strip, and the journal Card takes a page fill through `className`. The `role="toolbar"` has no arrow-key roving, so each button is its own Tab stop.
6. **The dialog scrim is fixed at 72%.** Over a scene it hides in-world payoffs: the lit rings behind the win dialog barely read.
7. **Theme flips snap.** Switching `data-theme` swaps every role at once. Crossing the terminator flips the HUD with no transition, and there's no token for one.

## Decisions for Sean

1. **HUD follows the sky (flips at the terminator).** Recommend keep: it shows both brand modes live. Fallback is "Always dark" in Settings.
2. **Win payoff under the scrim.** Recommend a lighter scrim option on Dialog for in-world moments (kit change, not made here).
3. **Glimmer beams are additive white light.** Recommend keep: they're scene wayfinding, not UI decoration, so `no-decorative-effects` doesn't apply.

<details><summary>Notes</summary>

- Inside the established Orrery world, so no impeccable concept round was run. The scene's greys sit between the two page tokens, so world and HUD read as one.
- `?debug` exposes `window.__orbit7.goTo(i)` for the scripted run. It stands the player on a glimmer, and the game's own pickup check does the rest.
- The fullscreen canvas draws the kit focus ring inset around the viewport while it has keyboard focus, per `focus-ring-drawn`.
- `example/vite.config.ts` gains a `world` build input. No other example page changed.
</details>
