import SwiftUI

/// A small label on a shape: the one Orrery control drawn by hand, because SwiftUI has no standalone badge.
/// For list rows, tab items and toolbars use the native `.badge()` instead.
/// Not the web's look: a tag there is a static Chip, a `layer-2` fill with the control corner, no edge and no tone.
public struct OrreryBadge: View {
    public enum Tone: Sendable { case neutral, strong }

    @Environment(\.orreryTheme) private var theme
    @Environment(\.colorSchemeContrast) private var contrast
    let text: String
    let tone: Tone

    public init(_ text: String, tone: Tone = .neutral) {
        self.text = text
        self.tone = tone
    }

    public var body: some View {
        let shape = RoundedRectangle(cornerRadius: theme.radius.round, style: .continuous)
        Text(text)
            .font(theme.typography.label.font(relativeTo: .caption2))
            .foregroundStyle(tone == .strong ? theme.colors.onSelected : theme.colors.text)
            .padding(.horizontal, theme.spacing.space8)
            .padding(.vertical, theme.spacing.space4)
            .background(shape.fill(tone == .strong ? theme.colors.selected : theme.colors.layer2))
            .overlay {
                if tone == .neutral {
                    shape.strokeBorder(theme.colors.edge(theme.colors.line, contrast), lineWidth: theme.border.lineWidth)
                }
            }
    }
}
