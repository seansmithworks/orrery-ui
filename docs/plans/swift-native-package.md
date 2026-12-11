# Swift package: native controls in Orrery brands

**Answer.** One branch adds a SwiftPM package, `OrreryUI`, with its `Package.swift` at the repo root. It has two library targets. `OrreryTokens` compiles the generated Swift in place, so nothing is copied by hand. `OrreryUI` adds seven styles on Apple's own controls. A brand is one value, `OrreryTheme`, set on a view tree with `.orreryTheme(.riot)`. Every control reads it from the Environment. The token build gains one new generated file, `tokens/generated/swift/OrreryTheme.swift`. `OrreryTokens.swift` stays byte-identical, because astrolabe copies it. Proof comes from `swift test` on macOS, an iOS Simulator build, and a gallery whose `#Preview`s render to PNGs for review. CI runs this as a new `swift` job on `macos-26`, which is free because the repo is public.

**Verified this session**
- **Compiles with local Xcode 27.2 / Swift 6.4.2.** A probe package built with `swift-tools-version: 6.2`, `platforms: [.iOS(.v26), .macOS(.v26)]`, `.buttonStyle(.glass(.regular.tint(.red)))` and `.glassEffect(.regular.interactive(), in: .rect(cornerRadius: 6))`.
- **API availability comes from the iOS 27.2 SDK interfaces.** `Glass` (`.regular`/`.clear`/`.identity`, `.tint()`, `.interactive()`), `glassEffect(_:in:)`, `GlassEffectContainer`, `.glass`, `.glass(_:)` and `.glassProminent` are all `iOS 26.0, macOS 26.0`. `GlassButtonStyle.init(_ glass:)` alone is 26.1, so use the static `.glass(_:)`.
- **`TextFieldStyle` and `PickerStyle` cannot be written outside Apple.** Their requirements are underscored: `TextFieldStyle._body` at SwiftUI.swiftinterface:13388 and `PickerStyle._makeView` at :16306. Field and Picker therefore get view modifiers, not style types. `PrimitiveButtonStyle`, `ToggleStyle` and `MenuStyle` are public.
- **Dark mode switches through the Environment.** A dynamic `NSColor` resolves to white or black when `EnvironmentValues.colorScheme` is light or dark (`Color.resolve(in:)`). The tests are built on this.
- **SwiftUI has no standalone Badge.** `.badge()` exists only on list rows, tab items and toolbars (SwiftUI.swiftinterface:26878, :11690). Badge is the one custom-drawn control.
- **CI runner exists.** GitHub's changelog of 2026-02-26 says `macos-26` (arm64) is generally available. The repo is PUBLIC (`gh repo view`), so standard macOS minutes cost nothing.

**Unverified (the implementer checks these first)**
- Liquid Glass may not draw in SnapshotPreviews or `ImageRenderer` output (inferred). Check the first PNG by eye before building the review page.
- `GlassButtonStyle` may ignore `buttonBorderShape` (inferred). Decision 1 depends on this.
- Which Xcode and iOS Simulator runtimes the `macos-26` image ships is not confirmed. The job prints them and picks a device by script, never by a hard-coded name.
- `.tint` may not reach the iOS segmented Picker. Never fall back to `UIAppearance`, because it is global.

## Layout

```
Package.swift                      # repo root: SwiftPM only finds a git dependency's manifest at the root
tokens/generated/swift/            # target OrreryTokens (path:), generated, never edited
  OrreryTokens.swift               # unchanged, byte-identical
  OrreryTheme.swift                # NEW, generated: OrreryTheme value + one static per brand
swift/Sources/OrreryUI/            # target OrreryUI, depends on OrreryTokens
  Theme+Environment.swift  Typography+Scaled.swift
  Button.swift Toggle.swift TextField.swift Picker.swift Menu.swift Sheet.swift Badge.swift
swift/Sources/OrreryGallery/       # executableTarget (macOS window: swift run OrreryGallery); also holds all #Previews
swift/Tests/OrreryUITests/         # swift test (macOS): contract + smoke
swift/Tests/OrreryUISnapshotTests/ # SnapshotPreviews, run via xcodebuild on an iOS Simulator
```

- **Package and products.** `name: "OrreryUI"`, `swift-tools-version: 6.2`, `platforms: [.iOS(.v26), .macOS(.v26)]`. There are two library products, `OrreryUI` and `OrreryTokens`, so a token-only consumer such as astrolabe can depend on the package instead of copying the file. Consumers add `.package(url: "https://github.com/seansmithworks/orrery-ui", branch: "main")` until a tag exists.
- **One dependency, test-only.** It is `EmergeTools/SnapshotPreviews`, pinned `exact:` to its latest release, as Sean's `impeccable-swift/snapshot-previews` convention says. Since SwiftPM 5.2, dependents do not fetch test-only dependencies.
- **`.gitignore` adds `.build/`, `.swiftpm/` and `swift-snapshots/`.** npm `files` already excludes everything here, so the npm package is unaffected.

## Token pipeline change (`tokens/lib/emit.mjs`, `tokens/build.mjs`)

- **Add `themeSwift(brands)` to `emit.mjs`.** It writes `swift/OrreryTheme.swift`, and `build.mjs` calls it right after the existing `swift/OrreryTokens.swift` write. It reuses `OrreryRGBA`, `Color(orreryLight:dark:)` and `OrreryTypeStyle` from the existing file, which lives in the same module.
- **The shape is instances, not static enums, so a brand can travel in the Environment:**
  `public struct OrreryTheme: Sendable, Identifiable { id: String; colors: Colors; radius: Radius; border: Border; typography: Typography; hitTarget: CGFloat; fixedScheme: ColorScheme? }`. `Colors` has one `Color` per leaf of `base/roles.tokens.json`: page, layer1, layer2, line, lineStrong, lineDashed, text, textMuted, accent, onAccent, field, selected, onSelected, floating. `Radius` holds panel, control, round and tick. `Border` holds lineWidth and ringWidth. `Typography` holds the ten type styles.
- **Brands covered:** every folder under `tokens/brands/` (orrery, console, launch, ledger, riot, solar) plus every client brand in `artifact/brands/` (northwind-kiln). Emit `public static let <brand>` for each, and `static let all: [OrreryTheme]`. This closes today's gap: `build.mjs:111-113` leaves the brand folders out of Swift.
- **Solar is dark-only.** Emit its dark value for both appearances, with `fixedScheme: .dark`. Every other brand gets `fixedScheme: nil`.
- **A brand missing a required role stops the build.** The message names the brand and role. Prove the gate can fail with a case in `tokens/test.mjs`, as every gate there does.
- **Byte-identical, checked:** `tokens.json`, `css/orrery.css`, `css/northwind-kiln.css`, `artifact/` and `OrreryTokens.swift`. The existing drift gate covers the new file. Update `tokens/README.md`'s list of outputs. No token values change.

## API per control (all in `OrreryUI`)

- **Theme.** In `EnvironmentValues`, `@Entry public var orreryTheme: OrreryTheme = .orrery`. `View.orreryTheme(_:)` sets it, plus `.tint(theme.colors.accent)` and `.preferredColorScheme(theme.fixedScheme)`. Controls read colours only through `@Environment(\.orreryTheme)`, never as literals.
- **Type.** `OrreryTypeStyle.font(relativeTo: Font.TextStyle)` scales with Dynamic Type. System families use `.system(textStyle, design:, weight:)`. Custom families such as riot's Space Grotesk use `.custom(name, size:, relativeTo:)`. Control labels use `body` relative to `.body`, and Badge uses `label` relative to `.caption2`.
- **Button:** `.buttonStyle(.orrery(.primary | .secondary | .quiet, size: .m | .s))` is a `PrimitiveButtonStyle`. Its `makeBody` returns a private View that reads the theme and re-wraps `Button(configuration)`:
  - primary → `.glassProminent` with `.tint(accent)` and `onAccent` label;
  - secondary → `.glass` with `text` label;
  - quiet → `.borderless` with `text` label;
  - size m → `.controlSize(.regular)`, s → `.small`, never fixed frames;
  - shape → Decision 1.
  The variant names match `kit/button/button.catalog.json`. `loading` is left for later.
- **Toggle:** `.toggleStyle(.orrery)` re-wraps `Toggle(configuration)` with `.toggleStyle(.switch)`, `.tint(selected)` and a body-font label. On macOS, `.orrery(.checkbox)` maps to the system checkbox. The thumb stays system white: `on-selected` has no native hook, so the contrast risk is listed below.
- **TextField:** `.orreryField()` modifier, because the style protocol is not public. It applies `.textFieldStyle(.plain)`, inner padding from `Spacing`, `field` fill, a `textMuted` border at `border.lineWidth` and `radius.control` corners. While focused (via `.focused` on an internal `@FocusState`), it draws an `accent` ring at `border.ringWidth`. It works on `TextField` and `SecureField`. No glass: fields sit in the content layer.
- **Picker:** `.orreryPicker()` keeps the native style (`.menu` by default, `.segmented` when the caller sets it) and adds `.tint(selected)` and the body font. It never redraws the popup.
- **Menu:** `.orreryMenu(.secondary)` applies `.menuStyle(.button)` and `.buttonStyle(.orrery(variant))`, so the trigger is a branded glass button. The menu popup and items stay fully native.
- **Sheet:** `.orrerySheet(isPresented:detents: = [.medium, .large]) { content }` wraps `.sheet`. Inside the sheet it re-applies `.orreryTheme(theme)`, so presented content never loses the brand. It adds `.presentationDragIndicator(.visible)`. The background follows Decision 2.
- **Badge:** `OrreryBadge(_ text:, tone: .neutral | .strong)` is drawn by hand, as the only control with no native equivalent:
  - neutral → `layer2` fill, `line` hairline, `text` label;
  - strong → `selected` fill, `onSelected` label;
  - shape → `radius.round` capsule;
  - names realign with the web Badge when `kit-chip-v2` merges.
  The doc comment points list and tab callers to native `.badge()`.

## Proof

- **Gallery.** `OrreryGallery` has one screen with all seven controls in their states. A brand picker drives `.orreryTheme`, and a light/dark switch sits beside it. It runs on macOS through `swift run OrreryGallery`. The same file holds `#Preview("Brand \(id)", traits: .previewVariants)` for each control, looping over `OrreryTheme.all`.
- **`swift test` (macOS), in `OrreryUITests`:**
  - **Contract:** for every role, `OrreryTheme.orrery.colors.<role>.resolve(in:)` in light and dark equals the hex in `tokens/generated/tokens.json`, read from disk through `#filePath`. This catches Swift and web drifting apart.
  - **Registry:** `OrreryTheme.all` ids equal the brand folders plus client brands, read from disk. Solar has `fixedScheme == .dark`.
  - **Smoke:** `ImageRenderer` renders every control × every theme × both schemes to a non-nil image. This catches crashes, not looks.
- **iOS.** `xcodebuild build -scheme OrreryUI -destination 'generic/platform=iOS Simulator'`, then `xcodebuild test -scheme OrreryUI-Package -only-testing OrreryUISnapshotTests` on a simulator picked by `scripts/swift-sim.sh`. The script takes the newest available iPhone from `xcrun simctl list -j`, headless, and never opens Simulator.app. PNGs go to `swift-snapshots/`. They are evidence, not a gate: no pixel baselines in v1, because glass renders differently across Xcode versions.
- **Sign-off.** A flip page with brand × mode × control, built from those PNGs, per the review-page memory. The PR is labelled `visual-change`.

## CI (`.github/workflows/checks.yml`, new job `swift`)

```yaml
swift:
  runs-on: macos-26
  timeout-minutes: 30
  steps:
    - uses: actions/checkout@v4
    - run: xcodebuild -version && xcrun simctl list runtimes   # record what the image ships
    - run: sudo xcode-select -s "$(ls -d /Applications/Xcode_26*.app | sort -V | tail -1)"   # newest 26.x; job fails if none
    - run: swift build && swift test
    - run: xcodebuild build -scheme OrreryUI -destination 'generic/platform=iOS Simulator'
    - run: scripts/swift-sim.sh test-snapshots
    - if: always()
      uses: actions/upload-artifact@v4
      with: { name: swift-snapshots, path: swift-snapshots/, if-no-files-found: ignore }
```

- **Path filter:** run only when `Package.swift`, `swift/**`, `tokens/**` or `scripts/swift-sim.sh` change, using a `dorny/paths-filter` step or a split workflow. The existing `tokens` job already guards the generated file on every PR.
- **Pin Xcode 26.x, not 27**, so the 26 floor is what CI compiles against. Local Xcode 27.2 is a second, newer check.

## Risks

- **Liquid Glass may not show in captures.** The review page would then show flat buttons. The fallback is `xcrun simctl io booted screenshot` of the gallery running on the simulator; that needs an app target, which means adding an XcodeGen `project.yml` (xcodegen is installed locally).
- **Native controls limit what brands can reach.** The switch thumb, segmented selection, menu items and sheet chrome keep system colours. A loud brand such as riot will look more Apple than on the web. That is the native-first trade, but say so on the review page.
- **Custom brand fonts fail silently.** The package bundles no fonts, and `.custom` quietly falls back to SF when the app has not registered Space Grotesk or Archivo. The gallery labels each brand's resolved font name.
- **Accent tint is app-wide.** `.orreryTheme` sets `.tint(accent)` on the whole subtree, which also tints native links and pickers. This matches DESIGN.md's accent rule (focus ring and primary only) loosely; check it on the review page.
- **Root `Package.swift` puts Swift build files in the npm repo's root.** Kept, because a git dependency needs the manifest at the root. Root `swift build` must never be triggered by npm scripts.

## Decisions for Sean (strawman applied; both reversible)

1. **Button shape. Strawman: brand radius** (`radius.control`, 6 in Orrery, square in riot) on glass buttons, so web and iOS match. The alternative is the iOS 26 capsule for every brand. It flips to the capsule if the gallery shows glass ignoring `buttonBorderShape`, or if square glass looks wrong to you.
2. **Sheet and menu surface. Strawman: untinted system glass.** `color.floating` is not used on Apple platforms. The alternative is `presentationBackground(floating)`, an opaque brand fill that removes the glass. It flips if a brand needs its floating colour, as riot does.

## As built (2026-12-10)

**Decisions stay one line each.** Decision 1 is `OrreryButtonShape.shape(_:)` in `swift/Sources/OrreryUI/Button.swift`: return `.capsule` to flip. Decision 2 is `OrreryFloatingSurface.sheetBackground(_:)` in `swift/Sources/OrreryUI/Sheet.swift`: return `theme.colors.floating` to flip. The menu popup is always system glass; SwiftUI has no hook for its fill.

**Checked by eye in simulator captures (`docs/plans/swift/`).**
- Liquid Glass draws in `xcrun simctl io screenshot`, so the captures show real glass.
- Glass buttons honour `buttonBorderShape`: orrery draws at radius 6, riot draws square. Decision 1 holds as built.

**Where the plan was wrong**
- **The role gate already existed.** `checks.mjs` stops the build with `required role: brand <b>, mode <m>: <role> is missing`, and `tokens/test.mjs` already proves it for solar. The new `themeGate` only stops a brand whose modes are not light and dark, or one mode. A role a brand opts out of, with a reason, still builds. `OrreryTheme` writes that role as transparent, which matches how an undefined custom property paints on the web.
- **`Colors` carries all 25 role leaves,** including `scale-*`, `scale-*-ink` and `field-border` (merged in #60 while this was built). The plan listed 14. The field's edge uses `field-border`, not `text-muted`.
- **`Spacing` is in the theme.** The field's padding needs it.
- **`tokens.json` holds brand orrery only.** The contract test compares orrery against `tokens.json`. It compares every brand, orrery included, against its generated `css/<brand>.css`, for every role in light and dark.
- **`menuStyle(.button)` ignores a custom `PrimitiveButtonStyle`,** so the trigger drew as plain text. `orreryMenu` now applies the same system glass styles through a shared `OrreryButtonChrome` modifier.
- **`Color.resolve(in:)` on a dynamic `NSColor` hangs off the main thread.** The test suites run on `@MainActor`.
- **No SnapshotPreviews.** Glass draws in simulator screenshots, so the plan's fallback became the method. `swift/GalleryApp/project.yml` (XcodeGen) builds an iOS app from the same gallery sources. `scripts/swift-sim.sh capture` creates its own simulator, captures, then deletes it, so it never touches a simulator another session is using. The package has no third-party dependency.
- **`#Preview(traits: .previewVariants)` is not used.** It is a SnapshotPreviews trait. The gallery has plain `#Preview`s.
- **The CI path filter is a `swift-changes` job using `dorny/paths-filter@v3`.**

**Captures** (`docs/plans/swift/`, iPhone 18 Pro, iOS 27.2 simulator, Xcode 27.2). The files are `<brand>-<light|dark>-<top|end|sheet>.png` for orrery and riot, plus `contact-sheet.png` with all 12 together. What they show:
- In orrery dark, the on switch has a near-white `selected` track under the system white thumb, so the on state barely reads. This is the contrast risk listed above, now visible.
- The segmented control's selection stays system white or grey in every brand, as predicted. `.tint` reaches the menu picker's label only.
- Riot's labels draw in the system font. The gallery app registers no Space Grotesk, so `.custom` falls back silently, as the Risks section warned.
