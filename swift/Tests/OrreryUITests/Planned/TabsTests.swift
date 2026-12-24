import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TABS
// Expects:
//   struct OrreryTabsState: Sendable {
//       struct Item: Sendable, Equatable, Identifiable {
//           let id: String
//           init(id: String, title: String, isDisabled: Bool = false, count: Int? = nil)
//           var accessibilityLabel: String { get }
//       }
//       enum Key: Sendable { case left, right, home, end }
//       init(items: [Item], selection: String? = nil, selectsOnFocus: Bool = false,
//            layoutDirection: LayoutDirection = .leftToRight)
//       private(set) var selection: String?
//       private(set) var focused: String?               // nil while focus is outside the row
//       mutating func enter()                           // Tab came into the row
//       mutating func leave()
//       mutating func move(_ key: Key)
//       mutating func activate() -> Bool                // Return or Space on the focused tab
//       mutating func select(_ id: String) -> Bool      // a press; false when nothing was selected
//       mutating func update(items: [Item])
//       func mountedPanels(keepsPanels: Bool) -> [String]
//   }
//   struct OrreryTabs<Panel: View>: View {
//       init(_ name: String, items: [OrreryTabsState.Item], selection: Binding<String>, selectsOnFocus: Bool = false,
//            keepsPanels: Bool = false, @ViewBuilder panel: @escaping (String) -> Panel)
//   }

/// Waits for tabs; spec in docs/plans/swift-parts/tabs.md. Not run until the flag is removed.
@MainActor @Suite struct TabsTests {
    typealias Item = OrreryTabsState.Item
    static let items = [
        Item(id: "overview", title: "Overview"), Item(id: "moons", title: "Moons"), Item(id: "history", title: "History"),
    ]
    static let lastDisabled = [items[0], items[1], Item(id: "history", title: "History", isDisabled: true)]

    /// tabs.kit.spec.ts:182: arrows move focus only; Return or Space selects.
    @Test func arrowsMoveWithoutSelecting() {
        var state = OrreryTabsState(items: Self.items, selection: "overview")
        state.enter()
        state.move(.right)
        #expect(state.focused == "moons")
        #expect(state.selection == "overview")
        let activated = state.activate()
        #expect(activated)
        #expect(state.selection == "moons")
    }

    /// Tabs.tsx:59: activateOnFocus selects as the arrows reach a tab, but never a disabled one.
    @Test func selectsOnFocusStopsAtADisabledTab() {
        var state = OrreryTabsState(items: Self.lastDisabled, selection: "overview", selectsOnFocus: true)
        state.enter()
        state.move(.right)
        #expect(state.selection == "moons")
        state.move(.right)
        #expect(state.focused == "history")
        #expect(state.selection == "moons")
    }

    /// tabs.kit.spec.ts:205: both ends loop, Home and End jump.
    @Test func theEndsLoopAndHomeAndEndJump() {
        var state = OrreryTabsState(items: Self.items, selection: "overview")
        state.enter()
        state.move(.left)
        #expect(state.focused == "history")
        state.move(.right)
        #expect(state.focused == "overview")
        state.move(.end)
        #expect(state.focused == "history")
        state.move(.home)
        #expect(state.focused == "overview")
    }

    /// The base library reads the direction: right to left, Left is forward.
    @Test func rightToLeftSwapsTheArrows() {
        var state = OrreryTabsState(items: Self.items, selection: "overview", layoutDirection: .rightToLeft)
        state.enter()
        state.move(.left)
        #expect(state.focused == "moons")
    }

    /// tabs.kit.spec.ts:218: reachable, never selected by press, Return or Space.
    @Test func aDisabledTabIsReachableButNeverSelected() {
        var state = OrreryTabsState(items: Self.lastDisabled, selection: "overview")
        let selected = state.select("history")
        #expect(!selected)
        state.enter()
        state.move(.end)
        #expect(state.focused == "history")
        let activated = state.activate()
        #expect(!activated)
        #expect(state.selection == "overview")
    }

    /// tabs.kit.spec.ts:211: one stop, on the selected tab, wherever the arrows were left.
    @Test func comingBackLandsOnTheSelectedTab() {
        var state = OrreryTabsState(items: Self.items, selection: "moons")
        state.enter()
        #expect(state.focused == "moons")
        state.move(.right)
        state.leave()
        #expect(state.focused == nil)
        state.enter()
        #expect(state.focused == "moons")
    }

    /// The defaultValue prop (tabs.catalog.json): unset, the first enabled tab, not simply the first.
    @Test func startsOnTheFirstEnabledTab() {
        let items = [Item(id: "overview", title: "Overview", isDisabled: true), Self.items[1], Self.items[2]]
        #expect(OrreryTabsState(items: items).selection == "moons")
    }

    /// Base library: a removed selection moves to the first enabled tab; a selection that becomes disabled stays.
    @Test func theSelectionSurvivesAChangeOfTabs() {
        var state = OrreryTabsState(items: Self.items, selection: "history")
        state.update(items: Self.lastDisabled)
        #expect(state.selection == "history")
        state.enter()
        #expect(state.focused == "overview")    // the one stop is an enabled tab
        state.leave()
        state.update(items: [Item(id: "overview", title: "Overview", isDisabled: true), Self.items[1]])
        #expect(state.selection == "moons")
    }

    /// tabs.kit.spec.ts:169 and the keepMounted prop: one panel by default, all of them when state must survive.
    @Test func onlyTheSelectedPanelIsMountedUnlessKept() {
        let state = OrreryTabsState(items: Self.items, selection: "moons")
        #expect(state.mountedPanels(keepsPanels: false) == ["moons"])
        #expect(state.mountedPanels(keepsPanels: true) == ["overview", "moons", "history"])
    }

    /// Draft 128, Tabs.tsx: a count is part of the tab's name, and zero is still a count.
    @Test func aCountIsPartOfTheName() {
        #expect(Item(id: "a", title: "Moons", count: 0).accessibilityLabel == "Moons 0")
        #expect(Item(id: "a", title: "Moons").accessibilityLabel == "Moons")
    }

    /// Catches crashes, not looks. Six tabs at the largest type cannot fit, so the row has to scroll (tabs.css:34).
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersInEveryBrandAtTheLargestType(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let items = (1...6).map { Item(id: "t\($0)", title: "Section \($0)", isDisabled: $0 == 6) }
        let view = OrreryTabs("Luna", items: items, selection: .constant("t2")) { Text("Panel \($0)") }
            .frame(width: 320)
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view.dynamicTypeSize(.accessibility5).orreryTheme(theme).environment(\.colorScheme, scheme))
            #expect(renderer.cgImage != nil, "\(id) \(scheme)")
        }
    }
}
#endif
