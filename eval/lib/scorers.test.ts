// The lane 1 catalog scorer raises nothing on the kit's own golden examples, which are right by definition: a finding there is
// a false one, in the scorer or in the catalog it reads. No model, no browser.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { REPO } from "./common.mjs";
import { catalog } from "./scorers.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-scorers-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const score = (source: string) => {
  const dir = path.join(tmp, String(n++));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "solution.tsx"), source);
  return catalog(dir);
};
const page = (jsx: string) =>
  score(
    `import { Chip, Figure, Table } from "./kit";\nexport default () => (${jsx});\n`,
  );

const examples = fs
  .readdirSync(path.join(REPO, "kit"), { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".example.tsx"))
  .sort();

describe("catalog scorer: no finding on a golden example", () => {
  it.each(examples)("%s", (file) => {
    const source = fs.readFileSync(path.join(REPO, "kit", file), "utf8");
    // A solution imports the kit from "./kit".
    expect(
      score(source.replaceAll('from "../index"', 'from "./kit"')).details,
    ).toEqual([]);
  });
});

describe("catalog scorer: children", () => {
  it("a required children is met by what sits between the tags, or by the prop", () => {
    for (const jsx of [
      "<Chip>Beta</Chip>",
      "<Chip>{name}</Chip>",
      "<Chip><b>Beta</b></Chip>",
      '<Chip children="Beta" />',
    ])
      expect(page(jsx).details, jsx).toEqual([]);
  });
  it("and still missing when nothing is there", () => {
    for (const jsx of ["<Chip />", "<Chip></Chip>", "<Chip>\n  {/* none */}\n</Chip>"])
      expect(page(jsx).details, jsx).toEqual([
        expect.stringMatching(/<Chip> .*children|Chip is missing required prop "children"/),
      ]);
  });
});

describe("catalog scorer: a row sits in the head or the body", () => {
  it("in either, and in neither", () => {
    const table = (part: string) =>
      page(
        `<Table.Root><Table.${part}><Table.Row><Table.Cell>1</Table.Cell></Table.Row></Table.${part}></Table.Root>`,
      ).details.filter((d) => /must sit inside/.test(d));
    expect(table("Head")).toEqual([]);
    expect(table("Body")).toEqual([]);
    expect(
      page(
        "<Table.Root><Table.Row><Table.Cell>1</Table.Cell></Table.Row></Table.Root>",
      ).details,
    ).toContainEqual(
      expect.stringMatching(
        /Table\.Row must sit inside Table\.Head or Table\.Body$/,
      ),
    );
  });
});
