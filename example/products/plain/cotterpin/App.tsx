/// <reference types="vite/client" />
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { GEARS, OPENING, SMALL_TALK, STRETCH, usd, verdict, type Gears, type Stretch, type Verdict } from "../../cotterpin/data";
import "./app.css";

/* ------------------------------------------------------------------ */
/* Conversation                                                        */
/* ------------------------------------------------------------------ */

type Answers = "stretch" | "gears" | "start";
type Entry =
  | { id: number; kind: "rider"; text: string; answers?: Answers }
  | { id: number; kind: "reply"; text: string; shown: number; state: "arriving" | "done" | "stopped" }
  | { id: number; kind: "stretch" | "gears" | "verdict" | "repair" };

const wordsOf = (text: string) => text.split(" ");
const START: Entry[] = [
  { id: 1, kind: "rider", text: OPENING.user },
  { id: 2, kind: "reply", text: OPENING.helper, shown: wordsOf(OPENING.helper).length, state: "done" },
  { id: 3, kind: "stretch" },
];
const WORD_MS = 75;
const GEARS_QUESTION = "How many gears are at the back?";
const STRETCH_QUESTION = "How far past 12 is it?";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A new turn never leaves an older reply half written. */
const settle = (entries: Entry[]): Entry[] =>
  entries.map((e) => (e.kind === "reply" && e.state === "arriving" ? { ...e, state: "done", shown: wordsOf(e.text).length } : e));

const toggled = <T,>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};

export default function App() {
  const [entries, setEntries] = useState<Entry[]>(START);
  const [turn, setTurn] = useState(0);
  const [stretch, setStretch] = useState<Stretch | null>(null);
  const [gears, setGears] = useState<Gears | null>(null);
  const [have, setHave] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const nextId = useRef(10);
  const header = useRef<HTMLElement>(null);
  const riderEnd = useRef<HTMLDivElement>(null);

  const result = stretch && gears ? verdict(stretch, gears) : null;
  const started = entries.some((e) => e.kind === "repair");
  const finished = started && result !== null && done.size === result.steps.length;
  const arriving = entries.find((e) => e.kind === "reply" && e.state === "arriving")?.id ?? null;
  const lastRider = entries.reduce((id, e) => (e.kind === "rider" ? e.id : id), 0);

  // Words arrive one by one.
  useEffect(() => {
    if (arriving === null) return;
    const timer = window.setInterval(() => {
      setEntries((all) =>
        all.map((e) => {
          if (e.id !== arriving || e.kind !== "reply" || e.state !== "arriving") return e;
          const shown = e.shown + 1;
          return { ...e, shown, state: shown >= wordsOf(e.text).length ? "done" : "arriving" };
        }),
      );
    }, WORD_MS);
    return () => window.clearInterval(timer);
  }, [arriving]);

  // Each new turn comes into view whole; one taller than the screen starts at the rider's line.
  useLayoutEffect(() => {
    if (turn === 0) {
      window.scrollTo({ top: 0 });
      return;
    }
    const root = document.documentElement;
    const bar = header.current;
    const line = riderEnd.current;
    if (!bar || !line) return;
    const covered = window.matchMedia("(min-width: 1024px)").matches ? 0 : bar.offsetHeight + 10;
    const top = line.getBoundingClientRect().top + window.scrollY - covered - 20;
    window.scrollTo({ top: Math.min(top, root.scrollHeight - window.innerHeight), behavior: reducedMotion() ? "auto" : "smooth" });
  }, [turn]);

  const say = (text: string, answers: Answers | undefined, helper: (id: number) => Entry) => {
    const id = nextId.current;
    nextId.current += 2;
    setEntries((all) => {
      const old = answers ? all.findIndex((e) => e.kind === "rider" && e.answers === answers) : -1;
      const kept = settle(old >= 0 ? all.slice(0, old) : all);
      return [...kept, { id, kind: "rider", text, answers }, helper(id + 1)];
    });
    setTurn((t) => t + 1);
  };

  // Changing an earlier answer takes the conversation back to that point.
  const answerStretch = (id: Stretch) => {
    if (id === stretch) return;
    setStretch(id);
    setGears(null);
    setDone(new Set());
    say(STRETCH.find((s) => s.id === id)!.label, "stretch", (n) => ({ id: n, kind: "gears" }));
  };
  const answerGears = (id: Gears) => {
    if (id === gears) return;
    setGears(id);
    setDone(new Set());
    say(GEARS.find((g) => g.id === id)!.label, "gears", (n) => ({ id: n, kind: "verdict" }));
  };
  const start = () => say("Start the repair", "start", (n) => ({ id: n, kind: "repair" }));

  const ask = (text: string) => {
    const reply = SMALL_TALK.find((s) => s.match.test(text))!.reply;
    const whole = reducedMotion();
    say(text, undefined, (id) => ({ id, kind: "reply", text: reply, shown: whole ? wordsOf(reply).length : 0, state: whole ? "done" : "arriving" }));
  };
  const stop = () => setEntries((all) => all.map((e) => (e.kind === "reply" && e.state === "arriving" ? { ...e, state: "stopped" } : e)));

  const startOver = () => {
    setEntries(START);
    setStretch(null);
    setGears(null);
    setHave(new Set());
    setDone(new Set());
    setTurn(0);
    window.scrollTo({ top: 0 });
  };

  // How far the drawn chain has rolled: a little for every word, more for every answer and every step.
  const rolled =
    entries.reduce((sum, e) => sum + (e.kind === "reply" ? e.shown * 14 : 60), 0) + done.size * 100 + (finished ? 900 : 0);

  // What a screen reader hears, once a reply is whole.
  const last = entries[entries.length - 1];
  let spoken = "";
  if (last && turn > 0) {
    if (last.kind === "reply" && last.state === "done") spoken = last.text;
    if (last.kind === "reply" && last.state === "stopped") spoken = "Stopped";
    if (last.kind === "gears") spoken = GEARS_QUESTION;
    if (last.kind === "verdict" && result && stretch) spoken = `${STRETCH.find((s) => s.id === stretch)!.percent}%. ${result.title}. ${result.body}`;
    if (last.kind === "repair" && result) spoken = `${done.size} of ${result.steps.length} done`;
  }

  return (
    <div className="cp">
      <header className="cp-head" ref={header}>
        <div className="cp-brand">
          <h1>Cotterpin</h1>
          <p>Bicycle repairs, one step at a time</p>
        </div>
        <button type="button" className="cp-over" onClick={startOver}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M4 4v4.5h4.5M4.4 8.3A6.5 6.5 0 1 1 3.6 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Start over
        </button>
        <Drivetrain rolled={rolled} seated={finished} />
        <ChainStrip />
      </header>

      <main className="cp-chat">
        <div className="cp-thread">
          {entries.map((e) => {
            switch (e.kind) {
              case "rider":
                return (
                  <div key={e.id} className="cp-rider" ref={e.id === lastRider ? riderEnd : undefined}>
                    <p>{e.text}</p>
                  </div>
                );
              case "reply":
                return <Reply key={e.id} text={e.text} shown={e.shown} state={e.state} />;
              case "stretch":
                return <StretchCard key={e.id} value={stretch} onPick={answerStretch} />;
              case "gears":
                return <GearsCard key={e.id} value={gears} onPick={answerGears} />;
              case "verdict":
                return result && stretch && gears ? (
                  <VerdictCards
                    key={e.id}
                    result={result}
                    percent={STRETCH.find((s) => s.id === stretch)!.percent}
                    limit={GEARS.find((g) => g.id === gears)!.limit}
                    have={have}
                    onHave={(id) => setHave((h) => toggled(h, id))}
                    onStart={started ? null : start}
                  />
                ) : null;
              case "repair":
                return result ? <RepairCard key={e.id} steps={result.steps} done={done} onStep={(i) => setDone((d) => toggled(d, i))} /> : null;
            }
          })}
        </div>
        <Composer arriving={arriving !== null} onAsk={ask} onStop={stop} />
        <p className="cp-sr" role="status">
          {spoken}
        </p>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Messages and composer                                               */
/* ------------------------------------------------------------------ */

function Reply({ text, shown, state }: { text: string; shown: number; state: "arriving" | "done" | "stopped" }) {
  const words = wordsOf(text);
  // While it arrives, the unread words keep their place unseen, so nothing on the page moves.
  return (
    <div className="cp-helper">
      <p>
        {words.slice(0, shown).join(" ")}
        {state === "arriving" && (
          <>
            <span className="cp-caret" aria-hidden="true" />
            <span className="cp-unread" aria-hidden="true">
              {" " + words.slice(shown).join(" ")}
            </span>
          </>
        )}
      </p>
      {state === "stopped" && <p className="cp-stopped">Stopped</p>}
    </div>
  );
}

function Composer({ arriving, onAsk, onStop }: { arriving: boolean; onAsk: (text: string) => void; onStop: () => void }) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const send = () => {
    const said = text.trim().replace(/\s+/g, " ");
    if (said) {
      onAsk(said);
      setText("");
    }
    field.current?.focus();
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (arriving) {
      onStop();
      field.current?.focus();
    } else send();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === "Escape" && arriving) onStop();
  };
  return (
    <form className="cp-composer" onSubmit={onSubmit}>
      <div className="cp-field">
        <textarea
          ref={field}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message"
          placeholder="Ask about brakes or a flat"
          enterKeyHint="send"
        />
        <button type="submit" className="cp-send" aria-label={arriving ? "Stop" : "Send"} data-ready={arriving || text.trim() !== ""}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            {arriving ? (
              <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
            ) : (
              <path d="M12 19V5.5M5.5 12 12 5.5l6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Questions                                                           */
/* ------------------------------------------------------------------ */

function StretchCard({ value, onPick }: { value: Stretch | null; onPick: (id: Stretch) => void }) {
  const [preview, setPreview] = useState<Stretch | null>(null);
  const at = preview ?? value ?? "sixteenth";
  return (
    <section className="cp-card cp-ask" aria-labelledby="cp-q1">
      <div className="cp-drawing">
        <RulerDrawing percent={STRETCH.find((s) => s.id === at)!.percent} />
      </div>
      <div className="cp-body">
        <h2 id="cp-q1">{STRETCH_QUESTION}</h2>
        <div className="cp-options" role="group" aria-labelledby="cp-q1">
          {STRETCH.map((s) => (
            <button
              key={s.id}
              type="button"
              className="cp-option"
              aria-pressed={value === s.id}
              onClick={() => onPick(s.id)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPreview(s.id)}
              onPointerLeave={() => setPreview(null)}
              onFocus={() => setPreview(s.id)}
              onBlur={() => setPreview(null)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function GearsCard({ value, onPick }: { value: Gears | null; onPick: (id: Gears) => void }) {
  return (
    <section className="cp-card cp-ask" aria-labelledby="cp-q2">
      <div className="cp-body">
        <h2 id="cp-q2">{GEARS_QUESTION}</h2>
        <div className="cp-options cp-options-two" role="group" aria-labelledby="cp-q2">
          {GEARS.map((g) => (
            <button key={g.id} type="button" className="cp-option cp-tile" aria-pressed={value === g.id} onClick={() => onPick(g.id)}>
              <CassetteEdge cogs={g.id === "ten" ? 10 : 12} />
              {g.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Verdict, parts, repair                                              */
/* ------------------------------------------------------------------ */

const GAUGE_END = 1.25;
const place = (percent: number) => `${(percent / GAUGE_END) * 100}%`;

function VerdictCards(props: {
  result: Verdict;
  percent: number;
  limit: number;
  have: ReadonlySet<string>;
  onHave: (id: string) => void;
  onStart: (() => void) | null;
}) {
  const { result, percent, limit, have, onHave, onStart } = props;
  const total = result.parts.reduce((sum, p) => sum + (have.has(p.id) ? 0 : p.price), 0);
  const go = onStart && (
    <div className="cp-go">
      <button type="button" className="cp-primary" onClick={onStart}>
        Start the repair
      </button>
      <p>
        {result.steps.length} steps, {result.minutes} minutes
      </p>
    </div>
  );
  return (
    <>
      <section className="cp-card cp-verdict" data-tone={result.tone} aria-labelledby="cp-verdict">
        <div className="cp-body">
          <p className="cp-number">{percent}%</p>
          <div className="cp-gauge" style={{ "--wear": place(percent), "--limit": place(limit) } as CSSProperties}>
            <div className="cp-track" aria-hidden="true">
              <span className="cp-fill" />
              <span className="cp-mark" />
            </div>
            <p className="cp-limit">Your limit is {limit}%</p>
          </div>
          <h2 id="cp-verdict">{result.title}</h2>
          <p className="cp-prose">{result.body}</p>
          {result.parts.length === 0 && go}
        </div>
      </section>

      {result.parts.length > 0 && (
        <section className="cp-card" aria-labelledby="cp-parts">
          <div className="cp-body">
            <h2 id="cp-parts">Parts</h2>
            <ul className="cp-parts">
              {result.parts.map((p) => (
                <li key={p.id} data-have={have.has(p.id)}>
                  <PartPicture id={p.id} />
                  <div className="cp-part">
                    <h3>{p.name}</h3>
                    <p>{p.why}</p>
                  </div>
                  <p className="cp-price">{have.has(p.id) ? <s>{usd(p.price)}</s> : usd(p.price)}</p>
                  <label className="cp-have">
                    <input type="checkbox" className="cp-check" checked={have.has(p.id)} onChange={() => onHave(p.id)} aria-label={`I have this: ${p.name}`} />
                    I have this
                  </label>
                </li>
              ))}
            </ul>
            <div className="cp-total">
              <span id="cp-total">Total to buy</span>
              <output aria-labelledby="cp-total">{usd(total)}</output>
            </div>
            {go}
          </div>
        </section>
      )}
    </>
  );
}

function RepairCard({ steps, done, onStep }: { steps: string[]; done: ReadonlySet<number>; onStep: (i: number) => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  const next = steps.findIndex((_, i) => !done.has(i));
  // The button that opened this card is gone, so the keyboard picks up here.
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="cp-card cp-repair" aria-labelledby="cp-steps" data-finished={next === -1}>
      <div className="cp-body">
        <h2 id="cp-steps" ref={title} tabIndex={-1}>
          {done.size} of {steps.length} done
        </h2>
        <ol className="cp-steps">
          {steps.map((step, i) => (
            <li key={step} data-done={done.has(i)} data-next={i === next}>
              <label>
                <input type="checkbox" className="cp-check cp-pin" checked={done.has(i)} onChange={() => onStep(i)} />
                <span>{step}</span>
              </label>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Drawings. Everything is a chain, so everything shares two shapes:   */
/* a link plate and a toothed ring.                                    */
/* ------------------------------------------------------------------ */

/** A link plate from one pin at 0,0 to the next at p,0: round ends, narrow waist. */
const plate = (p: number, r: number) => {
  const w = r * 0.62;
  return `M0 ${-r}C${p * 0.28} ${-r} ${p * 0.32} ${-w} ${p / 2} ${-w}S${p * 0.72} ${-r} ${p} ${-r}A${r} ${r} 0 0 1 ${p} ${r}C${p * 0.72} ${r} ${p * 0.68} ${w} ${p / 2} ${w}S${p * 0.28} ${r} 0 ${r}A${r} ${r} 0 0 1 0 ${-r}Z`;
};

/** A ring of teeth whose first valley sits at angle 0. The pins of a chain rest on the pitch circle, one to a valley. */
const teeth = (count: number, radius: number, roller: number, tip: number) => {
  const step = (Math.PI * 2) / count;
  const side = roller / radius;
  const at = (angle: number, r: number) => `${(Math.cos(angle) * r).toFixed(2)} ${(Math.sin(angle) * r).toFixed(2)}`;
  let d = `M${at(-side, radius)}`;
  for (let i = 0; i < count; i++) {
    const a = i * step;
    d += `A${roller} ${roller} 0 0 0 ${at(a + side, radius)}L${at(a + step * 0.44, radius + tip)}L${at(a + step * 0.56, radius + tip)}L${at(a + step - side, radius)}`;
  }
  return d + "Z";
};

const SIXTEENTH = 10; // drawing units; an inch is 160 and a link is half of that
const TWELVE = 290;
const ZERO = 36;
const RULER_TOP = 92;
const tickLength = (sixteenths: number) => (sixteenths % 16 === 0 ? 30 : sixteenths % 8 === 0 ? 23 : sixteenths % 4 === 0 ? 17 : sixteenths % 2 === 0 ? 12 : 8);
const LINK_PLATE = plate(80, 26);

function RulerDrawing({ percent }: { percent: number }) {
  const past = (percent / 100) * 12 * 16 * SIXTEENTH;
  const ticks = (from: number, to: number, x: (n: number) => number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
      <line key={n} x1={x(n)} x2={x(n)} y1={RULER_TOP} y2={RULER_TOP + tickLength(n)} className="cp-tick" />
    ));
  return (
    <svg viewBox="0 10 360 156" className="cp-ruler" role="img" aria-label="A chain laid along a ruler. The first pin sits on zero and the last pin sits past 12.">
      <defs>
        <clipPath id="cp-cut-a">
          <path d="M0 0H81L74 21.5 81 43 74 64.5 81 86 74 107.5 81 129 74 150.5 81 172H0Z" />
        </clipPath>
        <clipPath id="cp-cut-b">
          <path d="M360 0H93L86 21.5 93 43 86 64.5 93 86 86 107.5 93 129 86 150.5 93 172H360Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#cp-cut-a)">
        <rect x="6" y={RULER_TOP} width="200" height="68" rx="8" className="cp-rule" />
        {ticks(0, 5, (n) => ZERO + n * SIXTEENTH)}
        <text x={ZERO} y="150">
          0
        </text>
        <path d={LINK_PLATE} transform={`translate(${ZERO} 50)`} className="cp-plate-a" />
        <circle cx={ZERO} cy="50" r="9.5" className="cp-rivet" />
        <line x1={ZERO} x2={ZERO} y1="50" y2={RULER_TOP + 30} className="cp-sight" />
        <circle cx={ZERO} cy="50" r="3.5" className="cp-sight-dot" />
      </g>
      <g clipPath="url(#cp-cut-b)">
        <rect x="40" y={RULER_TOP} width="314" height="68" rx="8" className="cp-rule" />
        <rect x={TWELVE} y={RULER_TOP} width="20" height="30" className="cp-past" style={{ transform: `scaleX(${past / 20})`, transformOrigin: `${TWELVE}px 0px` }} />
        {ticks(172, 197, (n) => TWELVE + (n - 192) * SIXTEENTH)}
        <line x1={TWELVE} x2={TWELVE} y1={RULER_TOP - 9} y2={RULER_TOP + 32} className="cp-tick-twelve" />
        <text x={TWELVE - 160} y="150">
          11
        </text>
        <text x={TWELVE} y="150">
          12
        </text>
        <g className="cp-slide" style={{ transform: `translateX(${past}px)` }}>
          <path d={LINK_PLATE} transform={`translate(${TWELVE - 160} 50)`} className="cp-plate-b" />
          <path d={LINK_PLATE} transform={`translate(${TWELVE - 240} 50)`} className="cp-plate-a" />
          <path d={LINK_PLATE} transform={`translate(${TWELVE - 80} 50)`} className="cp-plate-a" />
          <circle cx={TWELVE - 160} cy="50" r="9.5" className="cp-rivet" />
          <circle cx={TWELVE - 80} cy="50" r="9.5" className="cp-rivet" />
          <circle cx={TWELVE} cy="50" r="9.5" className="cp-rivet" />
          <line x1={TWELVE} x2={TWELVE} y1="50" y2={RULER_TOP + 30} className="cp-sight" />
          <circle cx={TWELVE} cy="50" r="3.5" className="cp-sight-dot" />
        </g>
      </g>
    </svg>
  );
}

/** A cassette seen from behind the bike: one bar per cog. */
function CassetteEdge({ cogs }: { cogs: number }) {
  const gap = 7.5;
  const left = 54 - ((cogs - 1) * gap) / 2;
  return (
    <svg viewBox="0 0 108 64" className="cp-edge" aria-hidden="true">
      <line x1="4" x2="104" y1="32" y2="32" className="cp-axle" />
      {Array.from({ length: cogs }, (_, i) => {
        const height = 60 - (i / (cogs - 1)) * 40;
        return <rect key={i} x={left + i * gap - 2.25} y={32 - height / 2} width="4.5" height={height} rx="2" fill="currentColor" />;
      })}
    </svg>
  );
}

const SMALL_PLATE = plate(20, 8);
const LONE_PLATE = plate(24, 11);
const SMALL_COG = teeth(14, 21, 2.9, 3);

function PartPicture({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 56 56" className="cp-picture" aria-hidden="true">
      {id === "chain" && (
        <g transform="rotate(-35 28 28)">
          <path d={SMALL_PLATE} transform="translate(18 28)" className="cp-plate-b" />
          <path d={SMALL_PLATE} transform="translate(-2 28)" className="cp-plate-a" />
          <path d={SMALL_PLATE} transform="translate(38 28)" className="cp-plate-a" />
          {[-2, 18, 38, 58].map((x) => (
            <circle key={x} cx={x} cy="28" r="2.6" className="cp-dot" />
          ))}
        </g>
      )}
      {id === "link" && (
        <g transform="rotate(-35 28 28)">
          <path d={LONE_PLATE} transform="translate(16 28)" className="cp-plate-a" />
          <circle cx="16" cy="28" r="4" className="cp-dot" />
          <path d="M34 28H41" className="cp-slot" />
          <circle cx="41" cy="28" r="4" className="cp-dot" />
        </g>
      )}
      {id === "cassette" && (
        <g transform="translate(28 28)">
          <path d={SMALL_COG} className="cp-plate-b" />
          <circle r="13.5" className="cp-plate-a" />
          <circle r="7" className="cp-hollow" />
        </g>
      )}
    </svg>
  );
}

/** On a phone the header's lower edge is a chain. */
function ChainStrip() {
  const link = plate(24, 7.5);
  return (
    <svg className="cp-strip" width="100%" height="20" aria-hidden="true">
      <defs>
        <pattern id="cp-links" width="48" height="20" patternUnits="userSpaceOnUse">
          <path d={link} transform="translate(12 10)" className="cp-link-b" />
          <path d={link} transform="translate(-12 10)" className="cp-link-a" />
          <path d={link} transform="translate(36 10)" className="cp-link-a" />
          <circle cx="12" cy="10" r="2.4" className="cp-link-pin" />
          <circle cx="36" cy="10" r="2.4" className="cp-link-pin" />
        </pattern>
      </defs>
      <rect width="100%" height="20" fill="url(#cp-links)" />
    </svg>
  );
}

/* The drivetrain: a real chain length around a real chainring and cog, so pins always land in valleys. */
const PITCH = 40;
const RING_TEETH = 28;
const COG_TEETH = 11;
const LINKS = 36;
const RING = (RING_TEETH * PITCH) / (Math.PI * 2);
const COG = (COG_TEETH * PITCH) / (Math.PI * 2);
const belt = (distance: number) => {
  const phi = Math.acos((RING - COG) / distance);
  const ringArc = RING * (Math.PI * 2 - 2 * phi);
  const span = distance * Math.sin(phi);
  const cogArc = COG * 2 * phi;
  return { distance, phi, ringArc, span, cogArc, length: ringArc + cogArc + span * 2 };
};
const BELT = (() => {
  let near = RING + COG;
  let far = 900;
  for (let i = 0; i < 40; i++) {
    const mid = (near + far) / 2;
    if (belt(mid).length < LINKS * PITCH) near = mid;
    else far = mid;
  }
  return belt((near + far) / 2);
})();
const onBelt = (travel: number, slack: number): [number, number] => {
  const { distance, phi, ringArc, span, cogArc, length } = BELT;
  let u = ((travel % length) + length) % length;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  if (u < ringArc) {
    const a = phi + u / RING;
    return [Math.cos(a) * RING, Math.sin(a) * RING];
  }
  u -= ringArc;
  if (u < span) {
    const t = u / span;
    return [RING * cos + (distance + (COG - RING) * cos) * t, -(RING + (COG - RING) * t) * sin];
  }
  u -= span;
  if (u < cogArc) {
    const a = -phi + u / COG;
    // A stretched chain climbs the teeth of the cog.
    const r = COG + slack * 13 * Math.sin((Math.PI * u) / cogArc);
    return [distance + Math.cos(a) * r, Math.sin(a) * r];
  }
  u -= cogArc;
  const t = u / span;
  return [distance + COG * cos + ((RING - COG) * cos - distance) * t, (COG + (RING - COG) * t) * sin];
};
const RING_TEETH_PATH = teeth(RING_TEETH, RING, 11.5, 11);
const COG_TEETH_PATH = teeth(COG_TEETH, COG, 11.5, 11);
const BELT_PLATE = plate(PITCH, 13);
const LINK_NUMBERS = Array.from({ length: LINKS }, (_, i) => i);
const degrees = (radians: number) => (radians * 180) / Math.PI;

function Drivetrain({ rolled, seated }: { rolled: number; seated: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const ring = useRef<SVGGElement>(null);
  const cog = useRef<SVGGElement>(null);
  const plates = useRef<(SVGPathElement | null)[]>([]);
  const pins = useRef<(SVGCircleElement | null)[]>([]);
  const now = useRef<{ travel: number; slack: number } | null>(null);

  useLayoutEffect(() => {
    const goal = { travel: rolled, slack: seated ? 0 : 1 };
    const draw = () => {
      const { travel, slack } = now.current!;
      ring.current?.setAttribute("transform", `rotate(${degrees(BELT.phi + travel / RING)})`);
      cog.current?.setAttribute("transform", `translate(${BELT.distance} 0) rotate(${degrees(-BELT.phi + (travel - BELT.ringArc - BELT.span) / COG)})`);
      for (const i of LINK_NUMBERS) {
        const [x, y] = onBelt(travel + i * PITCH, slack);
        const [x2, y2] = onBelt(travel + (i + 1) * PITCH, slack);
        const stretch = Math.hypot(x2 - x, y2 - y) / PITCH;
        plates.current[i]?.setAttribute("transform", `translate(${x} ${y}) rotate(${degrees(Math.atan2(y2 - y, x2 - x))}) scale(${stretch} 1)`);
        pins.current[i]?.setAttribute("transform", `translate(${x} ${y})`);
      }
    };
    const visible = (svg.current?.getClientRects().length ?? 0) > 0;
    if (!now.current || !visible || reducedMotion()) {
      now.current = goal;
      draw();
      return;
    }
    let frame = 0;
    let before = performance.now();
    const tick = (time: number) => {
      const state = now.current!;
      const ease = 1 - Math.exp(-Math.min(0.05, Math.max(0, time - before) / 1000) * 2.6);
      before = time;
      state.travel += (goal.travel - state.travel) * ease;
      state.slack += (goal.slack - state.slack) * ease;
      const resting = Math.abs(goal.travel - state.travel) < 0.2 && Math.abs(goal.slack - state.slack) < 0.01;
      if (resting) now.current = goal;
      draw();
      if (!resting) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [rolled, seated]);

  const link = (i: number) => (
    <path
      key={i}
      ref={(el) => {
        plates.current[i] = el;
      }}
      d={BELT_PLATE}
      className={i % 2 ? "cp-link-b" : "cp-link-a"}
    />
  );
  const arms = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
  return (
    <svg ref={svg} className="cp-drive" viewBox="0 0 440 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g transform="translate(172 352) rotate(-55)">
        <g ref={ring}>
          <path d={RING_TEETH_PATH} className="cp-metal" />
          <circle r={RING * 0.7} className="cp-window" />
          {arms.map((a) => (
            <line key={a} x1="0" y1="0" x2={Math.cos(a) * RING * 0.7} y2={Math.sin(a) * RING * 0.7} className="cp-arm-edge" />
          ))}
          <circle r="46" className="cp-metal" />
          {arms.map((a) => (
            <line key={a} x1="0" y1="0" x2={Math.cos(a) * RING * 0.76} y2={Math.sin(a) * RING * 0.76} className="cp-arm" />
          ))}
          {arms.map((a) => (
            <circle key={a} cx={Math.cos(a) * RING * 0.77} cy={Math.sin(a) * RING * 0.77} r="6" className="cp-bolt" />
          ))}
          <circle r="20" className="cp-window" />
        </g>
        <g ref={cog}>
          <path d={COG_TEETH_PATH} className="cp-metal" />
          <circle r="28" className="cp-window" />
        </g>
        {LINK_NUMBERS.filter((i) => i % 2 === 1).map(link)}
        {LINK_NUMBERS.filter((i) => i % 2 === 0).map(link)}
        {LINK_NUMBERS.map((i) => (
          <circle
            key={i}
            ref={(el) => {
              pins.current[i] = el;
            }}
            r="4"
            className="cp-link-pin"
          />
        ))}
      </g>
    </svg>
  );
}
