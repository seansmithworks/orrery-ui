import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TOOLBAR
// Expects:
//   enum OrreryToolbarLook: Sendable { case plain, off, on, disabled, onDisabled }
//   struct OrreryToolbarState: Sendable {
//       struct Item: Sendable, Equatable {
//           init(id: String, isDisabled: Bool = false, focusableWhenDisabled: Bool = false, isLoading: Bool = false,
//                isOn: Bool? = nil)                      // nil: a plain button
//       }
//       mutating func press(_ id: String)               // flips an on/off item that can be pressed
//       func isOn(_ id: String) -> Bool?
//       func look(_ id: String) -> OrreryToolbarLook
//       enum Key: Sendable { case left, right, up, down, home, end }
//       init(items: [Item], axis: Axis = .horizontal, loops: Bool = true, isDisabled: Bool = false,
//            layoutDirection: LayoutDirection = .leftToRight)
//       private(set) var stop: String?                  // the item that holds the one keyboard stop
//       mutating func focus(_ id: String)               // focus landed on an item, by any route
//       mutating func move(_ key: Key) -> Bool          // false: not this toolbar's key, let it pass on
//       mutating func update(items: [Item])
//       func canPress(_ id: String) -> Bool
//   }
//   struct OrreryToolbar<Content: View>: View {
//       init(_ name: String, axis: Axis = .horizontal, loops: Bool = true, @ViewBuilder content: () -> Content)
//   }

/// Waits for toolbar; spec in docs/plans/swift-parts/toolbar.md. Not run until the flag is removed.
///
/// The state cases test a proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct ToolbarTests {
    typealias Item = OrreryToolbarState.Item
    static let items = ["pause", "zoomIn", "zoomOut", "share"].map { Item(id: $0) }

    static func state(at id: String, axis: Axis = .horizontal, loops: Bool = true,
                      direction: LayoutDirection = .leftToRight) -> OrreryToolbarState {
        var state = OrreryToolbarState(items: items, axis: axis, loops: loops, layoutDirection: direction)
        state.focus(id)
        return state
    }

    nonisolated static let moves: [(String, OrreryToolbarState.Key, String)] = [
        ("pause", .right, "zoomIn"), ("zoomOut", .left, "zoomIn"),
        ("share", .right, "pause"), ("pause", .left, "share"),
        ("zoomIn", .end, "share"), ("zoomOut", .home, "pause"),
    ]

    /// toolbar.kit.spec.ts:201: arrows step, Home and End jump, both ends wrap.
    @Test(arguments: ToolbarTests.moves)
    func rowMoves(_ from: String, _ key: OrreryToolbarState.Key, _ to: String) {
        var state = Self.state(at: from)
        let handled = state.move(key)
        #expect(handled)
        #expect(state.stop == to)
    }

    /// toolbar.kit.spec.ts:220 and :225: the other pair of arrows is not the toolbar's.
    @Test func eachAxisLeavesTheOtherArrowsAlone() {
        var row = Self.state(at: "zoomIn")
        let rowTookDown = row.move(.down)
        #expect(!rowTookDown)
        #expect(row.stop == "zoomIn")
        var column = Self.state(at: "zoomIn", axis: .vertical)
        let columnTookRight = column.move(.right)
        #expect(!columnTookRight)
        #expect(column.stop == "zoomIn")
        let columnTookDown = column.move(.down)
        #expect(columnTookDown)
        #expect(column.stop == "zoomOut")
    }

    /// The `loop` prop (toolbar.catalog.json): off, the ends hold.
    @Test func withoutLoopingTheEndsHold() {
        var state = Self.state(at: "share", loops: false)
        _ = state.move(.right)
        #expect(state.stop == "share")
        state.focus("pause")
        _ = state.move(.left)
        #expect(state.stop == "pause")
    }

    /// The base library reads the direction: in a right-to-left row, Left is forward. A column is unchanged.
    @Test func rightToLeftSwapsTheRowOnly() {
        var row = Self.state(at: "zoomIn", direction: .rightToLeft)
        _ = row.move(.left)
        #expect(row.stop == "zoomOut")
        var column = Self.state(at: "zoomIn", axis: .vertical, direction: .rightToLeft)
        _ = column.move(.down)
        #expect(column.stop == "zoomOut")
    }

    /// toolbar.kit.spec.ts:196: coming back lands on the item that last had focus, not the first.
    @Test func theStopStaysWhereFocusLeftIt() {
        var state = OrreryToolbarState(items: Self.items)
        #expect(state.stop == "pause")
        state.focus("zoomOut")
        state.update(items: Self.items)
        #expect(state.stop == "zoomOut")
    }

    /// Toolbar.tsx:46 and toolbar.kit.spec.ts:128: skipped by arrows and End, and never the first stop.
    @Test func disabledItemsAreSkipped() {
        let items = [Item(id: "pause", isDisabled: true), Item(id: "zoomIn"), Item(id: "zoomOut", isDisabled: true),
                     Item(id: "share"), Item(id: "reset", isDisabled: true)]
        var state = OrreryToolbarState(items: items)
        #expect(state.stop == "zoomIn")
        _ = state.move(.right)
        #expect(state.stop == "share")
        _ = state.move(.home)
        #expect(state.stop == "zoomIn")
        _ = state.move(.end)
        #expect(state.stop == "share")
        #expect(!state.canPress("reset"))
    }

    /// The `focusableWhenDisabled` prop: reachable, still not pressable.
    @Test func aDisabledItemCanStayReachable() {
        var state = OrreryToolbarState(items: [Item(id: "pause"), Item(id: "reset", isDisabled: true, focusableWhenDisabled: true)])
        _ = state.move(.right)
        #expect(state.stop == "reset")
        #expect(!state.canPress("reset"))
    }

    /// Base library: at the start the stop prefers an enabled item over a disabled one that can be reached.
    @Test func theFirstStopPrefersAnEnabledItem() {
        let reset = Item(id: "reset", isDisabled: true, focusableWhenDisabled: true)
        #expect(OrreryToolbarState(items: [reset, Item(id: "pause")]).stop == "pause")
        #expect(OrreryToolbarState(items: [reset]).stop == "reset")
    }

    /// Button.tsx:58: loading blocks the press but keeps focus, so the stop must not jump when work starts.
    @Test func loadingKeepsTheStopAndBlocksThePress() {
        var state = Self.state(at: "zoomIn")
        var items = Self.items
        items[1] = Item(id: "zoomIn", isLoading: true)
        state.update(items: items)
        #expect(state.stop == "zoomIn")
        #expect(!state.canPress("zoomIn"))
        #expect(state.canPress("zoomOut"))
    }

    /// If the item with the stop becomes disabled or leaves, the toolbar must not drop out of the keyboard's
    /// path: the stop goes to the first enabled item, as in the base library.
    @Test func theStopMovesOffAnUnreachableItem() {
        var state = Self.state(at: "share")
        state.update(items: Array(Self.items.dropLast()))
        #expect(state.stop == "pause")
        state.focus("zoomIn")
        state.update(items: [Item(id: "pause", isDisabled: true), Item(id: "zoomIn", isDisabled: true), Item(id: "zoomOut")])
        #expect(state.stop == "zoomOut")
    }

    /// Toolbar.tsx:46: with the whole toolbar disabled nothing can be pressed, and no item takes the stop.
    @Test func aDisabledToolbarHasNoStop() {
        let state = OrreryToolbarState(items: Self.items, isDisabled: true)
        #expect(state.stop == nil)
        #expect(!state.canPress("pause") && !state.canPress("share"))
    }

    /// toolbar.css:50, 57: a plain button, an off item and an on item each look their own; a press flips the two last.
    @Test func aPressTurnsAnItemOnAndOff() {
        var state = OrreryToolbarState(items: [Item(id: "pause"), Item(id: "grid", isOn: false)])
        #expect(state.look("pause") == .plain)
        #expect(state.look("grid") == .off)
        state.press("grid")
        #expect(state.isOn("grid") == true)
        #expect(state.look("grid") == .on)
        state.press("grid")
        #expect(state.isOn("grid") == false)
        state.press("pause")
        #expect(state.isOn("pause") == nil)
    }

    /// toolbar.css:69, 75: a disabled item keeps its on state, shows it, and does not flip.
    @Test func aDisabledItemKeepsItsState() {
        var state = OrreryToolbarState(items: [Item(id: "grid", isDisabled: true, isOn: true),
                                               Item(id: "ruler", isDisabled: true, isOn: false)])
        state.press("grid")
        #expect(state.isOn("grid") == true)
        #expect(state.look("grid") == .onDisabled)
        #expect(state.look("ruler") == .disabled)
    }

    /// Catches crashes, not looks. Narrow and at the largest type, where a row has to wrap (toolbar.css:17).
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersInEveryBrandAtTheLargestType(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for axis in [Axis.horizontal, .vertical] {
            let view = OrreryToolbar("Orbit controls", axis: axis) {
                Button("Pause") {}.buttonStyle(.orrery(.secondary))
                Divider()
                Button("Zoom in", systemImage: "plus") {}.labelStyle(.iconOnly).buttonStyle(.orrery(.quiet))
                Toggle("Grid", isOn: .constant(true)).toggleStyle(.button)
                Button("Reset") {}.buttonStyle(.orrery(.quiet)).disabled(true)
            }
            .frame(width: 320)
            for scheme in [ColorScheme.light, .dark] {
                let renderer = ImageRenderer(content: view.dynamicTypeSize(.accessibility5).orreryTheme(theme).environment(\.colorScheme, scheme))
                #expect(renderer.cgImage != nil, "\(id) \(axis) \(scheme)")
            }
        }
    }
}
#endif
