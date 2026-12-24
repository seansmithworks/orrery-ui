import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_HAPTICS
/// Waits for haptics; spec in docs/plans/swift-parts/haptics.md. Not run until the flag is removed.
/// The web has no haptics: every rule here is a proposal, tied to an event the web parts already have.
///
/// Expects:
///   enum OrreryHapticEvent: CaseIterable, Sendable
///       { case copied, rowPassedPlace, removalRefused, removalFailed, fieldRejected, voiceFailed }
///   struct OrreryHaptics: Sendable {
///       init(isOn: Bool)
///       func feedback(for event: OrreryHapticEvent, byPointer: Bool = true, microphoneOpen: Bool = false) -> SensoryFeedback?
///       static func fieldsRejected(before: Set<String>, after: Set<String>) -> Bool   // ids of the invalid fields
///   }
///   extension EnvironmentValues { var orreryHaptics: OrreryHaptics; var orreryMicrophoneOpen: Bool }
///   extension View {
///       func orreryHaptic<T: Equatable>(_ event: OrreryHapticEvent, trigger: T, byPointer: Bool = true) -> some View
///   }
@MainActor @Suite struct HapticsTests {
    static let on = OrreryHaptics(isOn: true)

    /// Apple's documented meaning for each event. Events: copy.tsx:94, MoveHandle.tsx:136, DragAway.tsx:184-186,
    /// Field.tsx:56, voice/session.ts:440.
    @Test func eachEventUsesThePatternApplesMeaningFits() {
        let expected: [OrreryHapticEvent: SensoryFeedback] = [
            .copied: .success, .rowPassedPlace: .alignment, .removalRefused: .warning,
            .removalFailed: .error, .fieldRejected: .error, .voiceFailed: .error,
        ]
        #expect(expected.count == OrreryHapticEvent.allCases.count)
        for (event, feedback) in expected { #expect(Self.on.feedback(for: event) == feedback, "\(event)") }
    }

    /// Always optional: off silences every event, errors too.
    @Test(arguments: OrreryHapticEvent.allCases)
    func offMeansNone(_ event: OrreryHapticEvent) {
        #expect(OrreryHaptics(isOn: false).feedback(for: event) == nil)
    }

    /// The motor must not shake a microphone that is listening.
    @Test(arguments: OrreryHapticEvent.allCases)
    func nothingPlaysWhileTheMicrophoneIsOpen(_ event: OrreryHapticEvent) {
        #expect(Self.on.feedback(for: event, microphoneOpen: true) == nil)
    }

    /// Keys and the menu move a row through the same `move` (MoveHandle.tsx:81-88), but nothing is being dragged.
    @Test func onlyADragAlignsARow() {
        #expect(Self.on.feedback(for: .rowPassedPlace, byPointer: false) == nil)
        #expect(Self.on.feedback(for: .copied, byPointer: false) == .success)
        #expect(Self.on.feedback(for: .fieldRejected, byPointer: false) == .error)
    }

    /// `invalid` is a state on the web (Field.tsx:56): it plays on the way in, once, not while it lasts or clears.
    @Test func aFieldPlaysOnlyWhenItTurnsInvalid() {
        #expect(OrreryHaptics.fieldsRejected(before: [], after: ["name", "email"]))
        #expect(OrreryHaptics.fieldsRejected(before: ["name"], after: ["name", "email"]))
        #expect(OrreryHaptics.fieldsRejected(before: ["name"], after: ["email"]))
        #expect(!OrreryHaptics.fieldsRejected(before: ["name"], after: ["name"]))
        #expect(!OrreryHaptics.fieldsRejected(before: ["name", "email"], after: ["name"]))
    }

    /// Catches crashes, not looks, and plays nothing: the trigger never changes.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func aViewWithAHapticRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = Text("Copied").orreryHaptic(.copied, trigger: 0).environment(\.orreryHaptics, Self.on)
        #expect(ImageRenderer(content: view.orreryTheme(theme)).cgImage != nil, "\(id)")
    }
}
#endif
