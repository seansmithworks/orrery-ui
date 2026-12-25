import Accessibility
import Foundation
import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CHART
/// Waits for chart; spec in docs/plans/swift-parts/chart.md. Not run until the flag is removed.
///
/// Most cases test a proposed model: a view that ignored it would still pass them, and `chartsRender` only catches crashes.
///
/// Expects:
/// ```
/// enum OrreryChartX: Hashable, Sendable { case number(Double), date(Date), label(String) }
/// struct OrreryChartPoint: Equatable, Sendable { let x: Double; let y: Double }   // x: value, seconds since 1970, or position
/// struct OrreryChartRow: Equatable, Sendable { let x: String; let y: String }     // one item, in words
/// struct OrreryChartModel: Sendable {
///     enum Kind: Sendable { case line, bar }
///     init(_ kind: Kind, x: [OrreryChartX]? = nil, y: [Double], yDomain: ClosedRange<Double>? = nil, highlight: Int? = nil)
///     let points: [OrreryChartPoint]
///     let yDomain: ClosedRange<Double>
///     let barBase: Double
///     let showsYAxis: Bool        // y labels and full gridlines; false means only a line at zero
///     let highlighted: OrreryChartPoint?
///     func rows(locale: Locale = .autoupdatingCurrent, timeZone: TimeZone = .gmt,
///               formatX: ((OrreryChartX) -> String)? = nil, formatY: ((Double) -> String)? = nil) -> [OrreryChartRow]
///     @MainActor func descriptor(summary: String, axisTitles: (x: String, y: String),
///                                formatX: ((OrreryChartX) -> String)? = nil, formatY: ((Double) -> String)? = nil) -> AXChartDescriptor
/// }
/// // Both charts also take `axisTitles`, `formatX` and `formatY`, all defaulting to nil, and pass them to `descriptor`.
/// struct OrreryLineChart: View { init(_ model: OrreryChartModel, summary: String, area: Bool = false,
///                                     xLabels: (String, String)? = nil, yLabels: (String, String)? = nil, ...) }
/// struct OrreryBarChart: View { init(_ model: OrreryChartModel, summary: String,
///                                    xLabels: (String, String)? = nil, yLabels: (String, String)? = nil, ...) }
/// struct OrrerySparkline: View { init(_ values: [Double], summary: String, highlight: Int? = nil) }
/// ```
@MainActor @Suite struct ChartTests {
    static let us = Locale(identifier: "en_US")
    /// Tue Dec 1 2026, 00:00 UTC.
    static let dec1 = Date(timeIntervalSince1970: 1_796_083_200)

    /// geometry.ts:15, 17: numbers sit by value, so a gap in the data is a gap in the line.
    @Test func lineSpacesNumbersByValue() {
        let points = OrreryChartModel(.line, x: [.number(1), .number(2), .number(10)], y: [5, 6, 7]).points
        #expect(points.map(\.x) == [1, 2, 10])
    }

    /// Chart.tsx:248, 264: bars take one even band each, whatever x says.
    @Test func barsAreEvenlySpaced() {
        let points = OrreryChartModel(.bar, x: [.number(1), .number(2), .number(10)], y: [5, 6, 7]).points
        #expect(points.map(\.x) == [0, 1, 2])
    }

    /// geometry.ts:15: strings sit by position, so two days named T stay two places.
    @Test(arguments: [OrreryChartModel.Kind.line, .bar])
    func repeatedNamesKeepTheirOwnPlace(_ kind: OrreryChartModel.Kind) {
        let days = ["M", "T", "W", "T", "F", "S", "S"].map(OrreryChartX.label)
        let points = OrreryChartModel(kind, x: days, y: [1, 2, 3, 4, 5, 6, 7]).points
        #expect(points.map(\.x) == [0, 1, 2, 3, 4, 5, 6])
    }

    /// Chart.tsx:209, 246: a line fills its own range; bars always include zero.
    @Test func onlyBarsIncludeZeroByDefault() {
        #expect(OrreryChartModel(.line, y: [1204, 1688]).yDomain == 1204...1688)
        #expect(OrreryChartModel(.bar, y: [84, 148]).yDomain == 0...148)
        #expect(OrreryChartModel(.bar, y: [-8, -2]).yDomain == -8...0)
    }

    /// geometry.ts:30: a given range is used as given, even where bars would add zero.
    @Test(arguments: [OrreryChartModel.Kind.line, .bar])
    func givenRangeWins(_ kind: OrreryChartModel.Kind) {
        #expect(OrreryChartModel(kind, y: [1204, 1688], yDomain: 1000...1800).yDomain == 1000...1800)
    }

    /// geometry.ts:31, 38: no data and flat data still have a range to draw in, so nothing divides by zero.
    @Test func emptyAndFlatDataKeepASpan() {
        let empty = OrreryChartModel(.line, y: [])
        #expect(empty.yDomain == 0...1)
        #expect(empty.points.isEmpty)
        #expect(OrreryChartModel(.line, y: [7, 7, 7]).yDomain == 6...8)
    }

    /// geometry.ts:38: bars that are all zero run 0 to 1, so nothing hangs below the zero line.
    @Test func allZeroBarsUseZeroToOne() {
        let model = OrreryChartModel(.bar, y: [0, 0, 0])
        #expect(model.yDomain == 0...1)
        #expect(model.barBase == 0)
    }

    /// Chart.tsx:348-376: up to twelve bars with no given range have no y axis; a line, a range or a thirteenth bar do.
    @Test func shortBarChartsHaveNoYAxis() {
        let twelve = [Double](repeating: 3, count: 12)
        #expect(!OrreryChartModel(.bar, y: twelve).showsYAxis)
        #expect(OrreryChartModel(.bar, y: twelve + [3]).showsYAxis)
        #expect(OrreryChartModel(.bar, y: twelve, yDomain: 0...10).showsYAxis)
        #expect(OrreryChartModel(.line, y: twelve).showsYAxis)
    }

    /// Chart.tsx:341: bars start at zero, or at the end of the range nearest it.
    @Test func barsStandOnZeroOrTheNearestEnd() {
        #expect(OrreryChartModel(.bar, y: [-4, 9]).barBase == 0)
        #expect(OrreryChartModel(.bar, y: [1200], yDomain: 1000...1800).barBase == 1000)
        #expect(OrreryChartModel(.bar, y: [-5], yDomain: -10 ... -2).barBase == -2)
    }

    /// Chart.tsx:259: an index with no item marks nothing.
    @Test func highlightOutOfRangeMarksNothing() {
        #expect(OrreryChartModel(.line, y: [3, 5, 8], highlight: 2).highlighted == OrreryChartPoint(x: 2, y: 8))
        #expect(OrreryChartModel(.line, y: [3, 5, 8], highlight: 3).highlighted == nil)
        #expect(OrreryChartModel(.line, y: [3, 5, 8], highlight: -1).highlighted == nil)
        #expect(OrreryChartModel(.line, y: [], highlight: 0).highlighted == nil)
    }

    /// Chart.tsx:83-94: days are read in UTC, numbers grouped with at most three decimals.
    @Test func defaultWordsMatchTheWeb() {
        let rows = OrreryChartModel(.line, x: [.date(Self.dec1), .number(1500)], y: [1204, 3.14159]).rows(locale: Self.us)
        #expect(rows == [OrreryChartRow(x: "Dec 1", y: "1,204"), OrreryChartRow(x: "1,500", y: "3.142")])
    }

    /// Chart.tsx:202: with no x, an item is named by its place, counted from one. A caller's own words win.
    @Test func rowsCountFromOneAndTakeTheCallersFormat() {
        let model = OrreryChartModel(.bar, y: [0.5, 0.75])
        #expect(model.rows(locale: Self.us).map(\.x) == ["1", "2"])
        #expect(model.rows(locale: Self.us, formatY: { "\(Int($0 * 100)) percent" }).map(\.y) == ["50 percent", "75 percent"])
    }

    /// Chart.tsx:190-209: every point can be reached without sight; the audio graph stands in for the hidden table.
    @Test func audioGraphCarriesEveryPoint() throws {
        let titles = (x: "Day", y: "Visitors")
        let line = OrreryChartModel(.line, y: [3, 5, 8]).descriptor(summary: "Up from 3 to 8", axisTitles: titles,
                                                                              formatY: { "\(Int($0)) visits" })
        let series = try #require(line.series.first)
        #expect(line.summary == "Up from 3 to 8")
        #expect(line.xAxis.title == "Day")
        #expect(line.yAxis?.title == "Visitors")
        #expect(line.yAxis?.valueDescriptionProvider(5) == "5 visits")
        #expect(series.dataPoints.map { $0.yValue?.number } == [3, 5, 8])
        #expect(series.isContinuous)

        let bars = OrreryChartModel(.bar, y: [3, 5, 8]).descriptor(summary: "Up", axisTitles: titles)
        #expect(bars.series.first?.isContinuous == false)
    }

    /// Renders in every brand at the largest text size, with awkward data. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func chartsRender(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let views: [(String, AnyView)] = [
            ("line", AnyView(OrreryLineChart(OrreryChartModel(.line, y: [3, 5, 8], highlight: 2), summary: "Up", area: true,
                                             xLabels: ("Dec 1", "Dec 12"), yLabels: ("1,000", "1,800")))),
            ("one point", AnyView(OrreryLineChart(OrreryChartModel(.line, y: [3], highlight: 0), summary: "One"))),
            ("empty", AnyView(OrreryLineChart(OrreryChartModel(.line, y: []), summary: "None yet"))),
            ("bars", AnyView(OrreryBarChart(OrreryChartModel(.bar, y: [-4, 0, 9], highlight: 2), summary: "Best at 9"))),
            ("sparkline", AnyView(OrrerySparkline([4, 6, 5], summary: "Up from 4 to 5", highlight: 2))),
        ]
        for (name, view) in views {
            let sized = view.frame(width: 320).orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
            #expect(ImageRenderer(content: sized).cgImage != nil, "\(id) \(name)")
        }
    }
}
#endif
