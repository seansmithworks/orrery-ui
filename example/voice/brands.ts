// Puts one brand and mode on the page. The generated CSS follows the OS through a prefers-color-scheme block, which
// is dropped so the page's own switch decides (as example/fixtures/kit-chat.tsx does).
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

const FILES: Record<string, string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  launch: [launchCss, launchSystemCss],
  ledger: [ledgerCss, ledgerSystemCss],
  console: [consoleCss, consoleSystemCss],
  riot: [riotCss, riotSystemCss],
  solar: [solarCss, solarSystemCss],
};
/** Brand names as the Select shows them. */
export const BRANDS: Record<string, string> = Object.fromEntries(
  Object.keys(FILES).map((id) => [id, id[0].toUpperCase() + id.slice(1)]),
);
/** Solar has one mode. */
export const darkOnly = (brand: string) => brand === "solar";

const sheet = document.createElement("style");
document.head.prepend(sheet);

export function showBrand(brand: string, dark: boolean) {
  sheet.textContent = FILES[brand]
    .map((css) =>
      css.replace(
        /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
        "",
      ),
    )
    .join("\n");
  const html = document.documentElement;
  html.dataset.brand = brand;
  html.dataset.theme = dark || darkOnly(brand) ? "dark" : "light";
}
