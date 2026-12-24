import CoreGraphics
import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_CODE_BLOCK
// Expects:
//   struct OrreryCodeBlockNames {
//       init(language: String? = nil, label: String? = nil)
//       var title: String       // the label over the code
//       var codeLabel: String   // VoiceOver name of the code: "TSX code", or "code"
//       var copyLabel: String   // "Copy TSX code", or "Copy code"
//       static func scrolls(content: CGFloat, width: CGFloat) -> Bool
//   }
//   struct OrreryCopyState {
//       init()
//       private(set) var isCopied: Bool
//       /// Reads the text, writes it, and returns true when "Copied" should be announced.
//       mutating func press(text: () -> String, write: (String) -> Bool) -> Bool
//       mutating func leave()   // pointer or focus left the button, or the code changed
//       func label(_ rest: String, copied: String = "Copied") -> String
//   }
//   struct OrreryCodeBlock: View { init(_ code: String, language: String? = nil, label: String? = nil) }

/// Waits for code-block; spec in docs/plans/swift-parts/code-block.md. Not run until the flag is removed.
@MainActor @Suite struct CodeBlockTests {
    /// CodeBlock.tsx:20-44, the name table; ids match in any letter case (line 48).
    @Test(arguments: [
        ("bash", "Shell"), ("ZSH", "Shell"), ("tsx", "TSX"), ("TypeScript", "TypeScript"),
        ("py", "Python"), ("yml", "YAML"), ("text", "Plain text"),
    ])
    func knownLanguageHasItsOwnName(_ id: String, _ name: String) {
        #expect(OrreryCodeBlockNames(language: id).title == name)
    }

    /// CodeBlock.tsx:48-49: an unknown id is lowercased first, then gets one capital.
    @Test func unknownLanguageGetsOneCapital() {
        #expect(OrreryCodeBlockNames(language: "rust").title == "Rust")
        #expect(OrreryCodeBlockNames(language: "GraphQL").title == "Graphql")
    }

    /// CodeBlock.tsx:68: the label wins over the language, in the title and in what the button says.
    @Test func labelReplacesTheLanguageName() {
        let names = OrreryCodeBlockNames(language: "tsx", label: "App.tsx")
        #expect(names.title == "App.tsx")
        #expect(names.codeLabel == "App.tsx code")
        #expect(names.copyLabel == "Copy App.tsx code")
        #expect(OrreryCodeBlockNames(language: "tsx").copyLabel == "Copy TSX code")
    }

    /// CodeBlock.tsx:47, and draft 128: with neither input it says "Copy code", not "Copy Code code".
    @Test func noLanguageAndNoLabelReadsPlainly() {
        let names = OrreryCodeBlockNames()
        #expect(names.title == "Code")
        #expect(names.codeLabel == "code")
        #expect(names.copyLabel == "Copy code")
    }

    /// CodeBlock.tsx:77: strictly wider. An exact fit is not a keyboard stop.
    @Test func onlyAWiderLineScrolls() {
        #expect(!OrreryCodeBlockNames.scrolls(content: 299, width: 300))
        #expect(!OrreryCodeBlockNames.scrolls(content: 300, width: 300))
        #expect(OrreryCodeBlockNames.scrolls(content: 301, width: 300))
    }

    /// CodeBlock.tsx:90: the clipboard gets the code as given, edges, tabs and blank lines included.
    @Test func copiesTheTextExactly() {
        let code = "\n\tlet a = 1  \n\n"
        var written: [String] = []
        var state = OrreryCopyState()
        let announce = state.press(text: { code }, write: { written.append($0); return true })
        #expect(written == [code])
        #expect(announce)
        #expect(state.label("Copy Swift code") == "Copied")
    }

    /// copy.tsx:77: the text is read at the press, so a block still filling copies what it holds now.
    @Test func readsTheTextAtEachPress() {
        var code = "one"
        var written: [String] = []
        var state = OrreryCopyState()
        _ = state.press(text: { code }, write: { written.append($0); return true })
        code = "one two"
        _ = state.press(text: { code }, write: { written.append($0); return true })
        #expect(written == ["one", "one two"])
    }

    /// copy.tsx:95-97: a failed write never claims a copy.
    @Test func failedWriteLeavesTheButtonAsItWas() {
        var state = OrreryCopyState()
        let announce = state.press(text: { "x" }, write: { _ in false })
        #expect(!announce)
        #expect(!state.isCopied)
        #expect(state.label("Copy code") == "Copy code")
    }

    /// copy.tsx:99-104: "Copied" is said once, holds until the person leaves, and can be said again after that.
    @Test func announcesOnceUntilThePersonLeaves() {
        var state = OrreryCopyState()
        let first = state.press(text: { "x" }, write: { _ in true })
        let second = state.press(text: { "x" }, write: { _ in true })
        #expect(first)
        #expect(!second)
        #expect(state.isCopied)
        state.leave()
        #expect(!state.isCopied)
        let third = state.press(text: { "x" }, write: { _ in true })
        #expect(third)
    }

    /// Renders in every brand at the largest text size, with a line too long to fit. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTextSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let view = OrreryCodeBlock("npm install one two three four five six seven eight nine ten", language: "bash")
            .frame(width: 320)
            .dynamicTypeSize(.accessibility5)
            .orreryTheme(theme)
        #expect(ImageRenderer(content: view).cgImage != nil, "\(id)")
    }
}
#endif
