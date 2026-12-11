import SwiftUI

public extension View {
    /// Orrery's menu: the trigger wears the Orrery button look (`menuStyle(.button)` ignores a custom
    /// `PrimitiveButtonStyle`, so the look is applied as system button styles); the popup and its items stay fully native.
    /// Decision 2 applies: the popup is plain system glass, never `floating`.
    func orreryMenu(_ variant: OrreryButtonStyle.Variant = .secondary, size: OrreryButtonStyle.Size = .m) -> some View {
        menuStyle(.button).modifier(OrreryButtonChrome(variant: variant, size: size))
    }
}
