import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_RADIO
/// Waits for radio; spec in docs/plans/swift-parts/radio.md. Not run until the flag is removed.
///
/// Expects:
/// - `struct OrreryRadioState<Value: Hashable & Sendable>: Equatable, Sendable`
///   - `init(options: [Value], disabled: Set<Value> = [], selection: Value? = nil, isEnabled: Bool = true, isRequired: Bool = false)`
///   - `private(set) var selection: Value?`
///   - `var isMissing: Bool { get }`: a required choice has not been made, so a submit must stop
///   - `var focusStop: Value? { get }`: where Tab enters the group; nil when it cannot be entered
///   - `mutating func choose(_ value: Value) -> Bool`: true only when the selection changed (`@discardableResult`)
///   - `mutating func move(from value: Value, by step: Int) -> Value?`: an arrow key, step 1 or -1; chooses the
///     next enabled option, wrapping, and returns it (`@discardableResult`)
@MainActor @Suite struct RadioTests {
    typealias State = OrreryRadioState<String>
    static let options = ["email", "sms", "none"]

    /// radio.catalog.json, defaultValue: unset, none is chosen. Starting on the first option fails here.
    @Test func startsWithNothingChosen() {
        #expect(State(options: Self.options).selection == nil)
    }

    /// radio.kit.spec.ts:112: choosing one clears the other; choosing it again keeps it and reports no change.
    @Test func choosingAgainKeepsTheChoice() {
        var state = State(options: Self.options, selection: "email")
        let changed = state.choose("sms")
        #expect(changed)
        #expect(state.selection == "sms")
        let changedAgain = state.choose("sms")
        #expect(!changedAgain)
        #expect(state.selection == "sms")
    }

    /// radio.kit.spec.ts:70: arrows move and select, and wrap at both ends.
    @Test func arrowsChooseAndWrap() {
        var state = State(options: Self.options, selection: "sms")
        let down = state.move(from: "sms", by: 1)
        #expect(down == "none")
        #expect(state.selection == "none")
        let past = state.move(from: "none", by: 1)
        #expect(past == "email")
        #expect(state.selection == "email")
        let back = state.move(from: "email", by: -1)
        #expect(back == "none")
        #expect(state.selection == "none")
    }

    /// radio.kit.spec.ts:193: arrows skip a disabled option, also across the wrap.
    @Test func arrowsSkipADisabledOption() {
        var state = State(options: Self.options, disabled: ["email"], selection: "sms")
        let up = state.move(from: "sms", by: -1)
        #expect(up == "none")
        #expect(state.selection == "none")
        let down = state.move(from: "none", by: 1)
        #expect(down == "sms")
        #expect(state.selection == "sms")
    }

    /// radio.kit.spec.ts:166: a disabled option or group cannot be chosen, and a chosen one stays chosen.
    @Test func disabledCannotBeChosen() {
        var option = State(options: Self.options, disabled: ["email"], selection: "sms")
        let choseOption = option.choose("email")
        #expect(!choseOption)
        #expect(option.selection == "sms")

        var group = State(options: Self.options, selection: "sms", isEnabled: false)
        let choseInGroup = group.choose("email")
        let moved = group.move(from: "sms", by: 1)
        #expect(!choseInGroup)
        #expect(moved == nil)
        #expect(group.selection == "sms")
    }

    /// radio.kit.spec.ts:50: Tab enters at the chosen option, else the first enabled one; a disabled group has no stop.
    @Test func tabEntersAtTheChoiceOrTheFirstEnabled() {
        #expect(State(options: Self.options, selection: "none").focusStop == "none")
        #expect(State(options: Self.options).focusStop == "email")
        #expect(State(options: Self.options, disabled: ["email"]).focusStop == "sms")
        #expect(State(options: Self.options, selection: "sms", isEnabled: false).focusStop == nil)
    }

    /// Radio.example.tsx:33: a required group with nothing chosen stops the submit; a choice clears it.
    @Test func requiredIsMissingUntilChosen() {
        var state = State(options: Self.options, isRequired: true)
        #expect(state.isMissing)
        state.choose("none")
        #expect(!state.isMissing)
        #expect(!State(options: Self.options).isMissing)
        // Proposed: a group nobody can answer must not block the form for good.
        #expect(!State(options: Self.options, isEnabled: false, isRequired: true).isMissing)
    }

    /// Renders a chosen, an empty and a disabled group in every brand at the largest text size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = VStack(alignment: .leading) {
            Self.group(.constant("sms"))
            Self.group(.constant(nil))
            Self.group(.constant("sms")).disabled(true)
        }
        .frame(width: 320)
        for scheme in [ColorScheme.light, .dark] {
            let renderer = ImageRenderer(content: view
                .orreryTheme(theme)
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, .accessibility5))
            #expect(renderer.cgImage != nil, "\(id) \(scheme)")
        }
    }

    private static func group(_ selection: Binding<String?>) -> some View {
        let picker = Picker("Alerts for Orbit 7", selection: selection) {
            Text("Email").tag(Optional("email"))
            Text("Text message").tag(Optional("sms"))
            Text("Do not alert me").tag(Optional("none"))
        }
        .orreryPicker()
        #if os(macOS)
        return picker.pickerStyle(.radioGroup)
        #else
        return picker.pickerStyle(.inline)
        #endif
    }
}
#endif
