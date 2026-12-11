import SwiftUI
import Testing
@testable import OrreryUI

/// Every control in every brand and both appearances renders. Catches crashes, not looks.
@MainActor @Suite struct SmokeTests {
    static let controls: [(String, AnyView)] = [
        ("button", AnyView(HStack {
            Button("Primary") {}.buttonStyle(.orrery(.primary))
            Button("Secondary") {}.buttonStyle(.orrery(.secondary, size: .s))
            Button("Quiet") {}.buttonStyle(.orrery(.quiet))
        })),
        ("toggle", AnyView(Toggle("On", isOn: .constant(true)).toggleStyle(.orrery))),
        ("field", AnyView(TextField("Name", text: .constant("Ada")).orreryField())),
        ("picker", AnyView(Picker("Orbit", selection: .constant(1)) { Text("Low").tag(1); Text("High").tag(2) }.orreryPicker())),
        ("menu", AnyView(Menu("Actions") { Button("Rename") {} }.orreryMenu(.secondary))),
        ("sheet", AnyView(Text("Host").orrerySheet(isPresented: .constant(false)) { Text("Sheet") })),
        ("badge", AnyView(HStack { OrreryBadge("Beta"); OrreryBadge("New", tone: .strong) })),
    ]

    @Test(arguments: OrreryTheme.all.map(\.id))
    func everyControlRenders(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for (name, view) in Self.controls {
            for scheme in [ColorScheme.light, .dark] {
                let renderer = ImageRenderer(content: view.padding().orreryTheme(theme).environment(\.colorScheme, scheme))
                #expect(renderer.cgImage != nil, "\(id) \(name) \(scheme)")
            }
        }
    }
}
