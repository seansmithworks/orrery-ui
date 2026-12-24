import SwiftUI
@_exported import OrreryTokens

public extension EnvironmentValues {
    /// The brand every Orrery control reads. Set it with `.orreryTheme(_:)`.
    @Entry var orreryTheme: OrreryTheme = .orrery
}

public extension View {
    /// Draws this view tree in a brand: every Orrery control below reads it, native controls take its accent as tint,
    /// and a single-mode brand (solar) fixes the appearance.
    func orreryTheme(_ theme: OrreryTheme) -> some View {
        modifier(OrreryThemeModifier(theme: theme))
    }
}

extension OrreryTheme.Colors {
    /// The color of an edge the package draws itself: its own role, or `text` under Increase Contrast. System controls
    /// answer that setting on their own; a hand-drawn edge has to ask.
    func edge(_ role: Color, _ contrast: ColorSchemeContrast) -> Color {
        contrast == .increased ? text : role
    }
}

private struct OrreryThemeModifier: ViewModifier {
    let theme: OrreryTheme

    func body(content: Content) -> some View {
        if let scheme = theme.fixedScheme {
            content
                .environment(\.orreryTheme, theme)
                .tint(theme.colors.accent)
                .environment(\.colorScheme, scheme)
                .preferredColorScheme(scheme)
        } else {
            content
                .environment(\.orreryTheme, theme)
                .tint(theme.colors.accent)
        }
    }
}
