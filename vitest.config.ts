import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    // The default 5s is near what src/naming.test.ts takes on a busy machine, now that example/kit/behavior.test.tsx runs beside it.
    testTimeout: 30_000,
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "kit/**/*.test.ts",
      "kit/**/*.test.tsx",
      "packages/*/src/**/*.test.{ts,tsx}",
      "example/**/*.test.ts",
      "example/**/*.test.tsx",
      "gen/**/*.test.ts",
      // The checks themselves: the page checker and the eval scorers, with no browser and no model.
      "artifact/**/*.test.ts",
      "eval/*.test.ts",
      "eval/lib/**/*.test.ts",
    ],
  },
});
