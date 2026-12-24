import SwiftUI

/// Orrery's button: the system glass button, tinted and shaped by the brand.
/// Variants match `kit/button/button.catalog.json`, but the default does not: primary here, secondary on the web.
/// The web also has a size l, a `negative` tone and a loading state; none is here yet. `role: .destructive` gets no
/// Orrery look, so the label has to name what goes ("Delete project").
/// `kit/catalog/swift.test.ts` compares the variants, sizes and tones, and lists the known differences.
public struct OrreryButtonStyle: PrimitiveButtonStyle {
    public enum Variant: Sendable { case primary, secondary, quiet }
    public enum Size: Sendable { case m, s }

    let variant: Variant
    let size: Size

    public init(_ variant: Variant = .primary, size: Size = .m) {
        self.variant = variant
        self.size = size
    }

    public func makeBody(configuration: Configuration) -> some View {
        OrreryButton(configuration: configuration, variant: variant, size: size)
    }
}

public extension PrimitiveButtonStyle where Self == OrreryButtonStyle {
    /// `.buttonStyle(.orrery(.secondary, size: .s))`
    static func orrery(_ variant: OrreryButtonStyle.Variant = .primary, size: OrreryButtonStyle.Size = .m) -> OrreryButtonStyle {
        OrreryButtonStyle(variant, size: size)
    }
}

/// Decision 1, button shape. Strawman: the brand's control radius, so web and Apple match
/// (6 in orrery, square in riot). The alternative is the system capsule for every brand: return `.capsule`.
enum OrreryButtonShape {
    static func shape(_ theme: OrreryTheme) -> ButtonBorderShape {
        .roundedRectangle(radius: theme.radius.control)
    }
}

private struct OrreryButton: View {
    @Environment(\.orreryTheme) private var theme
    let configuration: PrimitiveButtonStyleConfiguration
    let variant: OrreryButtonStyle.Variant
    let size: OrreryButtonStyle.Size

    var body: some View {
        Button(role: configuration.role, action: configuration.trigger) {
            configuration.label.foregroundStyle(variant == .primary ? theme.colors.onAccent : theme.colors.text)
        }
        .modifier(OrreryButtonChrome(variant: variant, size: size))
    }
}

/// The branded look of a button, on anything the system draws as one: a `Button`, or a `Menu` in `.menuStyle(.button)`.
/// primary: prominent glass in `accent` with `on-accent` ink; secondary: glass with `text` ink; quiet: borderless.
struct OrreryButtonChrome: ViewModifier {
    @Environment(\.orreryTheme) private var theme
    let variant: OrreryButtonStyle.Variant
    let size: OrreryButtonStyle.Size

    func body(content: Content) -> some View {
        styled(content)
            .buttonBorderShape(OrreryButtonShape.shape(theme))
            .controlSize(size == .m ? .regular : .small)
            .font(theme.typography.body.font(relativeTo: .body))
    }

    @ViewBuilder private func styled(_ content: Content) -> some View {
        switch variant {
        case .primary: content.buttonStyle(.glassProminent).tint(theme.colors.accent).foregroundStyle(theme.colors.onAccent)
        case .secondary: content.buttonStyle(.glass).foregroundStyle(theme.colors.text)
        case .quiet: content.buttonStyle(.borderless).foregroundStyle(theme.colors.text)
        }
    }
}
