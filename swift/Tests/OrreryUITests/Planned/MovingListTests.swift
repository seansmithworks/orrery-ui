import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_MOVING_LIST
/// Waits for moving-list; spec in docs/plans/swift-parts/moving-list.md. Not run until the flag is removed.
///
/// Expects:
///   enum OrreryMoveStep: CaseIterable, Sendable { case up, down, top, bottom }
///   enum OrreryMoveOrder {
///       static func target(_ step: OrreryMoveStep, index: Int, count: Int) -> Int?       // nil: nothing would change
///       static func finalIndex(from: Int, toOffset: Int) -> Int                          // from the system's onMove
///       static func home<ID: Hashable>(_ id: ID, before: [ID], now: [ID]) -> Int?        // nil: the row is gone
///       static func focusHeir<ID: Hashable>(of id: ID, before: [ID], now: [ID]) -> ID?   // nil: the list itself
///   }
///   enum OrreryMoveWords {
///       static func dropped(_ name: String, at index: Int, home: Int, count: Int) -> String?   // nil: say nothing
///       static func cancelled(_ name: String, moved: Bool) -> String?
///   }
///   struct OrreryThrow: Sendable {
///       enum Way: Sendable { case start, end }
///       init(only: Way? = nil, rightToLeft: Bool = false)
///       func leaves(offset: Double, velocity: Double) -> Bool    // points, points per second; plus is rightward
///   }
///   struct OrreryAwayState: Sendable {
///       init()
///       var isAway: Bool { get }
///       mutating func leave() -> Int?                      // the call's number, or nil if it is already away
///       mutating func answer(_ call: Int, keep: Bool)
///       mutating func putBack()
///   }
///   struct OrreryMovingList<Item: Identifiable, Row: View>: View {
///       init(_ items: [Item], label: String, name: @escaping (Item) -> String,
///            onMove: ((Item.ID, Int) -> Void)? = nil, @ViewBuilder row: @escaping (Item) -> Row)
///   }
@MainActor @Suite struct MovingListTests {
    /// MoveHandle.tsx:81-84 and 211: at either end there is nowhere to go, and its item is off.
    @Test func stepsStopAtTheEnds() {
        #expect(OrreryMoveStep.allCases.map { OrreryMoveOrder.target($0, index: 0, count: 4) } == [nil, 1, nil, 3])
        #expect(OrreryMoveStep.allCases.map { OrreryMoveOrder.target($0, index: 2, count: 4) } == [1, 3, 0, 3])
        #expect(OrreryMoveStep.allCases.map { OrreryMoveOrder.target($0, index: 3, count: 4) } == [2, nil, 0, nil])
        #expect(OrreryMoveStep.allCases.allSatisfy { OrreryMoveOrder.target($0, index: 0, count: 1) == nil })
    }

    /// MoveList.tsx:71-75: `to` is where the row ends up. The system's offset must land the row in the same order.
    @Test func theSystemOffsetBecomesAFinalIndex() {
        let rows = ["a", "b", "c", "d"]
        for from in rows.indices {
            for offset in 0...rows.count {
                var system = rows
                system.move(fromOffsets: IndexSet(integer: from), toOffset: offset)
                var ours = rows
                let row = ours.remove(at: from)
                ours.insert(row, at: OrreryMoveOrder.finalIndex(from: from, toOffset: offset))
                #expect(ours == system, "\(from) to \(offset)")
            }
        }
    }

    /// MoveHandle.tsx:36-48: back beside an old neighbor, not at a remembered index.
    @Test func aCancelledRowGoesBackBesideItsNeighbor() {
        // c was dragged to the top; a new row arrived meanwhile.
        #expect(OrreryMoveOrder.home("c", before: ["a", "b", "c", "d"], now: ["c", "new", "a", "b", "d"]) == 3)
        // The neighbor above has gone: the next one up counts.
        #expect(OrreryMoveOrder.home("c", before: ["a", "b", "c", "d"], now: ["c", "a", "d"]) == 1)
        // Nothing above is left: before the one below.
        #expect(OrreryMoveOrder.home("b", before: ["a", "b", "c"], now: ["new", "c", "b"]) == 1)
        #expect(OrreryMoveOrder.home("b", before: ["a", "b", "c"], now: ["a", "c"]) == nil)
    }

    /// MoveList.tsx:218-234: next row, then previous, then the list; never a row that is gone too.
    @Test func focusPassesToTheNextRowThenThePrevious() {
        let before = ["a", "b", "c", "d"]
        #expect(OrreryMoveOrder.focusHeir(of: "b", before: before, now: ["a", "c", "d"]) == "c")
        #expect(OrreryMoveOrder.focusHeir(of: "b", before: before, now: ["a", "d"]) == "d")
        #expect(OrreryMoveOrder.focusHeir(of: "d", before: before, now: ["a", "b", "c"]) == "c")
        #expect(OrreryMoveOrder.focusHeir(of: "a", before: before, now: []) == nil)
    }

    /// MoveHandle.tsx:87 and 148-159: places count from 1, and a row that did not move says nothing.
    @Test func onlyARealMoveIsAnnounced() {
        #expect(OrreryMoveWords.dropped("Orcas", at: 1, home: 3, count: 5) == "Orcas moved to 2 of 5.")
        #expect(OrreryMoveWords.dropped("Orcas", at: 3, home: 3, count: 5) == nil)
        #expect(OrreryMoveWords.cancelled("Orcas", moved: true) == "Orcas is back where it was.")
        #expect(OrreryMoveWords.cancelled("Orcas", moved: false) == nil)
    }

    /// DragAway.tsx:253-261 with src/motion.ts:161-162: 96 points, or 400 a second outward, and no flick home.
    @Test func farOrFastLeavesAndAFlickHomeStays() {
        let free = OrreryThrow()
        #expect(!free.leaves(offset: 95, velocity: 0))
        #expect(free.leaves(offset: 96, velocity: 0))
        #expect(free.leaves(offset: 10, velocity: 400))
        #expect(free.leaves(offset: -10, velocity: -400))
        #expect(!free.leaves(offset: 120, velocity: -400))
        #expect(free.leaves(offset: 120, velocity: -200))
        #expect(!free.leaves(offset: 0, velocity: 900))
    }

    /// DragAway.tsx:211-214: one way only, and start and end swap in a right-to-left language.
    @Test func theOnlyWayFollowsTheReadingDirection() {
        let end = OrreryThrow(only: .end)
        #expect(end.leaves(offset: 200, velocity: 0))
        #expect(!end.leaves(offset: -200, velocity: -900))
        let flipped = OrreryThrow(only: .end, rightToLeft: true)
        #expect(flipped.leaves(offset: -200, velocity: 0))
        #expect(!flipped.leaves(offset: 200, velocity: 900))
    }

    /// DragAway.tsx:164 and 172-188: asked once; false brings it back; a yes leaves it away.
    @Test func itIsAskedOnceAndANoBringsItBack() throws {
        var state = OrreryAwayState()
        // leave() mutates, so it is called outside the macros.
        let first = state.leave()
        let call = try #require(first)
        #expect(state.isAway)
        let repeated = state.leave()
        #expect(repeated == nil)
        state.answer(call, keep: true)
        #expect(!state.isAway)
        let second = state.leave()
        let again = try #require(second)
        state.answer(again, keep: false)
        #expect(state.isAway)
    }

    /// DragAway.tsx:81-82 and 173-177: the answer to an older call says nothing about the newer one.
    @Test func aLateAnswerIsIgnored() throws {
        var state = OrreryAwayState()
        let first = state.leave()
        let old = try #require(first)
        state.putBack()
        #expect(!state.isAway)
        let second = state.leave()
        let new = try #require(second)
        #expect(old != new)
        state.answer(old, keep: true)
        #expect(state.isAway)
    }

    private struct Stop: Identifiable { let id: String }

    /// Catches crashes, not looks. ImageRenderer may not draw a List's rows.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func theListRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrreryMovingList([Stop(id: "Orcas"), Stop(id: "Lopez")], label: "Stops", name: \.id, onMove: { _, _ in }) { Text($0.id) }
        let sized = view.frame(width: 320, height: 480).orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
        #expect(ImageRenderer(content: sized).cgImage != nil, "\(id)")
    }
}
#endif
