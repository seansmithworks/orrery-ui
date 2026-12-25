import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_POPOVER
/// Waits for popover; spec in docs/plans/swift-parts/popover.md. Not run until the flag is removed.
///
/// Expects:
///   enum OrreryPopoverExit: Equatable, CaseIterable { case closeButton, opener, escape, outsidePress, focusLeft }
///   struct OrreryPopoverState { init(allowsDismissal: Bool = true)
///       var allowsDismissal: Bool { get set }
///       var isPresented: Bool { get }; mutating func pressOpener()   // toggles
///       @discardableResult mutating func close(_ exit: OrreryPopoverExit) -> Bool }   // true only when it closed
///   enum OrreryPopoverSide: Equatable { case top, bottom, left, right, start, end
///       func arrowEdge(in direction: LayoutDirection) -> Edge }   // no side set: no arrowEdge, the system picks
///   enum OrreryPopoverFocus: Equatable { case firstControl, panel, opener, unchanged
///       static func onOpen(byTouch: Bool) -> OrreryPopoverFocus
///       static func afterClose(_ exit: OrreryPopoverExit) -> OrreryPopoverFocus }
///   struct OrreryPopoverContent<Content: View>: View
///       init(title: String, message: String? = nil, @ViewBuilder content: () -> Content)
///
/// `close` changes the state, and `#expect` cannot take a mutating call, so each result is stored first.
@MainActor @Suite struct PopoverTests {
    static func opened(allowsDismissal: Bool = true) -> OrreryPopoverState {
        var state = OrreryPopoverState(allowsDismissal: allowsDismissal)
        state.pressOpener()
        return state
    }

    /// Base docs: a click on the open trigger closes the popover. A plain "set to true" fails here.
    @Test func openerToggles() {
        var state = Self.opened()
        #expect(state.isPresented)
        state.pressOpener()
        #expect(!state.isPresented)
    }

    /// Popover.tsx:133-135: Escape, an outside press. Base docs, Modal: not modal, so focus leaving closes it too.
    @Test func everyExitClosesByDefault() {
        for exit in OrreryPopoverExit.allCases {
            var state = Self.opened()
            let closed = state.close(exit)
            #expect(closed, "\(exit)")
            #expect(!state.isPresented, "\(exit)")
        }
    }

    /// Popover.tsx:20-22 passes `dismissible` through: false refuses three exits, never the opener or a close button.
    @Test func heldOpenRefusesOnlyDismissals() {
        for exit in [OrreryPopoverExit.escape, .outsidePress, .focusLeft] {
            var state = Self.opened(allowsDismissal: false)
            let closed = state.close(exit)
            #expect(!closed, "\(exit)")
            #expect(state.isPresented, "\(exit)")
        }
        for exit in [OrreryPopoverExit.closeButton, .opener] {
            var state = Self.opened(allowsDismissal: false)
            let closed2 = state.close(exit)
            #expect(closed2, "\(exit)")
        }
    }

    /// Dismissal can be refused while text is unsaved and allowed again later, with the panel open throughout.
    @Test func dismissalReturnsOnceTheWorkIsSaved() {
        var state = Self.opened()
        state.allowsDismissal = false
        let closed = state.close(.escape)
        #expect(!closed)
        state.allowsDismissal = true
        let closed2 = state.close(.escape)
        #expect(closed2)
    }

    /// onOpenChange reports a change: closing what is closed is not one.
    @Test func closingWhenClosedReportsNothing() {
        var state = OrreryPopoverState()
        let closed = state.close(.outsidePress)
        #expect(!closed)
        #expect(!state.isPresented)
    }

    /// popover.catalog.json, side: left and right are physical, start and end follow the text.
    /// Edge.leading turns with the layout, so left and right have to turn the other way.
    @Test func sidesMapToEdgesInBothDirections() {
        #expect(OrreryPopoverSide.bottom.arrowEdge(in: .leftToRight) == .bottom)
        #expect(OrreryPopoverSide.top.arrowEdge(in: .rightToLeft) == .top)
        #expect(OrreryPopoverSide.left.arrowEdge(in: .leftToRight) == .leading)
        #expect(OrreryPopoverSide.left.arrowEdge(in: .rightToLeft) == .trailing)
        #expect(OrreryPopoverSide.right.arrowEdge(in: .leftToRight) == .trailing)
        #expect(OrreryPopoverSide.right.arrowEdge(in: .rightToLeft) == .leading)
        #expect(OrreryPopoverSide.start.arrowEdge(in: .rightToLeft) == .leading)
        #expect(OrreryPopoverSide.end.arrowEdge(in: .rightToLeft) == .trailing)
    }

    /// Base docs, Focus: a touch opens onto the panel so no on-screen keyboard appears.
    @Test func touchDoesNotFocusAField() {
        #expect(OrreryPopoverFocus.onOpen(byTouch: true) == .panel)
        #expect(OrreryPopoverFocus.onOpen(byTouch: false) == .firstControl)
    }

    /// Popover.tsx:135: focus returns to the trigger. When focus left by itself, pulling it back would trap the person.
    @Test func focusReturnsUnlessItLeftByItself() {
        #expect(OrreryPopoverFocus.afterClose(.escape) == .opener)
        #expect(OrreryPopoverFocus.afterClose(.closeButton) == .opener)
        #expect(OrreryPopoverFocus.afterClose(.opener) == .opener)
        #expect(OrreryPopoverFocus.afterClose(.focusLeft) == .unchanged)
    }

    /// Renders at the largest text size in every brand. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func contentRendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrreryPopoverContent(title: "Share this chart", message: "Anyone with the link can view it. They cannot edit it.") {
            Button("Done") {}.buttonStyle(.orrery(.primary))
        }
        let renderer = ImageRenderer(content: view.frame(width: 288).orreryTheme(theme).dynamicTypeSize(.accessibility5))
        #expect(renderer.cgImage != nil, "\(id)")
    }
}
#endif
