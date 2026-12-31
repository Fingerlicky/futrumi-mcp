import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, afterEach, before, beforeEach } from "node:test";

import { APP_BACKEND_INSTRUCTIONS, WRITTEN_INSTRUCTIONS } from "../src/live/app-instructions.js";
import { liveRoutes } from "../src/live/routes.js";

// A local stand-in for the Responses API, so the whole exchange with the app is exercised.

type Message = Record<string, unknown>;

interface Turn {
  session: { id: string };
  calls: { call_id: string; name: string; arguments: string }[];
  note: string | null;
}

let server: Server;
let requests: Message[] = [];
let replies: (Message | { status: number; error: Message } | Promise<Message>)[] = [];
let logs: string[] = [];
let calls = 0;
const real = { log: console.log, warn: console.warn, error: console.error };

const call = (name: string, args: Message = {}): Message => ({
  output: [
    { type: "reasoning", id: `rs_${(calls += 1)}`, summary: [], encrypted_content: "secret" },
    { type: "function_call", id: `fc_${calls}`, call_id: `call_${calls}`, name, arguments: JSON.stringify(args) },
  ],
});

const answer = (note: string | null): Message => ({
  output: [
    {
      type: "message",
      id: `msg_${(calls += 1)}`,
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: JSON.stringify({ note }), annotations: [] }],
    },
  ],
});

const sentence = (...texts: string[]) =>
  call("show_sentence", { parts: texts.map((text) => ({ text, comma: false, assumed: false })) });

const post = (path: string, body: Message, headers: Record<string, string> = {}) =>
  liveRoutes.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

async function turn(response: Response | Promise<Response>): Promise<Turn> {
  const settled = await response;
  assert.equal(settled.status, 200, await settled.clone().text());
  return (await settled.json()) as Turn;
}

const results = (previous: Turn, result: Message = { ok: true }) =>
  post(`/live/text/${previous.session.id}/results`, {
    results: previous.calls.map(({ call_id }) => ({ call_id, result })),
  });

const input = (index: number) => (requests[index]?.input ?? []) as Message[];

before(async () => {
  server = createServer((request, response) => {
    void (async () => {
      let body = "";
      for await (const chunk of request) body += String(chunk);
      requests.push(JSON.parse(body) as Message);
      const reply = await replies.shift();
      const failed = reply && "error" in reply;
      response.writeHead(failed ? (reply.status as number) : 200, {
        "content-type": "application/json",
        "x-should-retry": "false",
      });
      response.end(JSON.stringify(failed ? { error: reply.error } : { id: "resp", object: "response", status: "completed", ...reply }));
    })();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

after(() => {
  server.close();
  server.closeAllConnections();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
});

beforeEach(() => {
  delete process.env.LIVE_ACCESS_CODES;
  requests = [];
  replies = [];
  logs = [];
  const keep = (...parts: unknown[]) => logs.push(parts.map(String).join(" "));
  console.log = keep;
  console.warn = keep;
  console.error = keep;
});

afterEach(() => {
  Object.assign(console, real);
});

test("a written question shows the sentence first and lets the app look things up", async () => {
  replies = [
    sentence("Phở", "v Brně"),
    call("get_screen_context"),
    call("show_results", { items: [{ business_id: "b1" }] }),
    answer(null),
  ];
  const first = await turn(
    post("/live/text", {
      question: "phoo v brne",
      screen: "Mapa Brna.",
      location: { latitude: 49.19512, longitude: 16.60798 },
      client: "ios",
    }),
  );
  assert.deepEqual(first.calls.map(({ name }) => name), ["show_sentence"]);
  assert.equal(first.note, null);

  const second = await turn(results(first));
  assert.deepEqual(second.calls.map(({ name }) => name), ["show_results"], "the server answers its own tools");

  const last = await turn(results(second, { shown: 1 }));
  assert.deepEqual([last.calls, last.note], [[], null]);
  assert.equal(last.session.id, first.session.id);

  assert.deepEqual(requests.map(({ tool_choice }) => tool_choice), [
    { type: "function", name: "show_sentence" },
    "auto",
    "auto",
    "auto",
  ]);
  const { instructions, store, tools } = requests[0] as { instructions: string; store: boolean; tools: { name: string }[] };
  assert.ok(instructions.startsWith(WRITTEN_INSTRUCTIONS));
  assert.match(instructions, /Mapa Brna/);
  assert.ok(!instructions.includes("49.195"), "the exact place stays out of the instructions");
  assert.equal(store, false);
  assert.ok(!tools.some(({ name }) => name === "end_call"));
  assert.match(JSON.stringify(tools.find(({ name }) => name === "show_results")), /"note"/);

  const conversation = input(3);
  assert.deepEqual(conversation[0], { role: "user", content: "phoo v brne" });
  const asked = conversation.filter(({ type }) => type === "function_call").map(({ call_id }) => call_id);
  const answered = conversation.filter(({ type }) => type === "function_call_output").map(({ call_id }) => call_id);
  assert.deepEqual(answered, asked);
  assert.equal(conversation.filter(({ type }) => type === "reasoning").length, 3);
});

test("another message continues the conversation and shows the sentence again", async () => {
  replies = [sentence("Večeře"), answer("Do 200 Kč nikoho neznáme."), sentence("Večeře", "levně"), answer(null)];
  const first = await turn(post("/live/text", { question: "večeře do 200" }));
  assert.equal((await turn(results(first))).note, "Do 200 Kč nikoho neznáme.");

  const next = await turn(post(`/live/text/${first.session.id}/question`, { text: "levněji", screen: "Výsledky." }));
  assert.deepEqual(next.calls.map(({ name }) => name), ["show_sentence"]);
  assert.deepEqual(requests[2]?.tool_choice, { type: "function", name: "show_sentence" });
  assert.match(String(requests[2]?.instructions), /Výsledky\./);
  assert.deepEqual(input(2).filter(({ role }) => role === "user").map(({ content }) => content), ["večeře do 200", "levněji"]);
});

test("a message written during the search replaces it", async () => {
  let finish: (reply: Message) => void = () => {};
  replies = [sentence("Oběd"), new Promise<Message>((resolve) => (finish = resolve)), sentence("Večeře")];
  const first = await turn(post("/live/text", { question: "oběd" }));
  const abandoned = results(first);
  while (requests.length < 2) await new Promise((resolve) => setTimeout(resolve, 5));
  const next = await turn(post(`/live/text/${first.session.id}/question`, { text: "vlastně večeři" }));
  assert.deepEqual(next.calls.map(({ name }) => name), ["show_sentence"]);
  const response = await abandoned;
  assert.deepEqual([response.status, await response.json()], [409, { error: "superseded" }]);
  finish(answer(null));
});

test("calls the app never answered are closed before the next message", async () => {
  replies = [sentence("Oběd"), sentence("Večeře")];
  const first = await turn(post("/live/text", { question: "oběd" }));
  await turn(post(`/live/text/${first.session.id}/question`, { text: "večeři" }));
  assert.deepEqual(input(1).map(({ type, role }) => type ?? role), ["user", "reasoning", "function_call", "function_call_output", "user"]);
});

test("results have to belong to the open calls", async () => {
  replies = [sentence("Oběd"), answer(null)];
  const first = await turn(post("/live/text", { question: "oběd" }));
  const path = `/live/text/${first.session.id}/results`;
  assert.equal((await post(path, { results: [{ call_id: "other", result: {} }] })).status, 422);
  await turn(results(first));
  assert.equal(requests.length, 2);
});

test("results sent again after a lost connection get the same answer", async () => {
  replies = [sentence("Oběd"), answer("Nevíme.")];
  const first = await turn(post("/live/text", { question: "oběd" }));
  const [lost, repeated] = await Promise.all([turn(results(first)), turn(results(first))]);
  assert.deepEqual(repeated, lost);
  assert.equal((await turn(results(first))).note, "Nevíme.");
  assert.equal(requests.length, 2);
});

test("a model going round in circles has to answer with what it has", async () => {
  replies = [...Array.from({ length: 15 }, () => call("get_screen_context")), answer("Zbytek nevíme.")];
  assert.equal((await turn(post("/live/text", { question: "oběd" }))).note, "Zbytek nevíme.");
  assert.deepEqual(requests.slice(-2).map(({ tool_choice }) => tool_choice), ["auto", "none"]);
});

test("a failure of the provider reaches the app and the conversation goes on", async () => {
  replies = [
    sentence("Oběd"),
    { status: 429, error: { code: "insufficient_quota", type: "insufficient_quota", message: "No money" } },
    sentence("Oběd"),
  ];
  const first = await turn(post("/live/text", { question: "oběd" }));
  const failed = await results(first);
  assert.deepEqual([failed.status, await failed.json()], [503, { error: "provider_billing" }]);
  await turn(post(`/live/text/${first.session.id}/question`, { text: "oběd" }));
});

test("the text is refused without a code, a question or a known session", async () => {
  assert.equal((await post("/live/text", { question: "  " })).status, 400);
  assert.equal((await post("/live/text/unknown/question", { text: "oběd" })).status, 404);
  assert.equal((await post("/live/text/unknown/results", { results: [{ call_id: "1", result: {} }] })).status, 404);
  process.env.LIVE_ACCESS_CODES = "code";
  assert.equal((await post("/live/text", { question: "oběd" })).status, 401);
  assert.equal((await post("/live/text/unknown/question", { text: "oběd" })).status, 401);
  assert.equal(requests.length, 0);
});

test("a full server refuses a conversation, unless another one is quiet", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.now() + 5 * 60_000 });
  process.env.LIVE_MAX_TEXT_SESSIONS = "1";
  replies = [sentence("Oběd"), sentence("Večeře")];
  try {
    const first = await turn(post("/live/text", { question: "oběd" }));
    assert.equal((await post("/live/text", { question: "večeře" })).status, 429);
    context.mock.timers.tick(2 * 60_000);
    await turn(post("/live/text", { question: "večeře" }));
    assert.equal((await results(first)).status, 404);
  } finally {
    delete process.env.LIVE_MAX_TEXT_SESSIONS;
  }
});

test("a conversation that fails at the start takes no place", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: Date.now() + 15 * 60_000 });
  process.env.LIVE_MAX_TEXT_SESSIONS = "1";
  replies = [{ status: 404, error: { code: "model_not_found", message: "No model" } }, sentence("Oběd")];
  try {
    assert.equal((await post("/live/text", { question: "oběd" })).status, 502, "404 would mean a forgotten conversation");
    await turn(post("/live/text", { question: "oběd" }));
  } finally {
    delete process.env.LIVE_MAX_TEXT_SESSIONS;
  }
});

test("after thirty questions the app starts another conversation", async () => {
  replies = Array.from({ length: 30 }, () => sentence("Oběd"));
  const { session } = await turn(post("/live/text", { question: "oběd" }));
  for (let index = 1; index < 30; index += 1) await turn(post(`/live/text/${session.id}/question`, { text: "levněji" }));
  assert.equal((await post(`/live/text/${session.id}/question`, { text: "levněji" })).status, 404);
});

test("nothing anybody wrote ends up in the logs", async () => {
  replies = [sentence("Tajná večeře"), answer("Tajná poznámka")];
  const first = await turn(post("/live/text", { question: "tajná večeře", screen: "tajná obrazovka" }));
  await turn(results(first, { items: ["tajný podnik"] }));
  assert.ok(logs.length > 0);
  assert.ok(!logs.join("\n").toLowerCase().includes("tajn"), logs.join("\n"));
});

test("the written rules share the data rules with the call", () => {
  const start = APP_BACKEND_INSTRUCTIONS.indexOf("Data:");
  assert.ok(start > 0);
  assert.ok(WRITTEN_INSTRUCTIONS.includes(APP_BACKEND_INSTRUCTIONS.slice(start, start + 2000)));
});
