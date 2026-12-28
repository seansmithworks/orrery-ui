import { describe, expect, it } from "vitest";
import catalog from "../catalog.json";
import textCss from "../text/text.css?raw";
import kitTokens from "../../tokens/base/kit.tokens.json";
import themes from "../../tokens/generated/swift/OrreryTheme.swift?raw";

/**
 * The Swift package (swift/Sources/OrreryUI) against the kit's catalog, for the parts both have: the variants, sizes
 * and tones a caller can ask for. Read as text, so it needs no Mac. Whether the Swift compiles is the swift CI job's.
 */
const SWIFT = import.meta.glob<string>("../../swift/Sources/OrreryUI/*.swift", {
  query: "?raw",
  import: "default",
  eager: true,
});

const SYSTEM_CSS = import.meta.glob<string>(
  "../../tokens/generated/css/*.system.css",
  { query: "?raw", import: "default", eager: true },
);

type Gap = {
  /** Who has the values; "default" when both state a default and they differ. */
  only: "web" | "swift" | "default";
  axis: string;
  values: string[];
};

/** The differences there are today. Close one by changing both sides, then take its line out. */
const KNOWN: (Gap & { why: string })[] = [
  {
    only: "web",
    axis: "Button.size",
    values: ["l"],
    why: "Swift has no size for the one act a phone screen is for; the caller can set the system's own control size.",
  },
  {
    only: "web",
    axis: "Button.tone",
    values: ["neutral", "negative"],
    why: "SwiftUI says it with Button(role: .destructive). A menu item draws that natively; Orrery's button has no look for it.",
  },
  {
    only: "default",
    axis: "Button.variant",
    values: ["web secondary", "swift primary"],
    why: "A bare .buttonStyle(.orrery) is the main action; a bare web Button is not. Changing it changes callers' looks.",
  },
  {
    only: "web",
    axis: "Select.Trigger.size",
    values: ["s", "m"],
    why: "orreryPicker keeps the system picker, which the caller sizes with .controlSize.",
  },
  {
    only: "web",
    axis: "Input.size",
    values: ["s", "m"],
    why: "orreryField has one size.",
  },
  {
    only: "swift",
    axis: "Badge.Tone",
    values: ["neutral", "strong"],
    why: "The web part is a static Chip, which has one look and no tone.",
  },
  {
    only: "swift",
    axis: "Toggle.Kind",
    values: ["switch", "checkbox"],
    why: "Two parts on the web, Switch and Checkbox; one ToggleStyle on Apple platforms.",
  },
];

/** The Swift enum that draws a web axis. An axis or an enum with no line here has no other side. */
const SAME: Record<string, string> = {
  "Button.variant": "Button.Variant",
  "Button.size": "Button.Size",
};

/** The web parts that have a Swift counterpart. Text is on its own below: Swift has its roles, not the part. */
const PARTS = [
  "Button",
  "Chip",
  "Menu",
  "Select",
  "Dialog",
  "Field",
  "Input",
  "Textarea",
  "Switch",
  "Checkbox",
];

type Axis = { values: string[]; default?: string };
type Prop = { enum?: string[]; default?: string };
type Entry = {
  props?: { properties: Record<string, Prop> };
  parts?: Record<string, Entry>;
};

function webAxes(components: Record<string, Entry>): Record<string, Axis> {
  const out: Record<string, Axis> = {};
  const add = (name: string, entry: Entry) => {
    for (const prop of ["variant", "size", "tone"]) {
      const p = entry.props?.properties[prop];
      if (!p?.enum) continue;
      // A trigger, a close or a menu item with the Button's own list is the Button's axis, not one more.
      const button = out[`Button.${prop}`];
      if (button && String(p.enum) === String(button.values)) continue;
      out[`${name}.${prop}`] = { values: p.enum, default: p.default };
    }
    for (const [part, e] of Object.entries(entry.parts ?? {}))
      add(`${name}.${part}`, e);
  };
  for (const name of PARTS) {
    if (!components[name]) throw new Error(`the catalog has no ${name}`);
    add(name, components[name]);
  }
  return out;
}

function swiftAxes(files: Record<string, string>): Record<string, Axis> {
  const out: Record<string, Axis> = {};
  for (const [path, text] of Object.entries(files)) {
    const file = path.split("/").pop()!.replace(".swift", "");
    const code = text.replace(/\/\/.*/g, "");
    for (const [, name, body] of code.matchAll(
      /public enum (\w+)[^{]*\{([^}]*)\}/g,
    )) {
      const values = [...body.matchAll(/\bcase ([^\n]+)/g)].flatMap(([, c]) =>
        c.split(",").map((v) => v.replace(/`/g, "").trim()),
      );
      const defaults = new Set(
        [...code.matchAll(new RegExp(`\\b${name} = \\.(\\w+)`, "g"))].map(
          (m) => m[1],
        ),
      );
      out[`${file}.${name}`] = { values, default: [...defaults].join(" or ") };
    }
  }
  return out;
}

function gaps(web: Record<string, Axis>, swift: Record<string, Axis>): Gap[] {
  const out: Gap[] = [];
  const add = (only: Gap["only"], axis: string, values: string[]) => {
    if (values.length) out.push({ only, axis, values });
  };
  for (const [axis, w] of Object.entries(web)) {
    const s = swift[SAME[axis]] ?? { values: [] };
    add(
      "web",
      axis,
      w.values.filter((v) => !s.values.includes(v)),
    );
    add(
      "swift",
      axis,
      s.values.filter((v) => !w.values.includes(v)),
    );
    if (w.default && s.default && w.default !== s.default)
      add("default", axis, [`web ${w.default}`, `swift ${s.default}`]);
  }
  for (const [name, s] of Object.entries(swift))
    if (!Object.values(SAME).includes(name)) add("swift", name, s.values);
  return out;
}

const components = catalog.components as unknown as Record<string, Entry>;
const byAxis = (list: Gap[]) =>
  list
    .map(({ only, axis, values }) => `${axis}, ${only}: ${values.join(", ")}`)
    .sort();
const known = byAxis(KNOWN);

describe("the Swift package and the kit", () => {
  it("offer the same variants, sizes and tones, but for the known differences", () => {
    expect(byAxis(gaps(webAxes(components), swiftAxes(SWIFT)))).toEqual(known);
  });

  // Each is one change on one side: the difference it makes is reported, by name.
  const swiftWith = (file: string, from: string, to: string) => {
    const path = Object.keys(SWIFT).find((p) => p.endsWith(`/${file}.swift`))!;
    expect(SWIFT[path], file).toContain(from);
    return swiftAxes({ ...SWIFT, [path]: SWIFT[path].replaceAll(from, to) });
  };
  const webWith = (change: (c: Record<string, Entry>) => void) => {
    const copy = structuredClone(components);
    change(copy);
    return webAxes(copy);
  };
  const added = (web: Record<string, Axis>, swift: Record<string, Axis>) =>
    byAxis(gaps(web, swift)).filter((g) => !known.includes(g));

  it("fail when Swift gains or loses a value", () => {
    const web = webAxes(components);
    expect(
      added(
        web,
        swiftWith("Button", "secondary, quiet }", "secondary, quiet, loud }"),
      ),
    ).toEqual(["Button.variant, swift: loud"]);
    expect(added(web, swiftWith("Button", "case m, s", "case m"))).toEqual([
      "Button.size, web: s, l",
    ]);
    expect(
      added(web, swiftWith("Badge", "neutral, strong", "neutral")),
    ).toEqual(["Badge.Tone, swift: neutral"]);
    expect(
      added(
        web,
        swiftWith("TextField", "import SwiftUI", "public enum Size { case s }"),
      ),
    ).toEqual(["TextField.Size, swift: s"]);
    expect(added(web, swiftWith("Button", "Size = .m", "Size = .s"))).toEqual([
      "Button.size, default: web m, swift s",
    ]);
  });

  it("fail when the web gains or loses a value", () => {
    const swift = swiftAxes(SWIFT);
    const props = (e: Entry) => e.props!.properties;
    expect(
      added(
        webWith((c) => props(c.Button).variant.enum!.push("ghost")),
        swift,
      ),
    ).toContain("Button.variant, web: ghost");
    expect(
      added(
        webWith((c) => props(c.Button).variant.enum!.pop()),
        swift,
      ),
    ).toContain("Button.variant, swift: quiet");
    expect(
      added(
        webWith((c) => (props(c.Chip).tone = { enum: ["positive"] })),
        swift,
      ),
    ).toEqual(["Chip.tone, web: positive"]);
    // The known difference is closed on the web: its line must go.
    expect(
      byAxis(
        gaps(
          webWith((c) => delete props(c.Input).size),
          swift,
        ),
      ),
    ).not.toEqual(known);
  });

  // The kit's own steps, which the Swift roles are drawn at. A brand may pick others for the web, kit.step-*, and the
  // Swift roles don't follow it yet: the next test names where the two differ. Take a line out when they agree.
  const kitStep = (hook: string) =>
    /\{type\.size\.(\d+)\}/.exec(
      (kitTokens.kit as Record<string, { $value?: unknown }>)[`step-${hook}`]
        .$value as string,
    )![1];
  it("set the web Text's sizes in the Swift type roles, which every brand draws at the kit's own steps", () => {
    const text = components.Text.props!.properties;
    const ROLE: Record<string, string> = {
      s: "caption",
      m: "bodySm",
      l: "body",
    };
    expect(text.size.enum).toEqual(Object.keys(ROLE));
    // default is the text role and muted is text-muted: OrreryTheme.Colors has both.
    expect(text.tone.enum).toEqual(["default", "muted"]);
    for (const [size, role] of Object.entries(ROLE)) {
      const rule =
        size === "m" ? ".orr-text" : `.orr-text[data-size="${size}"]`;
      const hook = textCss
        .split(`${rule} {`)[1]
        .match(/font-size: var\(--kit-size-(\w+)\)/)![1];
      const sizes = [
        ...themes.matchAll(
          new RegExp(`\\b${role}: OrreryTypeStyle\\(.*?size: ([\\d.]+)`, "g"),
        ),
      ].map((m) => m[1]);
      expect(sizes.length, role).toBeGreaterThan(1);
      expect(new Set(sizes), role).toEqual(new Set([kitStep(hook)]));
    }
  });
  it("differs from the web Text's sizes only in the brands that pick their own steps", () => {
    const off = Object.entries(SYSTEM_CSS).flatMap(([file, css]) => {
      const at = Object.fromEntries(
        ["small", "body", "read"].map((hook) => [
          hook,
          css
            .match(
              new RegExp(`--kit-size-${hook}: var\\(--type-size-([\\d-]+)\\)`),
            )![1]
            .replace("-", "."),
        ]),
      );
      const hooks = Object.keys(at).filter((h) => at[h] !== kitStep(h));
      const brand = file.split("/").pop()!.split(".")[0];
      return hooks.length ? [`${brand}: ${hooks.join(", ")}`] : [];
    });
    expect(off.sort()).toEqual([
      "console: small, body, read",
      "cotterpin: small, body",
      "germane: small",
      "launch: small, body",
      "riot: small, body",
      "skerrow: small, body",
      "solar: small",
    ]);
  });
});
