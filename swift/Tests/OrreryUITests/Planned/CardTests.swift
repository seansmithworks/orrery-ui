import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CARD
// Expects:
//   struct OrreryCard<Media: View, Header: View, Content: View, Footer: View>: View
//       init(name: String? = nil, @ViewBuilder content: () -> Content,
//            @ViewBuilder media: () -> Media = { EmptyView() },
//            @ViewBuilder header: () -> Header = { EmptyView() },
//            @ViewBuilder footer: () -> Footer = { EmptyView() })
//   struct OrreryCardAction: Sendable {
//       init(isDestructive: Bool = false, isPrimary: Bool = false, isHidden: Bool = false)
//   }
//   enum OrreryCardFooter {
//       /// Index of the first action pushed to the far end; it and all after it go there. nil: nothing moves.
//       static func farEnd(_ actions: [OrreryCardAction], stacked: Bool = false) -> Int?
//       /// True when the actions are stacked instead of set in a wrapping row.
//       static func stacks(at size: DynamicTypeSize) -> Bool
//   }
//   enum OrreryCardName {
//       /// The VoiceOver group name; nil when the card should add no stop of its own.
//       static func group(_ name: String?) -> String?
//   }

/// Waits for card; spec in docs/plans/swift-parts/card.md. Not run until the flag is removed.
/// The footer cases mirror the last rule of kit/card/card.css in draft 128.
@MainActor @Suite struct CardTests {
    private let save = OrreryCardAction(isPrimary: true)
    private let cancel = OrreryCardAction()
    private let remove = OrreryCardAction(isDestructive: true)

    /// Draft 128, card.css: a destructive action after another action takes the far end.
    @Test func trailingRemoveGoesToTheFarEnd() {
        #expect(OrreryCardFooter.farEnd([save, remove]) == 1)
        #expect(OrreryCardFooter.farEnd([save, cancel, remove]) == 2)
    }

    /// Draft 128, card.css: destructive actions that follow each other move together, in order.
    @Test func trailingRemovesMoveTogether() {
        #expect(OrreryCardFooter.farEnd([save, remove, remove]) == 1)
    }

    /// Draft 128, card.css: ahead of any other action it keeps its place, so the eye and the Tab key agree.
    @Test func removeAheadOfAnotherActionStays() {
        #expect(OrreryCardFooter.farEnd([remove, save]) == nil)
        #expect(OrreryCardFooter.farEnd([save, remove, cancel]) == nil)
        #expect(OrreryCardFooter.farEnd([save, remove, cancel, remove]) == nil)
    }

    /// Draft 128, card.css: it needs something seen before it. Alone, it starts where any action would.
    @Test func removeAloneStays() {
        #expect(OrreryCardFooter.farEnd([remove]) == nil)
        #expect(OrreryCardFooter.farEnd([]) == nil)
        // Proposed: the web sends two or more with nothing else to the far end, see the spec.
        #expect(OrreryCardFooter.farEnd([remove, remove]) == nil)
    }

    /// Draft 128, card.css: hidden actions count neither before nor after.
    @Test func hiddenActionsDoNotCount() {
        let hidden = OrreryCardAction(isHidden: true)
        #expect(OrreryCardFooter.farEnd([hidden, remove]) == nil)
        #expect(OrreryCardFooter.farEnd([save, remove, hidden]) == 1)
    }

    /// Draft 128, card.css: a destructive action that is the primary one is the main action, and stays.
    @Test func primaryRemoveIsTheMainAction() {
        let primaryRemove = OrreryCardAction(isDestructive: true, isPrimary: true)
        #expect(OrreryCardFooter.farEnd([cancel, primaryRemove]) == nil)
        #expect(OrreryCardFooter.farEnd([primaryRemove, remove]) == 1)
    }

    /// Proposed for iOS: the footer stacks at accessibility sizes only, and a stack has no far end.
    @Test func stacksOnlyAtAccessibilitySizes() {
        #expect(!OrreryCardFooter.stacks(at: .large))
        #expect(!OrreryCardFooter.stacks(at: .xxxLarge))
        #expect(OrreryCardFooter.stacks(at: .accessibility1))
        #expect(OrreryCardFooter.farEnd([save, remove], stacked: true) == nil)
    }

    /// Card.tsx:37 and card.catalog.json:62: no role of its own, so only a named card is a group. Blank as none is proposed.
    @Test func onlyANamedCardIsAGroup() {
        #expect(OrreryCardName.group("Ada Okafor") == "Ada Okafor")
        #expect(OrreryCardName.group(nil) == nil)
        #expect(OrreryCardName.group("  ") == nil)
    }

    /// Renders in every brand at the largest text size, full and with only a body. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let full = OrreryCard(name: "Orbit 7") {
            Text("Leads the docking checklist and the weekly systems review.")
        } media: {
            Rectangle().frame(height: 80)
        } header: {
            Text("Orbit 7")
        } footer: {
            Button("Save changes") {}
            Button("Remove from crew", role: .destructive) {}
        }
        let bodyOnly = OrreryCard { Text("Only a body") }
        for (name, view) in [("full", AnyView(full)), ("body only", AnyView(bodyOnly))] {
            let sized = view.frame(width: 320).dynamicTypeSize(.accessibility5).orreryTheme(theme)
            #expect(ImageRenderer(content: sized).cgImage != nil, "\(id) \(name)")
        }
    }
}
#endif
