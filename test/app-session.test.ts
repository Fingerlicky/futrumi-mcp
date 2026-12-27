import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, afterEach, before, beforeEach } from "node:test";

import { WebSocketServer, type WebSocket } from "ws";

import { appGreetingText } from "../src/live/app-instructions.js";
import { APP_LIVE_TOOLS, withRoughDistances } from "../src/live/app-tools.js";
import { liveRoutes } from "../src/live/routes.js";
import { getLiveSession, ToolSessionState } from "../src/live/tool-session.js";
import { LIVE_TOOLS } from "../src/live/tools.js";

// A local stand-in for the Live API, so the whole call is exercised: what we send
// when it is created, what goes over the sideband and what ends up in the logs.

type Message = Record<string, unknown>;

const SESSION_ID = "live_session_test";

let server: Server;
let sockets: WebSocketServer;
let sideband: WebSocket | null = null;
let created: Message | null = null;
let received: Message[] = [];
let refusedAppends = 0;
let refusal: Message | null = null;
let refusalStatus = 429;
let logs: string[] = [];
const realLog = console.log;
const realError = console.error;

async function readJson(request: IncomingMessage): Promise<Message> {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return JSON.parse(body) as Message;
}

const send = (message: Message) => sideband?.send(JSON.stringify(message));

function answer(message: Message): void {
  received.push(message);
  const type = String(message.type);
  if (!type.endsWith(".append") && type !== "session.update") return;
  if (type.endsWith(".append") && refusedAppends > 0) {
    refusedAppends -= 1;
    send({
      type: "error",
      client_event_id: message.event_id,
      error: { type: "invalid_request_error", code: "context_injection_incomplete", message: "context_injection_incomplete" },
    });
    return;
  }
  const reply = type === "session.update" ? "session.updated" : `${type}ed`;
  send({ type: reply, client_event_id: message.event_id, start_ms: 0, end_ms: 0 });
}

async function until<T>(value: () => T | undefined | null | false, what: string, timeout = 3000): Promise<T> {
  for (let i = 0; i < timeout / 10; i += 1) {
    const found = value();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

const post = (path: string, body: Message) =>
  liveRoutes.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

async function startCall(extra: Message = {}): Promise<void> {
  const response = await post("/live/session", { sdp: "v=0", client: "ios", app_tools: 2, ...extra });
  assert.equal(response.status, 201, await response.clone().text());
  await until(() => sideband, "the sideband");
  send({ type: "session.started", session: { id: SESSION_ID } });
}

const callTool = (callId: string, name: string, args: Message) =>
  send({
    type: "response.event",
    delegation_id: "d1",
    event: {
      type: "response.output_item.done",
      item: { type: "function_call", call_id: callId, name, arguments: JSON.stringify(args) },
    },
  });

const sent = (type: string) => received.filter((message) => message.type === type);

before(async () => {
  server = createServer((request, response) => {
    void readJson(request).then((body) => {
      created = body;
      if (refusal) {
        response.writeHead(refusalStatus, { "content-type": "application/json", "x-should-retry": "false" });
        response.end(JSON.stringify({ error: refusal }));
        return;
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ session: { id: SESSION_ID }, transport: { type: "webrtc", sdp: "answer" } }));
    });
  });
  sockets = new WebSocketServer({ server });
  sockets.on("connection", (socket) => {
    sideband = socket;
    socket.on("message", (data) => answer(JSON.parse(String(data)) as Message));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

after(() => {
  sockets.close();
  server.close();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
});

beforeEach(() => {
  delete process.env.LIVE_ACCESS_CODES;
  created = null;
  received = [];
  sideband = null;
  refusedAppends = 0;
  refusal = null;
  refusalStatus = 429;
  logs = [];
  const keep = (...parts: unknown[]) => logs.push(parts.map(String).join(" "));
  console.log = keep;
  console.error = keep;
});

afterEach(async () => {
  console.log = realLog;
  console.error = realError;
  sideband?.close();
  await until(() => !getLiveSession(SESSION_ID), "the session to end");
});

const session = () => (created as { session: Message }).session;
const backend = () => (session().delegation as { responses: Message }).responses;
const toolNames = () => (backend().tools as { name: string }[]).map((tool) => tool.name);

test("the app gets its own tools and instructions, an older one keeps what it had", async () => {
  await startCall();
  assert.deepEqual(toolNames(), APP_LIVE_TOOLS.map((tool) => tool.name));
  assert.match(String(backend().instructions), /show_results/);
  assert.doesNotMatch(String(backend().instructions), /zatím jen Brno/);
  sideband?.close();
  await until(() => !getLiveSession(SESSION_ID), "the first session to end");

  sideband = null;
  await startCall({ app_tools: undefined });
  assert.deepEqual(toolNames(), LIVE_TOOLS.map((tool) => tool.name));
  assert.match(String(backend().instructions), /present_choices/);
  assert.doesNotMatch(JSON.stringify(session()), /umělá inteligence a nezapíráš|show_results/);
});

test("an older app keeps its greeting, its screen instructions and its tools during the call", async () => {
  await startCall({ app_tools: undefined });
  const greeting = await until(() => sent("session.commentary.append")[0], "the greeting");
  const appGreetings = new Set([0, 0.25, 0.5, 0.75].map((share) => appGreetingText(() => share)));
  assert.ok(!appGreetings.has(String(greeting.content)));

  await post(`/live/session/${SESSION_ID}/context`, { screen: "Detail podniku Domovina (business_id domovina)." });
  const update = JSON.stringify(sent("session.update")[0]);
  assert.match(update, /present_choices/);
  assert.doesNotMatch(update, /show_results/);

  callTool("c1", "open_business", { business_id: "nikdy-nevidene" });
  const output = await until(() => sent("response.item.create")[0], "the tool output");
  assert.match((output.item as { output: string }).output, /unknown_ids/);
});

test("the backend knows what day it is and whether it knows the location", async () => {
  await startCall();
  assert.match(String(backend().instructions), /Aktuální čas: .*20\d\d.*Polohu uživatele neznáme/);
  await post(`/live/session/${SESSION_ID}/context`, { screen: "Hlavní obrazovka." });
  assert.match(JSON.stringify(sent("session.update")[0]), /Aktuální čas/);
});

test("a missing credit doesn't look like a busy line", async () => {
  const start = () => post("/live/session", { sdp: "v=0", client: "ios", app_tools: 2 });
  for (const error of [
    { type: "insufficient_quota", code: "credit_balance_exhausted", message: "no credits remaining" },
    { type: "insufficient_quota", code: null, message: "no credits remaining" },
    { type: "rate_limit_error", code: "project_spend_limit_exceeded", message: "cap" },
  ]) {
    refusal = error;
    const response = await start();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "provider_billing" });
  }
  assert.ok(logs.some((line) => line.includes("credit_balance_exhausted")));

  refusal = { type: "rate_limit_error", code: "rate_limit_exceeded", message: "slow down" };
  assert.equal((await start()).status, 429);
});

test("a refused server key doesn't look like a wrong access code", async () => {
  refusal = { type: "invalid_request_error", code: "invalid_api_key", message: "Incorrect API key provided" };
  refusalStatus = 401;
  const response = await post("/live/session", { sdp: "v=0", client: "ios", app_tools: 2 });
  assert.equal(response.status, 502);
});

test("only a rough location leaves the server", async () => {
  await startCall({ location: { latitude: 49.195123, longitude: 16.606789, accuracy: 5 } });
  const input = JSON.stringify(session().input);
  assert.match(input, /49\.20, 16\.61/);
  assert.doesNotMatch(input, /49\.195|16\.606/);
  assert.deepEqual(getLiveSession(SESSION_ID)?.state.context, { latitude: 49.2, longitude: 16.61 });
});

test("the call opens with a greeting, or with the answer to a written question", async () => {
  await startCall();
  await until(() => sent("session.commentary.append").length === 1, "the greeting");
  assert.equal(sent("session.instructions.append").length, 0);
  sideband?.close();
  await until(() => !getLiveSession(SESSION_ID), "the first session to end");

  sideband = null;
  received = [];
  await startCall({ question: "kam na rande" });
  await until(() => sent("session.instructions.append").length === 1, "the question");
  assert.match(String(sent("session.instructions.append")[0]?.content), /"kam na rande"/);
  assert.equal(sent("session.commentary.append").length, 0);
});

test("a question that came before the audio is asked again until it gets through", async () => {
  refusedAppends = 5;
  await startCall({ question: "Phở do 250 korun" });
  await until(() => sent("session.instructions.append").length === 6, "the attempt that gets through", 5000);
});

test("a greeting that has not got through yet never follows a question", async () => {
  refusedAppends = 1;
  await startCall();
  await until(() => sent("session.commentary.append").length === 1, "the refused greeting");
  await post(`/live/session/${SESSION_ID}/question`, { text: "Co se děje na svátky?" });
  await new Promise((resolve) => setTimeout(resolve, 800));
  assert.equal(sent("session.instructions.append").length, 1);
  assert.equal(sent("session.commentary.append").length, 1);
});

test("a question tapped before the call opens takes the place of the greeting", async () => {
  await post("/live/session", { sdp: "v=0", client: "ios", app_tools: 2, question: "kam na rande" });
  await until(() => sideband, "the sideband");
  refusedAppends = 1;
  await post(`/live/session/${SESSION_ID}/question`, { text: "Co se děje na svátky?" });
  await until(() => sent("session.instructions.append").length === 1, "the refused question");
  send({ type: "session.started", session: { id: SESSION_ID } });
  await until(() => sent("session.instructions.append").length === 2, "the question again");
  assert.match(String(sent("session.instructions.append")[1]?.content), /Co se děje na svátky\?/);
  assert.equal(sent("session.commentary.append").length, 0);
});

test("a question tapped during the call reaches the model", async () => {
  await startCall();
  const response = await post(`/live/session/${SESSION_ID}/question`, { text: "Co se děje na svátky?" });
  assert.equal(response.status, 204);
  const append = await until(() => sent("session.instructions.append")[0], "the question");
  assert.match(String(append.content), /Co se děje na svátky\?/);

  const empty = await post(`/live/session/${SESSION_ID}/question`, { text: "  " });
  assert.equal(empty.status, 400);
});

test("the app answers its tool and the model gets exactly that", async () => {
  await startCall();
  const result = { shown: [{ business_id: "domovina", distance: "400 m", price: "240 Kč" }] };
  callTool("c1", "show_results", { items: [{ business_id: "domovina" }] });
  const posted = await post(`/live/session/${SESSION_ID}/client-result`, { call_id: "c1", result });
  assert.equal(posted.status, 204);

  const output = await until(() => sent("response.item.create")[0], "the tool output");
  assert.deepEqual(JSON.parse((output.item as { output: string }).output), result);
  await until(() => sent("response.create").length === 1, "the model to go on");
});

test("the goodbye does not wait for the app", async () => {
  await startCall();
  callTool("c1", "end_call", {});
  await until(() => sent("response.create").length === 1, "the model to go on");
});

test("results nobody asked for are not kept", async () => {
  const state = new ToolSessionState({}, null, true);
  for (let index = 0; index < 20; index += 1) state.deliverClientResult(`c${index}`, { index });
  assert.deepEqual(await state.execute("show_results", {}, { callId: "c19" }), { index: 19 });

  await startCall();
  const oversized = await post(`/live/session/${SESSION_ID}/client-result`, { call_id: "c1", result: { text: "a".repeat(300_000) } });
  assert.equal(oversized.status, 413);
});

test("the model is not offered to make coordinates up", async () => {
  for (const tool of APP_LIVE_TOOLS) assert.doesNotMatch(JSON.stringify(tool.parameters), /"latitude"|"longitude"/, tool.name);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("[]", { status: 200 });
  try {
    const state = new ToolSessionState({}, null, true);
    const result = JSON.stringify(await state.execute("find_recommendations_near", { locationQuery: "Nikdeves" }));
    assert.match(result, /Nikdeves/);
    assert.doesNotMatch(result, /latitude/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a new screen keeps the instructions of the app", async () => {
  await startCall();
  const response = await post(`/live/session/${SESSION_ID}/context`, { screen: "Detail podniku Domovina (business_id domovina)." });
  assert.equal(response.status, 204);
  const update = JSON.stringify(sent("session.update")[0]);
  assert.match(update, /show_results/);
  assert.match(update, /Detail podniku Domovina/);
});

test("what was said, written, searched or on the screen never gets to the logs", async () => {
  await startCall({
    question: "tajná otázka",
    screen: "Detail podniku Tajný (business_id tajny).",
    location: { latitude: 49.195123, longitude: 16.606789 },
  });
  send({ type: "session.input_transcript.delta", delta: "tajná slova uživatele" });
  send({ type: "session.output_transcript.delta", delta: "tajná odpověď" });
  send({ type: "error", error: { type: "invalid_request_error", code: "invalid_value", message: "Invalid value: tajná otázka" } });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => Promise.reject(new Error("tajná adresa"));
  callTool("c0", "search_recommendations", { query: "tajná chuť" });
  await until(() => sent("response.create").length === 1, "the failed tool").finally(() => {
    globalThis.fetch = realFetch;
  });
  callTool("c1", "search_menus", { query: "tajné phở" });
  await post(`/live/session/${SESSION_ID}/client-result`, { call_id: "c1", result: { items: ["tajný výsledek"] } });
  await post(`/live/session/${SESSION_ID}/context`, { screen: "Detail podniku Tajný (business_id tajny)." });
  send({ type: "session.closed", reason: "client", usage: {} });
  await until(() => !getLiveSession(SESSION_ID), "the session to end");

  const all = logs.join("\n");
  assert.match(all, /tool search_recommendations failed/);
  assert.match(all, /tool search_menus/);
  assert.match(all, /invalid_request_error\/invalid_value/);
  assert.match(all, /closed reason=client/);
  assert.doesNotMatch(all, /tajn/i);
  assert.doesNotMatch(all, /49\.|16\.6/);
});

test("a tool the app does not have is refused", async () => {
  const state = new ToolSessionState({}, null, true);
  assert.match(JSON.stringify(await state.execute("present_choices", {})), /Unknown tool/);
  assert.match(JSON.stringify(await state.execute("search_menu_items", {})), /Unknown tool/);
});

test("a distance from a rough location does not sound exact", () => {
  assert.deepEqual(withRoughDistances({ list: [{ distanceMeters: 1480 }, { distanceMeters: 90 }, { distanceMeters: null }] }), {
    list: [{ rough_distance_km: 1 }, { rough_distance_km: 1 }, { rough_distance_km: null }],
  });
});

test("every tool of the app has a name of its own", () => {
  const names = APP_LIVE_TOOLS.map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
});
