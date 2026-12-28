// @vitest-environment node
// A server renders these modules too, one process for every visitor: nothing one of them says may stay in it.
import { Chat as Conversation, useChat } from "@ai-sdk/react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { Chat } from "./Chat";
import type { ChatSource, ChatTurn, Reply } from "./source";
import { useAiSdk } from "./useAiSdk";
import { useReply } from "./useReply";

const settle = () => new Promise<void>((done) => setTimeout(done, 20));
const reply: Reply = async function* () {
  yield "An answer";
};

it("keeps nothing of one visitor's conversation for the next", async () => {
  expect(typeof window).toBe("undefined");
  let source!: ChatSource;
  function Page({ initial }: { initial?: ChatTurn[] }) {
    source = useReply(reply, { id: "shared", initial });
    return <Chat source={source} title="Ask" suggestions={[]} />;
  }
  const saved: ChatTurn[] = [{ id: "a", role: "user", text: "Ada's secret" }];
  expect(renderToString(<Page initial={saved} />)).toContain("Ada&#x27;s secret");
  // Nothing sends on a server; if something did, it must still not stay.
  source.send("Ada asks");
  await settle();
  const next = renderToString(<Page />);
  expect(next).not.toContain("Ada");
  expect(source.turns).toEqual([]);
});

it("the AI SDK chat made outside the component holds nothing on a server", async () => {
  // As chat.md has it: made when the server loads the page's module.
  const conversation = new Conversation({});
  let source!: ChatSource;
  function Page() {
    source = useAiSdk(useChat({ chat: conversation }));
    return <Chat source={source} title="Ask" suggestions={["Where is it?"]} />;
  }
  expect(renderToString(<Page />)).toContain("Where is it?");
  renderToString(<Page />);
  await settle();
  expect(conversation.messages).toEqual([]);
  expect(conversation.status).toBe("ready");
});
