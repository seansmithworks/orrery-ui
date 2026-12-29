import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { RowList } from "../index";

/** What a row says of its value: how long an amount it is, or nothing where the value may break. */
const kindOf = (value: string) =>
  /data-amount="(\w*)"/.exec(
    renderToStaticMarkup(
      <RowList.Root>
        <RowList.Row title="Payment" trailing={value} />
      </RowList.Root>,
    ),
  )?.[1];

const LOCALES =
  "en-US en-CA en-AU en-GB en-IN fr-FR fr-CA fr-CH de-DE de-CH de-AT es-ES es-MX pt-BR pt-PT it-IT nl-NL sv-SE nb-NO da-DK fi-FI pl-PL cs-CZ hu-HU ro-RO bg-BG uk-UA ru-RU tr-TR el-GR he-IL ar-EG ar-AE fa-IR hi-IN bn-BD th-TH vi-VN id-ID ms-MY ja-JP ko-KR zh-CN zh-TW".split(
    " ",
  );

describe("amounts", () => {
  test("whatever Intl.NumberFormat writes for a currency is one, up to 24 characters", () => {
    const missed = new Set<string>();
    for (const locale of LOCALES)
      for (const currency of Intl.supportedValuesOf("currency"))
        for (const currencyDisplay of ["symbol", "code", "narrowSymbol"] as const)
          for (const currencySign of ["standard", "accounting"] as const)
            for (const value of [12, -48312.07, 1248312.07]) {
              const words = new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay, currencySign }).format(value);
              const long = [...words.replace(/[\u061c\u200e\u200f]/g, "")].length;
              const want = long > 24 ? undefined : long > 18 ? "longest" : long > 14 ? "longer" : long > 10 ? "long" : /\s/.test(words) ? "spaced" : "";
              if (kindOf(words) !== want) missed.add(`${locale} ${currency}: ${JSON.stringify(words)}`);
            }
    expect([...missed]).toEqual([]);
  });

  test("so is a percent, a plain number, a short scale and a unit", () => {
    const missed = new Set<string>();
    const FORMATS: Intl.NumberFormatOptions[] = [
      {},
      { signDisplay: "always", minimumFractionDigits: 2 },
      { style: "percent", maximumFractionDigits: 1 },
      { notation: "compact" },
      { notation: "compact", style: "currency", currency: "CAD" },
      { style: "unit", unit: "kilogram" },
      { style: "unit", unit: "kilometer-per-hour" },
      { style: "unit", unit: "celsius" },
    ];
    for (const locale of LOCALES)
      for (const format of FORMATS)
        for (const value of [0.482, -48.2, 48312.07]) {
          const words = new Intl.NumberFormat(locale, format).format(value);
          if (kindOf(words) === undefined && !/ /.test(words)) missed.add(`${locale} ${JSON.stringify(format)}: ${JSON.stringify(words)}`);
        }
    expect([...missed]).toEqual([]);
  });

  test.each([
    "CHF 1,200.00", "1,200.00 USD", "USD 5", "$ 48.20", "48.20 €", "1 200,00 €", "(CA$48,312.07)", "-US$5", "CA$-5.00",
    "48.2 %", "+12", "$1.2M",
  ])("typed by hand, %s is one", (value) => expect(kindOf(value)).toMatch(/^(|spaced|long|longer)$/));

  test("a currency in words wraps between them", () => {
    expect(kindOf(new Intl.NumberFormat("en-US", { style: "currency", currency: "CAD", currencyDisplay: "name" }).format(48312.07))).toBe("named");
  });

  test.each(["Done", "Owner", "INV-2041-88", "REF12048812", "2026-12-28", "12 Dec 2026", "+44 20 7946 0958", "ana@example.com", "3 of 5"])(
    "%s is not one",
    (value) => expect(kindOf(value)).toBeUndefined(),
  );
});
