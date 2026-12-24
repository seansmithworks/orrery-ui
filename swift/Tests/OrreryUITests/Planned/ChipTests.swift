import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CHIP
/// Waits for chip; spec in docs/plans/swift-parts/chip.md. Not run until the flag is removed.
///
/// Expects:
/// - `struct OrreryChipItem: Equatable, Sendable`
///   - `enum Kind: Equatable, Sendable { case tag, filter, removable }`
///   - `init(_ kind: Kind, isEnabled: Bool = true)`
///   - `var isFocusStop: Bool { get }`
/// - `enum OrreryChipFocus: Equatable, Sendable { case chip(Int), beforeRow }`; the index is the place in the row
///   before the removal
/// - `enum OrreryChipRow`
///   - `static func focus(afterRemoving index: Int, from row: [OrreryChipItem]) -> OrreryChipFocus`
///   - `static func removes(_ key: KeyEquivalent, isRepeat: Bool, isEnabled: Bool) -> Bool`: the extra keys on a
///     remove button; Space is the button's own
/// - `struct OrreryChip: View`
///   - `init(_ title: String)`, `init(_ title: String, isOn: Binding<Bool>)`
///   - `init(_ title: String, removeLabel: @escaping (String) -> String = OrreryChip.defaultRemoveLabel, onRemove: @escaping () -> Void)`
///   - `nonisolated static func defaultRemoveLabel(_ title: String) -> String` (nonisolated, or it cannot be the default above)
@MainActor @Suite struct ChipTests {
    /// Chip.tsx:70: the next chip takes focus, not the previous and not the first.
    @Test func focusGoesToTheNextChip() {
        let row = [OrreryChipItem(.removable), OrreryChipItem(.removable), OrreryChipItem(.removable)]
        #expect(OrreryChipRow.focus(afterRemoving: 0, from: row) == .chip(1))
        #expect(OrreryChipRow.focus(afterRemoving: 1, from: row) == .chip(2))
    }

    /// Chip.tsx:74: with none after it, the nearest one before it takes focus.
    @Test func focusFallsBackToTheNearestPreviousChip() {
        let row = [OrreryChipItem(.removable), OrreryChipItem(.removable), OrreryChipItem(.removable)]
        #expect(OrreryChipRow.focus(afterRemoving: 2, from: row) == .chip(1))
    }

    /// Chip.tsx:48 and :52: tags and disabled chips cannot take focus, so both directions pass over them.
    @Test func focusSkipsTagsAndDisabledChips() {
        let ahead = [
            OrreryChipItem(.removable), OrreryChipItem(.tag), OrreryChipItem(.removable, isEnabled: false), OrreryChipItem(.filter),
        ]
        #expect(OrreryChipRow.focus(afterRemoving: 0, from: ahead) == .chip(3))
        let behind = [
            OrreryChipItem(.filter), OrreryChipItem(.filter, isEnabled: false), OrreryChipItem(.removable), OrreryChipItem(.tag),
        ]
        #expect(OrreryChipRow.focus(afterRemoving: 2, from: behind) == .chip(0))
    }

    /// Chip.tsx:79 and Chip.example.tsx:67: a row left with only its count tag hands focus to the control before it.
    @Test func focusLeavesARowWithNothingToFocus() {
        #expect(OrreryChipRow.focus(afterRemoving: 0, from: [OrreryChipItem(.removable)]) == .beforeRow)
        #expect(OrreryChipRow.focus(afterRemoving: 0, from: [OrreryChipItem(.removable), OrreryChipItem(.tag)]) == .beforeRow)
    }

    /// chip.kit.spec.ts:69 and :105: a tag is never a stop, and neither is a disabled chip.
    @Test func onlyEnabledControlsAreFocusStops() {
        #expect(!OrreryChipItem(.tag).isFocusStop)
        #expect(OrreryChipItem(.filter).isFocusStop)
        #expect(OrreryChipItem(.removable).isFocusStop)
        #expect(!OrreryChipItem(.filter, isEnabled: false).isFocusStop)
        #expect(!OrreryChipItem(.removable, isEnabled: false).isFocusStop)
    }

    /// Chip.tsx:207: both delete keys remove; other keys are left alone.
    @Test func bothDeleteKeysRemove() {
        #expect(OrreryChipRow.removes(.delete, isRepeat: false, isEnabled: true))
        #expect(OrreryChipRow.removes(.deleteForward, isRepeat: false, isEnabled: true))
        #expect(!OrreryChipRow.removes(.escape, isRepeat: false, isEnabled: true))
        #expect(!OrreryChipRow.removes("x", isRepeat: false, isEnabled: true))
    }

    /// Chip.tsx:210: a held key would remove every chip focus lands on in turn; a disabled chip stays.
    @Test func heldKeyAndDisabledRemoveNothing() {
        #expect(!OrreryChipRow.removes(.delete, isRepeat: true, isEnabled: true))
        #expect(!OrreryChipRow.removes(.delete, isRepeat: false, isEnabled: false))
    }

    /// Chip.tsx:198: the remove button says which chip it removes, not just "Remove".
    @Test func removeLabelNamesTheChip() {
        #expect(OrreryChip.defaultRemoveLabel("Jupiter").contains("Jupiter"))
        #expect(OrreryChip.defaultRemoveLabel("Jupiter") != "Jupiter")
    }

    /// Renders the three kinds, on, off and disabled, in every brand at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = VStack(alignment: .leading) {
            OrreryChip("3 of 6 glimmers")
            OrreryChip("Has moons", isOn: .constant(true))
            OrreryChip("Ringed", isOn: .constant(false))
            OrreryChip("Jupiter", onRemove: {})
            OrreryChip("Inner planets", isOn: .constant(true)).disabled(true)
        }
        .frame(width: 320)
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view
                .orreryTheme(theme)
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) \(scheme)")
        }
    }
}
#endif
