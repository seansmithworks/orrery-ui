import Foundation
import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_VOICE
// Expects (names are proposals; every type is a value, Sendable and Equatable, and needs no microphone):
//
// enum OrreryVoiceStatus { case idle, asking, listening, thinking, speaking, interrupted, muted, error, offline }
// enum OrreryVoiceMode: CaseIterable { case pushToTalk, handsFree }
// enum OrreryVoiceProblem: CaseIterable { case denied, noDevice, deviceBusy, engine }
// enum OrreryVoiceEvent {
//     case listening, thinking, closed
//     case heard(id: String, text: String, isFinal: Bool)
//     case reply(id: String, text: String, isFinal: Bool)
//     case speaking(id: String, heardUnits: Int? = nil)      // UTF-16 units, as the web counts them
//     case spoken(id: String)
//     case interrupted(id: String, heardUnits: Int? = nil)
//     case problem(OrreryVoiceProblem, message: String? = nil)
// }
// enum OrreryVoiceAction {
//     case start, opened, end, press, release, discard, stop
//     case mute(Bool), mode(OrreryVoiceMode), speakReplies(Bool), online(Bool)
//     case suspend, resume                                   // iPhone: a call or background began; it ended
//     case engine(OrreryVoiceEvent)
// }
// struct OrreryVoiceTurn: Identifiable {
//     enum Role { case person, assistant }
//     enum Status { case streaming, done, interrupted }
//     var id: String, role: Role, text: String, status: Status, aloud: Bool
//     var split: (heard: String, unheard: String) { get }    // unheard is empty unless the turn was cut off
// }
// enum OrreryVoiceCaption {
//     case speech(OrreryVoiceTurn.Role, String), hint(String), problem(title: String, detail: String)
// }
// struct OrreryVoiceState {
//     init(mode: OrreryVoiceMode = .pushToTalk, speakReplies: Bool = false, needsNetwork: Bool = false)
//     mutating func send(_ action: OrreryVoiceAction)
//     var status: OrreryVoiceStatus { get }, caption: OrreryVoiceCaption { get }, announcement: String { get }
//     var isActive: Bool { get }, isOpen: Bool { get }, speaksReplies: Bool { get }, turns: [OrreryVoiceTurn] { get }
//     var canPress: Bool { get }, canStop: Bool { get }
// }
// struct OrreryVoicePress {                                  // tap or hold; times in seconds
//     init()
//     mutating func down(at: TimeInterval, talking: Bool) -> OrreryVoiceAction?
//     mutating func up(at: TimeInterval) -> OrreryVoiceAction?
//     mutating func lost() -> OrreryVoiceAction?
// }
// struct OrreryVoiceBar: View { init(state: OrreryVoiceState, send: @escaping (OrreryVoiceAction) -> Void) }

/// Waits for voice; spec in docs/plans/swift-parts/voice.md. Not run until the flag is removed.
///
/// The rules of `kit/voice/session.ts`, mirrored from `session.test.ts`, `orders.test.ts` and `Voice.test.tsx`.
/// Nearly all cases test a proposed model: a bar that ignored it would still pass them.
@MainActor @Suite struct VoiceTests {
    private func run(_ from: OrreryVoiceState, _ actions: OrreryVoiceAction...) -> OrreryVoiceState {
        var state = from
        for action in actions { state.send(action) }
        return state
    }

    private func opened(_ mode: OrreryVoiceMode, speakReplies: Bool = false, needsNetwork: Bool = true) -> OrreryVoiceState {
        run(OrreryVoiceState(mode: mode, speakReplies: speakReplies, needsNetwork: needsNetwork), .start, .opened)
    }

    private func heard(_ text: String, _ isFinal: Bool = false, id: String = "1") -> OrreryVoiceAction {
        .engine(.heard(id: id, text: text, isFinal: isFinal))
    }

    private func reply(_ text: String, _ isFinal: Bool = false, id: String = "1") -> OrreryVoiceAction {
        .engine(.reply(id: id, text: text, isFinal: isFinal))
    }

    /// Hands-free, spoken replies on: a question was asked and is being thought about.
    private var asked: OrreryVoiceState {
        run(opened(.handsFree, speakReplies: true), heard("Any room?", true), .engine(.thinking))
    }

    /// The same, with the reply being spoken.
    private var speaking: OrreryVoiceState {
        run(asked, reply("Yes, six places.", true), .engine(.speaking(id: "1")))
    }

    /// session.ts:164, 226-239. Hands-free listens at once; push to talk waits for a press.
    @Test func startAsksThenRestsByMode() {
        for (mode, rest) in [(OrreryVoiceMode.handsFree, OrreryVoiceStatus.listening), (.pushToTalk, .idle)] {
            var state = OrreryVoiceState(mode: mode)
            state.send(.opened)
            #expect(!state.isOpen, "nothing opens without a start")
            state.send(.start)
            #expect(state.status == .asking)
            #expect(!state.isOpen && !state.canPress)
            state.send(.opened)
            #expect(state.status == rest)
            #expect(state.isOpen)
            #expect(state.canPress == (mode == .pushToTalk))
        }
    }

    /// session.ts:145-150 and 203; session.test.ts:132 and 200.
    @Test func theFirstStateThatAppliesIsShown() {
        var state = run(speaking, .mute(true))
        #expect(state.status == .speaking, "muting does not hide or end a reply")
        #expect(run(state, .stop).status == .muted, "no \"Go ahead\" to someone who can't be heard")
        state.send(.engine(.problem(.noDevice)))
        #expect(state.status == .error)
        state.send(.online(false))
        #expect(state.status == .offline)
        #expect(run(opened(.handsFree, needsNetwork: false), .online(false)).status == .listening, "a local engine works offline")
    }

    /// Voice.tsx:38 and 191-207; Voice.test.tsx:144 and 186.
    @Test func aHoldSendsATapStaysOpenAndALostHoldIsDropped() {
        var hold = OrreryVoicePress()
        let step1 = hold.down(at: 0, talking: false)
        #expect(step1 == .press)
        let step2 = hold.down(at: 0.1, talking: true)
        #expect(step2 == nil, "key repeat is not a second press")
        let step3 = hold.up(at: 0.25)
        #expect(step3 == .release)

        var tap = OrreryVoicePress()
        let step4 = tap.down(at: 0, talking: false)
        #expect(step4 == .press)
        let step5 = tap.up(at: 0.249)
        #expect(step5 == nil)
        let step6 = tap.down(at: 3, talking: true)
        #expect(step6 == nil)
        let step7 = tap.up(at: 3.01)
        #expect(step7 == .release, "the second press sends, however short")

        var lost = OrreryVoicePress()
        let step8 = lost.down(at: 0, talking: false)
        #expect(step8 == .press)
        let step9 = lost.lost()
        #expect(step9 == .discard)
        let step10 = lost.up(at: 5)
        #expect(step10 == nil, "letting go afterwards sends nothing")
    }

    /// session.ts:349-374 and words.ts:147; session.test.ts:141 and 151.
    @Test func partialWordsStayInTheCaptionAndAreNeverAnnounced() {
        var state = opened(.handsFree, speakReplies: true)
        var said = [state.announcement]
        func send(_ action: OrreryVoiceAction) {
            state.send(action)
            if state.announcement != said.last { said.append(state.announcement) }
        }
        send(heard("Any"))
        send(heard("Any room"))
        #expect(state.caption == .speech(.person, "Any room"))
        #expect(state.turns.isEmpty)
        send(heard("Any room?", true))
        #expect(state.turns.map(\.text) == ["Any room?"])
        send(.engine(.thinking))
        send(reply("Yes, six.", true))
        send(.engine(.speaking(id: "1")))
        send(.stop)
        send(.mute(true))
        send(.end)
        #expect(said == ["Listening.", "", "Go ahead.", "Muted.", "Voice ended."])
    }

    /// session.ts:253 and 366; session.test.ts:225.
    @Test func anEmptyOrDroppedTurnSaysSo() {
        let talking = run(opened(.pushToTalk), .press)
        let empty = run(talking, .release, heard("", true))
        #expect(empty.status == .idle)
        #expect(empty.announcement == "Nothing was heard.")
        let dropped = run(talking, heard("Any"), .discard)
        #expect(dropped.status == .idle)
        #expect(dropped.announcement == "Not sent.")
        #expect(empty.turns.isEmpty && dropped.turns.isEmpty)
    }

    /// session.ts:176-180 and 322; session.test.ts:235. Late words must not join the next question.
    @Test func aDroppedPhraseStaysDropped() {
        let again = run(opened(.pushToTalk), .press, heard("Any"), .discard, .press)
        let sent = run(again, heard("Any room?", true), .release, heard("Two bikes", true, id: "2"))
        #expect(sent.turns.map(\.text) == ["Two bikes"])
        let muted = run(opened(.handsFree), heard("Any"), .mute(true), heard("Any room?", true))
        #expect(muted.turns.isEmpty)
        #expect(muted.status == .muted)
    }

    /// session.ts:190-204 and 394-398, words.ts:76 and 182; session.test.ts:182 and 293.
    @Test func aCutReplyKeepsItsTextAndMarksTheUnheardPart() {
        let family = "\u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}"
        var state = run(asked, reply("Hi \(family) there"), .engine(.speaking(id: "1")), .stop)
        #expect(state.status == .interrupted, "Stop does not wait for the engine")
        // Five UTF-16 units end inside the emoji, which is then unheard as a whole.
        state.send(.engine(.interrupted(id: "1", heardUnits: 5)))
        state.send(reply("Hi \(family) there, all", true))
        #expect(state.status == .interrupted, "text still on its way does not bring the reply back")
        #expect(state.turns.last?.status == .interrupted)
        #expect(state.turns.last?.split.heard == "Hi ")
        #expect(state.turns.last?.split.unheard == "\(family) there, all")
        #expect(run(state, heard("No", id: "2")).status == .listening)
    }

    /// session.ts:257-262 and 328; session.test.ts:252.
    @Test func anAnswerStoppedBeforeItBeganNeverBegins() {
        let next = run(
            asked, .stop, .engine(.speaking(id: "1")), reply("Yes, six"),
            heard("No, two", true, id: "2"), .engine(.thinking), reply("Yes, six places.", true)
        )
        #expect(next.status == .thinking)
        #expect(next.turns.map(\.text) == ["Any room?", "No, two"])
        #expect(run(next, reply("Two left.", id: "2")).turns.last?.text == "Two left.", "the new answer still shows")
    }

    /// useVoice.ts:88, session.ts:282-296, 399 and 422; session.test.ts:204.
    @Test func repliesAreSilentUntilSwitchedOnAndSwitchingOffIsNotACut() {
        #expect(!OrreryVoiceState().speaksReplies)
        let silent = run(opened(.pushToTalk), .press, heard("Any room?", true), .release, .engine(.speaking(id: "1")))
        #expect(silent.status == .thinking, "a voice nobody switched on is not shown as speaking")
        let done = run(silent, reply("Yes.", true))
        #expect(done.status == .idle, "a silent reply does not wait for playback to end")
        #expect(done.turns.last?.aloud == false)

        let off = run(speaking, .speakReplies(false))
        #expect(off.status == .listening)
        #expect(off.turns.last?.status == .done)
        #expect(off.turns.last?.aloud == false)
    }

    /// session.ts:153 and 242-249; session.test.ts:594.
    @Test func aPressDuringAReplyCutsItAndListens() {
        let replying = run(
            opened(.pushToTalk, speakReplies: true), .press, heard("Any room?", true), .release,
            reply("Yes, six"), .engine(.speaking(id: "1"))
        )
        #expect(replying.canPress && replying.canStop)
        let pressed = run(replying, .press)
        #expect(pressed.status == .listening)
        #expect(pressed.turns.last?.status == .interrupted)
        #expect(!pressed.canPress, "already talking")
    }

    /// session.ts:328 and 346, engine.ts rule 7; session.test.ts:606.
    @Test func pushToTalkIgnoresWordsAndRepliesNobodyAskedFor() {
        let state = run(
            opened(.pushToTalk, speakReplies: true),
            heard("Background talk", true, id: "8"), reply("By the way", true, id: "9"), .engine(.speaking(id: "9"))
        )
        #expect(state.turns.isEmpty)
        #expect(state.status == .idle)
    }

    /// session.ts:297-301; session.test.ts:210 and 309.
    @Test func aLostConnectionClosesTheMicrophoneAndItsReturnWaitsForAPress() {
        let lost = run(speaking, .online(false))
        #expect(lost.status == .offline)
        #expect(lost.isActive && !lost.isOpen)
        #expect(lost.turns.last?.status == .interrupted)
        let back = run(lost, .online(true))
        #expect(back.status == .idle)
        #expect(!back.isOpen)
        #expect(run(back, .start).status == .asking)
    }

    /// session.ts:304 and 440, words.ts:10-32; session.test.ts:320. Blocked and missing microphones among them.
    @Test func everyProblemHasItsOwnWordsAndCanBeTriedAgain() {
        var titles: Set<String> = []
        for problem in OrreryVoiceProblem.allCases {
            let state = run(OrreryVoiceState(), .start, .engine(.problem(problem)))
            #expect(state.status == .error)
            #expect(state.isActive && !state.isOpen)
            guard case .problem(let title, let detail) = state.caption else {
                Issue.record("\(problem) shows no problem")
                continue
            }
            titles.insert(title)
            #expect(!detail.isEmpty, "\(problem) needs a way forward")
            #expect(state.announcement.contains(title))
            #expect(run(state, .opened, .engine(.listening)).status == .error, "a late open does not hide it")
            #expect(run(state, .start).status == .asking)
        }
        #expect(titles.count == OrreryVoiceProblem.allCases.count)
    }

    /// session.ts:274-281 and 264-272; session.test.ts:638 and orders.test.ts "a change of mode".
    @Test func aChangeOfModeDropsTheHeldTurnButKeepsAnAskedQuestion() {
        let held = run(opened(.pushToTalk), .press, heard("Any"), .mode(.handsFree), heard("Any room?", true))
        #expect(held.status == .listening)
        #expect(held.turns.isEmpty)
        let answered = run(asked, .mode(.pushToTalk), reply("Yes, six.", true), .engine(.speaking(id: "1")), .engine(.spoken(id: "1")))
        #expect(answered.turns.map(\.text) == ["Any room?", "Yes, six."])
        #expect(answered.status == .idle, "it then rests in the new mode")
        #expect(run(opened(.handsFree), .mute(true), .mode(.pushToTalk), .mode(.handsFree)).status == .listening, "mute does not outlive a change")
    }

    /// orders.test.ts:27-35 and 89-117. t text, T final text, s playback began, S playback ended, in every order
    /// engine.ts rule 1 allows, with and without `thinking`.
    @Test func noOrderOfEventsLosesAnAnswer() {
        for mode in OrreryVoiceMode.allCases {
            for thinks in [true, false] {
                for order in ["tT", "stTS", "tsTS", "tTsS", "stST", "sStT"] {
                    let name: Comment = "\(mode) thinking \(thinks) \(order)"
                    var state = opened(mode, speakReplies: order != "tT")
                    if mode == .pushToTalk { state = run(state, .press, .release) }
                    state.send(heard("Any room?", true))
                    if thinks { state.send(.engine(.thinking)) }
                    for (index, step) in order.enumerated() {
                        #expect(index == 0 || state.canStop, name)
                        switch step {
                        case "t": state.send(reply("Yes"))
                        case "T": state.send(reply("Yes, six.", true))
                        case "s": state.send(.engine(.speaking(id: "1")))
                        default: state.send(.engine(.spoken(id: "1")))
                        }
                    }
                    #expect(state.turns.map(\.text) == ["Any room?", "Yes, six."], name)
                    #expect(state.turns.last?.status == .done, name)
                    #expect(state.status == (mode == .handsFree ? .listening : .idle), name)
                }
            }
        }
    }

    /// Proposed for iPhone; modeled on session.ts:297-301. A phone call, or the app going to the background.
    @Test func aCallDropsTheHeldTurnAndItsEndNeverReopensTheMicrophone() {
        var state = run(opened(.pushToTalk), .press, heard("Any"), .suspend)
        #expect(state.status == .idle)
        #expect(state.isActive && !state.isOpen)
        #expect(state.announcement != "Listening.", "the person is told that listening stopped")
        state = run(state, heard("Any room?", true), .resume)
        #expect(state.turns.isEmpty, "half a sentence is never sent")
        #expect(!state.isOpen && !state.canPress)
        #expect(run(state, .start).status == .asking)
        #expect(run(speaking, .suspend).turns.last?.status == .interrupted)
    }

    /// voice.catalog.json:131. Words are never commands: "yes" does exactly what any other words do, in every state.
    /// An app that reads a turn's text as approval is outside what this can catch; the spec forbids it.
    @Test func aSpokenYesNeverApprovesARiskyAction() {
        let talking = run(opened(.pushToTalk), .press)
        let starts = [
            opened(.handsFree), asked, speaking, run(speaking, .stop), run(asked, .mute(true)),
            opened(.pushToTalk), talking, run(talking, .release),
        ]
        for start in starts {
            for isFinal in [false, true] {
                let yes = run(start, heard("Yes, delete it", isFinal, id: "2"))
                let other = run(start, heard("Two blue bikes", isFinal, id: "2"))
                #expect(yes.status == other.status)
                #expect(yes.announcement == other.announcement)
                #expect(yes.turns.map(\.id) == other.turns.map(\.id))
                #expect(yes.canStop == other.canStop && yes.canPress == other.canPress)
            }
        }
        let said = run(opened(.handsFree), heard("Yes, delete it", true))
        #expect(said.turns.map(\.role) == [.person], "it is a turn like any other")
        #expect(said.status == .listening)
    }

    /// session.ts:342. Hands-free, an engine that listens again has no answer to give.
    @Test func listeningAgainEndsTheWaitOnlyInHandsFree() {
        #expect(run(asked, .engine(.listening)).status == .listening)
        let sent = run(opened(.pushToTalk), .press, heard("Any room?", true), .release)
        #expect(run(sent, .engine(.listening)).status == .thinking)
        #expect(run(speaking, .stop, .engine(.listening)).status == .interrupted)
    }

    /// The bar renders in each kind of state, every brand, at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func theBarRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let blocked = run(OrreryVoiceState(), .start, .engine(.problem(.denied)))
        for state in [OrreryVoiceState(), opened(.pushToTalk), speaking, blocked, run(speaking, .online(false))] {
            let bar = OrreryVoiceBar(state: state, send: { _ in }).padding().orreryTheme(theme)
            let renderer = ImageRenderer(content: bar.environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) \(state.status)")
        }
    }
}
#endif
