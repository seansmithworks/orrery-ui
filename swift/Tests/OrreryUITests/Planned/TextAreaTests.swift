import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TEXT_AREA
/// Waits for text-area; spec in docs/plans/swift-parts/text-area.md. Not run until the flag is removed.
///
/// Expects:
///
///     struct OrreryTextAreaState: Equatable {
///         init(description: String? = nil, error: String? = nil, isReadOnly: Bool = false, isDisabled: Bool = false)
///         enum Message: Equatable { case description(String), error(String) }
///         var isInvalid: Bool { get }          // error is not nil, with or without words
///         var canEdit: Bool { get }
///         var canFocus: Bool { get }
///         var showsHoverEdge: Bool { get }     // may the edge answer a pointer
///         var visibleMessage: Message? { get } // the one line under the box
///         var spokenHint: String? { get }      // for VoiceOver
///         func announcement(after old: OrreryTextAreaState) -> String?
///         static func lines(rows: Int, grows: Bool, maxLines: Int?) -> ClosedRange<Int>  // no cap: Int.max
///     }
///
///     // Shared with the composer: define these three once. ComposerTests.swift lists the same lines.
///     enum OrrerySubmitShortcut: Sendable { case returnKey, commandReturn }
///     enum OrreryReturnAction: Equatable { case submit, system }  // system: do not submit; leave the key to the text or its input method
///     func orreryReturnAction(_ shortcut: OrrerySubmitShortcut?, modifiers: EventModifiers, isComposing: Bool) -> OrreryReturnAction
///
///     struct OrreryTextArea: View {
///         init(_ label: String, text: Binding<String>, placeholder: String? = nil, description: String? = nil,
///              error: String? = nil, rows: Int = 3, grows: Bool = false, maxLines: Int? = nil,
///              isReadOnly: Bool = false, submitShortcut: OrrerySubmitShortcut? = nil, onSubmit: (() -> Void)? = nil)
///     }
@MainActor @Suite struct TextAreaTests {
    /// textarea.catalog.json, readOnly: "it stays focusable". textarea.css:44 rings everything but disabled.
    @Test func readOnlyTakesFocusButNotEdits() {
        let readOnly = OrreryTextAreaState(isReadOnly: true)
        #expect(readOnly.canFocus)
        #expect(!readOnly.canEdit)
        let disabled = OrreryTextAreaState(isDisabled: true)
        #expect(!disabled.canFocus)
        #expect(!disabled.canEdit)
    }

    /// textarea.css:49: an invalid box is still editable, or the person could not fix it.
    @Test func invalidCanStillBeEdited() {
        let state = OrreryTextAreaState(error: "Write a few words.")
        #expect(state.isInvalid)
        #expect(state.canEdit)
        #expect(!OrreryTextAreaState(description: "We read every note.").isInvalid)
    }

    /// textarea.css:38, with the invalid case from draft 128.
    @Test func onlyAnEditableValidBoxAnswersThePointer() {
        #expect(OrreryTextAreaState().showsHoverEdge)
        #expect(!OrreryTextAreaState(isReadOnly: true).showsHoverEdge)
        #expect(!OrreryTextAreaState(isDisabled: true).showsHoverEdge)
        #expect(!OrreryTextAreaState(error: "Too short.").showsHoverEdge)
    }

    /// Draft 128, field.css:46: the error takes the description's place on screen.
    @Test func errorTakesTheDescriptionsPlace() {
        #expect(OrreryTextAreaState(description: "Hint").visibleMessage == .description("Hint"))
        #expect(OrreryTextAreaState(description: "Hint", error: "Fix it").visibleMessage == .error("Fix it"))
        #expect(OrreryTextAreaState().visibleMessage == nil)
    }

    /// Draft 128, Field.tsx:55: an error with no words marks the box and leaves the description showing.
    @Test func errorWithoutWordsKeepsTheDescription() {
        let state = OrreryTextAreaState(description: "Hint", error: "")
        #expect(state.isInvalid)
        #expect(state.visibleMessage == .description("Hint"))
        #expect(state.spokenHint == "Hint")
    }

    /// Field.tsx:52 (`aria-describedby`): VoiceOver gets the description and the error, in that order.
    @Test func spokenHintHoldsBothInOrder() throws {
        let hint = try #require(OrreryTextAreaState(description: "First part", error: "Second part").spokenHint)
        let description = try #require(hint.range(of: "First part"))
        let error = try #require(hint.range(of: "Second part"))
        #expect(description.upperBound <= error.lowerBound)
        #expect(OrreryTextAreaState().spokenHint == nil)
    }

    /// Base field.js:155: new error words are announced once; the same words, or none, say nothing.
    @Test func onlyNewErrorWordsAreAnnounced() {
        let valid = OrreryTextAreaState(description: "Hint")
        let short = OrreryTextAreaState(description: "Hint", error: "Too short.")
        let long = OrreryTextAreaState(description: "Hint", error: "Too long.")
        #expect(short.announcement(after: valid) == "Too short.")
        #expect(short.announcement(after: short) == nil)
        #expect(long.announcement(after: short) == "Too long.")
        #expect(valid.announcement(after: long) == nil)
        #expect(OrreryTextAreaState(error: "").announcement(after: valid) == nil)
    }

    /// Textarea.tsx:12 (`rows`) and the base's `autoResize`: fixed unless it grows.
    @Test func linesFollowRowsAndGrowth() {
        #expect(OrreryTextAreaState.lines(rows: 3, grows: false, maxLines: nil) == 3...3)
        #expect(OrreryTextAreaState.lines(rows: 3, grows: false, maxLines: 8) == 3...3)
        #expect(OrreryTextAreaState.lines(rows: 1, grows: true, maxLines: 8) == 1...8)
        #expect(OrreryTextAreaState.lines(rows: 2, grows: true, maxLines: nil) == 2...Int.max)
    }

    /// Proposed for Swift: a range whose end is below its start stops the app, so odd input is brought into order.
    @Test func oddLineCountsDoNotCrash() {
        #expect(OrreryTextAreaState.lines(rows: 5, grows: true, maxLines: 2) == 5...5)
        #expect(OrreryTextAreaState.lines(rows: 0, grows: false, maxLines: nil) == 1...1)
    }

    /// Base input.js, submitKey: with no shortcut every Return is the text's own.
    @Test(arguments: [EventModifiers(), .shift, .command, .option])
    func returnNeverSubmitsWithoutAShortcut(_ modifiers: EventModifiers) {
        #expect(orreryReturnAction(nil, modifiers: modifiers, isComposing: false) == .system)
    }

    /// Base input.js, submitKey, "mod+enter": Command-Return submits; plain, Shift and a composing Return do not.
    @Test func commandReturnSubmitsOnlyWithCommandAlone() {
        #expect(orreryReturnAction(.commandReturn, modifiers: .command, isComposing: false) == .submit)
        #expect(orreryReturnAction(.commandReturn, modifiers: [], isComposing: false) == .system)
        #expect(orreryReturnAction(.commandReturn, modifiers: [.command, .shift], isComposing: false) == .system)
        #expect(orreryReturnAction(.commandReturn, modifiers: .command, isComposing: true) == .system)
    }

    /// Catches crashes in every brand at the largest text size, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func textAreaRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for error in [nil, "Write a few words about what went wrong."] as [String?] {
            let view = OrreryTextArea(
                "What happened",
                text: .constant("One line\nand another"),
                description: "Say what you pressed and what you expected.",
                error: error
            )
            let renderer = ImageRenderer(content: view.frame(width: 320).orreryTheme(theme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) error \(error ?? "none")")
        }
    }
}
#endif
