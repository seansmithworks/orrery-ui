import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_NAVIGATION
/// Waits for navigation; spec in docs/plans/swift-parts/navigation.md. Not run until the flag is removed.
///
/// Expects:
///   struct OrreryNavItem: Identifiable, Hashable, Sendable      // with children it is a group, not a page
///     init(id: String, title: String, count: Int? = nil, startsOpen: Bool? = nil, children: [OrreryNavItem] = [])
///     var badgeText: String? { get }                            // what the row's badge draws
///   struct OrreryNavigationState: Equatable, Sendable
///     init(items: [OrreryNavItem], selection: String)
///     var selection: String { get }
///     var openGroups: Set<String> { get }
///     var isSidebarShown: Bool { get set }                      // narrow screens only
///     mutating func select(_ id: String?)                       // every press on a row, the current one included
///     mutating func toggle(_ groupID: String)
///   enum OrreryNarrowNavigation: Equatable { case none, sidebar, tabs; init(hasSidebar: Bool, hasTabs: Bool) }
///   struct OrreryNavRow: View { init(_ item: OrreryNavItem, isCurrent: Bool) }
@MainActor @Suite struct NavigationTests {
    static func items(reportsStartOpen: Bool? = nil) -> [OrreryNavItem] {
        [
            OrreryNavItem(id: "overview", title: "Overview"),
            OrreryNavItem(id: "signals", title: "Signals", count: 3),
            OrreryNavItem(id: "reports", title: "Reports", startsOpen: reportsStartOpen, children: [
                OrreryNavItem(id: "weekly", title: "Weekly"),
                OrreryNavItem(id: "archive", title: "Archive", children: [
                    OrreryNavItem(id: "last-year", title: "Last year"),
                ]),
            ]),
            OrreryNavItem(id: "settings", title: "Settings", children: [
                OrreryNavItem(id: "account", title: "Account"),
            ]),
        ]
    }

    /// AppShell.tsx:70: the drawer starts closed, so a narrow screen opens on the page.
    @Test func narrowScreenStartsOnThePage() {
        let state = OrreryNavigationState(items: Self.items(), selection: "overview")
        #expect(!state.isSidebarShown)
        #expect(state.selection == "overview")
    }

    /// AppShell.tsx:104: a press on a link closes the drawer with it.
    @Test func choosingAPageOpensItAndClosesTheSidebar() {
        var state = OrreryNavigationState(items: Self.items(), selection: "overview")
        state.isSidebarShown = true
        state.select("signals")
        #expect(state.selection == "signals")
        #expect(!state.isSidebarShown)
    }

    /// AppShell.tsx:104: any link closes it, the current page's too. Fails if closing waits for the selection to change.
    @Test func choosingTheCurrentPageStillClosesTheSidebar() {
        var state = OrreryNavigationState(items: Self.items(), selection: "overview")
        state.isSidebarShown = true
        state.select("overview")
        #expect(state.selection == "overview")
        #expect(!state.isSidebarShown)
    }

    /// AppShell.tsx:104 looks for a[href]; a group's toggle is a button (Sidebar.tsx:204), so the drawer stays.
    @Test func togglingAGroupKeepsTheSidebarAndThePage() {
        var state = OrreryNavigationState(items: Self.items(), selection: "overview")
        state.isSidebarShown = true
        state.toggle("reports")
        #expect(state.openGroups == ["reports"])
        #expect(state.isSidebarShown)
        #expect(state.selection == "overview")
        state.toggle("reports")
        #expect(state.openGroups.isEmpty)
    }

    /// Sidebar.tsx:183-199: a group starts open when it holds the current page, at any depth; the others stay closed.
    @Test func aGroupHoldingTheCurrentPageStartsOpen() {
        #expect(OrreryNavigationState(items: Self.items(), selection: "overview").openGroups.isEmpty)
        #expect(OrreryNavigationState(items: Self.items(), selection: "weekly").openGroups == ["reports"])
        #expect(OrreryNavigationState(items: Self.items(), selection: "last-year").openGroups == ["reports", "archive"])
    }

    /// Sidebar.tsx:199: `defaultOpen ?? holdsCurrent(children)`, so a given value wins, false included.
    @Test func startsOpenWinsOverTheCurrentPage() {
        let closed = OrreryNavigationState(items: Self.items(reportsStartOpen: false), selection: "weekly")
        #expect(!closed.openGroups.contains("reports"))
        let open = OrreryNavigationState(items: Self.items(reportsStartOpen: true), selection: "overview")
        #expect(open.openGroups == ["reports"])
    }

    /// Sidebar.tsx:199: the rule sets the first state only. A group the person changed keeps their choice.
    @Test func choosingAPageLeavesGroupsAsThePersonLeftThem() {
        var state = OrreryNavigationState(items: Self.items(), selection: "weekly")
        state.toggle("settings")
        state.toggle("reports")
        state.select("signals")
        #expect(state.openGroups == ["settings"])
    }

    /// sidebar.catalog.json a11y: exactly one page is current. A cleared `List` selection or a group's row is not a page.
    @Test func thereIsAlwaysACurrentPage() {
        var state = OrreryNavigationState(items: Self.items(), selection: "signals")
        state.isSidebarShown = true
        state.select(nil)
        #expect(state.selection == "signals")
        state.select("reports")
        #expect(state.selection == "signals")
        #expect(state.isSidebarShown)
    }

    /// Sidebar.tsx:162: `count !== undefined`, so 0 is drawn. The system's numeric badge hides 0.
    @Test func aZeroCountIsDrawnAndAMissingOneIsNot() {
        #expect(OrreryNavItem(id: "a", title: "A", count: 0).badgeText == "0")
        #expect(OrreryNavItem(id: "a", title: "A", count: 12).badgeText == "12")
        #expect(OrreryNavItem(id: "a", title: "A").badgeText == nil)
    }

    /// AppShell.tsx:71: tabs replace the drawer; a narrow screen never has both.
    @Test func tabsReplaceTheSidebarOnANarrowScreen() {
        #expect(OrreryNarrowNavigation(hasSidebar: true, hasTabs: true) == .tabs)
        #expect(OrreryNarrowNavigation(hasSidebar: true, hasTabs: false) == .sidebar)
        #expect(OrreryNarrowNavigation(hasSidebar: false, hasTabs: true) == .tabs)
        #expect(OrreryNarrowNavigation(hasSidebar: false, hasTabs: false) == .none)
    }

    /// A row renders in every brand at the largest text size. Catches crashes, not looks. The split view itself
    /// needs a window, so it is not rendered here.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rowRendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for item in Self.items() {
            for isCurrent in [true, false] {
                let row = OrreryNavRow(item, isCurrent: isCurrent)
                    .frame(width: 320)
                    .orreryTheme(theme)
                    .environment(\.dynamicTypeSize, .accessibility5)
                #expect(ImageRenderer(content: row).cgImage != nil, "\(id) \(item.id) \(isCurrent)")
            }
        }
    }
}
#endif
