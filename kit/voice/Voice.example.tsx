// Golden example: ask about a crossing by voice. The microphone sits in the Composer's tools; a press starts a
// session and Voice.Bar takes the Composer's place until End. The engine here is a stand-in that hears one fixed
// question, so no microphone opens: a real one implements the same VoiceEngine. Typing works at any time, and a typed
// draft is kept. Spacing is token variables only.
import { useState } from "react";
import { Composer, Message, Thread, Voice, type VoiceEngine } from "../index";

const QUESTION = "Is there room on the Friday ferry?";
const ANSWER = "Yes, six places are left on the 9:40 crossing.";

type Listener = Parameters<VoiceEngine["subscribe"]>[0];

function createFerryEngine(): VoiceEngine {
  let send: Listener = () => {};
  let asked = 0;
  return {
    needsNetwork: false,
    open: async () => {},
    close() {},
    setMode() {},
    setMuted() {},
    setSpeakReplies() {},
    press() {
      send({ type: "heard", id: `${asked}`, text: QUESTION, final: false });
    },
    release() {
      const id = `${asked++}`;
      send({ type: "heard", id, text: QUESTION, final: true });
      send({ type: "thinking" });
      send({ type: "reply", id, text: ANSWER, final: true });
    },
    discard() {
      asked++;
    },
    interrupt() {},
    subscribe(listener) {
      send = listener;
      return () => {
        send = () => {};
      };
    },
    level: () => 0.5,
  };
}

export default function FerryQuestion() {
  const [engine] = useState(createFerryEngine);
  const session = Voice.useVoice({ engine });
  const [draft, setDraft] = useState("");

  return (
    <Voice.Root
      session={session}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-16)",
        height: "calc(var(--space-72) * 6)",
      }}
    >
      <Thread.Root aria-label="Ferry questions" style={{ flex: 1 }}>
        <Message role="assistant">
          Ask about crossings, by voice or by typing.
        </Message>
        {session.turns.map((turn) => (
          <Message key={turn.id} {...session.messageProps(turn)}>
            <Voice.Text turn={turn} />
          </Message>
        ))}
      </Thread.Root>
      {session.active ? (
        <Voice.Bar />
      ) : (
        <Composer
          label="Ferry question"
          value={draft}
          onValueChange={setDraft}
          onSend={() => setDraft("")}
          tools={<Voice.Button />}
        />
      )}
    </Voice.Root>
  );
}
