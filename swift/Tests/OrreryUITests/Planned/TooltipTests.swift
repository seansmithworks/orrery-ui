import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TOOLTIP
/// Waits for tooltip; spec in docs/plans/swift-parts/tooltip.md. Not run until the flag is removed.
///
/// Expects:
///   struct OrreryHelp { enum Kind { case label, description }; enum Platform: CaseIterable { case mac, touch }
///       init(_ text: String, kind: Kind? = nil, isEnabled: Bool = true)
///       func label(existing: String?) -> String?      // the spoken name the control ends up with
///       func hint(existingLabel: String?) -> String?  // the spoken hint, nil when there is none
///       func visibleTag(on platform: Platform) -> String? }   // the text handed to the system help tag
///   extension View { func orreryHelp(_ text: String, kind: OrreryHelp.Kind,
///       controlName: String? = nil, isEnabled: Bool = true) -> some View }   // kind is required: a modifier cannot read the control's name
@MainActor @Suite struct TooltipTests {
    /// Tooltip.tsx:102-103: with no type set, it names a control that has no name.
    @Test func unsetNamesAControlWithNoName() {
        let help = OrreryHelp("Save chart")
        #expect(help.label(existing: nil) == "Save chart")
        #expect(help.hint(existingLabel: nil) == nil)
    }

    /// Tooltip.example.tsx:44-47: Export has its own text, so the tooltip only adds a hint.
    @Test func unsetDescribesAControlThatHasAName() {
        let help = OrreryHelp("Downloads the chart as an SVG file.")
        #expect(help.label(existing: "Export") == "Export")
        #expect(help.hint(existingLabel: "Export") == "Downloads the chart as an SVG file.")
    }

    /// tooltip.catalog.json, type: a set kind wins over the guess, in both directions.
    @Test func aSetKindOverridesTheGuess() {
        let name = OrreryHelp("Save chart", kind: .label)
        #expect(name.label(existing: "Save") == "Save chart")
        #expect(name.hint(existingLabel: "Save") == nil)
        let hint = OrreryHelp("Keeps a copy", kind: .description)
        #expect(hint.label(existing: nil) == nil)
        #expect(hint.hint(existingLabel: nil) == "Keeps a copy")
    }

    /// Proposed in the spec: the same words are never both name and hint.
    @Test func aHintThatRepeatsTheNameIsDropped() {
        #expect(OrreryHelp("Save chart").hint(existingLabel: "Save chart") == nil)
        #expect(OrreryHelp("Save chart", kind: .description).hint(existingLabel: "Save chart") == nil)
    }

    /// tooltip.catalog.json, a11y: a touch screen has no hover, so only the Mac gets a tag.
    @Test func onlyTheMacShowsATag() {
        let help = OrreryHelp("Save chart", kind: .label)
        #expect(help.visibleTag(on: .mac) == "Save chart")
        #expect(help.visibleTag(on: .touch) == nil)
        #expect(help.label(existing: nil) == "Save chart", "the name does not depend on the tag")
    }

    /// tooltip.catalog.json, disabled: the tag stops. Proposed in the spec: an icon button keeps its name.
    @Test func turningItOffHidesTheTagButKeepsTheName() {
        let help = OrreryHelp("Save chart", kind: .label, isEnabled: false)
        #expect(help.visibleTag(on: .mac) == nil)
        #expect(help.label(existing: nil) == "Save chart")
    }

    /// Blank text must not wipe out a name the control already has, or show an empty tag.
    @Test(arguments: ["", "  \n"])
    func blankTextSetsNothing(_ text: String) {
        let help = OrreryHelp(text, kind: .label)
        #expect(help.label(existing: "Save") == "Save")
        #expect(help.label(existing: nil) == nil)
        #expect(help.hint(existingLabel: "Save") == nil)
        #expect(help.visibleTag(on: .mac) == nil)
    }

    /// The modifier renders on an icon button in every brand at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func helpRendersOnAnIconButton(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = Button {} label: { Image(systemName: "square.and.arrow.down") }
            .buttonStyle(.orrery(.quiet))
            .orreryHelp("Save chart", kind: .label)
        let renderer = ImageRenderer(content: view.padding().orreryTheme(theme).dynamicTypeSize(.accessibility5))
        #expect(renderer.cgImage != nil, "\(id)")
    }
}
#endif
