import SwiftUI

/// A small label on a shape: the one Orrery control drawn by hand, because SwiftUI has no standalone badge.
/// For list rows, tab items and toolbars use the native `.badge()` instead.
/// Behind the web: the web Badge is a fill with the control corner and no border, and takes the status tones.
public struct OrreryBadge: View {
    public enum Tone: Sendable { case neutral, strong }

    @Environment(\.orreryTheme) private var theme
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
                    shape.strokeBorder(theme.colors.line, lineWidth: theme.border.lineWidth)
                }
            }
    }
}
