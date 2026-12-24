import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import "../../packages/motion/generated/springs.css";
import "../../packages/motion/src/move.css";
import "../../packages/motion/src/page.css";
import "./motion.css";
import { App } from "./App";
import { runSlowly } from "./speed";

const query = new URLSearchParams(location.search);
const theme = query.get("theme");
if (theme === "dark" || theme === "light")
  document.documentElement.dataset.theme = theme;
runSlowly();
const brand = query.get("brand");
if (brand === "riot") {
  document.documentElement.dataset.brand = brand;
  await import("../../tokens/generated/css/riot.css");
  await import("../../tokens/generated/css/riot.system.css");
} else if (brand === "ledger") {
  document.documentElement.dataset.brand = brand;
  await import("../../tokens/generated/css/ledger.css");
  await import("../../tokens/generated/css/ledger.system.css");
} else {
  await import("../../tokens/generated/css/orrery.css");
  await import("../../tokens/generated/css/orrery.system.css");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App tuning={query.has("tune")} />
  </StrictMode>,
);
