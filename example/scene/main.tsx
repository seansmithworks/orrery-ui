// The 3D page: one orrery, three poses, any brand. The scene file and three.js load on demand.
import { StrictMode, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "../../tokens/generated/css/orrery.css";
import "../../tokens/generated/css/orrery.system.css";
import "../../kit/kit.css";
import "../../packages/scene/src/scene.css";
import "./scene.css";
import {
  Chip,
  Field,
  Grid,
  Heading,
  Page,
  PageHeader,
  Select,
  Stack,
  Text,
} from "../../kit";
import { Scene } from "../../packages/scene/src";
import { hooks } from "./hooks";
import { BRANDS, MODES, wear, type Brand, type Mode } from "./brand";

const PARTS = [
  {
    pose: "front",
    name: "The whole instrument",
    about:
      "A sun stands on a central column. Three planets circle it on curved arms: a small dark one, one with its own moon, and a large one with rings.",
  },
  {
    pose: "gears",
    name: "The gear train",
    about:
      "One upright shaft turns three stacked wheels. The wheels have 36, 42 and 48 teeth, so the inner planet laps the outer one.",
  },
  {
    pose: "above",
    name: "The calendar ring",
    about:
      "A metal ring round the stand is marked in 72 steps, with a longer mark at each of the twelve months.",
  },
] as const;

const query = new URLSearchParams(location.search);
const asked = <T extends string>(
  name: string,
  known: Record<T, string>,
  otherwise: T,
) => {
  const value = query.get(name) as T | null;
  return value && value in known ? value : otherwise;
};

const posterOf = (brand: Brand, mode: Mode) =>
  POSTERS[`./posters/${brand}-${mode}.webp`];
declare global {
  interface ImportMeta {
    glob<T>(pattern: string, options: { eager: true }): Record<string, T>;
  }
}
const POSTERS = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: string }>("./posters/*.webp", { eager: true }),
  ).map(([path, file]) => [path, file.default]),
);

// ?subject=plain is a few shapes in place of the orrery, for checks of the frame itself.
const subject = query.get("subject");
const load = () => (subject ? import("./plain") : import("./orrery"));

function Pick<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <Field.Root>
      <Field.Label>{label}</Field.Label>
      <Select.Root
        items={options}
        value={value}
        onValueChange={(next) => next && onChange(next as T)}
      >
        <Select.Trigger />
        <Select.Popup>
          {(Object.keys(options) as T[]).map((key) => (
            <Select.Item key={key} value={key}>
              {options[key]}
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </Field.Root>
  );
}

function App() {
  const [brand, setBrand] = useState(asked("brand", BRANDS, "orrery"));
  const [mode, setMode] = useState(asked("mode", MODES, "light"));
  const [pose, setPose] = useState<string>("front");
  const [shown, setShown] = useState(true);
  // Without a running scene there is no camera to move, so the names below are off. They are the same chips either way: a
  // name that turned from a tag into a button would grow, and push the page down as the scene arrives.
  const [live, setLive] = useState(false);
  // At once, the scene's own clean-up and all. React would otherwise run that a little after the element is gone, and a
  // check that looked in between would find the scene still whole. The names below follow in their own time.
  hooks.__showScene = (next) => flushSync(() => setShown(next));
  useLayoutEffect(() => wear(brand, mode), [brand, mode]);

  return (
    <Page render={<main />}>
      <PageHeader
        title="Orrery"
        description="A clockwork model of the planets, lit by the brand it stands in."
        actions={
          <div className="scene-page__switches">
            <Pick
              label="Brand"
              options={BRANDS}
              value={brand}
              onChange={setBrand}
            />
            <Pick
              label="Mode"
              options={MODES}
              value={mode}
              onChange={setMode}
            />
          </div>
        }
      />
      {shown && (
        <Scene
          className="scene-page__scene"
          label="An orrery: a sun and three planets on curved metal arms, above a train of gears on a round stand."
          poster={
            <img src={posterOf(brand, mode)} alt="" width={1200} height={800} />
          }
          load={load}
          pose={pose}
          onReadyChange={setLive}
        />
      )}
      <Stack>
        <Heading level={2}>Look closer</Heading>
        <Grid columns={3} role="list">
          {PARTS.map((part) => (
            <Stack key={part.pose} gap={8} role="listitem">
              <div>
                <Chip
                  disabled={!live}
                  selected={live && pose === part.pose}
                  onSelectedChange={() => setPose(part.pose)}
                >
                  {part.name}
                </Chip>
              </div>
              <Text tone="muted">{part.about}</Text>
            </Stack>
          ))}
        </Grid>
      </Stack>
    </Page>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
