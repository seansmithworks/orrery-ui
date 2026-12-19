// Fixture for example/kit/data-display.kit.spec.ts: the data display golden examples (Figure, DataList and
// RowList, Table, the charts) in one brand and mode, picked by ?brand=<name>&theme=<light|dark>. Each brand's
// generated token CSS loads alone, with its prefers-color-scheme block dropped so data-theme picks the mode,
// as example/worlds does. Nothing here styles a kit part: every difference between brands comes from tokens.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import FigureExample from "../../kit/figure/Figure.example";
import DataListExample from "../../kit/datalist/DataList.example";
import TableExample from "../../kit/table/Table.example";
import ChartExample from "../../kit/chart/Chart.example";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import launchCss from "../../tokens/generated/css/launch.css?raw";
import launchSystemCss from "../../tokens/generated/css/launch.system.css?raw";
import ledgerCss from "../../tokens/generated/css/ledger.css?raw";
import ledgerSystemCss from "../../tokens/generated/css/ledger.system.css?raw";
import consoleCss from "../../tokens/generated/css/console.css?raw";
import consoleSystemCss from "../../tokens/generated/css/console.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";
import solarCss from "../../tokens/generated/css/solar.css?raw";
import solarSystemCss from "../../tokens/generated/css/solar.system.css?raw";

const BRANDS: Record<string, readonly string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  launch: [launchCss, launchSystemCss],
  ledger: [ledgerCss, ledgerSystemCss],
  console: [consoleCss, consoleSystemCss],
  riot: [riotCss, riotSystemCss],
  solar: [solarCss, solarSystemCss],
};

const params = new URLSearchParams(location.search);
const brand = BRANDS[params.get("brand") ?? ""]
  ? params.get("brand")!
  : "orrery";
const theme = params.get("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.brand = brand;
document.documentElement.dataset.theme = theme;
const style = document.createElement("style");
style.textContent = BRANDS[brand]
  .map((f) =>
    f.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""),
  )
  .join("\n");
document.head.prepend(style);

const SECTIONS = [
  ["Figure", FigureExample],
  ["DataList", DataListExample],
  ["Table", TableExample],
  ["Chart", ChartExample],
] as const;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main
      data-sheet=""
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
        gap: "var(--space-48)",
        padding: "var(--space-32)",
        minHeight: "100vh",
        boxSizing: "border-box",
        background: "var(--page)",
        color: "var(--text)",
        fontFamily: "var(--font-sans)",
      }}
    >
      {SECTIONS.map(([name, Example]) => (
        <section key={name} data-component={name} aria-label={name}>
          <Example />
        </section>
      ))}
    </main>
  </StrictMode>,
);
