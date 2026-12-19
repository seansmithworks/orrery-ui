// Fixture for example/kit/icon.kit.spec.ts and the evidence sheet: the whole icon set, with no props but name, in every
// brand. [data-sheet] holds orrery, launch and riot in light and dark (the sheet); [data-more] holds ledger, console
// and solar. Each panel is [data-panel="<brand>-<mode>"]; each icon cell is [data-cell="<name>"]. Tokens are scoped
// per panel the way example/kit/scope.ts scopes them.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Icon, IconButton } from "../../kit";
import { ICON_NAMES } from "../../kit/icon/icons";
import "../../kit/kit.css";
import "./kit-icons.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import launchCss from "../../tokens/generated/css/launch.css?raw";
import launchSystemCss from "../../tokens/generated/css/launch.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";
import ledgerCss from "../../tokens/generated/css/ledger.css?raw";
import ledgerSystemCss from "../../tokens/generated/css/ledger.system.css?raw";
import consoleCss from "../../tokens/generated/css/console.css?raw";
import consoleSystemCss from "../../tokens/generated/css/console.system.css?raw";
import solarCss from "../../tokens/generated/css/solar.css?raw";
import solarSystemCss from "../../tokens/generated/css/solar.system.css?raw";

const SOURCES: Record<string, string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  launch: [launchCss, launchSystemCss],
  riot: [riotCss, riotSystemCss],
  ledger: [ledgerCss, ledgerSystemCss],
  console: [consoleCss, consoleSystemCss],
  solar: [solarCss, solarSystemCss],
};
for (const [brand, files] of Object.entries(SOURCES)) {
  const style = document.createElement("style");
  style.dataset.brandTokens = brand;
  style.textContent = files
    .map((css) =>
      css
        .replace(/@import [^;]+;\n/g, "")
        .replace(
          /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
          "",
        )
        .replaceAll(":root", `[data-brand="${brand}"]`),
    )
    .join("\n");
  document.head.append(style);
}

type Panel = { brand: string; theme: "light" | "dark" };
const SHEET: Panel[] = [
  { brand: "orrery", theme: "light" },
  { brand: "orrery", theme: "dark" },
  { brand: "launch", theme: "light" },
  { brand: "launch", theme: "dark" },
  { brand: "riot", theme: "light" },
  { brand: "riot", theme: "dark" },
];
const MORE: Panel[] = [
  { brand: "ledger", theme: "light" },
  { brand: "console", theme: "dark" },
  { brand: "solar", theme: "dark" },
];

function IconPanel({ brand, theme }: Panel) {
  const id = `${brand}-${theme}`;
  return (
    <section
      className="ico-panel"
      data-panel={id}
      data-brand={brand}
      data-theme={theme}
      aria-label={`${brand} ${theme}`}
    >
      <h2 className="ico-panel__title">
        {brand[0].toUpperCase() + brand.slice(1)}, {theme}
      </h2>
      <div className="ico-grid">
        {ICON_NAMES.map((name) => (
          <div key={name} className="ico-cell" data-cell={name}>
            <Icon name={name} />
            <span className="ico-cell__name">{name.replaceAll("-", " ")}</span>
          </div>
        ))}
      </div>
      <div className="ico-row" data-row="in use">
        <IconButton icon="more" aria-label="More" />
        <IconButton icon="edit" variant="quiet" aria-label="Edit" />
        <IconButton icon="close" size="s" aria-label="Close" />
        <Button variant="primary">
          <Icon name="send" />
          Send
        </Button>
        <span className="ico-inline">
          <Icon name="lock" size={16} label="Private" />
          <Icon name="star" size={24} />
          Starred
        </span>
      </div>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main>
      <div className="ico-sheet" data-sheet="">
        {SHEET.map((p) => (
          <IconPanel key={`${p.brand}-${p.theme}`} {...p} />
        ))}
      </div>
      <div className="ico-more" data-more="">
        {MORE.map((p) => (
          <IconPanel key={`${p.brand}-${p.theme}`} {...p} />
        ))}
      </div>
    </main>
  </StrictMode>,
);
