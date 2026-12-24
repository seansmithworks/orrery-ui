// orrery-brand: cotterpin
// Cotterpin: a chat that fixes a skipping chain, built from the Orrery kit. app.css holds the drawing, the balloon's tail and
// the column's height; the messages, the answers, the numbers, the lists and the box are kit parts with no style of their own.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Card, Checkbox, Composer, Field, Figure, Heading, Message, Page, PageHeader, RowList, Stack, Thread } from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { GEARS, OPENING, SMALL_TALK, STRETCH, usd, verdict, type Gears, type Stretch, type Verdict } from "./data";
import { ChainOnRuler } from "./ChainOnRuler";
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
    repair: () => result && <RepairPanel steps={result.steps} />,
  };

  return (
    <Page ref={column} className="ct-page">
      <PageHeader title="Cotterpin" description="Bicycle repairs, one step at a time" actions={<Button size="s" onClick={onRestart}>Start over</Button>} />
      <Thread.Root className="ct-thread">
        {items.map((m) => {
          const all = words(m.text), whole = m.said >= all.length;
          return (
            <Message key={m.id} role={m.role} author={m.role === "assistant" ? "Cotterpin" : "You"} status={whole || m.stopped ? "done" : "streaming"} copyText={m.text} className="ct-balloon">
              <p>{whole ? m.text : all.slice(0, m.said).join(" ")}</p>
              {(whole || m.stopped) && m.panel && panels[m.panel]()}
            </Message>
          );
        })}
      </Thread.Root>
      <Composer
        label="Message Cotterpin"
        placeholder="Ask about chains, brakes or punctures"
        hint=""
        data-off-grid="Centered under the thread, at its reading width"
        streaming={streaming}
        onStop={() => setItems((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, stopped: true } : m)))}
        onSend={(text) => say(text.trim(), SMALL_TALK.find((t) => t.match.test(text))!.reply)}
      />
    </Page>
  );
}

function RulerPanel({ answer, onAnswer }: { answer?: Stretch; onAnswer: (id: Stretch) => void }) {
  const [look, setLook] = useState<Stretch>();
  const past = { under: 1 / 32, sixteenth: 1 / 16, eighth: 1 / 8 }[look ?? answer ?? "sixteenth"];
  return (
    <Card.Root render={<section />} aria-labelledby="ruler-title">
      <Card.Body>
        <ChainOnRuler past={past} />
        <Heading level={2} id="ruler-title">How far past 12 is it?</Heading>
        {!answer && (
          <Stack gap={8}>
            {STRETCH.map((s) => (
              <Button key={s.id} onPointerEnter={() => setLook(s.id)} onPointerLeave={() => setLook(undefined)} onFocus={() => setLook(s.id)} onBlur={() => setLook(undefined)} onClick={() => onAnswer(s.id)}>
                {s.label}
              </Button>
            ))}
          </Stack>
        )}
      </Card.Body>
    </Card.Root>
  );
}

function VerdictPanel({ percent, limit, result, started, onStart }: { percent: number; limit: number; result: Verdict; started: boolean; onStart: () => void }) {
  const [have, setHave] = useState<string[]>([]);
  const total = result.parts.filter((p) => !have.includes(p.id)).reduce((n, p) => n + p.price, 0);
  return (
    <Card.Root render={<section />} aria-labelledby="verdict-title">
      <Card.Body>
        <div className="ct-pair">
          <Stack>
            <Heading level={2} id="verdict-title">{result.title}</Heading>
            <Figure className="ct-figure" size="display" value={percent / 100} format={{ style: "percent", minimumFractionDigits: 2 }} label={`Your limit is ${limit}%`} />
          </Stack>
          {result.parts.length > 0 && (
            <Stack>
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
              </RowList.Root>
              <Figure className="ct-figure" value={total} format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }} label="To buy" aria-live="polite" />
            </Stack>
          )}
        </div>
      </Card.Body>
      {!started && <Card.Footer><Button variant="primary" onClick={onStart}>Start the repair</Button></Card.Footer>}
    </Card.Root>
  );
}

function RepairPanel({ steps }: { steps: string[] }) {
  const [done, setDone] = useState<number[]>([]);
  const now = steps.find((_, i) => !done.includes(i)) ?? steps.at(-1)!;
  return (
    <Card.Root render={<section />} aria-labelledby="repair-title">
      <Card.Body>
        <div className="ct-pair">
          <StepPanel step={now} />
          <Stack>
            <Heading level={2} id="repair-title" aria-live="polite">{`${done.length} of ${steps.length} done`}</Heading>
            <ol className="ct-steps">
              {steps.map((s, i) => (
                <li key={s}>
                  <Field.Root>
                    <Field.Label>
                      <Checkbox checked={done.includes(i)} onCheckedChange={(on) => setDone((d) => (on ? [...d, i] : d.filter((n) => n !== i)))} />
                      <span className={done.includes(i) ? "ct-done" : undefined}>{s}</span>
                    </Field.Label>
                  </Field.Root>
                </li>
              ))}
            </ol>
          </Stack>
        </div>
      </Card.Body>
    </Card.Root>
  );
}
