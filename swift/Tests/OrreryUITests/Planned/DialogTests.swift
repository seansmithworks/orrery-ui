import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_DIALOG
/// Waits for dialog; spec in docs/plans/swift-parts/dialog.md. Not run until the flag is removed.
///
/// Expects:
///   enum OrreryDialogForm: Equatable { case confirmation, alert, sheet
///       static func form(hasCustomContent: Bool, startedByPress: Bool, allowsOutsideDismissal: Bool) -> OrreryDialogForm }
///   enum OrreryDialogExit: Equatable { case closeButton(isLoading: Bool), escape, outsidePress }
///   struct OrreryDialogState { init(allowsOutsideDismissal: Bool = true)
///       var isPresented: Bool { get }; mutating func open()
///       @discardableResult mutating func close(_ exit: OrreryDialogExit) -> Bool }   // true only when it closed
///   enum OrreryDialogFocus: Equatable { case opener, fallback
///       static func afterClose(openerIsShown: Bool) -> OrreryDialogFocus }
///   struct OrreryDialogAction { init(_ title: String, role: ButtonRole? = nil)
///       static func returnKeyIndex(in actions: [OrreryDialogAction]) -> Int?
///       static func needsCloseControl(_ actions: [OrreryDialogAction]) -> Bool }
///   struct OrreryDialogContent<Content: View, Actions: View>: View   // what the sheet form shows
///       init(title: String, message: String? = nil, closeLabel: String = "Close",
///            @ViewBuilder content: () -> Content, @ViewBuilder actions: () -> Actions)
///
/// `close` changes the state, and `#expect` cannot take a mutating call, so each result is stored first.
@MainActor @Suite struct DialogTests {
    /// Dialog.tsx:211-213: Escape, an outside press and a close button all close it.
    @Test func everyExitClosesByDefault() {
        for exit in [OrreryDialogExit.escape, .outsidePress, .closeButton(isLoading: false)] {
            var state = OrreryDialogState()
            state.open()
            let closed = state.close(exit)
            #expect(closed, "\(exit)")
            #expect(!state.isPresented, "\(exit)")
        }
    }

    /// Dialog.tsx:41-48 and the catalog: disablePointerDismissal stops the outside press; Escape still closes.
    @Test func refusingOutsideDismissalKeepsEscape() {
        var state = OrreryDialogState(allowsOutsideDismissal: false)
        state.open()
        let closed = state.close(.outsidePress)
        #expect(!closed)
        #expect(state.isPresented)
        let closed2 = state.close(.escape)
        #expect(closed2)
        #expect(!state.isPresented)
    }

    /// Dialog.tsx:153-171: loading is the button's own busy state, so only that button is held.
    @Test func loadingButtonDoesNotCloseButEscapeDoes() {
        var state = OrreryDialogState()
        state.open()
        let closed = state.close(.closeButton(isLoading: true))
        #expect(!closed)
        #expect(state.isPresented)
        let closed2 = state.close(.escape)
        #expect(closed2)
    }

    /// onOpenChange reports a change: a second exit during the closing animation is not a second close.
    @Test func closingTwiceReportsOnce() {
        var state = OrreryDialogState()
        let closed = state.close(.escape)
        #expect(!closed)
        state.open()
        let closed2 = state.close(.escape)
        #expect(closed2)
        let closed3 = state.close(.outsidePress)
        #expect(!closed3)
    }

    /// Dialog.example.tsx:52-56: focus returns to the opener, except when the close removed it.
    @Test func focusFallsBackOnlyWhenTheOpenerIsGone() {
        #expect(OrreryDialogFocus.afterClose(openerIsShown: true) == .opener)
        #expect(OrreryDialogFocus.afterClose(openerIsShown: false) == .fallback)
    }

    /// Proposed in the spec; the web has no default button, so Return must never delete (Dialog.example.tsx:66-77).
    @Test func returnNeverRunsADestructiveAction() {
        let delete = [OrreryDialogAction("Keep orbit", role: .cancel), OrreryDialogAction("Delete orbit", role: .destructive)]
        #expect(OrreryDialogAction.returnKeyIndex(in: delete) == nil)
        let rename = [OrreryDialogAction("Cancel", role: .cancel), OrreryDialogAction("Rename")]
        #expect(OrreryDialogAction.returnKeyIndex(in: rename) == 1)
    }

    /// dialog.catalog.json, a11y: offer a visible way out. A lone confirm button is not one.
    /// For the sheet and alert forms: a confirmation has the system's own way out, an alert adds no cancel.
    @Test func noCancelMeansACloseControlIsNeeded() {
        #expect(OrreryDialogAction.needsCloseControl([]))
        #expect(OrreryDialogAction.needsCloseControl([OrreryDialogAction("Delete orbit", role: .destructive)]))
        #expect(!OrreryDialogAction.needsCloseControl([OrreryDialogAction("Delete orbit", role: .destructive),
                                                       OrreryDialogAction("Keep orbit", role: .cancel)]))
    }

    /// The spec's "Which one to use" table.
    @Test func formFollowsContentThenDismissal() {
        #expect(OrreryDialogForm.form(hasCustomContent: false, startedByPress: true, allowsOutsideDismissal: true) == .confirmation)
        #expect(OrreryDialogForm.form(hasCustomContent: false, startedByPress: true, allowsOutsideDismissal: false) == .alert)
        #expect(OrreryDialogForm.form(hasCustomContent: false, startedByPress: false, allowsOutsideDismissal: true) == .alert)
        #expect(OrreryDialogForm.form(hasCustomContent: true, startedByPress: false, allowsOutsideDismissal: false) == .sheet)
    }

    /// Renders at the largest text size in every brand. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func sheetContentRendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrreryDialogContent(title: "Rename orbit", message: "The new name shows on every chart.") {
            TextField("Name", text: .constant("Kepler")).orreryField()
        } actions: {
            Button("Cancel", role: .cancel) {}.buttonStyle(.orrery(.secondary))
            Button("Rename") {}.buttonStyle(.orrery(.primary))
        }
        let renderer = ImageRenderer(content: view.frame(width: 320).orreryTheme(theme).dynamicTypeSize(.accessibility5))
        #expect(renderer.cgImage != nil, "\(id)")
    }
}
#endif
