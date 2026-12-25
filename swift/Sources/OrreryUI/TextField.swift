import SwiftUI

public extension View {
    /// Orrery's field, for `TextField` and `SecureField`. A modifier, not a style: `TextFieldStyle` cannot be
    /// written outside Apple. Fills with `field`, edges in `field-border`, and draws the `accent` ring while focused.
    /// No glass: fields sit in the content layer. A tap anywhere in the box focuses it, as on the web.
    /// The web Field's label, hint and error are the caller's: the label a `TextField` is given is its name to
    /// VoiceOver, and disappears from view once there is text.
    func orreryField() -> some View {
        modifier(OrreryFieldModifier())
    }
}

private struct OrreryFieldModifier: ViewModifier {
    @Environment(\.orreryTheme) private var theme
    @Environment(\.colorSchemeContrast) private var contrast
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
            // A plain field takes a tap on its line of text alone. The fill behind it takes the rest of the box, so the
            // padding is not dead and the field's own taps (caret, selection) stay its own.
            .background {
                shape.fill(theme.colors.field)
                    .onTapGesture { focused = true }
                    .accessibilityHidden(true)
            }
            .overlay {
                shape.strokeBorder(theme.colors.edge(theme.colors.fieldBorder, contrast), lineWidth: theme.border.lineWidth)
            }
            .overlay {
                if focused {
                    RoundedRectangle(cornerRadius: theme.radius.control + ring, style: .continuous)
                        .strokeBorder(theme.colors.accentLine, lineWidth: ring)
                        .padding(-ring)
                }
            }
            .focusEffectDisabled()
    }
}
