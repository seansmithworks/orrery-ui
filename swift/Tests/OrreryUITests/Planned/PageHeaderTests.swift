import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_PAGE_HEADER
/// Waits for page-header; spec in docs/plans/swift-parts/page-header.md. Not run until the flag is removed.
///
/// Expects:
///   struct OrreryCrumb: Identifiable, Hashable, Sendable { init(id: String, title: String) }
///   struct OrreryPageAction: Identifiable, Hashable, Sendable { init(id: String, title: String, isPrimary: Bool = false) }
///   struct OrreryPageHeaderContent: Equatable, Sendable
///     init(title: String, subtitle: String? = nil, trail: [OrreryCrumb] = [], actions: [OrreryPageAction] = [], hasViews: Bool = false)
///     var ancestors: [OrreryCrumb] { get }          // the trail's pressable items, root first
///     var parent: OrreryCrumb? { get }              // where back goes
///     var primaryAction: OrreryPageAction? { get }  // always visible in the bar
///     var otherActions: [OrreryPageAction] { get }  // may move to the system's overflow menu
///     func drawsRule(brandIsRuled: Bool) -> Bool
///   enum OrreryPageHeaderSize: Sendable { case m, l }
///   struct OrreryPageHeaderTitles: View   // title and subtitle drawn in content
///     init(_ content: OrreryPageHeaderContent, size: OrreryPageHeaderSize = .m)
///
/// The content cases test a proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct PageHeaderTests {
    static let trail = [
        OrreryCrumb(id: "home", title: "Home"),
        OrreryCrumb(id: "orbits", title: "Orbits"),
        OrreryCrumb(id: "luna", title: "Luna"),
    ]

    /// PageHeader.tsx:17: the trail's last item is the current page, so it is not a way back. Native choice: web's
    /// example keeps it a link to itself.
    @Test func theLastCrumbIsTheCurrentPageNotALink() {
        let header = OrreryPageHeaderContent(title: "Luna", trail: Self.trail)
        #expect(header.ancestors.map(\.id) == ["home", "orbits"])
    }

    /// PageHeader.tsx:17: back goes to the nearest page above, not to the root.
    @Test func backGoesToTheNearestAncestor() {
        #expect(OrreryPageHeaderContent(title: "Luna", trail: Self.trail).parent?.id == "orbits")
    }

    /// PageHeader.tsx:58: no trail, no way back. A trail of one is only the page itself.
    @Test func aTopPageHasNoWayBack() {
        #expect(OrreryPageHeaderContent(title: "Home").parent == nil)
        let alone = OrreryPageHeaderContent(title: "Home", trail: [Self.trail[0]])
        #expect(alone.parent == nil)
        #expect(alone.ancestors.isEmpty)
    }

    /// PageHeader.tsx:21: one primary and a quiet one or two. The primary is found wherever the caller put it.
    @Test func thePrimaryActionIsSplitFromTheOthersInOrder() {
        let header = OrreryPageHeaderContent(title: "Orbits", actions: [
            OrreryPageAction(id: "share", title: "Share"),
            OrreryPageAction(id: "new", title: "New orbit", isPrimary: true),
            OrreryPageAction(id: "export", title: "Export"),
        ])
        #expect(header.primaryAction?.id == "new")
        #expect(header.otherActions.map(\.id) == ["share", "export"])
    }

    /// pageheader.css:79-85: actions wrap and none is lost. A second primary, a caller's mistake, stays reachable.
    @Test func aSecondPrimaryActionIsNotLost() {
        let header = OrreryPageHeaderContent(title: "Orbits", actions: [
            OrreryPageAction(id: "new", title: "New orbit", isPrimary: true),
            OrreryPageAction(id: "import", title: "Import", isPrimary: true),
        ])
        #expect(header.primaryAction?.id == "new")
        #expect(header.otherActions.map(\.id) == ["import"])
    }

    /// PageHeader.tsx:21: quiet actions alone stay quiet; the first is not promoted.
    @Test func quietActionsAreNotPromoted() {
        let header = OrreryPageHeaderContent(title: "Orbits", actions: [OrreryPageAction(id: "share", title: "Share")])
        #expect(header.primaryAction == nil)
        #expect(header.otherActions.map(\.id) == ["share"])
    }

    /// pageheader.css:20 and 26-29: a ruled brand closes the header with its rule, unless a row of views does it.
    @Test func theRuleGivesWayToTheViewsRow() {
        let plain = OrreryPageHeaderContent(title: "Orbits")
        let withViews = OrreryPageHeaderContent(title: "Orbits", hasViews: true)
        #expect(plain.drawsRule(brandIsRuled: true))
        #expect(!withViews.drawsRule(brandIsRuled: true))
        #expect(!plain.drawsRule(brandIsRuled: false))
        #expect(!withViews.drawsRule(brandIsRuled: false))
    }

    /// pageheader.css:92-104 sets no `nowrap`: a long title and subtitle wrap at the largest text size, so narrowing
    /// the header makes it taller. Fails if both are held to one line. Not a check of looks.
    /// 120 is narrow enough to wrap at the default size too: `swift test` runs on macOS, where text may not scale.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func titlesWrapAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let header = OrreryPageHeaderContent(title: "Upcoming passes", subtitle: "Everything in orbit this week.")
        func height(_ width: CGFloat) throws -> Int {
            let view = OrreryPageHeaderTitles(header)
                .frame(width: width)
                .fixedSize(horizontal: false, vertical: true)
                .orreryTheme(theme)
                .environment(\.dynamicTypeSize, .accessibility5)
            return try #require(ImageRenderer(content: view).cgImage, "\(id) \(width)").height
        }
        let narrow = try height(120)
        let wide = try height(2400)
        #expect(narrow > wide, "\(id)")
    }

    /// pageheader.css:106-126: size l is the large title, so the same words stand taller.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func sizeLIsTaller(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let header = OrreryPageHeaderContent(title: "Upcoming passes")
        func height(_ size: OrreryPageHeaderSize) throws -> Int {
            let view = OrreryPageHeaderTitles(header, size: size).frame(width: 800).orreryTheme(theme)
            return try #require(ImageRenderer(content: view).cgImage, "\(id) \(size)").height
        }
        let medium = try height(.m)
        let large = try height(.l)
        #expect(large > medium, "\(id)")
    }
}
#endif
