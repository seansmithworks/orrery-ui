import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CALLOUT
// Expects:
//   struct OrreryCallout<Content: View>: View {
//       init(_ title: String? = nil, tone: OrreryCalloutTone = .neutral,
//            announcesOnAppear: Bool = false, spokenBody: String? = nil, @ViewBuilder content: () -> Content)
//   }
//   enum OrreryCalloutTone: CaseIterable, Sendable {
//       case neutral, positive, caution, negative
//       /// The status role mixed into fill and edge; nil for neutral, which takes none.
//       func status(in colors: OrreryTheme.Colors) -> Color?
//       /// The color of the title and body.
//       func ink(in colors: OrreryTheme.Colors) -> Color
//   }
//   struct OrreryCalloutWords {
//       init(title: String? = nil, body: String? = nil, announcesOnAppear: Bool = false)   // body: the callout's spokenBody
//       var titleLine: String?      // nil: draw no title line
//       var announcement: String?   // nil: say nothing on appear
//   }

/// Waits for callout; spec in docs/plans/swift-parts/callout.md. Not run until the flag is removed.
@MainActor @Suite struct CalloutTests {
    /// callout.css:43-94: each tone reads its own role, and only neutral reads none.
    @Test(arguments: OrreryTheme.all.map(\.id), ["light", "dark"])
    func eachToneReadsItsOwnRole(_ id: String, _ mode: String) throws {
        let colors = try #require(OrreryTheme.all.first { $0.id == id }).colors
        #expect(OrreryCalloutTone.neutral.status(in: colors) == nil)
        let expected: [(OrreryCalloutTone, Color)] = [
            (.positive, colors.positive), (.caution, colors.caution), (.negative, colors.negative),
        ]
        for (tone, role) in expected {
            let status = try #require(tone.status(in: colors), "\(id) \(tone)")
            #expect(ContractTests.resolve(status, mode) == ContractTests.resolve(role, mode), "\(id) \(tone) \(mode)")
        }
    }

    /// callout.css:5 and 30: words stay in the text role on every tone, so contrast never rests on a status color.
    @Test(arguments: OrreryCalloutTone.allCases)
    func wordsKeepTheTextRole(_ tone: OrreryCalloutTone) {
        for theme in OrreryTheme.all {
            for mode in ["light", "dark"] {
                let ink = ContractTests.resolve(tone.ink(in: theme.colors), mode)
                #expect(ink == ContractTests.resolve(theme.colors.text, mode), "\(theme.id) \(tone) \(mode)")
            }
        }
    }

    /// Callout.tsx:36: a title draws a line. The empty case is a proposed change from the web, see the spec.
    @Test func onlyARealTitleDrawsALine() {
        #expect(OrreryCalloutWords(title: "Sync paused").titleLine == "Sync paused")
        #expect(OrreryCalloutWords().titleLine == nil)
        #expect(OrreryCalloutWords(title: "").titleLine == nil)
    }

    /// callout.catalog.json:51: a static note is silent, whatever it says.
    @Test func aStaticNoteSaysNothing() {
        #expect(OrreryCalloutWords(title: "Sync paused", body: "Sign in again.").announcement == nil)
    }

    /// callout.catalog.json:51: a note that answers an action is read out, title before body.
    @Test func anAnsweringNoteReadsTitleThenBody() throws {
        let words = OrreryCalloutWords(title: "Sync paused", body: "Sign in again.", announcesOnAppear: true)
        let said = try #require(words.announcement)
        let title = try #require(said.range(of: "Sync paused"))
        let body = try #require(said.range(of: "Sign in again."))
        #expect(title.upperBound <= body.lowerBound)
    }

    /// With one part missing the other is still said, alone; with neither there is nothing to say.
    @Test func announcementSkipsWhatIsMissing() {
        #expect(OrreryCalloutWords(body: "Saved.", announcesOnAppear: true).announcement == "Saved.")
        #expect(OrreryCalloutWords(title: "Saved", announcesOnAppear: true).announcement == "Saved")
        #expect(OrreryCalloutWords(announcesOnAppear: true).announcement == nil)
    }

    /// Every tone renders in every brand at the largest text size, with and without a title. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for tone in OrreryCalloutTone.allCases {
            for title in [nil, "Your card expires this month"] as [String?] {
                let view = OrreryCallout(title, tone: tone) {
                    Text("Update it before 31 December so the plan keeps running.")
                    Button("Update card") {}
                }
                .frame(width: 320)
                .dynamicTypeSize(.accessibility5)
                .orreryTheme(theme)
                #expect(ImageRenderer(content: view).cgImage != nil, "\(id) \(tone) \(title ?? "no title")")
            }
        }
    }
}
#endif
