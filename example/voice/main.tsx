// The voice page: a working chat about a ferry booking on the scripted engine, with a real microphone behind it when
// asked for. Query: ?brand=<brand>&theme=<light|dark>&show=<state>, and ?view=states for all nine at once.
import { StrictMode, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Checkbox,
  Composer,
  Field,
  Heading,
  Message,
  Page,
  Select,
  Stack,
  Switch,
  Text,
  Thread,
  Voice,
} from "../../kit";
import {
  createScriptedEngine,
  useVoice,
  VoiceText,
  type VoiceScript,
  type VoiceSession,
  type VoiceStatus,
} from "../../kit/voice";
import "../../kit/kit.css";
import "./voice.css";
import { BRANDS, darkOnly, showBrand } from "./brands";
import { withMicrophone } from "./microphone";
import { STATUSES, stillSession } from "./states";

const SCRIPT: VoiceScript = {
  needsNetwork: true,
  turns: [
    {
      says: "Is there room on the Friday ferry?",
      reply:
        "Yes, six places are left on the 9:40 crossing on Friday. The 2:15 is full.",
    },
    {
      says: "Hold two places on the 9:40.",
      reply:
        "Two places are held for you until noon tomorrow. They are in the main cabin, by the window, and you can change them at any time.",
      talkedOverAfter: 9,
    },
    {
      says: "Can I bring a bike?",
      reply: "Yes, there is a rack at the stern. Bikes travel free.",
    },
  ],
};
const TYPED_REPLY =
  "This page follows a script, so it can't answer that. Press the microphone to hear the conversation.";

const SHOW: Record<string, string> = {
  live: "Live conversation",
  ...Object.fromEntries(
    STATUSES.map((status) => [status, status[0].toUpperCase() + status.slice(1)]),
  ),
};

const params = new URLSearchParams(location.search);
/** All nine states at once, in place of the chat. */
const SHEET = params.get("view") === "states";
const pick = (name: string, from: Record<string, string>, otherwise: string) =>
  params.get(name)! in from ? params.get(name)! : otherwise;

const Turns = ({ session }: { session: VoiceSession }) =>
  session.turns.map((turn) => (
    <Message key={turn.id} {...session.messageProps(turn)}>
      <VoiceText turn={turn} />
    </Message>
  ));

function LiveChat({ useMic }: { useMic: () => boolean }) {
  const [engine] = useState(() =>
    withMicrophone(createScriptedEngine(SCRIPT), useMic),
  );
  const session = useVoice({
    engine,
    mode: params.get("mode") === "hands-free" ? "hands-free" : "push-to-talk",
    speakReplies: params.get("speak") === "on",
  });
  const [draft, setDraft] = useState("");
  // Typed messages, each after the voice turns that came before it.
  const [typed, setTyped] = useState<{ after: number; text: string }[]>([]);
  const typedAt = (at: number) =>
    typed.map(
      ({ after, text }, i) =>
        after === at && [
          <Message key={`typed-${i}`} role="user">
            {text}
          </Message>,
          <Message key={`answer-${i}`} role="assistant">
            {TYPED_REPLY}
          </Message>,
        ],
    );

  return (
    <Voice.Root session={session} className="voice-chat">
      <Thread.Root aria-label="Ferry booking">
        <Message role="assistant">
          Good morning. Where would you like to go?
        </Message>
        {typedAt(0)}
        {session.turns.map((turn, i) => [
          <Message key={turn.id} {...session.messageProps(turn)}>
            <VoiceText turn={turn} />
          </Message>,
          typedAt(i + 1),
        ])}
      </Thread.Root>
      {session.active ? (
        <Voice.Bar />
      ) : (
        <Composer
          value={draft}
          onValueChange={setDraft}
          onSend={(text) => {
            setTyped((all) => [...all, { after: session.turns.length, text }]);
            setDraft("");
          }}
          tools={<Voice.Button />}
        />
      )}
    </Voice.Root>
  );
}

function StillChat({ status }: { status: VoiceStatus }) {
  const session = stillSession(status);
  return (
    <Voice.Root session={session} className="voice-chat">
      <Thread.Root aria-label="Ferry booking">
        <Message role="assistant">
          Good morning. Where would you like to go?
        </Message>
        <Turns session={session} />
      </Thread.Root>
      <Voice.Bar />
    </Voice.Root>
  );
}

function States() {
  return (
    <ul className="voice-states">
      {STATUSES.map((status) => (
        <li key={status} data-state={status}>
          <Heading level={2}>
            {SHOW[status]}
          </Heading>
          <Voice.Root session={stillSession(status)}>
            <Voice.Bar aria-label={`Voice, ${status}`} />
          </Voice.Root>
        </li>
      ))}
    </ul>
  );
}

// Read by the engine when it opens, so ticking the box changes the next session and not the running one.
let micWanted = false;

function VoicePage() {
  const [brand, setBrand] = useState(pick("brand", BRANDS, "orrery"));
  const [dark, setDark] = useState(params.get("theme") === "dark");
  const [show, setShow] = useState(pick("show", SHOW, "live"));
  useLayoutEffect(() => showBrand(brand, dark), [brand, dark]);

  return (
    <Page render={<main />} className="voice-page">
      <Stack>
        <Stack gap={8}>
          <Heading level={1}>Voice</Heading>
          <Text tone="muted">
            A scripted chat about a ferry booking. Nothing is sent anywhere.
          </Text>
        </Stack>
        <div className="voice-controls">
          <Field.Root>
            <Field.Label>Brand</Field.Label>
            <Select.Root
              items={BRANDS}
              value={brand}
              onValueChange={(value) => setBrand(String(value))}
            >
              <Select.Trigger />
              <Select.Popup>
                {Object.entries(BRANDS).map(([value, label]) => (
                  <Select.Item key={value} value={value}>
                    {label}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </Field.Root>
          {!SHEET && (
            <Field.Root>
              <Field.Label>Show</Field.Label>
              <Select.Root
                items={SHOW}
                value={show}
                onValueChange={(value) => setShow(String(value))}
              >
                <Select.Trigger />
                <Select.Popup>
                  {Object.entries(SHOW).map(([value, label]) => (
                    <Select.Item key={value} value={value}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
            </Field.Root>
          )}
          <Field.Root>
            <Field.Label>
              <Switch
                checked={dark || darkOnly(brand)}
                disabled={darkOnly(brand)}
                onCheckedChange={setDark}
              />
              Dark
            </Field.Label>
          </Field.Root>
        </div>
        {SHEET ? (
          <States />
        ) : show === "live" ? (
          <LiveChat useMic={() => micWanted} />
        ) : (
          <StillChat key={show} status={show as VoiceStatus} />
        )}
        {!SHEET && (
          <Field.Root>
            <Field.Label>
              <Checkbox onCheckedChange={(on) => (micWanted = on === true)} />
              Use my microphone
            </Field.Label>
            <Field.Description>
              From the next time you press the microphone. It moves the level
              only; the words still come from the script.
            </Field.Description>
          </Field.Root>
        )}
      </Stack>
    </Page>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <VoicePage />
  </StrictMode>,
);
