import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_SECTION
/// Waits for section; spec in docs/plans/swift-parts/section.md. Not run until the flag is removed.
///
/// Expects:
///   enum OrrerySectionLevel { case two, three; var heading: AccessibilityHeadingLevel { get } }
///   struct OrrerySectionHeading {
///       init(title: String, name: String? = nil, level: OrrerySectionLevel = .two)
///       var spokenName: String { get }        // the group's name; the heading itself always reads the title
///       var level: OrrerySectionLevel { get }
///   }
///   struct OrrerySectionDivider: Equatable {
///       let width: CGFloat; let gapBelow: CGFloat
///       init?(followsSection: Bool, ruleWidth: CGFloat, layoutGap: CGFloat)      // nil: draw nothing, add no space
///   }
///   enum OrrerySectionLayout {
///       static func actionsGoUnder(title: CGFloat, description: CGFloat?, actions: CGFloat, gap: CGFloat, available: CGFloat) -> Bool
///   }
///   OrrerySection(_ title: String, description: String? = nil, level: OrrerySectionLevel = .two,
///                 @ViewBuilder actions: () -> Actions, @ViewBuilder content: () -> Content)
///   and the same without `actions:`
///   OrrerySectionStack(@ViewBuilder content:)
@MainActor @Suite struct SectionTests {
    /// Section.tsx:34,40: level 2 unless the caller says 3.
    @Test func theHeadingIsLevelTwoUnlessNested() {
        #expect(OrrerySectionHeading(title: "Alerts").level.heading == .h2)
        #expect(OrrerySectionHeading(title: "Alerts", level: .three).level.heading == .h3)
    }

    /// Section.tsx:43: the heading names the group.
    @Test func theTitleNamesTheGroup() {
        #expect(OrrerySectionHeading(title: "Alerts").spokenName == "Alerts")
    }

    /// Section.tsx, aria-labelledby: another name wins, but an empty one does not leave the group unnamed.
    @Test func aGivenNameWinsUnlessItIsEmpty() {
        #expect(OrrerySectionHeading(title: "Alerts", name: "Orbit alerts").spokenName == "Orbit alerts")
        #expect(OrrerySectionHeading(title: "Alerts", name: "").spokenName == "Alerts")
    }

    /// section.css:16: the rule belongs to a section that follows a section, so the first has none.
    @Test func theFirstSectionHasNoRule() {
        #expect(OrrerySectionDivider(followsSection: false, ruleWidth: 1, layoutGap: 16) == nil)
    }

    /// section.css:17-18: a brand with a 0 rule gets no rule and no space for one.
    @Test func aBrandWithNoRuleAddsNoSpace() {
        #expect(OrrerySectionDivider(followsSection: true, ruleWidth: 0, layoutGap: 16) == nil)
    }

    /// section.css:18: a drawn rule, however thin, gets the whole layout gap below it.
    @Test(arguments: [0.5, 1, 2] as [CGFloat])
    func aDrawnRuleKeepsTheFullGapBelow(_ width: CGFloat) throws {
        let divider = try #require(OrrerySectionDivider(followsSection: true, ruleWidth: width, layoutGap: 16))
        #expect(divider.width == width)
        #expect(divider.gapBelow == 16)
    }

    /// section.css:21-27: the row wraps once the title block, the gap and the actions no longer fit.
    @Test func actionsGoUnderWhenTheRowIsFull() {
        #expect(!OrrerySectionLayout.actionsGoUnder(title: 100, description: nil, actions: 84, gap: 16, available: 200))
        #expect(OrrerySectionLayout.actionsGoUnder(title: 100, description: nil, actions: 85, gap: 16, available: 200))
    }

    /// section.css:21-33: the title block is as wide as its wider line. Web rule; spec, Open 2, may change it.
    @Test func aLongDescriptionCountsTowardTheFit() {
        #expect(OrrerySectionLayout.actionsGoUnder(title: 60, description: 180, actions: 80, gap: 16, available: 200))
        #expect(!OrrerySectionLayout.actionsGoUnder(title: 60, description: 40, actions: 80, gap: 16, available: 200))
    }

    /// Renders in every brand at the largest text size, with and without the optional parts. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func sectionsRenderAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrrerySectionStack {
            OrrerySection("Alerts", description: "What reaches you when an orbit changes.") {
                Button("Send a test") {}.buttonStyle(.orrery(.secondary, size: .s))
            } content: {
                Text("Close passes")
            }
            OrrerySection("Digest", level: .three) { Text("Weekly digest") }
        }
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view.frame(width: 320).orreryTheme(theme)
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) section \(scheme)")
        }
    }
}
#endif
