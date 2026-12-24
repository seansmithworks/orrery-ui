import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TAB_BAR
// Expects:
//   struct OrreryTabItem: Sendable, Equatable, Identifiable {
//       let id: String; let title: String; let systemImage: String
//       init(id: String, title: String, systemImage: String)
//       var accessibilityLabel: String { get }
//   }
//   struct OrreryTabBarState: Sendable {
//       enum Problem: Sendable, Equatable { case count(Int), noCurrent, repeatedID(String), emptyTitle(String) }
//       enum Press: Sendable, Equatable { case opened, alreadyOpen, unknown }
//       init(items: [OrreryTabItem], current: String)
//       private(set) var current: String
//       var problems: [Problem] { get }             // in the order: count, noCurrent, then items in bar order
//       func isCurrent(_ id: String) -> Bool
//       mutating func press(_ id: String) -> Press
//       static func showsBar(compactWidth: Bool) -> Bool
//   }
//   extension View { func orreryTabBar() -> some View }   // on a TabView

/// Waits for tab-bar; spec in docs/plans/swift-parts/tab-bar.md. Not run until the flag is removed.
@MainActor @Suite struct TabBarTests {
    static let items = [
        OrreryTabItem(id: "home", title: "Home", systemImage: "house"),
        OrreryTabItem(id: "activity", title: "Activity", systemImage: "waveform"),
        OrreryTabItem(id: "accounts", title: "Accounts", systemImage: "creditcard"),
        OrreryTabItem(id: "settings", title: "Settings", systemImage: "gearshape"),
    ]

    /// TabBar.tsx:55, and the catalog's "Mark exactly one Item current".
    @Test func pressingMovesTheOneCurrentMark() {
        var state = OrreryTabBarState(items: Self.items, current: "activity")
        let press = state.press("settings")
        #expect(press == .opened)
        #expect(Self.items.map(\.id).filter(state.isCurrent) == ["settings"])
    }

    /// Proposed for iPhone: the app needs to know, to return to that page's top level.
    @Test func pressingTheCurrentPageIsReportedApart() {
        var state = OrreryTabBarState(items: Self.items, current: "home")
        let press = state.press("home")
        #expect(press == .alreadyOpen)
        #expect(state.current == "home")
    }

    @Test func anUnknownPageNeverTakesTheMark() {
        var state = OrreryTabBarState(items: Self.items, current: "home")
        let press = state.press("reports")
        #expect(press == .unknown)
        #expect(state.current == "home")
    }

    /// TabBar.tsx:68: three to five links.
    @Test(arguments: [(2, false), (3, true), (5, true), (6, false)])
    func threeToFivePages(_ count: Int, _ fits: Bool) {
        let items = (0..<count).map { OrreryTabItem(id: "p\($0)", title: "Page", systemImage: "circle") }
        let state = OrreryTabBarState(items: items, current: "p0")
        let expected: [OrreryTabBarState.Problem] = fits ? [] : [.count(count)]
        #expect(state.problems == expected)
    }

    /// Catalog, a11y: exactly one current. A mark on no page leaves VoiceOver with nothing selected.
    @Test func aCurrentPageThatIsNotInTheBarIsAProblem() {
        #expect(OrreryTabBarState(items: Self.items, current: "gone").problems == [.noCurrent])
    }

    /// TabBar.tsx:39 and the catalog: a visible label on every item, never an icon alone. Spaces are not a label.
    @Test func everyItemNeedsATitle() {
        var items = Self.items
        items[2] = OrreryTabItem(id: "accounts", title: "  ", systemImage: "creditcard")
        #expect(OrreryTabBarState(items: items, current: "home").problems == [.emptyTitle("accounts")])
    }

    /// Two items with one id would both read as current.
    @Test func idsAreUnique() {
        var items = Self.items
        items[3] = OrreryTabItem(id: "home", title: "Settings", systemImage: "gearshape")
        #expect(OrreryTabBarState(items: items, current: "home").problems == [.repeatedID("home")])
    }

    /// TabBar.tsx:58: the icon is hidden, so the symbol's name never reaches VoiceOver.
    @Test func theTitleAloneNamesTheItem() {
        #expect(Self.items[1].accessibilityLabel == "Activity")
    }

    /// shell.kit.spec.ts:275: a phone shows the bar, a desktop hides it.
    @Test func onlyACompactWidthShowsTheBar() {
        #expect(OrreryTabBarState.showsBar(compactWidth: true))
        #expect(!OrreryTabBarState.showsBar(compactWidth: false))
    }

    /// Catches crashes, not looks: ImageRenderer may leave the system bar undrawn.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersInEveryBrandAtTheLargestType(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = TabView(selection: .constant("activity")) {
            Tab("Home", systemImage: "house", value: "home") { Text("Home page") }
            Tab("Activity", systemImage: "waveform", value: "activity") { Text("Activity page") }
            Tab("Settings", systemImage: "gearshape", value: "settings") { Text("Settings page") }
        }
        .orreryTabBar()
        .frame(width: 390, height: 600)
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view.dynamicTypeSize(.accessibility5).orreryTheme(theme).environment(\.colorScheme, scheme))
            #expect(renderer.cgImage != nil, "\(id) \(scheme)")
        }
    }
}
#endif
