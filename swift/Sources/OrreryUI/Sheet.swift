import SwiftUI

/// Decision 2, sheet and menu surface. Strawman: plain system glass; `color.floating` is not used on Apple
/// platforms. The alternative is an opaque brand fill: return `theme.colors.floating` here.
enum OrreryFloatingSurface {
    static func sheetBackground(_ theme: OrreryTheme) -> Color? {
        nil
    }
}

public extension View {
    /// A native sheet that keeps the brand: the presented content gets the presenter's theme again,
    /// with a visible drag indicator. The background follows Decision 2 (`OrreryFloatingSurface`).
    /// The web Dialog's title and close button are the content's to give: a heading with `.isHeader`, and a button
    /// that closes it, since a sheet on macOS cannot be dragged away.
    func orrerySheet<Content: View>(
        isPresented: Binding<Bool>,
        detents: Set<PresentationDetent> = [.medium, .large],
        @ViewBuilder content: @escaping () -> Content
    ) -> some View {
        modifier(OrrerySheetModifier(isPresented: isPresented, detents: detents, sheet: content))
    }
}

private struct OrrerySheetModifier<Sheet: View>: ViewModifier {
    @Environment(\.orreryTheme) private var theme
    @Binding var isPresented: Bool
    let detents: Set<PresentationDetent>
    let sheet: () -> Sheet

    func body(content: Content) -> some View {
        content.sheet(isPresented: $isPresented) {
            surface(sheet()
                .orreryTheme(theme)
                .presentationDetents(detents)
                .presentationDragIndicator(.visible))
        }
    }

    @ViewBuilder private func surface(_ view: some View) -> some View {
        if let fill = OrreryFloatingSurface.sheetBackground(theme) {
            view.presentationBackground(fill)
        } else {
            view
        }
    }
}
