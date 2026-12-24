import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_RADIO
/// Waits for radio; spec in docs/plans/swift-parts/radio.md. Not run until the flag is removed.
///
/// Expects:
/// - `struct OrreryRadioState<Value: Hashable & Sendable>: Equatable, Sendable`
///   - `init(disabled: Set<Value> = [], selection: Value? = nil, isEnabled: Bool = true, isRequired: Bool = false)`
///   - `private(set) var selection: Value?`
///   - `var isMissing: Bool { get }`: a required choice has not been made, so a submit must stop
///   - `mutating func choose(_ value: Value) -> Bool`: true only when the selection changed (`@discardableResult`)
///
/// Arrows, Tab and focus are the system `Picker`'s own, so nothing here tests them. The state cases test a proposed
/// model: a view that ignored it would still pass them.
@MainActor @Suite struct RadioTests {
    typealias State = OrreryRadioState<String>

    /// radio.catalog.json, defaultValue: unset, none is chosen. Starting on the first option fails here.
    @Test func startsWithNothingChosen() {
        #expect(State().selection == nil)
    }

    /// radio.kit.spec.ts:128: choosing one clears the other; choosing it again keeps it and reports no change.
    @Test func choosingAgainKeepsTheChoice() {
        var state = State(selection: "email")
        let changed = state.choose("sms")
        #expect(changed)
        #expect(state.selection == "sms")
        let changedAgain = state.choose("sms")
        #expect(!changedAgain)
        #expect(state.selection == "sms")
    }

    /// radio.kit.spec.ts:167: a disabled option or group cannot be chosen, and a chosen one stays chosen.
    @Test func disabledCannotBeChosen() {
        var option = State(disabled: ["email"], selection: "sms")
        let choseOption = option.choose("email")
        #expect(!choseOption)
        #expect(option.selection == "sms")

        var group = State(selection: "sms", isEnabled: false)
        let choseInGroup = group.choose("email")
        #expect(!choseInGroup)
        #expect(group.selection == "sms")
    }

    /// Radio.example.tsx:33: a required group with nothing chosen stops the submit; a choice clears it.
    @Test func requiredIsMissingUntilChosen() {
        var state = State(isRequired: true)
        #expect(state.isMissing)
        state.choose("none")
        #expect(!state.isMissing)
        #expect(!State().isMissing)
        // Proposed: a group nobody can answer must not block the form for good.
        #expect(!State(isEnabled: false, isRequired: true).isMissing)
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
