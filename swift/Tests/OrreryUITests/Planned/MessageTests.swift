import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_MESSAGE
/// Waits for message; spec in docs/plans/swift-parts/message.md. Not run until the flag is removed.
///
/// The copied state itself is OrreryCopyState, shared with the code block and tested in CodeBlockTests.swift.
/// The state cases test a proposed model: a view that ignored it would still pass them.
///
/// Expects:
///   (enums are Sendable and Equatable)
///   enum OrreryMessageRole { case user, assistant }
///   enum OrreryMessageStatus { case done, streaming, error }
///   enum OrreryMessageFeedback { case good, bad }
///   enum OrreryMessageAction { case copy, retry, good, bad, custom }   // Equatable, in drawing order
///   struct OrreryMessageState {
///       init(role: OrreryMessageRole = .assistant, status: OrreryMessageStatus = .done)
///       var status: OrreryMessageStatus
///       private(set) var feedback: OrreryMessageFeedback?
///       mutating func pick(_ value: OrreryMessageFeedback) -> OrreryMessageFeedback?   // what onFeedback receives
///       func actions(copy: Bool, retry: Bool, feedback: Bool, custom: Bool) -> [OrreryMessageAction]
///       func showsTryAgain(retry: Bool) -> Bool
///       func caretBlinks(reduceMotion: Bool) -> Bool
///       var showsCaret: Bool { get }
///       static func authorLabel(_ role: OrreryMessageRole, author: String?) -> String
///       static func copySource(text: String?, copyText: String?) -> String?   // nil: leave Copy out
///       static func timeText(_ time: Date?, locale: Locale, timeZone: TimeZone) -> String?
///   }
///   struct OrreryMessage: View {
///       init(_ text: String, role: OrreryMessageRole = .assistant, author: String? = nil, time: Date? = nil,
///            status: OrreryMessageStatus = .done, error: String = "This reply stopped before it finished.",
///            onRetry: (() -> Void)? = nil, onFeedback: ((OrreryMessageFeedback?) -> Void)? = nil, copyText: String? = nil, showsCopy: Bool = true)
///   }
@MainActor @Suite struct MessageTests {
    /// Message.tsx:94-133 and :191: the kit's own actions in order, then the caller's.
    @Test func doneAssistantOrdersItsActions() {
        let state = OrreryMessageState(role: .assistant, status: .done)
        #expect(state.actions(copy: true, retry: true, feedback: true, custom: true) == [.copy, .retry, .good, .bad, .custom])
        #expect(state.actions(copy: true, retry: false, feedback: false, custom: false) == [.copy])
    }

    /// Message.tsx:94: the kit's actions are the assistant's only; :191 the caller's show for either role.
    @Test func userMessageShowsOnlyTheCallersActions() {
        let state = OrreryMessageState(role: .user, status: .done)
        #expect(state.actions(copy: true, retry: true, feedback: true, custom: true) == [.custom])
        #expect(state.actions(copy: true, retry: true, feedback: true, custom: false).isEmpty)
    }

    /// Message.tsx:94, :134: no action, the caller's included, until the reply is done.
    @Test(arguments: [OrreryMessageStatus.streaming, .error])
    func unfinishedReplyHidesEveryAction(_ status: OrreryMessageStatus) {
        let state = OrreryMessageState(role: .assistant, status: status)
        #expect(state.actions(copy: true, retry: true, feedback: true, custom: true).isEmpty)
    }

    /// Message.tsx:162-171: Try again belongs to the error line, needs a retry, and is not tied to the role.
    @Test func tryAgainNeedsAnErrorAndARetry() {
        #expect(OrreryMessageState(role: .assistant, status: .error).showsTryAgain(retry: true))
        #expect(OrreryMessageState(role: .user, status: .error).showsTryAgain(retry: true))
        #expect(!OrreryMessageState(role: .assistant, status: .error).showsTryAgain(retry: false))
        #expect(!OrreryMessageState(role: .assistant, status: .done).showsTryAgain(retry: true))
        #expect(!OrreryMessageState(role: .assistant, status: .streaming).showsTryAgain(retry: true))
    }

    /// Message.tsx:88-92: one pick at a time; the same press again takes it back and reports nil.
    @Test func feedbackIsOneAtATimeAndCanBeTakenBack() {
        var state = OrreryMessageState()
        let first = state.pick(.good)
        #expect(first == .good)
        let switched = state.pick(.bad)
        #expect(switched == .bad)
        #expect(state.feedback == .bad)
        let takenBack = state.pick(.bad)
        #expect(takenBack == nil)
        #expect(state.feedback == nil)
    }

    /// Message.tsx:83: only a press changes the pick. Change this case if the design owner chooses to clear it on retry.
    @Test func feedbackSurvivesARetry() {
        var state = OrreryMessageState()
        _ = state.pick(.good)
        state.status = .streaming
        state.status = .done
        #expect(state.feedback == .good)
    }

    /// message.css:162 and :174: the caret shows only while streaming, and reduced motion stops the blink, not the caret.
    @Test func caretHoldsStillUnderReducedMotion() {
        let streaming = OrreryMessageState(status: .streaming)
        #expect(streaming.showsCaret)
        #expect(streaming.caretBlinks(reduceMotion: false))
        #expect(!streaming.caretBlinks(reduceMotion: true))
        for status in [OrreryMessageStatus.done, .error] {
            let state = OrreryMessageState(status: status)
            #expect(!state.showsCaret)
            #expect(!state.caretBlinks(reduceMotion: false))
        }
    }

    /// Message.tsx:44, :154: a name always exists, so a brand that hides it can still speak it.
    @Test func authorFallsBackToTheRole() {
        #expect(OrreryMessageState.authorLabel(.user, author: nil) == "You")
        #expect(OrreryMessageState.authorLabel(.assistant, author: nil) == "Assistant")
        #expect(OrreryMessageState.authorLabel(.assistant, author: "Orbit") == "Orbit")
    }

    /// Message.tsx:182-185: hour and minute, no seconds, in the reader's locale; no time draws nothing.
    @Test func timeIsHourAndMinuteInTheReadersLocale() throws {
        let utc = try #require(TimeZone(secondsFromGMT: 0))
        let time = Date(timeIntervalSince1970: 14 * 3600 + 2 * 60 + 20)
        #expect(OrreryMessageState.timeText(time, locale: Locale(identifier: "en_GB"), timeZone: utc) == "14:02")
        let us = try #require(OrreryMessageState.timeText(time, locale: Locale(identifier: "en_US"), timeZone: utc))
        #expect(us.hasPrefix("2:02"))
        #expect(!us.contains(":20"))
        #expect(OrreryMessageState.timeText(nil, locale: Locale(identifier: "en_GB"), timeZone: utc) == nil)
    }

    /// Message.tsx:98: `copyText` wins over the drawn text, an empty one too. Proposed: with neither, Copy is left out.
    @Test func copyTextWinsOverTheBody() {
        #expect(OrreryMessageState.copySource(text: "Create it", copyText: "**Create** it") == "**Create** it")
        #expect(OrreryMessageState.copySource(text: "Create it", copyText: "") == "")
        #expect(OrreryMessageState.copySource(text: "Create it", copyText: nil) == "Create it")
        #expect(OrreryMessageState.copySource(text: nil, copyText: nil) == nil)
    }

    /// Every status and role in every brand renders at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func everyStatusRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for role in [OrreryMessageRole.user, .assistant] {
            for status in [OrreryMessageStatus.done, .streaming, .error] {
                let view = OrreryMessage("Create the new key first.", role: role, time: Date(timeIntervalSince1970: 0),
                                         status: status, onRetry: {}, onFeedback: { _ in })
                    .frame(width: 320)
                    .dynamicTypeSize(.accessibility5)
                    .orreryTheme(theme)
                #expect(ImageRenderer(content: view).cgImage != nil, "\(id) \(role) \(status)")
            }
        }
    }
}
#endif
