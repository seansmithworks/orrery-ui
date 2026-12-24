import { StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import skerrowCss from "../../tokens/generated/css/skerrow.css?raw";
import skerrowSystemCss from "../../tokens/generated/css/skerrow.system.css?raw";
import germaneCss from "../../tokens/generated/css/germane.css?raw";
import germaneSystemCss from "../../tokens/generated/css/germane.system.css?raw";
import cotterpinCss from "../../tokens/generated/css/cotterpin.css?raw";
import cotterpinSystemCss from "../../tokens/generated/css/cotterpin.system.css?raw";

// One page for the three example products, in both builds. BRIEFS.md says what each one does.
type App = { default: ComponentType };
const PRODUCTS: Record<
  string,
  { title: string; theme: "light" | "dark"; tokens: string[]; orrery: () => Promise<App>; plain: () => Promise<App> }
> = {
  skerrow: {
    title: "Skerrow",
    theme: "dark",
    tokens: [skerrowCss, skerrowSystemCss],
    orrery: () => import("./skerrow/App"),
    plain: () => import("./plain/skerrow/App"),
  },
  germane: {
    title: "Germane",
    theme: "light",
    tokens: [germaneCss, germaneSystemCss],
    orrery: () => import("./germane/App"),
    plain: () => import("./plain/germane/App"),
  },
  cotterpin: {
    title: "Cotterpin",
    theme: "light",
    tokens: [cotterpinCss, cotterpinSystemCss],
    orrery: () => import("./cotterpin/App"),
    plain: () => import("./plain/cotterpin/App"),
  },
};

const query = new URLSearchParams(location.search);
const product = PRODUCTS[query.get("product") ?? ""] ?? PRODUCTS.skerrow!;
const theme = query.get("theme");
document.documentElement.dataset.theme = theme === "light" || theme === "dark" ? theme : product.theme;
document.title = product.title;

// The generated CSS follows the system's setting through a media block; here data-theme alone picks the mode.
const style = document.createElement("style");
style.textContent = product.tokens
  .map((css) => css.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""))
  .join("\n");
document.head.prepend(style);

const load = query.get("build") === "plain" ? product.plain : product.orrery;
void load().then(({ default: App }) =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
