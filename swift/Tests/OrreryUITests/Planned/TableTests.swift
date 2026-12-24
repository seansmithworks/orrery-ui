import SwiftUI
import Testing
@testable import OrreryUI

#if ORRERY_PLANNED_TABLE
/// Waits for table; spec in docs/plans/swift-parts/table.md. Not run until the flag is removed.
///
/// The sort, layout and row cases test a proposed model: a view that ignored it would still pass them.
///
/// Expects:
/// ```
/// struct OrreryTableColumn: Identifiable, Equatable, Sendable {
///     init(_ title: String, id: String, isNumeric: Bool = false, isSortable: Bool = false)
///     let id: String; let title: String; let isNumeric: Bool; let isSortable: Bool
/// }
/// enum OrreryTableTone: Sendable { case neutral, positive, caution, negative; func color(in theme: OrreryTheme) -> Color }
/// struct OrreryTableRow: Identifiable, Equatable, Sendable {              // cells and tones are by column id
///     init(id: String, cells: [String: String], tones: [String: OrreryTableTone] = [:], isSelected: Bool = false)
/// }
/// struct OrreryTableSort: Equatable, Sendable {
///     enum Direction: Sendable { case ascending, descending, none }
///     init(columnID: String? = nil, descending: Bool = false)
///     mutating func press(_ column: OrreryTableColumn)
///     func direction(of column: OrreryTableColumn) -> Direction
///     func announcement(in columns: [OrreryTableColumn]) -> String?
/// }
/// enum OrreryTableLayout: Sendable {
///     case columns, stacked
///     static func resolve(compactWidth: Bool, accessibilitySize: Bool) -> OrreryTableLayout   // iPhone and iPad; Mac is .columns
///     static func spokenRow(_ row: OrreryTableRow, columns: [OrreryTableColumn]) -> String
/// }
/// struct OrreryTable: View { init(_ label: String, columns: [OrreryTableColumn], rows: [OrreryTableRow],
///                                 sort: Binding<OrreryTableSort>, layout: OrreryTableLayout? = nil) }  // nil: resolved
/// ```
@MainActor @Suite struct TableTests {
    static let client = OrreryTableColumn("Client", id: "client")
    static let due = OrreryTableColumn("Due", id: "due", isSortable: true)
    static let amount = OrreryTableColumn("Amount", id: "amount", isNumeric: true, isSortable: true)
    static let columns = [client, due, amount]
    static let rows = [
        OrreryTableRow(id: "1040", cells: ["client": "Harbor Supply", "due": "Jan 4", "amount": "$2,315.25"]),
        OrreryTableRow(id: "1038", cells: ["client": "Fieldnote Studio", "due": "Dec 31", "amount": "$480.00"]),
    ]

    /// Table.example.tsx:29-33: the first press on a column sorts it ascending.
    @Test func firstPressSortsAscending() {
        var sort = OrreryTableSort()
        sort.press(Self.due)
        #expect(sort.direction(of: Self.due) == .ascending)
    }

    /// Table.example.tsx:32: pressing the sorted column flips it, and never goes back to unsorted.
    @Test func pressingAgainOnlyFlips() {
        var sort = OrreryTableSort(columnID: "due")
        sort.press(Self.due)
        #expect(sort.direction(of: Self.due) == .descending)
        sort.press(Self.due)
        #expect(sort.direction(of: Self.due) == .ascending)
    }

    /// Table.example.tsx:32: a new column starts ascending, even after a descending one.
    @Test func newColumnDoesNotInheritDescending() {
        var sort = OrreryTableSort(columnID: "due", descending: true)
        sort.press(Self.amount)
        #expect(sort == OrreryTableSort(columnID: "amount"))
    }

    /// Table.example.tsx:39: only one column says it is sorted.
    @Test func otherColumnsSayNone() {
        let sort = OrreryTableSort(columnID: "amount", descending: true)
        #expect(Self.columns.map(sort.direction(of:)) == [.none, .none, .descending])
    }

    /// Table.tsx:104-116: a header without onSort is not a button, so pressing it changes nothing.
    @Test func plainHeaderDoesNotSort() {
        var sort = OrreryTableSort(columnID: "due", descending: true)
        sort.press(Self.client)
        #expect(sort == OrreryTableSort(columnID: "due", descending: true))
    }

    /// Proposed, for the phone: a table that hides columns loses data, so compact width and the largest text stack.
    @Test(arguments: [
        (false, false, OrreryTableLayout.columns), (true, false, OrreryTableLayout.stacked),
        (false, true, OrreryTableLayout.stacked), (true, true, OrreryTableLayout.stacked),
    ])
    func narrowOrLargeTextStacks(_ compact: Bool, _ accessibility: Bool, _ expected: OrreryTableLayout) {
        #expect(OrreryTableLayout.resolve(compactWidth: compact, accessibilitySize: accessibility) == expected)
    }

    /// Proposed, for the phone: with no header row, each value after the first is read with its column's title, in order.
    @Test func stackedRowSpeaksEveryColumnTitle() {
        #expect(OrreryTableLayout.spokenRow(Self.rows[0], columns: Self.columns) == "Harbor Supply, Due Jan 4, Amount $2,315.25")
    }

    /// Proposed: a missing or empty value is skipped with its title, not read as a title with nothing after it.
    @Test func stackedRowSkipsEmptyValues() {
        let row = OrreryTableRow(id: "1", cells: ["client": "Kiln & Co.", "due": "", "amount": "$640.50"])
        #expect(OrreryTableLayout.spokenRow(row, columns: Self.columns) == "Kiln & Co., Amount $640.50")
        let short = OrreryTableRow(id: "2", cells: ["client": "Kiln & Co."])
        #expect(OrreryTableLayout.spokenRow(short, columns: Self.columns) == "Kiln & Co.")
    }

    /// Stands in for aria-sort (Table.tsx:100): says the column's title, not its id, and stays quiet when unsorted.
    @Test func sortIsAnnouncedByTitle() {
        #expect(OrreryTableSort(columnID: "amount", descending: true).announcement(in: Self.columns) == "Sorted by Amount, descending")
        #expect(OrreryTableSort(columnID: "due").announcement(in: Self.columns) == "Sorted by Due, ascending")
        #expect(OrreryTableSort().announcement(in: Self.columns) == nil)
        #expect(OrreryTableSort(columnID: "gone").announcement(in: Self.columns) == nil)
    }

    /// Table.tsx, TableCellProps: a tone colors the word with its status role; neutral is plain text.
    @Test func eachToneReadsItsRole() {
        let theme = OrreryTheme.orrery
        #expect(OrreryTableTone.neutral.color(in: theme) == theme.colors.text)
        #expect(OrreryTableTone.positive.color(in: theme) == theme.colors.positive)
        #expect(OrreryTableTone.caution.color(in: theme) == theme.colors.caution)
        #expect(OrreryTableTone.negative.color(in: theme) == theme.colors.negative)
    }

    /// Table.tsx, TableCellProps and TableRowProps: the words carry the meaning, so neither a tone nor selection
    /// changes what a row says. Selection is spoken as a trait, which only a device can check.
    @Test func toneAndSelectionLeaveTheWordsAlone() {
        let row = OrreryTableRow(id: "1040", cells: Self.rows[0].cells, tones: ["due": .negative], isSelected: true)
        #expect(OrreryTableLayout.spokenRow(row, columns: Self.columns)
                == OrreryTableLayout.spokenRow(Self.rows[0], columns: Self.columns))
        #expect(row != Self.rows[0])
    }

    /// Both layouts render in every brand at the largest text size, with and without rows. Catches crashes, not looks.
    /// The system table may draw as a placeholder outside an app; only the stacked layout is really exercised here.
    @Test(arguments: OrreryTheme.all.map(\.id))
    func tablesRender(_ id: String) throws {
        let theme = try #require(OrreryTheme.all.first { $0.id == id })
        for layout in [OrreryTableLayout.columns, .stacked] {
            let marked = OrreryTableRow(id: "1031", cells: Self.rows[1].cells, tones: ["due": .negative], isSelected: true)
            for rows in [Self.rows + [marked], []] {
                let table = OrreryTable("Open invoices", columns: Self.columns, rows: rows,
                                        sort: .constant(OrreryTableSort(columnID: "due")), layout: layout)
                let sized = table.frame(width: 320, height: 600).orreryTheme(theme).environment(\.dynamicTypeSize, .accessibility5)
                #expect(ImageRenderer(content: sized).cgImage != nil, "\(id) \(layout) \(rows.count) rows")
            }
        }
    }
}
#endif
