import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_LIST
/// Waits for list; spec in docs/plans/swift-parts/list.md. Not run until the flag is removed.
///
/// Expects:
///   struct OrreryRowState {
///       enum Kind: Equatable { case text, link, button }
///       enum Fill: Equatable { case none, hover, press, current }
///       init(hasDestination: Bool, hasAction: Bool, current: Bool? = nil, opens: Bool? = nil)
///       var kind: Kind { get }
///       var isCurrent: Bool { get }
///       var showsChevron: Bool { get }
///       func fill(hovered: Bool, pressed: Bool) -> Fill
///       func minHeight(hitTarget: CGFloat) -> CGFloat?      // nil: no minimum
///       static func spokenText(title: String, secondary: String?, trailing: String?, meta: String?) -> String
///   }
///   enum OrreryDataLayout {
///       static func stacks(label: CGFloat, value: CGFloat, gap: CGFloat, available: CGFloat) -> Bool
///   }
///   OrreryDataList(@ViewBuilder content:), OrreryDataItem(label: String, value: String, isTotal: Bool = false)
///   OrreryRowList(@ViewBuilder content:)
///   OrreryRow(title: String, secondary: String? = nil, trailing: String? = nil, meta: String? = nil,
///             current: Bool? = nil, action: (() -> Void)? = nil)
///
/// Web lines are kit/datalist on main; "draft 128" lines are the same files on that open branch.
@MainActor @Suite struct ListTests {
    private let link = OrreryRowState(hasDestination: true, hasAction: false)
    private let button = OrreryRowState(hasDestination: false, hasAction: true)
    private let text = OrreryRowState(hasDestination: false, hasAction: false)

    /// DataList.tsx:187-210: href first, then onClick, then plain text.
    @Test func aDestinationWinsOverAnAction() {
        #expect(OrreryRowState(hasDestination: true, hasAction: true).kind == .link)
        #expect(button.kind == .button)
        #expect(text.kind == .text)
    }

    /// DataList.tsx:208-209: a static row gets neither aria-current nor the fill.
    @Test func aTextRowIsNeverCurrent() {
        let row = OrreryRowState(hasDestination: false, hasAction: false, current: true)
        #expect(!row.isCurrent)
        #expect(row.fill(hovered: false, pressed: false) == .none)
    }

    /// DataList.tsx:180: only a true value marks the row; false and unset do not.
    @Test func onlyTrueMarksTheCurrentRow() {
        #expect(OrreryRowState(hasDestination: true, hasAction: false, current: true).isCurrent)
        #expect(!OrreryRowState(hasDestination: true, hasAction: false, current: false).isCurrent)
        #expect(!link.isCurrent)
    }

    /// datalist.css:280-338: a current row keeps its fill under hover and press.
    @Test func hoverAndPressDoNotChangeACurrentRow() {
        let row = OrreryRowState(hasDestination: false, hasAction: true, current: true)
        #expect(row.fill(hovered: true, pressed: false) == .current)
        #expect(row.fill(hovered: true, pressed: true) == .current)
    }

    /// datalist.css:307-338: press comes after hover and wins; a text row answers neither.
    @Test func pressWinsOverHoverAndTextRowsStayStill() {
        #expect(button.fill(hovered: true, pressed: false) == .hover)
        #expect(button.fill(hovered: true, pressed: true) == .press)
        #expect(link.fill(hovered: false, pressed: false) == .none)
        #expect(text.fill(hovered: true, pressed: true) == .none)
    }

    /// datalist.css:96-98: the minimum height is on interactive rows only.
    @Test func onlyRowsYouCanPressReserveTheHitTarget() {
        #expect(link.minHeight(hitTarget: 44) == 44)
        #expect(button.minHeight(hitTarget: 44) == 44)
        #expect(text.minHeight(hitTarget: 44) == nil)
    }

    /// DataList.tsx:137-178: title, secondary, trailing, meta; a missing part leaves no gap.
    @Test func aRowIsSpokenInReadingOrder() {
        #expect(OrreryRowState.spokenText(title: "Northwind", secondary: "Invoice 1042", trailing: "$1,280.00", meta: "Today")
            == "Northwind, Invoice 1042, $1,280.00, Today")
        #expect(OrreryRowState.spokenText(title: "Northwind", secondary: nil, trailing: nil, meta: "Today") == "Northwind, Today")
    }

    /// datalist.css:30-36: a pair stacks only when label, gap and value no longer fit on one line.
    @Test func aPairStacksWhenItRunsOutOfRoom() {
        #expect(!OrreryDataLayout.stacks(label: 100, value: 84, gap: 16, available: 200))
        #expect(OrreryDataLayout.stacks(label: 100, value: 85, gap: 16, available: 200))
    }

    /// Draft 128 DataList.tsx:142-143: on for a link, off for a button or a text row.
    @Test func onlyALinkShowsAChevronByDefault() {
        #expect(link.showsChevron)
        #expect(!button.showsChevron)
        #expect(!text.showsChevron)
    }

    /// Draft 128 DataList.tsx:140-143: a list that marks its current row has no chevrons, on any of its rows.
    @Test(arguments: [true, false])
    func aListThatMarksACurrentRowHasNoChevrons(_ current: Bool) {
        #expect(!OrreryRowState(hasDestination: true, hasAction: false, current: current).showsChevron)
    }

    /// Draft 128 DataList.tsx:142-143: an explicit choice wins, except on a text row.
    @Test func anExplicitChevronChoiceWins() {
        #expect(OrreryRowState(hasDestination: false, hasAction: true, opens: true).showsChevron)
        #expect(OrreryRowState(hasDestination: true, hasAction: false, current: false, opens: true).showsChevron)
        #expect(!OrreryRowState(hasDestination: true, hasAction: false, opens: false).showsChevron)
        #expect(!OrreryRowState(hasDestination: false, hasAction: false, opens: true).showsChevron)
    }

    /// Renders in every brand at the largest text size. Catches crashes, not looks.
    /// In a plain stack: ImageRenderer is not expected to draw a system List.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func listsRenderAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = VStack {
            OrreryDataList {
                OrreryDataItem(label: "Plan", value: "Team, billed yearly")
                OrreryDataItem(label: "Seats", value: "12 of 20")
                OrreryDataItem(label: "Total", value: "$240.00", isTotal: true)
            }
            OrreryRowList {
                OrreryRow(title: "Northwind Traders", secondary: "Invoice 1042", trailing: "$1,280.00", meta: "Today", action: {})
                OrreryRow(title: "Harbor Supply", current: true, action: {})
                OrreryRow(title: "Kiln")
            }
        }
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view.frame(width: 320).orreryTheme(theme)
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) list \(scheme)")
        }
    }
}
#endif
