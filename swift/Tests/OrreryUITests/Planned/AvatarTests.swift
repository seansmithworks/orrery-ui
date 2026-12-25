import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_AVATAR
/// Waits for avatar; spec in docs/plans/swift-parts/avatar.md. Not run until the flag is removed.
///
/// Expects (proposals):
///   struct OrreryAvatar: View {
///     enum Size: Sendable, CaseIterable { case s, m, l }
///     init(_ name: String, url: URL? = nil, size: Size? = nil, decorative: Bool = false)
///     nonisolated static func initials(of name: String, most: Int = 2) -> String
///     nonisolated static func mostLetters(at size: Size) -> Int
///     nonisolated static func drawnSize(own: Size?, stack: Size?) -> Size
///     nonisolated static func spokenName(_ name: String, decorative: Bool) -> String?   // nil: hidden from VoiceOver
///   }
///   struct OrreryAvatarPerson: Sendable { init(_ name: String, url: URL? = nil) }
///   struct OrreryAvatarStack: View {
///     init(_ label: String, people: [OrreryAvatarPerson], max: Int? = nil, size: OrreryAvatar.Size = .m,
///       moreLabel: @escaping (Int) -> String = { "\($0) more" })
///     nonisolated static func split(_ count: Int, max: Int?) -> (shown: Int, more: Int)
///   }
/// The state cases test a proposed model: a view that ignored it would still pass them.
@MainActor @Suite struct AvatarTests {
    /// initials.test.ts:5-19.
    @Test(arguments: [
        ("Ada Lovelace", "AL"), ("ada king lovelace", "AL"), ("Madonna", "M"), ("Zoë Łukasiewicz", "ZŁ"),
        ("Άννα Παππά", "ΆΠ"), ("Лев Толстой", "ЛТ"), ("  Ada   Lovelace  ", "AL"),
        ("Ada Lovelace (Payments)", "AL"), ("Ada Lovelace [Payments]", "AL"), ("“Ada” Lovelace", "AL"),
        ("42 Labs", "4"),
    ])
    func initialsAreTheFirstAndLastWord(_ name: String, _ expected: String) {
        #expect(OrreryAvatar.initials(of: name) == expected)
    }

    /// initials.test.ts:20-30. One letter where two would not mean the name or would join into a word.
    @Test(arguments: [
        ("王小明", "王"), ("山田 太郎", "山"), ("김 민준", "김"), ("محمد علي", "م"), ("דוד לוי", "דל"),
        ("किरण राव", "कि"), ("เกษม สุข", "ก"), ("ნინო", "ნ"),
    ])
    func initialsFollowTheScript(_ name: String, _ expected: String) {
        #expect(OrreryAvatar.initials(of: name) == expected)
    }

    /// initials.ts:26-27 and initials.test.ts:11,15. `uppercased()` alone would give "SS".
    @Test func aLetterStaysOneLetter() {
        #expect(OrreryAvatar.initials(of: "ßen Amt") == "ßA")
        #expect(OrreryAvatar.initials(of: "E\u{0301}lodie Ange").count == 2)
        #expect(OrreryAvatar.initials(of: "E\u{0301}lodie Ange") == "ÉA")
    }

    /// initials.test.ts:31-37. An empty result is what draws the person icon (Avatar.tsx:67).
    @Test(arguments: [
        ("🚀 Ada Lovelace", "AL"), ("Ada 👩‍🚀 Lovelace 🇫🇷", "AL"), ("👩🏽‍🚀", ""), ("🚀🌕", ""), ("", ""), ("...", ""),
    ])
    func emojiAndSignsAreNotLetters(_ name: String, _ expected: String) {
        #expect(OrreryAvatar.initials(of: name) == expected)
    }

    /// Avatar.tsx:51-52.
    @Test func theSmallestAvatarHasOneLetter() {
        #expect(OrreryAvatar.mostLetters(at: .s) == 1)
        #expect(OrreryAvatar.mostLetters(at: .m) == 2)
        #expect(OrreryAvatar.mostLetters(at: .l) == 2)
        #expect(OrreryAvatar.initials(of: "Ada Lovelace", most: 1) == "A")
    }

    /// Avatar.tsx:48-49. Its own size wins over the stack's.
    @Test func sizeIsItsOwnThenTheStacksThenMedium() {
        #expect(OrreryAvatar.drawnSize(own: .s, stack: .l) == .s)
        #expect(OrreryAvatar.drawnSize(own: nil, stack: .l) == .l)
        #expect(OrreryAvatar.drawnSize(own: nil, stack: nil) == .m)
    }

    /// Avatar.tsx:50-58, avatar.test.tsx:45. The full name is read, never the initials.
    @Test func voiceOverReadsTheTrimmedNameOrNothing() {
        #expect(OrreryAvatar.spokenName(" Ada Lovelace ", decorative: false) == "Ada Lovelace")
        #expect(OrreryAvatar.spokenName("Ada Lovelace", decorative: true) == nil)
        #expect(OrreryAvatar.spokenName(" ", decorative: false) == nil)
    }

    /// Avatar.tsx:102-103, avatar.test.tsx:75 and 94. `max` counts avatars, not the count itself.
    @Test func theStackCountsThoseItDoesNotDraw() {
        for (count, max, shown, more) in [
            (5, 3, 3, 2), (3, 3, 3, 0), (2, 3, 2, 0), (3, nil, 3, 0), (3, 0, 0, 3), (3, -1, 0, 3),
        ] as [(Int, Int?, Int, Int)] {
            let split = OrreryAvatarStack.split(count, max: max)
            #expect(split.shown == shown, "\(count) people, max \(String(describing: max))")
            #expect(split.more == more, "\(count) people, max \(String(describing: max))")
        }
    }

    /// avatar.css:4-6. The box is the same with initials, with one that never loads and with no name.
    /// ImageRenderer does not load pictures, so this covers the box before one arrives, not after.
    @Test func theBoxNeverChangesSize() throws {
        func box(_ avatar: OrreryAvatar) throws -> [Int] {
            let image = try #require(ImageRenderer(content: avatar).cgImage)
            return [image.width, image.height]
        }
        let plain = try box(OrreryAvatar("Ada Lovelace"))
        #expect(plain[0] == plain[1])
        for other in [OrreryAvatar("Ada Lovelace", url: URL(filePath: "/nowhere.png")), OrreryAvatar("I"), OrreryAvatar("")] {
            let size = try box(other)
            #expect(size == plain)
        }
    }

    /// Renders in every brand at the largest type size. Catches crashes, not looks.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func rendersAtTheLargestTypeSize(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        let people = ["Ada Lovelace", "王小明", "", "Mae Jemison"].map { OrreryAvatarPerson($0) }
        for size in OrreryAvatar.Size.allCases {
            let view = OrreryAvatarStack("Reviewers", people: people, max: 3, size: size).frame(width: 320)
                .orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
            #expect(ImageRenderer(content: view).cgImage != nil, "\(id) \(size)")
        }
    }
}
#endif
