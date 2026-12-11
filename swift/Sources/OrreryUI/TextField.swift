import SwiftUI

public extension View {
    /// Orrery's field, for `TextField` and `SecureField`. A modifier, not a style: `TextFieldStyle` cannot be
    /// written outside Apple. Fills with `field`, edges in `field-border`, and draws the `accent` ring while focused.
    /// No glass: fields sit in the content layer.
    func orreryField() -> some View {
        modifier(OrreryFieldModifier())
    }
}

private struct OrreryFieldModifier: ViewModifier {
    @Environment(\.orreryTheme) private var theme
    @FocusState private var focused: Bool

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: theme.radius.control, style: .continuous)
        let ring = theme.border.ringWidth
        content
            .textFieldStyle(.plain)
            .focused($focused)
            .font(theme.typography.body.font(relativeTo: .body))
            .foregroundStyle(theme.colors.text)
            .padding(.horizontal, theme.spacing.space12)
            .padding(.vertical, theme.spacing.space8)
            #if os(iOS)
            .frame(minHeight: theme.hitTarget)
            #endif
            .background(shape.fill(theme.colors.field))
            .overlay(shape.strokeBorder(theme.colors.fieldBorder, lineWidth: theme.border.lineWidth))
            .overlay {
                if focused {
                    RoundedRectangle(cornerRadius: theme.radius.control + ring, style: .continuous)
                        .strokeBorder(theme.colors.accent, lineWidth: ring)
                        .padding(-ring)
                }
            }
            .focusEffectDisabled()
    }
}
