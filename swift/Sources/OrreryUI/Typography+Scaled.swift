import SwiftUI
import OrreryTokens

public extension OrreryTypeStyle {
    /// The style as a font that scales with Dynamic Type. A system family uses the text style's own size;
    /// a named family (riot's Space Grotesk) keeps the token size and scales relative to `textStyle`.
    /// The package bundles no fonts: a family the app has not registered falls back to the system font.
    /// A font says nothing to VoiceOver: a title also needs `.accessibilityAddTraits(.isHeader)`, the web's h1 to h4.
    func font(relativeTo textStyle: Font.TextStyle) -> Font {
        switch family.first {
        case "system-ui", "-apple-system", "ui-sans-serif", "sans-serif", nil:
            return .system(textStyle, design: .default, weight: weight)
        case "ui-monospace", "monospace":
            return .system(textStyle, design: .monospaced, weight: weight)
        case let name?:
            return .custom(name, size: size, relativeTo: textStyle).weight(weight)
        }
    }
}
