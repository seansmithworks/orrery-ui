// Next's pages folder refuses a stylesheet imported by a component, so a job's CSS is loaded by the page, as the kit's is.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("no file of a job imports CSS", () => {
  const jobs = path.dirname(fileURLToPath(import.meta.url));
  const files = (fs.readdirSync(jobs, { recursive: true }) as string[]).filter(
    (f) => /\.[jt]sx?$/.test(f) && !/\.test(-d)?\./.test(f),
  );
  expect(files).toContain(path.join("chat", "Chat.tsx"));
  expect(files.filter((f) => /["'][^"'\n]+\.css(\?\w+)?["']/.test(fs.readFileSync(path.join(jobs, f), "utf8")))).toEqual([]);
});
