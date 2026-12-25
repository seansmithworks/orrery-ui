import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_COMPOSER
/// Waits for composer; spec in docs/plans/swift-parts/composer.md. Not run until the flag is removed.
///
/// Expects:
///
///     struct OrreryComposerState: Equatable {
///         var draft: String
///         var isStreaming: Bool
///         var canStop: Bool        // the caller gave an onStop
///         var isDisabled: Bool
///         init(draft: String = "", isStreaming: Bool = false, canStop: Bool = false, isDisabled: Bool = false)
///         enum Trailing: Equatable { case send, stop }
///         enum Press: Equatable { case send(String), stop, nothing }
///         var canEdit: Bool { get }
///         var canSend: Bool { get }
///         var trailing: Trailing { get }          // which button the bar's end shows
///         mutating func submit() -> String?       // Return, or Send: the text to send, and clears the draft
///         mutating func pressTrailing() -> Press  // a press on the button shown
///     }
///
///     // Shared with the text area: define these three once. TextAreaTests.swift lists the same lines.
///     enum OrrerySubmitShortcut: Sendable { case returnKey, commandReturn }
///     enum OrreryReturnAction: Equatable { case submit, system }  // system: do not submit; leave the key to the text or its input method
///     func orreryReturnAction(_ shortcut: OrrerySubmitShortcut?, modifiers: EventModifiers, isComposing: Bool) -> OrreryReturnAction
///
///     struct OrreryComposer<Tools: View>: View {
///         init(_ label: String = "Message", text: Binding<String>, placeholder: String = "Write a message",
///              hint: String? = nil, isStreaming: Bool = false, isDisabled: Bool = false,
///              onSend: @escaping (String) -> Void,
///              onStop: (() -> Void)? = nil, @ViewBuilder tools: () -> Tools)
///     }
@MainActor @Suite struct ComposerTests {
    /// Composer.tsx:77, `draft.trim() === ""`.
    @Test(arguments: ["", "   ", "\n", " \n\t "])
    func blankDraftCannotSend(_ draft: String) {
        var state = OrreryComposerState(draft: draft)
        #expect(!state.canSend)
        #expect(state.submit() == nil)
        #expect(state.draft == draft)
    }

    /// Composer.tsx:85: the check trims, the text sent does not.
    @Test func sendKeepsTheTextAsTyped() {
        var state = OrreryComposerState(draft: "  let x = 1\n")
        #expect(state.canSend)
        #expect(state.submit() == "  let x = 1\n")
    }

    /// Composer.tsx:86: the draft is empty after a send, so a second Return sends nothing.
    @Test func sendClearsTheDraftAndSendsOnce() {
        var state = OrreryComposerState(draft: "Rotate it now")
        #expect(state.submit() == "Rotate it now")
        #expect(state.draft.isEmpty)
        #expect(state.submit() == nil)
    }

    /// Composer.tsx:84 and chat.kit.spec.ts:129: Return while a reply is written sends nothing and loses nothing.
    @Test(arguments: [true, false])
    func streamingBlocksSendAndKeepsTheDraft(_ canStop: Bool) {
        var state = OrreryComposerState(draft: "Another", isStreaming: true, canStop: canStop)
        #expect(!state.canSend)
        #expect(state.submit() == nil)
        #expect(state.draft == "Another")
    }

    /// Composer.tsx:120: only `disabled` blocks typing; streaming does not.
    @Test func typingWorksWhileStreamingButNotWhileDisabled() {
        #expect(OrreryComposerState(isStreaming: true, canStop: true).canEdit)
        #expect(!OrreryComposerState(isDisabled: true).canEdit)
    }

    /// Composer.tsx:84.
    @Test func disabledBlocksSend() {
        var state = OrreryComposerState(draft: "Hello", isDisabled: true)
        #expect(!state.canSend)
        #expect(state.submit() == nil)
        #expect(state.draft == "Hello")
    }

    /// Composer.tsx:124: Stop needs both a running reply and a way to stop it.
    @Test func stopShowsOnlyWhileStreamingWithAHandler() {
        #expect(OrreryComposerState(isStreaming: true, canStop: true).trailing == .stop)
        #expect(OrreryComposerState(isStreaming: true, canStop: false).trailing == .send)
        #expect(OrreryComposerState(isStreaming: false, canStop: true).trailing == .send)
    }

    /// Composer.tsx:125 and chat.kit.spec.ts:134: a press on Stop must not also send the draft.
    @Test func stopNeverSendsTheDraft() {
        var state = OrreryComposerState(draft: "Another", isStreaming: true, canStop: true)
        #expect(state.pressTrailing() == .stop)
        #expect(state.draft == "Another")
    }

    /// Composer.tsx:124 to 115: `disabled` does not reach Stop, so a running reply can still be stopped.
    @Test func stopStillWorksWhileDisabled() {
        var state = OrreryComposerState(draft: "Another", isStreaming: true, canStop: true, isDisabled: true)
        #expect(state.trailing == .stop)
        #expect(state.pressTrailing() == .stop)
        #expect(state.draft == "Another")
    }

    /// Composer.tsx:139 to 123: the Send button follows the same rules as Return.
    @Test func pressingSendSendsOrDoesNothing() {
        var filled = OrreryComposerState(draft: "Hello")
        #expect(filled.pressTrailing() == .send("Hello"))
        #expect(filled.draft.isEmpty)
        var noStop = OrreryComposerState(draft: "Hello", isStreaming: true, canStop: false)
        #expect(noStop.pressTrailing() == .nothing)
        #expect(noStop.draft == "Hello")
    }

    /// Composer.tsx:113 (`submitShortcut="enter"`): plain Return sends; Shift, Option and Command do not.
    @Test func onlyPlainReturnSends() {
        #expect(orreryReturnAction(.returnKey, modifiers: [], isComposing: false) == .submit)
        for modifiers in [EventModifiers.shift, .option, .command] {
            #expect(orreryReturnAction(.returnKey, modifiers: modifiers, isComposing: false) == .system)
        }
    }

    /// Composer.tsx:49: Return that confirms an input method's word is left alone.
    @Test func returnWhileComposingDoesNotSend() {
        #expect(orreryReturnAction(.returnKey, modifiers: [], isComposing: true) == .system)
    }

    /// Catches crashes in every brand at the largest text size, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func composerRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for streaming in [false, true] {
            let view = OrreryComposer(
                text: .constant("A draft that is long enough to wrap"),
                hint: "Return sends.",
                isStreaming: streaming,
                onSend: { _ in },
                onStop: {},
                tools: { Button("Attach") {} }
            )
            let renderer = ImageRenderer(content: view.frame(width: 320).orreryTheme(theme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) streaming \(streaming)")
        }
    }
}
#endif
