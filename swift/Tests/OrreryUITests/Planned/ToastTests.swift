import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TOAST
/// Waits for toast; spec in docs/plans/swift-parts/toast.md. Not run until the flag is removed.
///
/// Expects (proposals; the queue is a plain value, so no clock and no app host):
///   enum OrreryToastTone: Sendable { case neutral, positive, caution, negative }
///   struct OrreryToastItem: Identifiable, Equatable, Sendable {
///     let id: String; var message: String; var description: String?; var tone: OrreryToastTone
///     var actionLabel: String?; var isWaiting: Bool
///     var duration: Duration?          // nil: until dismissed
///     var spokenText: String           // what is announced
///     var interrupts: Bool             // announced at once
///   }                                  // two showings under one id are never equal
///   struct OrreryToastRun: Sendable { let id: String; let number: Int }   // number tells two runs under one id apart
///   enum OrreryToastPause: Hashable, Sendable { case pointer, focus, away }
///   struct OrreryToastQueue: Sendable {
///     init()
///     var items: [OrreryToastItem] { get }     // every open toast, newest first
///     var visible: [OrreryToastItem] { get }   // the ones drawn
///     var isCounting: Bool { get }             // time runs
///     mutating func pause(_ reason: OrreryToastPause)
///     mutating func resume(_ reason: OrreryToastPause)
///     @discardableResult mutating func show(_ message: String, description: String? = nil,
///       tone: OrreryToastTone = .neutral, actionLabel: String? = nil, id: String? = nil) -> OrreryToastItem
///     mutating func begin(_ loading: String, id: String? = nil) -> OrreryToastRun
///     mutating func succeed(_ run: OrreryToastRun, _ message: String)
///     mutating func fail(_ run: OrreryToastRun, _ message: String, actionLabel: String? = nil)
///     mutating func actionSucceeded(_ item: OrreryToastItem)
///     mutating func actionFailed(_ item: OrreryToastItem, says: String)
///     mutating func dismiss(_ id: String? = nil)   // nil: every toast
///   }
///   struct OrreryToastView: View { init(_ item: OrreryToastItem) }
/// The state cases test a proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct ToastTests {
    private func messages(_ queue: OrreryToastQueue) -> [String] { queue.items.map(\.message) }

    /// Toast.tsx:94. A failure with an action still has no time limit.
    @Test func staysFiveSecondsTenWithAnActionAndForeverWhenItFailed() {
        var queue = OrreryToastQueue()
        let plain = queue.show("Saved")
        let caution = queue.show("Look at this", tone: .caution)
        let acts = queue.show("Archived", tone: .positive, actionLabel: "Undo")
        let failed = queue.show("Not saved", tone: .negative)
        let failedActs = queue.show("Not saved", tone: .negative, actionLabel: "Retry")
        #expect(plain.duration == .seconds(5))
        #expect(caution.duration == .seconds(5))
        #expect(acts.duration == .seconds(10))
        #expect(failed.duration == nil)
        #expect(failedActs.duration == nil)
    }

    /// toast.test.tsx:132. Message and line in one announcement; only a failure interrupts.
    @Test func isSpokenOnceWithItsLineAndOnlyAFailureInterrupts() {
        var queue = OrreryToastQueue()
        let plain = queue.show("Message archived", description: "From Mae")
        let short = queue.show("Saved")
        let caution = queue.show("Look at this", tone: .caution)
        let failed = queue.show("Not saved", tone: .negative)
        #expect(plain.spokenText == "Message archived. From Mae")
        #expect(short.spokenText == "Saved")
        #expect(!plain.interrupts)
        #expect(!caution.interrupts)
        #expect(failed.interrupts)
    }

    /// toast.test.tsx:326. A replaced toast keeps nothing from before.
    @Test func theSameIdReplacesEveryField() throws {
        var queue = OrreryToastQueue()
        queue.show("Archived", description: "One", tone: .negative, actionLabel: "Undo", id: "a")
        queue.show("Moved back", id: "a")
        let only = try #require(queue.items.first)
        #expect(queue.items.count == 1)
        #expect(only.message == "Moved back")
        #expect(only.description == nil)
        #expect(only.actionLabel == nil)
        #expect(only.tone == .neutral)
        #expect(only.duration == .seconds(5))
    }

    /// toast.test.tsx:338. Three are drawn, and a failure pushed out waits in line.
    @Test func showsTheNewestThreeAndAFailurePushedOutComesBack() {
        var queue = OrreryToastQueue()
        queue.show("Not saved", tone: .negative)
        let later = [1, 2, 3].map { queue.show("Saved \($0)") }
        #expect(queue.visible.map(\.message) == ["Saved 3", "Saved 2", "Saved 1"])
        for item in later { queue.dismiss(item.id) }
        #expect(queue.visible.map(\.message) == ["Not saved"])
    }

    /// toast.test.tsx:102, and the base library's rule that pause reasons hold separately.
    @Test func timeRunsOnlyWhenEveryPauseReasonIsGone() {
        var queue = OrreryToastQueue()
        queue.show("Saved")
        #expect(queue.isCounting)
        queue.pause(.away)
        queue.pause(.focus)
        queue.resume(.away)
        #expect(!queue.isCounting)
        queue.resume(.focus)
        #expect(queue.isCounting)
    }

    /// Toast.tsx:144-150 and 177-185. It waits with no time limit, then becomes a plain success.
    @Test func aRunWaitsThenSaysItWorked() throws {
        var queue = OrreryToastQueue()
        let run = queue.begin("Saving")
        let waiting = try #require(queue.items.first)
        #expect(waiting.isWaiting)
        #expect(waiting.duration == nil)
        queue.succeed(run, "Saved")
        let done = try #require(queue.items.first)
        #expect(queue.items.count == 1)
        #expect(!done.isWaiting)
        #expect(done.tone == .positive)
        #expect(done.duration == .seconds(5))
    }

    /// toast.test.tsx:301. Dismissed while it waits: a success stays closed, a failure does not.
    @Test func afterADismissOnlyAFailureComesBack() {
        var queue = OrreryToastQueue()
        let good = queue.begin("Saving")
        let bad = queue.begin("Sending")
        queue.dismiss()
        queue.succeed(good, "Saved")
        #expect(queue.items.isEmpty)
        queue.fail(bad, "Not sent")
        #expect(messages(queue) == ["Not sent"])
    }

    /// Toast.tsx:131-134, 177-213. How two runs under one id end, whichever settles first.
    @Test func twoRunsUnderOneIdBelongToTheLast() {
        var queue = OrreryToastQueue()
        var one = queue.begin("Saving one", id: "save")
        var two = queue.begin("Saving two", id: "save")
        #expect(messages(queue) == ["Saving two"])
        queue.succeed(one, "One saved")
        #expect(messages(queue) == ["Saving two"])
        queue.succeed(two, "Two saved")
        #expect(messages(queue) == ["Two saved"])

        queue = OrreryToastQueue()
        one = queue.begin("Saving one", id: "save")
        two = queue.begin("Saving two", id: "save")
        queue.fail(one, "One not saved")
        #expect(messages(queue) == ["One not saved", "Saving two"])
        queue.succeed(two, "Two saved")
        #expect(messages(queue) == ["Two saved"])

        queue = OrreryToastQueue()
        one = queue.begin("Saving one", id: "save")
        two = queue.begin("Saving two", id: "save")
        queue.succeed(two, "Two saved")
        queue.fail(one, "One not saved")
        #expect(messages(queue) == ["Two saved"])
    }

    /// Toast.tsx:117-119. Shown by hand under a run's id, it is what the toast says now, whatever the run does.
    @Test func aToastShownUnderARunsIdTakesItOver() {
        var queue = OrreryToastQueue()
        let first = queue.begin("Saving", id: "save")
        queue.show("Paused", id: "save")
        queue.succeed(first, "Saved")
        #expect(messages(queue) == ["Paused"])
        let second = queue.begin("Saving", id: "save")
        queue.show("Paused", id: "save")
        queue.fail(second, "Not saved")
        #expect(Set(messages(queue)) == ["Not saved", "Paused"])
    }

    /// toast.test.tsx:263. The person may still want that button.
    @Test func anEarlierFailureWithAnActionOutlivesALaterSuccess() {
        var queue = OrreryToastQueue()
        let one = queue.begin("Saving", id: "save")
        let two = queue.begin("Saving", id: "save")
        queue.fail(one, "Not saved", actionLabel: "Retry")
        queue.succeed(two, "Saved")
        #expect(Set(messages(queue)) == ["Not saved", "Saved"])
    }

    /// toast.test.tsx:228 and 238. Same words are one toast under one id, and two under two.
    @Test func sameFailureIsOneToastPerId() {
        var queue = OrreryToastQueue()
        let one = queue.begin("Saving", id: "save")
        let two = queue.begin("Saving", id: "save")
        queue.fail(one, "Not saved")
        queue.fail(two, "Not saved")
        #expect(messages(queue) == ["Not saved"])
        let other = queue.begin("Saving", id: "other")
        queue.fail(other, "Not saved")
        #expect(messages(queue) == ["Not saved", "Not saved"])
    }

    /// Toast.tsx:330-348. A finished action closes only the toast it was pressed in; a failed one is never lost.
    @Test func anActionClosesItsOwnToastAndAFailureIsAlwaysSaid() throws {
        var queue = OrreryToastQueue()
        let pressed = queue.show("Not saved", tone: .negative, actionLabel: "Try again", id: "save")
        _ = queue.begin("Saving", id: "save")
        queue.actionSucceeded(pressed)
        #expect(messages(queue) == ["Saving"])
        queue.dismiss()

        let undone = queue.show("Archived", actionLabel: "Undo")
        queue.dismiss(undone.id)
        queue.actionFailed(undone, says: "That did not work.")
        let failed = try #require(queue.items.first)
        #expect(failed.message == "Archived")
        #expect(failed.description == "That did not work.")
        #expect(failed.actionLabel == "Undo")
        #expect(failed.tone == .negative)
        #expect(failed.duration == nil)
    }

    /// Renders in every brand at the largest type size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTypeSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        var queue = OrreryToastQueue()
        queue.show("Message archived", description: "From Mae", actionLabel: "Undo")
        queue.show("Not saved", tone: .negative)
        _ = queue.begin("Saving")
        for item in queue.items {
            let view = OrreryToastView(item).frame(width: 320)
                .orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
            #expect(ImageRenderer(content: view).cgImage != nil, "\(id) \(item.message)")
        }
    }
}
#endif
