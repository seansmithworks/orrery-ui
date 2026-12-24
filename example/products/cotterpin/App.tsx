// orrery-brand: cotterpin
// Cotterpin: a chat that fixes a skipping chain, built from the Orrery kit. app.css holds the drawings: one large one that follows
// the conversation, and a chain that is the gauge and the step list. Everything else is a kit part with no style of its own.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bleed, Button, Checkbox, Composer, Field, Figure, Gauge, Heading, Message, Page, PageHeader, RowList, Stack, Steps, Thread } from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { GEARS, OPENING, SMALL_TALK, STRETCH, usd, verdict, type Gears, type Stretch, type Verdict } from "./data";
import { ChainOnRuler } from "./ChainOnRuler";
import { ChainScale, LinkMarker, LinkPlate } from "./Links";
import { StepPanel } from "./StepPanel";

type Panel = "ruler" | "gears" | "verdict" | "repair";
type Item = { id: number; role: "user" | "assistant"; text: string; panel?: Panel; said: number; stopped?: boolean };
const words = (text: string) => text.split(" ");
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const WORD_MS = 45;

const START: Item[] = [
  { id: 1, role: "user", text: OPENING.user, said: Infinity },
  { id: 2, role: "assistant", text: OPENING.helper, panel: "ruler", said: Infinity },
];

export default function Cotterpin() {
  const [run, setRun] = useState(0);
  return <Chat key={run} onRestart={() => setRun(run + 1)} />;
}

function Chat({ onRestart }: { onRestart: () => void }) {
  const [items, setItems] = useState(START);
  const [stretch, setStretch] = useState<Stretch>();
  const [gears, setGears] = useState<Gears>();
  const [look, setLook] = useState<Stretch>();
  const [done, setDone] = useState<number[]>([]);
  const next = useRef(3);
  const last = items.at(-1)!;
  const streaming = last.role === "assistant" && !last.stopped && last.said < words(last.text).length;

  // One word at a time, until the reply is whole or stopped.
  useEffect(() => {
    if (!streaming) return;
    const timer = setInterval(() => setItems((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, said: m.said + 1 } : m))), WORD_MS);
    return () => clearInterval(timer);
  }, [streaming]);

  // The first visit reads from the top; the kit's thread always opens at its end.
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => column.current?.querySelector('[role="log"]')?.scrollTo(0, 0), []);

  // A reply with a panel can be taller than the thread, which follows its end: once it is whole, read it from its start.
  useEffect(() => {
    if (streaming || last.role !== "assistant" || !last.panel || last.id < 3) return;
    // Two frames on: the thread has followed its end by then, and this has the last word.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => column.current?.querySelector('[role="log"] article:last-of-type')?.scrollIntoView({ block: "start" }));
    });
    return () => cancelAnimationFrame(frame);
  }, [streaming, last.id, last.role, last.panel]);

  const say = (mine: string, reply: string, panel?: Panel) =>
    setItems((all) => [
      ...all.map((m) => (m.said < words(m.text).length && !m.stopped ? { ...m, said: Infinity } : m)),
      { id: next.current++, role: "user", text: mine, said: Infinity },
      { id: next.current++, role: "assistant", text: reply, panel, said: still() ? Infinity : 0 },
    ]);
  const result = stretch && gears ? verdict(stretch, gears) : undefined;
  const repairing = items.some((m) => m.panel === "repair");

  const panels: Record<Panel, () => ReactNode> = {
    ruler: () => (
      <RulerPanel
        answer={stretch}
        onLook={setLook}
        onAnswer={(id) => {
          setStretch(id);
          say(STRETCH.find((s) => s.id === id)!.label, "How many gears are at the back?", "gears");
        }}
      />
    ),
    gears: () => !gears && (
      <Stack direction="row" gap={12}>
        {GEARS.map((g) => (
          <Button
            key={g.id}
            onClick={() => {
              setGears(g.id);
              const v = verdict(stretch!, g.id);
              say(g.label, v.body, "verdict");
            }}
          >
            {g.label}
          </Button>
        ))}
      </Stack>
    ),
    verdict: () => result && (
      <VerdictPanel
        percent={STRETCH.find((s) => s.id === stretch)!.percent}
        limit={GEARS.find((g) => g.id === gears)!.limit}
        result={result}
        started={repairing}
        onStart={() => say("Start the repair", `About ${result.minutes} minutes. Tick each step as you go.`, "repair")}
      />
    ),
    repair: () => result && <RepairPanel steps={result.steps} done={done} onDone={setDone} />,
  };

  // The drawing beside the talk: the chain on its ruler while that is the question, then the part to touch at each step.
  const now = repairing ? (result!.steps.find((_, i) => !done.includes(i)) ?? result!.steps.at(-1)!) : undefined;
  const scene = !stretch
    ? <ChainOnRuler past={{ under: 1 / 32, sixteenth: 1 / 16, eighth: 1 / 8 }[look ?? "sixteenth"]} />
    : <StepPanel step={now} />;

  return (
    <Page ref={column}>
      <Bleed
        height="fill"
        panelHeight="fill"
        picture={scene}
        panel={
          <>
            <Thread.Root className="ct-thread">
              {items.map((m) => {
                const all = words(m.text), whole = m.said >= all.length;
                return (
                  <Message key={m.id} role={m.role} author={m.role === "assistant" ? "Cotterpin" : "You"} status={whole || m.stopped ? "done" : "streaming"} copyText={m.panel ? false : m.text}>
                    <p>{whole ? m.text : all.slice(0, m.said).join(" ")}</p>
                    {(whole || m.stopped) && m.panel && panels[m.panel]()}
                  </Message>
                );
              })}
            </Thread.Root>
            <Composer
              label="Message Cotterpin"
              placeholder="Ask about brakes or a flat"
              hint=""
              streaming={streaming}
              onStop={() => setItems((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, stopped: true } : m)))}
              onSend={(text) => say(text.trim(), SMALL_TALK.find((t) => t.match.test(text))!.reply)}
            />
          </>
        }
      >
        <PageHeader size="l" title="Cotterpin" description="Bicycle repairs, one step at a time" actions={<Button size="s" onClick={onRestart}>Start over</Button>} />
      </Bleed>
    </Page>
  );
}

function RulerPanel({ answer, onLook, onAnswer }: { answer?: Stretch; onLook: (id?: Stretch) => void; onAnswer: (id: Stretch) => void }) {
  return (
    <Stack render={<section />} aria-labelledby="ruler-title">
      <Heading level={2} id="ruler-title">How far past 12 is it?</Heading>
      {!answer && (
        <Stack gap={8}>
          {STRETCH.map((s) => (
            <Button key={s.id} onPointerEnter={() => onLook(s.id)} onPointerLeave={() => onLook()} onFocus={() => onLook(s.id)} onBlur={() => onLook()} onClick={() => onAnswer(s.id)}>
              {s.label}
            </Button>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function VerdictPanel({ percent, limit, result, started, onStart }: { percent: number; limit: number; result: Verdict; started: boolean; onStart: () => void }) {
  const [have, setHave] = useState<string[]>([]);
  const total = result.parts.filter((p) => !have.includes(p.id)).reduce((n, p) => n + p.price, 0);
  return (
    <Stack gap={24} render={<section />} aria-labelledby="verdict-title">
      <Heading level={2} id="verdict-title">{result.title}</Heading>
      <Stack gap={12}>
        <Figure className="ct-figure" size="display" value={percent / 100} format={{ style: "percent", minimumFractionDigits: 2 }} />
        <Gauge
          aria-label="Chain wear"
          value={percent}
          max={1}
          aria-valuetext={`${percent}%, your limit is ${limit}%`}
          mark={limit}
          markLabel={`Your limit is ${limit}%`}
          track={<ChainScale />}
          fill={<ChainScale worn />}
        />
      </Stack>
      {result.parts.length > 0 && (
        <RowList.Root aria-label="Parts">
          {result.parts.map((p) => (
            <RowList.Row
              key={p.id}
              title={p.name}
              secondary={p.why}
              trailing={usd(p.price)}
              meta={
                <Field.Root>
                  <Field.Label>
                    <Checkbox
                      checked={have.includes(p.id)}
                      aria-label={`I have this: ${p.name}`}
                      onCheckedChange={(on) => setHave((h) => (on ? [...h, p.id] : h.filter((id) => id !== p.id)))}
                    />
                    I have this
                  </Field.Label>
                </Field.Root>
              }
            />
          ))}
          <RowList.Row title="To buy" trailing={<span className="ct-total" aria-live="polite">{usd(total)}</span>} />
        </RowList.Root>
      )}
      {!started && <Button variant="primary" onClick={onStart}>Start the repair</Button>}
    </Stack>
  );
}

function RepairPanel({ steps, done, onDone }: { steps: string[]; done: number[]; onDone: (done: number[]) => void }) {
  const now = steps.findIndex((_, i) => !done.includes(i));
  return (
    <Stack render={<section />} aria-labelledby="repair-title">
      <Heading level={2} id="repair-title" aria-live="polite">{`${done.length} of ${steps.length} done`}</Heading>
      <Steps.Root className="ct-steps" aria-labelledby="repair-title" marker={<LinkMarker />} connector={<LinkPlate />}>
        {steps.map((s, i) => (
          <Steps.Step
            key={s}
            status={done.includes(i) ? "done" : i === now ? "current" : "todo"}
            onDoneChange={(on) => onDone(on ? [...done, i] : done.filter((n) => n !== i))}
          >
            {s}
          </Steps.Step>
        ))}
      </Steps.Root>
    </Stack>
  );
}
