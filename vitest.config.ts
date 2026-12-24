import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "kit/**/*.test.tsx",
      "example/**/*.test.ts",
      "gen/**/*.test.ts",
      // The checks themselves: the page checker and the eval scorers, with no browser and no model.
      "artifact/check/*.test.ts",
      "eval/*.test.ts",
    ],
  },
});
