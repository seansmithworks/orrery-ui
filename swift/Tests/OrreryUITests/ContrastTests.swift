import SwiftUI
import Testing
@testable import OrreryUI

/// Increase Contrast, for the two edges the package draws itself: the field's and the neutral badge's.
/// `colorSchemeContrast` cannot be set on a view, so this checks the color each edge asks for.
@MainActor @Suite struct ContrastTests {
    @Test(arguments: OrreryTheme.all.map(\.id))
    func edgesAnswerIncreaseContrast(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let c = theme.colors
        for scheme in [ColorScheme.light, .dark] {
            for (name, edge, fill) in [("field", c.fieldBorder, c.field), ("badge", c.line, c.layer2)] {
                let standard = Self.resolve(c.edge(edge, .standard), scheme)
                #expect(standard == Self.resolve(edge, scheme), "\(id) \(name) \(scheme): the default look moved")
                let increased = Self.ratio(Self.resolve(c.edge(edge, .increased), scheme), Self.resolve(fill, scheme))
                #expect(increased >= 7, "\(id) \(name) \(scheme): \(increased)")
            }
        }
    }

    static func resolve(_ color: Color, _ scheme: ColorScheme) -> Color.Resolved {
        var env = EnvironmentValues()
        env.colorScheme = scheme
        return color.resolve(in: env)
    }

    /// WCAG contrast of two opaque colors.
    static func ratio(_ a: Color.Resolved, _ b: Color.Resolved) -> Float {
        let one = luminance(a)
        let two = luminance(b)
        return (max(one, two) + 0.05) / (min(one, two) + 0.05)
    }

    static func luminance(_ c: Color.Resolved) -> Float {
        0.2126 * c.linearRed + 0.7152 * c.linearGreen + 0.0722 * c.linearBlue
    }
}
