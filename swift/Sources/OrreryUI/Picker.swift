import SwiftUI

public extension View {
    /// Orrery's picker: keeps the native style (`.menu` by default, `.segmented` when the caller sets it)
    /// and adds the brand's `selected` tint and body font. The popup is never redrawn.
    /// A modifier, not a style: `PickerStyle` cannot be written outside Apple.
    func orreryPicker() -> some View {
        modifier(OrreryPickerModifier())
    }
}

private struct OrreryPickerModifier: ViewModifier {
    @Environment(\.orreryTheme) private var theme

    func body(content: Content) -> some View {
        content
            .tint(theme.colors.selected)
            .font(theme.typography.body.font(relativeTo: .body))
    }
}
