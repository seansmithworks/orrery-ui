import SwiftUI

/// Orrery's toggle: the system switch (or macOS checkbox), tinted with the brand's `selected` role.
/// The thumb stays system white: `on-selected` has no native hook.
public struct OrreryToggleStyle: ToggleStyle {
    public enum Kind: Sendable {
        case `switch`
        #if os(macOS)
        case checkbox
        #endif
    }

    let kind: Kind

    public init(_ kind: Kind = .switch) { self.kind = kind }

    public func makeBody(configuration: Configuration) -> some View {
        OrreryToggle(configuration: configuration, kind: kind)
    }
}

public extension ToggleStyle where Self == OrreryToggleStyle {
    /// `.toggleStyle(.orrery)`
    static var orrery: OrreryToggleStyle { OrreryToggleStyle() }
    /// `.toggleStyle(.orrery(.checkbox))` on macOS.
    static func orrery(_ kind: OrreryToggleStyle.Kind) -> OrreryToggleStyle { OrreryToggleStyle(kind) }
}

private struct OrreryToggle: View {
    @Environment(\.orreryTheme) private var theme
    let configuration: ToggleStyleConfiguration
    let kind: OrreryToggleStyle.Kind

    var body: some View {
        styled
            .tint(theme.colors.selected)
            .font(theme.typography.body.font(relativeTo: .body))
            .foregroundStyle(theme.colors.text)
    }

    @ViewBuilder private var styled: some View {
        switch kind {
        case .switch: Toggle(configuration).toggleStyle(.switch)
        #if os(macOS)
        case .checkbox: Toggle(configuration).toggleStyle(.checkbox)
        #endif
        }
    }
}
