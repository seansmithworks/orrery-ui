import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_THREAD
/// Waits for thread; spec in docs/plans/swift-parts/thread.md. Not run until the flag is removed.
/// Needs message first: it uses OrreryMessageRole, OrreryMessageStatus and OrreryMessage from MessageTests.swift.
///
/// Expects (OrreryThreadTurn is Sendable):
///   struct OrreryThreadTurn { init(id: Int, role: OrreryMessageRole, status: OrreryMessageStatus = .done, spoken: String) }
///       // `id` may be any Hashable in the real type; `spoken` is what VoiceOver reads for the finished turn
///   struct OrreryThreadGeometry { init(content: CGFloat, viewport: CGFloat, offset: CGFloat) }
///   struct OrreryThreadFollow {
///       init()
///       private(set) var isFollowing: Bool
///       mutating func changed(from old: OrreryThreadGeometry, to new: OrreryThreadGeometry) -> Bool   // true: go to the end
///       mutating func turnsChanged(from old: [OrreryThreadTurn], to new: [OrreryThreadTurn]) -> Bool  // true: go to the end
///   }
///   struct OrreryThreadLog {
///       init(_ turns: [OrreryThreadTurn])                              // what is there on opening
///       mutating func update(_ turns: [OrreryThreadTurn]) -> [String]  // what to announce now, in order
///   }
///   struct OrreryThread<Content: View>: View { init(turns: [OrreryThreadTurn], label: String = "Conversation", @ViewBuilder content: () -> Content) }
///   struct OrreryThreadDay: View { init(_ title: String) }
@MainActor @Suite struct ThreadTests {
    /// A 400-high window on 1000 of content, `gap` short of the end.
    static func geometry(content: CGFloat = 1000, viewport: CGFloat = 400, gap: CGFloat) -> OrreryThreadGeometry {
        OrreryThreadGeometry(content: content, viewport: viewport, offset: content - viewport - gap)
    }

    /// A follow state whose reader has scrolled well up.
    static func readingBack() -> OrreryThreadFollow {
        var follow = OrreryThreadFollow()
        _ = follow.changed(from: geometry(gap: 0), to: geometry(gap: 300))
        return follow
    }

    static let question = OrreryThreadTurn(id: 1, role: .user, spoken: "You, How do I rotate it?")
    static let answer = OrreryThreadTurn(id: 2, role: .assistant, spoken: "Assistant, Create the new key first.")

    /// Thread.tsx:21, :114: exactly 32 from the end still follows; one more does not; scrolling back resumes.
    @Test func followingEndsPast32AndResumesNearTheEnd() {
        var follow = OrreryThreadFollow()
        #expect(follow.isFollowing)
        let pulled = follow.changed(from: Self.geometry(gap: 0), to: Self.geometry(gap: 32))
        #expect(!pulled, "a small scroll must not snap back to the end")
        #expect(follow.isFollowing)
        _ = follow.changed(from: Self.geometry(gap: 32), to: Self.geometry(gap: 33))
        #expect(!follow.isFollowing)
        _ = follow.changed(from: Self.geometry(gap: 33), to: Self.geometry(gap: 10))
        #expect(follow.isFollowing)
    }

    /// Thread.tsx:58-60 and :112: growth with a still offset puts the end far away, yet the thread keeps following it.
    @Test func growthDoesNotCountAsScrollingUp() {
        var follow = OrreryThreadFollow()
        let before = OrreryThreadGeometry(content: 1000, viewport: 400, offset: 600)
        let after = OrreryThreadGeometry(content: 1500, viewport: 400, offset: 600)
        let goes = follow.changed(from: before, to: after)
        #expect(goes)
        #expect(follow.isFollowing)
    }

    /// Thread.tsx:59: a reply that grows never moves someone who is reading back.
    @Test func growthLeavesAReaderAlone() {
        var follow = Self.readingBack()
        let before = OrreryThreadGeometry(content: 1000, viewport: 400, offset: 300)
        let after = OrreryThreadGeometry(content: 1500, viewport: 400, offset: 300)
        let goes = follow.changed(from: before, to: after)
        #expect(!goes)
        #expect(!follow.isFollowing)
    }

    /// Proposed for iPhone (the web does not watch the log's own size, Thread.tsx:61): the keyboard opening keeps the end in view.
    @Test func aShorterViewportKeepsTheEndOnlyWhileFollowing() {
        let before = OrreryThreadGeometry(content: 1000, viewport: 400, offset: 600)
        let after = OrreryThreadGeometry(content: 1000, viewport: 150, offset: 600)
        var following = OrreryThreadFollow()
        let goes1 = following.changed(from: before, to: after)
        #expect(goes1)
        #expect(following.isFollowing)
        var reading = Self.readingBack()
        let goes2 = reading.changed(from: .init(content: 1000, viewport: 400, offset: 300), to: .init(content: 1000, viewport: 150, offset: 300))
        #expect(!goes2)
    }

    /// Thread.tsx:62-76 and Thread.example.tsx:21: a send goes to the end even when a reply is added in the same update.
    @Test func sendingReturnsToTheEnd() {
        var follow = Self.readingBack()
        let sent = OrreryThreadTurn(id: 3, role: .user, spoken: "You, Thanks")
        let reply = OrreryThreadTurn(id: 4, role: .assistant, status: .streaming, spoken: "")
        let goes = follow.turnsChanged(from: [Self.question, Self.answer], to: [Self.question, Self.answer, sent, reply])
        #expect(goes)
        #expect(follow.isFollowing)
    }

    /// Thread.tsx:54: only the person's own message pulls a reader back; a new reply does not.
    @Test func aNewReplyLeavesAReaderAlone() {
        var follow = Self.readingBack()
        let goes = follow.turnsChanged(from: [Self.question], to: [Self.question, Self.answer])
        #expect(!goes)
        #expect(!follow.isFollowing)
    }

    /// Proposed, unlike Thread.tsx:50: older turns loaded above are not a send.
    @Test func olderTurnsAboveAreNotASend() {
        var follow = Self.readingBack()
        let older = OrreryThreadTurn(id: 0, role: .user, spoken: "You, Hello")
        let goes = follow.turnsChanged(from: [Self.question, Self.answer], to: [older, Self.question, Self.answer])
        #expect(!goes)
        #expect(!follow.isFollowing)
    }

    /// Thread.tsx:100-101 and Message.tsx:148: silent on opening and while streaming, then the whole reply once.
    @Test func aReplyIsAnnouncedOnceWhenItEnds() {
        var log = OrreryThreadLog([Self.question])
        let spoken1 = log.update([Self.question])
        #expect(spoken1.isEmpty)
        let spoken2 = log.update([Self.question, .init(id: 2, role: .assistant, status: .streaming, spoken: "Assistant, Create")])
        #expect(spoken2.isEmpty)
        let spoken3 = log.update([Self.question, .init(id: 2, role: .assistant, status: .streaming, spoken: "Assistant, Create the new")])
        #expect(spoken3.isEmpty)
        let spoken4 = log.update([Self.question, Self.answer])
        #expect(spoken4 == ["Assistant, Create the new key first."])
        let spoken5 = log.update([Self.question, Self.answer])
        #expect(spoken5.isEmpty)
    }

    /// Thread.tsx:101: the log says every added turn, the person's own too; the empty reply added with it waits.
    @Test func aSentMessageIsAnnouncedWithoutTheEmptyReply() {
        var log = OrreryThreadLog([Self.question, Self.answer])
        let sent = OrreryThreadTurn(id: 3, role: .user, spoken: "You, Thanks")
        let reply = OrreryThreadTurn(id: 4, role: .assistant, status: .streaming, spoken: "")
        let spoken = log.update([Self.question, Self.answer, sent, reply])
        #expect(spoken == ["You, Thanks"])
    }

    /// Proposed, unlike the web's log: a page of history loaded above is not read aloud.
    @Test func olderTurnsAboveAreSilent() {
        var log = OrreryThreadLog([Self.question, Self.answer])
        let older = OrreryThreadTurn(id: 0, role: .user, spoken: "You, Hello")
        let spoken = log.update([older, Self.question, Self.answer])
        #expect(spoken.isEmpty)
    }

    /// Message.tsx:148, :162: an error also ends the reply, and a retried reply is read again.
    @Test func aStoppedReplyAndItsRetryAreBothAnnounced() {
        var log = OrreryThreadLog([Self.question, .init(id: 2, role: .assistant, status: .streaming, spoken: "Assistant, Create")])
        let spoken1 = log.update([Self.question, .init(id: 2, role: .assistant, status: .error, spoken: "Assistant, Create. This reply stopped.")])
        #expect(spoken1 == ["Assistant, Create. This reply stopped."])
        let spoken2 = log.update([Self.question, .init(id: 2, role: .assistant, status: .streaming, spoken: "Assistant, ")])
        #expect(spoken2.isEmpty)
        let spoken3 = log.update([Self.question, Self.answer])
        #expect(spoken3 == ["Assistant, Create the new key first."])
    }

    /// Every brand renders a day and two turns at the largest text size. Catches crashes, not looks, and does not show
    /// that the scrolled content is drawn: an ImageRenderer may leave a scroll view empty.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func everyBrandRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrreryThread(turns: [Self.question, Self.answer]) {
            OrreryThreadDay("Monday 14 December")
            OrreryMessage("How do I rotate it?", role: .user)
            OrreryMessage("Create the new key first.")
        }
        .frame(width: 320, height: 480)
        .dynamicTypeSize(.accessibility5)
        .orreryTheme(theme)
        #expect(ImageRenderer(content: view).cgImage != nil, "\(id)")
    }
}
#endif
