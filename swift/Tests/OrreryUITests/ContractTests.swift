import Foundation
import SwiftUI
import Testing
@testable import OrreryUI

/// The Swift themes against the web build, read from disk: Swift and web cannot drift apart.
/// Brand orrery is checked against the Artifact contract (tokens/generated/tokens.json), the only brand it carries.
/// Every brand, orrery included, is checked against its generated CSS (tokens/generated/css/<brand>.css).
@MainActor @Suite struct ContractTests {
    static let repo = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../..").standardized
    static let generated = repo.appending(path: "tokens/generated")

    /// Role name (kebab) to the theme's value, for every color role.
    static func roles(_ c: OrreryTheme.Colors) -> [String: Color] {
        [
            "page": c.page, "layer-1": c.layer1, "layer-2": c.layer2, "line": c.line, "line-strong": c.lineStrong,
            "line-dashed": c.lineDashed, "text": c.text, "text-muted": c.textMuted, "accent": c.accent, "accent-line": c.accentLine,
            "on-accent": c.onAccent, "field": c.field, "field-border": c.fieldBorder, "selected": c.selected, "on-selected": c.onSelected, "selected-line": c.selectedLine,
            "positive": c.positive, "on-positive": c.onPositive, "negative": c.negative, "on-negative": c.onNegative,
            "caution": c.caution, "on-caution": c.onCaution,
            "floating": c.floating, "scale-1": c.scale1, "scale-2": c.scale2, "scale-3": c.scale3, "scale-4": c.scale4,
            "scale-5": c.scale5, "scale-1-ink": c.scale1Ink, "scale-2-ink": c.scale2Ink, "scale-3-ink": c.scale3Ink,
            "scale-4-ink": c.scale4Ink, "scale-5-ink": c.scale5Ink,
        ]
    }

    /// The role names in base/roles.tokens.json, so a new role the map above lacks fails here.
    static func sourceRoles() throws -> Set<String> {
        let data = try Data(contentsOf: repo.appending(path: "tokens/base/roles.tokens.json"))
        let doc = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let color = try #require(doc["color"] as? [String: Any])
        return Set(color.keys.filter { !$0.hasPrefix("$") })
    }

    @Test func everyRoleIsChecked() throws {
        #expect(Set(Self.roles(OrreryTheme.orrery.colors).keys) == (try Self.sourceRoles()))
    }

    @Test func orreryMatchesTheContract() throws {
        let data = try Data(contentsOf: Self.generated.appending(path: "tokens.json"))
        let doc = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let tokens = try #require((doc["color"] as? [String: Any])?["tokens"] as? [[String: Any]])
        var byMode: [String: [String: String]] = [:]
        for t in tokens {
            let name = try #require(t["name"] as? String)
            for (mode, value) in try #require(t["value"] as? [String: String]) { byMode[mode, default: [:]][name] = value }
        }
        let theme = Self.roles(OrreryTheme.orrery.colors)
        #expect(Set(byMode.keys) == ["light", "dark"])
        var compared = 0
        for (mode, values) in byMode {
            for (name, color) in theme {
                let expected = try Self.hex(try #require(values[name], "\(name) not in tokens.json"), in: values, alias: { "{\($0)}" })
                #expect(Self.resolve(color, mode) == expected, "orrery \(name) \(mode)")
                compared += 1
            }
        }
        #expect(compared == 2 * theme.count)
    }

    @Test(arguments: OrreryTheme.all.map(\.id))
    func brandMatchesItsCSS(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let css = try String(contentsOf: Self.generated.appending(path: "css/\(id).css"), encoding: .utf8)
        let modes = try Self.cssModes(css)
        if let fixed = theme.fixedScheme {
            #expect(Array(modes.keys) == [Self.name(fixed)], "\(id) is fixed to one mode")
        } else {
            #expect(Set(modes.keys) == ["light", "dark"])
        }
        for scheme in [ColorScheme.light, .dark] {
            let values = try #require(modes[theme.fixedScheme.map(Self.name) ?? Self.name(scheme)])
            for (name, color) in Self.roles(theme.colors) {
                let expected = try Self.hex(try #require(values[name], "\(id): --\(name) not in css"), in: values, alias: { "var(--\($0))" })
                #expect(Self.resolve(color, Self.name(scheme)) == expected, "\(id) \(name) \(Self.name(scheme))")
            }
        }
    }

    // MARK: - Helpers

    static func name(_ scheme: ColorScheme) -> String { scheme == .dark ? "dark" : "light" }

    static func resolve(_ color: Color, _ mode: String) -> String {
        var env = EnvironmentValues()
        env.colorScheme = mode == "dark" ? .dark : .light
        return color.resolve(in: env).description
    }

    /// "#rrggbb", "rgba(r,g,b,a)" or an alias, as Color.Resolved describes a color: "#RRGGBBAA".
    static func hex(_ raw: String, in values: [String: String], alias: (String) -> String) throws -> String {
        var v = raw
        for _ in 0..<8 {
            guard let target = values.first(where: { alias($0.key) == v }) else { break }
            v = target.value
        }
        if v.hasPrefix("#"), v.count == 7 { return v.uppercased() + "FF" }
        if v.hasPrefix("rgba(") {
            let parts = v.dropFirst(5).dropLast().split(separator: ",").map { Double($0.trimmingCharacters(in: .whitespaces))! }
            let bytes = parts.prefix(3).map { Int($0) } + [Int((parts[3] * 255).rounded())]
            return "#" + bytes.map { String(format: "%02X", $0) }.joined()
        }
        Issue.record("cannot read color \(raw)")
        return raw
    }

    /// Mode id to custom properties. `:root` holds the first mode (named by its color-scheme list);
    /// `:root[data-theme="x"]` overrides it for mode x.
    static func cssModes(_ css: String) throws -> [String: [String: String]] {
        func block(_ selector: String) -> [String: String]? {
            guard let start = css.range(of: "\n\(selector) {") else { return nil }
            let body = css[start.upperBound...].prefix { $0 != "}" }
            var out: [String: String] = [:]
            for decl in body.split(separator: ";") {
                let pair = decl.split(separator: ":", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                if pair.count == 2 { out[pair[0]] = pair[1] }
            }
            return out
        }
        let root = try #require(block(":root"))
        let ids = try #require(root["color-scheme"]).split(separator: " ").map(String.init)
        var modes: [String: [String: String]] = [:]
        for (i, id) in ids.enumerated() {
            let own = i == 0 ? [:] : try #require(block(":root[data-theme=\"\(id)\"]"))
            modes[id] = Dictionary(uniqueKeysWithValues: root.merging(own) { $1 }.compactMap { k, v in k.hasPrefix("--") ? (String(k.dropFirst(2)), v) : nil })
        }
        return modes
    }
}

@MainActor @Suite struct RegistryTests {
    @Test func everyBrandIsATheme() throws {
        let fm = FileManager.default
        let folders = try fm.contentsOfDirectory(atPath: ContractTests.repo.appending(path: "tokens/brands").path())
            .filter { !$0.hasPrefix(".") }
        let clients = try fm.contentsOfDirectory(atPath: ContractTests.repo.appending(path: "artifact/brands").path())
            .filter { $0.hasSuffix(".tokens.json") }
            .map { file -> String in
                let data = try! Data(contentsOf: ContractTests.repo.appending(path: "artifact/brands/\(file)"))
                let doc = try! JSONSerialization.jsonObject(with: data) as! [String: Any]
                return ((doc["$extensions"] as! [String: Any])["com.orrery"] as! [String: Any])["name"] as! String
            }
        #expect(Set(OrreryTheme.all.map(\.id)) == Set(folders + clients))
        #expect(OrreryTheme.all.count == folders.count + clients.count)
    }

    @Test func solarIsFixedDark() {
        #expect(OrreryTheme.solar.fixedScheme == .dark)
        #expect(OrreryTheme.all.filter { $0.fixedScheme != nil }.map(\.id) == ["solar"])
    }
}
