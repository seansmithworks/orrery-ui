import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CHECKBOX
/// Waits for checkbox; spec in docs/plans/swift-parts/checkbox.md. Not run until the flag is removed.
///
/// Expects:
/// - `enum OrreryCheckboxMark: Equatable, Sendable { case empty, tick, dash }`
/// - `struct OrreryCheckboxState: Equatable, Sendable`
///   - `init(isOn: Bool = false, isMixed: Bool = false, isEnabled: Bool = true, isRequired: Bool = false)`
///   - `var isOn: Bool`, `var isMixed: Bool`, `var isEnabled: Bool`, `var isRequired: Bool`
///   - `var mark: OrreryCheckboxMark { get }`
///   - `var isMissing: Bool { get }`: a required tick has not been given, so a submit must stop
///   - `func pressed() -> Bool?`: the value a press asks for; nil when the press does nothing.
///     It changes nothing itself: the caller owns the value, as with a binding.
/// - `OrreryToggleStyle.Kind.checkbox` on iOS as well as macOS
@MainActor @Suite struct CheckboxTests {
    /// checkbox.kit.spec.ts:47 and Checkbox.tsx:67.
    @Test func pressAsksForTheOtherValue() {
        #expect(OrreryCheckboxState(isOn: false).pressed() == true)
        #expect(OrreryCheckboxState(isOn: true).pressed() == false)
    }

    /// Checkbox.tsx:62: mixed replaces checked, and a press on a mixed box checks it. A plain `!isOn` fails here.
    @Test func pressOnMixedAlwaysAsksForOn() {
        #expect(OrreryCheckboxState(isOn: false, isMixed: true).pressed() == true)
        #expect(OrreryCheckboxState(isOn: true, isMixed: true).pressed() == true)
    }

    /// checkbox.kit.spec.ts:91: a disabled box does not toggle, whatever it shows.
    @Test func disabledIgnoresAPress() {
        #expect(OrreryCheckboxState(isOn: false, isEnabled: false).pressed() == nil)
        #expect(OrreryCheckboxState(isOn: true, isEnabled: false).pressed() == nil)
        #expect(OrreryCheckboxState(isMixed: true, isEnabled: false).pressed() == nil)
    }

    /// checkbox.css:53 and Checkbox.tsx:26: the dash wins over the tick.
    @Test func mixedShowsTheDashEvenWhenOn() {
        #expect(OrreryCheckboxState(isOn: false).mark == .empty)
        #expect(OrreryCheckboxState(isOn: true).mark == .tick)
        #expect(OrreryCheckboxState(isOn: true, isMixed: true).mark == .dash)
        #expect(OrreryCheckboxState(isOn: false, isMixed: true).mark == .dash)
    }

    /// checkbox.css:90: a disabled box keeps its mark, so its value can still be read.
    @Test func disabledKeepsItsMark() {
        #expect(OrreryCheckboxState(isOn: true, isEnabled: false).mark == .tick)
        #expect(OrreryCheckboxState(isMixed: true, isEnabled: false).mark == .dash)
    }

    /// Checkbox.example.tsx:36: only a required box without its tick stops the submit, and ticking it clears that.
    @Test func requiredIsMissingUntilTicked() {
        var state = OrreryCheckboxState(isRequired: true)
        #expect(state.isMissing)
        state.isOn = true
        #expect(!state.isMissing)
        #expect(!OrreryCheckboxState(isRequired: false).isMissing)
        // Proposed: a box nobody can tick must not block the form for good.
        #expect(!OrreryCheckboxState(isEnabled: false, isRequired: true).isMissing)
    }

    /// Checkbox.tsx:63: a mixed box is not checked, so it does not satisfy a required tick.
    @Test func mixedDoesNotSatisfyRequired() {
        #expect(OrreryCheckboxState(isOn: true, isMixed: true, isRequired: true).isMissing)
    }

    /// Renders off, on, mixed and disabled in every brand at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = VStack(alignment: .leading) {
            Toggle("Also delete its 12 charts", isOn: .constant(false))
            Toggle("I understand this cannot be undone", isOn: .constant(true))
            Toggle("All charts", sources: [Binding.constant(true), Binding.constant(false)], isOn: \.self)
            Toggle("Not available", isOn: .constant(true)).disabled(true)
        }
        .toggleStyle(.orrery(.checkbox))
        .frame(width: 320)
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view
                .orreryTheme(theme)
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) \(scheme)")
        }
    }
}
#endif
