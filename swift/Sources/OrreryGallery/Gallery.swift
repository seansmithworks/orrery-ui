import SwiftUI
import OrreryUI

/// Every Orrery control in its states, in one brand and one appearance.
/// Launch arguments pick the start state, for headless captures: `-brand riot -appearance dark -sheet YES -scroll end`.
struct GalleryScreen: View {
    @State private var brand = UserDefaults.standard.string(forKey: "brand") ?? OrreryTheme.orrery.id
    @State private var dark = UserDefaults.standard.string(forKey: "appearance") == "dark"
    @State private var sheet = UserDefaults.standard.bool(forKey: "sheet")

    private var theme: OrreryTheme { OrreryTheme.all.first { $0.id == brand } ?? .orrery }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Picker("Brand", selection: $brand) {
                    ForEach(OrreryTheme.all) { Text($0.id).tag($0.id) }
                }
                .fixedSize()
                Toggle("Dark", isOn: $dark)
                    .fixedSize()
                    .disabled(theme.fixedScheme != nil)
                Spacer()
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 10)
            ScrollViewReader { proxy in
                ScrollView {
                    GalleryControls(sheet: $sheet)
                        .padding(20)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Color.clear.frame(height: 1).id("end")
                }
                .onAppear {
                    if UserDefaults.standard.string(forKey: "scroll") == "end" { proxy.scrollTo("end", anchor: .bottom) }
                }
            }
            .background(theme.colors.page)
            .orreryTheme(theme)
            .environment(\.colorScheme, theme.fixedScheme ?? (dark ? .dark : .light))
        }
    }
}

/// The seven controls. Reads the brand from the Environment like any consumer.
struct GalleryControls: View {
    @Environment(\.orreryTheme) private var theme
    @Binding var sheet: Bool
    @State private var on = true
    @State private var off = false
    @State private var name = "Ada Lovelace"
    @State private var empty = ""
    @State private var secret = "hunter2"
    @State private var orbit = "Low"
    @State private var view = "Grid"

    var body: some View {
        VStack(alignment: .leading, spacing: theme.spacing.space20) {
            Text("\(theme.id) · \(fontName)")
                .font(theme.typography.label.font(relativeTo: .caption2))
                .foregroundStyle(theme.colors.textMuted)

            section("Button") {
                HStack(spacing: theme.spacing.space12) {
                    Button("Primary") {}.buttonStyle(.orrery(.primary))
                    Button("Secondary") {}.buttonStyle(.orrery(.secondary))
                    Button("Quiet") {}.buttonStyle(.orrery(.quiet))
                }
                HStack(spacing: theme.spacing.space12) {
                    Button("Small") {}.buttonStyle(.orrery(.primary, size: .s))
                    Button("Small") {}.buttonStyle(.orrery(.secondary, size: .s))
                    Button("Disabled") {}.buttonStyle(.orrery(.primary)).disabled(true)
                }
            }
            section("Toggle") {
                Toggle("Notifications", isOn: $on).toggleStyle(.orrery)
                Toggle("Location", isOn: $off).toggleStyle(.orrery)
                #if os(macOS)
                Toggle("Remember me", isOn: $on).toggleStyle(.orrery(.checkbox))
                #endif
            }
            section("Field") {
                TextField("Name", text: $name).orreryField()
                TextField("Email", text: $empty).orreryField()
                SecureField("Password", text: $secret).orreryField()
            }
            section("Picker") {
                Picker("Orbit", selection: $orbit) {
                    ForEach(["Low", "Medium", "High"], id: \.self) { Text($0) }
                }
                .orreryPicker()
                Picker("View", selection: $view) {
                    ForEach(["Grid", "List", "Map"], id: \.self) { Text($0) }
                }
                .pickerStyle(.segmented)
                .orreryPicker()
            }
            section("Menu") {
                Menu("Actions") {
                    Button("Duplicate") {}
                    Button("Rename") {}
                    Button("Delete", role: .destructive) {}
                }
                .orreryMenu(.secondary)
            }
            section("Sheet") {
                Button("Open sheet") { sheet = true }
                    .buttonStyle(.orrery(.secondary))
                    .orrerySheet(isPresented: $sheet) { SheetContent() }
            }
            section("Badge") {
                HStack(spacing: theme.spacing.space8) {
                    OrreryBadge("Beta")
                    OrreryBadge("New", tone: .strong)
                }
            }
        }
    }

    /// The brand's sans family as the theme names it; the system font stands in when the app has not registered it.
    private var fontName: String { theme.typography.body.family.first ?? "system" }

    private func section(_ title: String, @ViewBuilder _ content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: theme.spacing.space8) {
            Text(title)
                .font(theme.typography.subhead.font(relativeTo: .headline))
                .foregroundStyle(theme.colors.text)
                .accessibilityAddTraits(.isHeader)
            content()
        }
    }
}

private struct SheetContent: View {
    @Environment(\.orreryTheme) private var theme
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: theme.spacing.space16) {
            Text("Sheet")
                .font(theme.typography.heading.font(relativeTo: .title2))
                .foregroundStyle(theme.colors.text)
                .accessibilityAddTraits(.isHeader)
            Text("Presented content keeps the presenter's brand.")
                .font(theme.typography.body.font(relativeTo: .body))
                .foregroundStyle(theme.colors.textMuted)
            Button("Done") { dismiss() }.buttonStyle(.orrery(.primary))
        }
        .padding(theme.spacing.space24)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

#Preview("Gallery") { GalleryScreen() }

#Preview("All brands") {
    ScrollView {
        VStack(spacing: 0) {
            ForEach(OrreryTheme.all) { theme in
                ForEach([ColorScheme.light, .dark], id: \.self) { scheme in
                    GalleryControls(sheet: .constant(false))
                        .padding(20)
                        .background(theme.colors.page)
                        .orreryTheme(theme)
                        .environment(\.colorScheme, theme.fixedScheme ?? scheme)
                }
            }
        }
    }
}
