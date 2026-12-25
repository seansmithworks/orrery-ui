import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TABS
// Expects:
//   struct OrreryTabsState: Sendable {
//       struct Item: Sendable, Equatable, Identifiable {
//           let id: String
//           init(id: String, title: String, isDisabled: Bool = false, count: Int? = nil)
//           var label: String { get }                   // the segment's words and what VoiceOver reads
//       }
//       init(items: [Item], selection: String? = nil)
//       private(set) var selection: String?
//       mutating func select(_ id: String) -> Bool      // false when nothing was selected (`@discardableResult`)
//       mutating func update(items: [Item])
//       func mountedPanels(keepsPanels: Bool) -> [String]
//   }
//   struct OrreryTabs<Panel: View>: View {
//       init(_ name: String, items: [OrreryTabsState.Item], selection: Binding<String>, keepsPanels: Bool = false,
//            @ViewBuilder panel: @escaping (String) -> Panel)
//   }

/// Waits for tabs; spec in docs/plans/swift-parts/tabs.md. Not run until the flag is removed.
///
/// Keys and VoiceOver are the system segmented `Picker`'s own, so nothing here tests them. The state cases test a
/// proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct TabsTests {
    typealias Item = OrreryTabsState.Item
    static let items = [
        Item(id: "overview", title: "Overview"), Item(id: "moons", title: "Moons"), Item(id: "history", title: "History"),
    ]
    static let lastDisabled = [items[0], items[1], Item(id: "history", title: "History", isDisabled: true)]

    /// tabs.kit.spec.ts:182: choosing a tab selects it, and only it.
    @Test func choosingATabSelectsIt() {
        var state = OrreryTabsState(items: Self.items, selection: "overview")
        let selected = state.select("moons")
        #expect(selected)
        #expect(state.selection == "moons")
    }

    /// tabs.kit.spec.ts:218: a disabled tab is never selected.
    @Test func aDisabledTabIsNeverSelected() {
        var state = OrreryTabsState(items: Self.lastDisabled, selection: "overview")
        let selected = state.select("history")
        #expect(!selected)
        #expect(state.selection == "overview")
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
        state.update(items: [Item(id: "overview", title: "Overview", isDisabled: true), Self.items[1]])
        #expect(state.selection == "moons")
    }

    /// tabs.kit.spec.ts:169 and the keepMounted prop: one panel by default, all of them when state must survive.
    @Test func onlyTheSelectedPanelIsMountedUnlessKept() {
        let state = OrreryTabsState(items: Self.items, selection: "moons")
        #expect(state.mountedPanels(keepsPanels: false) == ["moons"])
        #expect(state.mountedPanels(keepsPanels: true) == ["overview", "moons", "history"])
    }

    /// Tabs.tsx:103: a count is part of the tab's name, and zero is still a count.
    @Test func aCountIsPartOfTheName() {
        #expect(Item(id: "a", title: "Moons", count: 0).label == "Moons 0")
        #expect(Item(id: "a", title: "Moons").label == "Moons")
    }

    /// Six tabs, one disabled, at the largest type: more than fits. Catches crashes, not looks.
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
