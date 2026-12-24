import Foundation
import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_MOTION
/// Waits for motion; spec in docs/plans/swift-parts/motion.md. Not run until the flag is removed.
///
/// Expects:
///   enum OrreryMotionJob: String, CaseIterable, Sendable { case enter, exit, shift, release, count, shareOpen, shareClose }
///   enum OrrerySpringName: String, CaseIterable, Sendable   // raw values are the token names, such as "iris-snap"
///       { case irisOpen, irisClose, irisSharedOpen, irisSharedClose, irisSnap; var spring: OrrerySpring { get } }
///   enum OrreryMotionPlan: Equatable, Sendable { case spring(OrrerySpringName), fade(seconds: Double), instant }
///   struct OrreryMotion: Sendable {
///       enum Setting: Sendable { case user, always, never }
///       enum Cause: CaseIterable, Sendable { case pointer, key, assistive }
///       init(setting: Setting = .user, systemReduces: Bool)
///       func plan(_ job: OrreryMotionJob, cause: Cause = .pointer) -> OrreryMotionPlan
///       func pagePlan(cause: Cause = .pointer) -> OrreryMotionPlan
///       func enterTravel(_ theme: OrreryTheme, cause: Cause = .pointer) -> CGFloat
///       static func startSpeed(_ pointsPerSecond: Double, from: Double, to: Double) -> Double
///   }
///   struct OrreryCountPath: Sendable {
///       init(from: Double, to: Double, fractionDigits: Int, isCurrency: Bool = false)
///       var counts: Bool { get }                     // false: draw the total at once
///       func drawn(_ latest: Double) -> Double?      // nil: draw the total itself, in its full format
///   }
///   struct OrreryCount: View {
///       init(_ value: Double, format: FloatingPointFormatStyle<Double> = .number)
///       init(_ value: Double, format: FloatingPointFormatStyle<Double>.Currency)     // its own type, so its own init
///   }
@MainActor @Suite struct MotionTests {
    static let repo = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../../..").standardized
    static let moving = OrreryMotion(systemReduces: false)
    static let reduced = OrreryMotion(systemReduces: true)

    /// roles.ts:32-46, read from disk, so a re-dialed pairing on the web fails here until Swift follows.
    @Test func everyJobMatchesTheWeb() throws {
        let source = try String(contentsOf: Self.repo.appending(path: "packages/motion/src/roles.ts"), encoding: .utf8)
        let pairs = source.matches(of: #/(\w+): \{ spring: "([a-z-]+)", reduced: "([a-z]+)" \}/#)
        #expect(Set(pairs.map { String($0.1) }) == Set(OrreryMotionJob.allCases.map(\.rawValue)))
        for pair in pairs {
            let job = try #require(OrreryMotionJob(rawValue: String(pair.1)))
            let name = try #require(OrrerySpringName(rawValue: String(pair.2)))
            #expect(Self.moving.plan(job) == .spring(name), "\(job)")
            let still: OrreryMotionPlan = pair.3 == "fade" ? .fade(seconds: 0.2) : .instant
            #expect(Self.reduced.plan(job) == still, "\(job) reduced")
        }
    }

    /// Each name carries its own generated numbers: no two crossed (roles.ts:12-18).
    @Test func everySpringNameCarriesItsOwnNumbers() {
        typealias Generated = OrreryTokens.Orrery.Springs
        let expected: [OrrerySpringName: OrrerySpring] = [
            .irisOpen: Generated.irisOpen, .irisClose: Generated.irisClose, .irisSharedOpen: Generated.irisSharedOpen,
            .irisSharedClose: Generated.irisSharedClose, .irisSnap: Generated.irisSnap,
        ]
        #expect(expected.count == OrrerySpringName.allCases.count)
        for (name, spring) in expected {
            #expect([name.spring.mass, name.spring.stiffness, name.spring.damping] == [spring.mass, spring.stiffness, spring.damping], "\(name)")
        }
    }

    /// press.ts:3-6 and 51-56, and the data-orr-still block of springs.css: a key outranks the reduced fade too.
    @Test(arguments: OrreryMotionJob.allCases)
    func nothingAnimatesOnAKeyOrAnAssistivePress(_ job: OrreryMotionJob) {
        for motion in [Self.moving, Self.reduced] {
            #expect(motion.plan(job, cause: .key) == .instant)
            #expect(motion.plan(job, cause: .assistive) == .instant)
        }
    }

    /// MoveRoot.tsx:72-73.
    @Test func theSettingOverridesTheSystemBothWays() {
        #expect(OrreryMotion(setting: .always, systemReduces: false).plan(.enter) == .fade(seconds: 0.2))
        #expect(OrreryMotion(setting: .never, systemReduces: true).plan(.enter) == .spring(.irisSharedOpen))
    }

    /// springs.css, --orr-move-enter-travel: a reduced or keyed arrival does not travel.
    @Test func arrivalTravelsOnlyWhenItSprings() {
        #expect(Self.moving.enterTravel(.orrery) == OrreryTheme.orrery.spacing.space8)
        #expect(Self.reduced.enterTravel(.orrery) == 0)
        #expect(Self.moving.enterTravel(.orrery, cause: .key) == 0)
    }

    /// springs.css: reduced motion keeps the page dissolve, a key drops it (PageChange.tsx:28-34).
    @Test func thePageDissolvesUnlessAKeyChangedIt() {
        #expect(Self.moving.pagePlan() == .fade(seconds: 0.2))
        #expect(Self.reduced.pagePlan() == .fade(seconds: 0.2))
        for motion in [Self.moving, Self.reduced] {
            #expect(motion.pagePlan(cause: .key) == .instant)
            #expect(motion.pagePlan(cause: .assistive) == .instant)
        }
    }

    /// Web speed is points per second; SwiftUI's is a share of the distance left. No distance gives 0, not infinity.
    @Test func startSpeedIsRelativeToTheDistance() {
        #expect(OrreryMotion.startSpeed(400, from: 100, to: 300) == 2)
        #expect(OrreryMotion.startSpeed(400, from: 100, to: 0) == -4)
        #expect(OrreryMotion.startSpeed(400, from: 100, to: 100) == 0)
    }

    /// useCount.ts:85-94: nothing past the total, up or down, whatever the spring does.
    @Test func aCountStopsAtItsTotal() {
        let up = OrreryCountPath(from: 10, to: 20, fractionDigits: 0)
        #expect(up.drawn(14.4) == 14)
        #expect(up.drawn(20.8) == nil)
        // It was falling when it turned around: it may first carry on past where it started.
        #expect(up.drawn(8.2) == 8)
        let down = OrreryCountPath(from: 20, to: 10, fractionDigits: 0)
        #expect(down.drawn(14.4) == 14)
        #expect(down.drawn(9.1) == nil)
    }

    /// useCount.ts:63-64 and 80-81: money counts in whole units, and a change in cents alone does not count.
    @Test func moneyCountsInWholeUnits() {
        let fare = OrreryCountPath(from: 12.25, to: 48.5, fractionDigits: 2, isCurrency: true)
        #expect(fare.counts)
        #expect(fare.drawn(30.77) == 31)
        #expect(!OrreryCountPath(from: 12.25, to: 12.4, fractionDigits: 2, isCurrency: true).counts)
        #expect(OrreryCountPath(from: 12.25, to: 12.4, fractionDigits: 2).counts)
    }

    /// useCount.ts:72-73 and 78-79.
    @Test func aCountNeverDrawsMinusZeroOrChasesInfinity() throws {
        let drawn = try #require(OrreryCountPath(from: 5, to: -3, fractionDigits: 0).drawn(-0.2))
        #expect(drawn == 0 && drawn.sign == .plus)
        #expect(!OrreryCountPath(from: 5, to: .infinity, fractionDigits: 0).counts)
        #expect(!OrreryCountPath(from: .nan, to: 5, fractionDigits: 0).counts)
    }

    /// Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func aCountInASentenceRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = HStack { OrreryCount(1280); Text("trips"); OrreryCount(48.5, format: .currency(code: "USD")) }
        let renderer = ImageRenderer(content: view.padding().orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5))
        #expect(renderer.cgImage != nil, "\(id)")
    }
}
#endif
