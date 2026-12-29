// orrery-brand: cotterpin
// Cotterpin: a chat that fixes a skipping chain, built from the Orrery kit. app.css holds the drawings: one large one that follows
// the conversation, and a chain that is the gauge and the step list. Everything else is a kit part with no style of its own.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bleed, Button, Card, Checkbox, Composer, Field, Figure, Gauge, Heading, Message, Page, PageHeader, RowList, Stack, Steps, Thread } from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { GEARS, OPENING, SMALL_TALK, STRETCH, usd, verdict, type Gears, type Stretch, type Verdict } from "./data";
import { ChainOnRuler } from "./ChainOnRuler";
import { ChainScale, LinkMarker, LinkPlate, PartPicture } from "./Links";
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
  return <Chat key={run} restarted={run > 0} onRestart={() => setRun(run + 1)} />;
}

function Chat({ restarted, onRestart }: { restarted: boolean; onRestart: () => void }) {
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
  useEffect(() => {
    column.current?.querySelector('[role="log"]')?.scrollTo(0, 0);
  }, []);

  // A press on an answer takes the answers away, so the keyboard goes on to the reply that asks the next thing.
  useEffect(() => {
    if (last.panel && last.id > 2) column.current?.querySelector<HTMLElement>('[role="log"] article:last-of-type')?.focus({ preventScroll: true });
  }, [last.id, last.panel]);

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
        look={look}
        onLook={setLook}
        onAnswer={(id) => {
          setStretch(id);
          setLook(undefined); // the answers go away under the pointer, so none of them says it left
          say(STRETCH.find((s) => s.id === id)!.label, "How many gears are at the back?", "gears");
        }}
      />
    ),
    gears: () => !gears && (
      <Stack className="ct-two" direction="row" gap={8}>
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
    repair: () => result && <RepairPanel steps={result.steps} now={now} done={done} onDone={setDone} />,
  };

  // The drawing beside the talk: the drivetrain, with the part to touch at each step. A phone has room for the chain alone, along the
  // edge of the header, and shows the part in the step list instead.
  const now = repairing ? (result!.steps.find((_, i) => !done.includes(i)) ?? result!.steps.at(-1)!) : undefined;
  const scene = (
    <div className="ct-picture">
      <StepPanel step={now} tall />
      <div className="ct-band"><ChainScale worn /></div>
    </div>
  );

  return (
    <Page ref={column}>
      <Bleed
        height="fill"
        panelHeight="fill"
        panelShape="column"
        panelColumns={7}
        ground="selected"
        picture={scene}
        panel={
          <>
            <Thread.Root className="ct-thread">
              {items.map((m) => {
                const all = words(m.text), whole = m.said >= all.length;
                const shown = whole ? m.text : all.slice(0, m.said).join(" ");
                return (
                  <Message key={m.id} tabIndex={-1} role={m.role} author={m.role === "assistant" ? "Cotterpin" : "You"} status={whole || m.stopped ? "done" : "streaming"} copyText={m.panel ? false : shown}>
                    <p>{shown}</p>
                    {(whole || m.stopped) && m.panel && panels[m.panel]()}
                  </Message>
                );
              })}
            </Thread.Root>
            <Composer
              label="Message Cotterpin"
              placeholder="Ask about brakes or a flat"
              hint=""
              compact
              streaming={streaming}
              onStop={() => setItems((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, stopped: true } : m)))}
              onSend={(text) => say(text.trim(), SMALL_TALK.find((t) => t.match.test(text))!.reply)}
            />
          </>
        }
      >
        <PageHeader className="ct-header" size="l" title="Cotterpin" description="Bicycle repairs, one step at a time" actions={<Button size="s" onClick={onRestart} autoFocus={restarted}>Start over</Button>} />
      </Bleed>
    </Page>
  );
}

const PAST: Record<Stretch, number> = { under: 1 / 32, sixteenth: 1 / 16, eighth: 1 / 8 };
function RulerPanel({ answer, look, onLook, onAnswer }: { answer?: Stretch; look?: Stretch; onLook: (id?: Stretch) => void; onAnswer: (id: Stretch) => void }) {
  return (
    <Card.Root render={<section />} aria-labelledby="ruler-title">
      <Card.Media><ChainOnRuler past={PAST[look ?? answer ?? "sixteenth"]} /></Card.Media>
      <Heading level={2} id="ruler-title">How far past 12 is it?</Heading>
      {!answer && (
        <Card.Body className="ct-answers">
          {STRETCH.map((s) => (
            <Button key={s.id} onPointerEnter={() => onLook(s.id)} onPointerLeave={() => onLook()} onFocus={() => onLook(s.id)} onBlur={() => onLook()} onClick={() => onAnswer(s.id)}>
              {s.label}
            </Button>
          ))}
        </Card.Body>
      )}
    </Card.Root>
  );
}

function VerdictPanel({ percent, limit, result, started, onStart }: { percent: number; limit: number; result: Verdict; started: boolean; onStart: () => void }) {
  const [have, setHave] = useState<string[]>([]);
  const total = result.parts.filter((p) => !have.includes(p.id)).reduce((n, p) => n + p.price, 0);
  return (
    <Card.Root render={<section />} aria-labelledby="verdict-title">
      <div className="ct-wear">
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
      </div>
      <Heading level={2} id="verdict-title">{result.title}</Heading>
      {result.parts.length > 0 && (
        <RowList.Root className="ct-parts" aria-label="Parts">
          {result.parts.map((p) => (
            <RowList.Row
              key={p.id}
              leading={<PartPicture id={p.id} />}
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
      {!started && <Button variant="primary" size="l" onClick={onStart}>Start the repair</Button>}
    </Card.Root>
  );
}

function RepairPanel({ steps, now, done, onDone }: { steps: string[]; now?: string; done: number[]; onDone: (done: number[]) => void }) {
  const at = steps.findIndex((_, i) => !done.includes(i));
  return (
    <Card.Root render={<section />} aria-labelledby="repair-title">
      <Card.Media className="ct-part"><StepPanel step={now} /></Card.Media>
      <Heading level={2} id="repair-title" aria-live="polite">{`${done.length} of ${steps.length} done`}</Heading>
      <Steps.Root className="ct-steps" aria-labelledby="repair-title" marker={<LinkMarker />} connector={<LinkPlate />}>
        {steps.map((s, i) => (
          <Steps.Step
            key={s}
            status={done.includes(i) ? "done" : i === at ? "current" : "todo"}
            onDoneChange={(on) => onDone(on ? [...done, i] : done.filter((n) => n !== i))}
          >
            {s}
          </Steps.Step>
        ))}
      </Steps.Root>
    </Card.Root>
  );
}
