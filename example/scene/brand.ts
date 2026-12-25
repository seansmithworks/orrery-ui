// The page's brand and mode switch. Brand Orrery's tokens are the page's own; another brand's go in
// one style element after them, and come out again when it leaves.
import riot from "../../tokens/generated/css/riot.css?raw";
import riotSystem from "../../tokens/generated/css/riot.system.css?raw";
import ledger from "../../tokens/generated/css/ledger.css?raw";
import ledgerSystem from "../../tokens/generated/css/ledger.system.css?raw";

export const BRANDS = {
  orrery: "Orrery",
  riot: "Riot",
  ledger: "Ledger",
} as const;
export type Brand = keyof typeof BRANDS;
export const MODES = { light: "Light", dark: "Dark" } as const;
export type Mode = keyof typeof MODES;

const CSS: Record<Brand, string> = {
  orrery: "",
  riot: riot + riotSystem,
  ledger: ledger + ledgerSystem,
};

const style = document.createElement("style");
document.head.append(style);

/** Tokens first, then the attributes, so a scene that watches the attributes reads the new tokens. */
export function wear(brand: Brand, mode: Mode) {
  if (style.dataset.brand !== brand) {
    style.dataset.brand = brand;
    style.textContent = CSS[brand];
  }
  document.documentElement.dataset.brand = brand;
  document.documentElement.dataset.theme = mode;
}
