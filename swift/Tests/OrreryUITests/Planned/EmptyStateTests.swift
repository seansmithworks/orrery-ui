import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_EMPTY_STATE
/// Waits for empty state; spec in docs/plans/swift-parts/empty-state.md. Not run until the flag is removed.
///
/// Expects (proposals):
///   enum OrreryEmptyStateKind: Sendable, CaseIterable { case first, noMatches, error }
///   struct OrreryEmptyStateContent: Sendable {
///     enum Part: Equatable, Sendable { case sign, title, description, actions }
///     init(_ kind: OrreryEmptyStateKind, title: String, description: String? = nil, hasActions: Bool = false)
///     var drawn: [Part] { get }    // top to bottom
///     var spoken: [Part] { get }   // what VoiceOver meets, in order
///     nonisolated static func stacksActions(width: CGFloat, typeSize: DynamicTypeSize) -> Bool
///   }
///   struct OrreryEmptyState<Actions: View>: View {
///     init(_ kind: OrreryEmptyStateKind, title: String, description: String? = nil,
///       headingLevel: AccessibilityHeadingLevel = .h2, @ViewBuilder actions: () -> Actions)
///   }
///   extension OrreryEmptyState where Actions == EmptyView { /* the same init with no actions */ }
/// The state cases test a proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct EmptyStateTests {
    private func height(_ view: some View) throws -> Int {
        try #require(ImageRenderer(content: view.frame(width: 320)).cgImage).height
    }

    /// EmptyState.tsx:50-52, emptystate.test.tsx:31.
    @Test func onlyAnErrorDrawsASign() {
        for kind in OrreryEmptyStateKind.allCases {
            let content = OrreryEmptyStateContent(kind, title: "Nothing")
            #expect(content.drawn.contains(.sign) == (kind == .error), "\(kind)")
        }
    }

    /// emptystate.test.tsx:37. The sign is never read, so an error reads like any other kind.
    @Test func theSignIsNotRead() {
        for kind in OrreryEmptyStateKind.allCases {
            let content = OrreryEmptyStateContent(kind, title: "Nothing", description: "A line.", hasActions: true)
            #expect(content.spoken == [.title, .description, .actions], "\(kind)")
        }
    }

    /// EmptyState.tsx:50-59, emptystate.test.tsx:40.
    @Test func partsNotGivenAreNotDrawn() {
        #expect(OrreryEmptyStateContent(.noMatches, title: "No matches").drawn == [.title])
        #expect(OrreryEmptyStateContent(.noMatches, title: "No matches", description: "Check it.").drawn == [.title, .description])
        #expect(OrreryEmptyStateContent(.first, title: "None yet", hasActions: true).drawn == [.title, .actions])
        #expect(OrreryEmptyStateContent(.error, title: "Did not load", description: "It dropped.", hasActions: true).drawn
            == [.sign, .title, .description, .actions])
    }

    /// emptystate.css:53-59. It goes by the state's own width: under 440 stacks, 440 does not.
    @Test func actionsStackByTheStatesOwnWidth() {
        #expect(OrreryEmptyStateContent.stacksActions(width: 439, typeSize: .large))
        #expect(!OrreryEmptyStateContent.stacksActions(width: 440, typeSize: .large))
        #expect(!OrreryEmptyStateContent.stacksActions(width: 900, typeSize: .xxxLarge))
    }

    /// Proposed for Apple, not from the web.
    @Test func actionsAlwaysStackAtAccessibilitySizes() {
        #expect(OrreryEmptyStateContent.stacksActions(width: 900, typeSize: .accessibility1))
    }

    /// EmptyState.tsx:57-59. An empty actions builder leaves no gap where the row would be.
    @Test func noActionsLeavesNoGap() throws {
        let without = try height(OrreryEmptyState(.noMatches, title: "No matches"))
        let empty = try height(OrreryEmptyState(.noMatches, title: "No matches") { EmptyView() })
        let with = try height(OrreryEmptyState(.noMatches, title: "No matches") { Button("Clear search") {} })
        #expect(empty == without)
        #expect(with > without)
    }

    /// EmptyState.tsx:20. The heading level changes what is read, never the size.
    @Test func theHeadingLevelDoesNotChangeTheSize() throws {
        let two = try height(OrreryEmptyState(.first, title: "No invoices yet", headingLevel: .h2) { EmptyView() })
        let four = try height(OrreryEmptyState(.first, title: "No invoices yet", headingLevel: .h4) { EmptyView() })
        #expect(two == four)
    }

    /// emptystate.css:17. A long title wraps: it is taller than a short one, not cut to one line.
    @Test func aLongTitleWraps() throws {
        let short = try height(OrreryEmptyState(.noMatches, title: "No matches"))
        let long = try height(OrreryEmptyState(.noMatches, title: String(repeating: "No crew match this search. ", count: 6)))
        #expect(long > short)
    }

    /// Renders in every brand at the largest type size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTypeSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for kind in OrreryEmptyStateKind.allCases {
            let view = OrreryEmptyState(kind, title: "Invoices did not load", description: "Nothing was lost.") {
                Button("Try again") {}.buttonStyle(.orrery(.secondary))
            }
            .frame(width: 320).orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
            #expect(ImageRenderer(content: view).cgImage != nil, "\(id) \(kind)")
        }
    }
}
#endif
