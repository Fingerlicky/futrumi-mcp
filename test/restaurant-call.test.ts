import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, afterEach, before, beforeEach } from "node:test";

import { WebSocketServer, type WebSocket } from "ws";

import { CALL_PAGE } from "../src/live/call-page.js";
import { withCheckedQuotes } from "../src/live/call-outcome.js";
import { liveRoutes } from "../src/live/routes.js";
import { getLiveSession } from "../src/live/tool-session.js";

type Message = Record<string, unknown>;

const SESSION_ID = "live_session_call";
const CALL = { place: "Na Výtoni", wish: "Tajný stůl pro dva v sobotu v sedm", guest_name: "Novák" };

let server: Server;
let sockets: WebSocketServer;
let sideband: WebSocket | null = null;
let requests: { url: string; body: Message }[] = [];
let received: Message[] = [];
let modelAnswer = "";
let logs: string[] = [];
const realLog = console.log;
const realError = console.error;

async function readJson(request: IncomingMessage): Promise<Message> {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return JSON.parse(body) as Message;
}

const send = (message: Message) => sideband?.send(JSON.stringify(message));
const sent = (type: string) => received.filter((message) => message.type === type);

async function until<T>(value: () => T | undefined | null | false, what: string, timeout = 3000): Promise<T> {
  for (let i = 0; i < timeout / 10; i += 1) {
    const found = value();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

const post = (path: string, body: Message, headers: Record<string, string> = {}) =>
  liveRoutes.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

async function startCall(): Promise<Message> {
  const response = await post("/live/session", { sdp: "v=0", client: "web", call: CALL });
  assert.equal(response.status, 201, await response.clone().text());
  await until(() => sideband, "the sideband");
  send({ type: "session.started", session: { id: SESSION_ID } });
  return (requests[0]?.body as { session: Message }).session;
}

before(async () => {
  server = createServer((request, response) => {
    void readJson(request).then((body) => {
      requests.push({ url: String(request.url), body });
      response.writeHead(200, { "content-type": "application/json" });
      if (request.url?.endsWith("/responses")) {
        const content = [{ type: "output_text", text: modelAnswer, annotations: [] }];
        response.end(JSON.stringify({ id: "r1", object: "response", output: [{ type: "message", role: "assistant", content }] }));
        return;
      }
      response.end(JSON.stringify({ session: { id: SESSION_ID }, transport: { type: "webrtc", sdp: "answer" } }));
    });
  });
  sockets = new WebSocketServer({ server });
  sockets.on("connection", (socket) => {
    sideband = socket;
    socket.on("message", (data) => {
      const message = JSON.parse(String(data)) as Message;
      received.push(message);
      if (String(message.type).endsWith(".append")) send({ type: `${String(message.type)}ed`, client_event_id: message.event_id });
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

after(() => {
  sockets.close();
  server.close();
});

beforeEach(() => {
  delete process.env.LIVE_ACCESS_CODES;
  requests = [];
  received = [];
  sideband = null;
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

test("a call gets the rules of a phone call and what the guest wants, not the guide's tools", async () => {
  const session = await startCall();
  assert.match(String(session.instructions), /umělá inteligence, která telefonuje/);
  assert.equal(session.delegation, undefined);
  assert.equal(session.store, false);
  const input = JSON.stringify(session.input);
  assert.match(input, /Tajný stůl pro dva v sobotu v sedm/);
  assert.match(input, /Novák/);
  assert.match(input, /Aktuální čas/);
  assert.doesNotMatch(logs.join("\n"), /Tajný|Novák|Výtoni/);
});

test("whoever picks up speaks first", async () => {
  await startCall();
  send({ type: "session.input_transcript.delta", delta: "Na Výtoni, dobrý den" });
  await new Promise((resolve) => setTimeout(resolve, 4500));
  assert.equal(sent("session.commentary.append").length, 0);
});

test("silence on the line is broken by saying who calls", async () => {
  await startCall();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(sent("session.commentary.append").length, 0);
  const opening = await until(() => sent("session.commentary.append")[0], "the opening", 5000);
  assert.match(String(opening.content), /umělá inteligence/);
});

test("a delegation during a call is answered at once", async () => {
  await startCall();
  send({ type: "session.delegation.created", delegation: { id: "d1", target: "client", type: "delegation" } });
  const answer = await until(() => sent("session.instructions.append")[0], "the answer");
  assert.equal(answer.delegation_id, "d1");
});

test("a call does not mix with the guide", async () => {
  for (const extra of [{ question: "kam na rande" }, { app_tools: 2 }, { provider: "gemini" }]) {
    const response = await post("/live/session", { sdp: "v=0", call: CALL, ...extra });
    assert.equal(response.status, 400);
  }
  assert.equal(requests.length, 0);
});

const TURNS = [
  { who: "restaurant", text: "Na Výtoni, dobrý den." },
  { who: "futrumi", text: "Máte v sobotu v sedm stůl pro dva?" },
  { who: "restaurant", text: "V sedm ne, až" },
  { who: "futrumi", text: "Aha." },
  { who: "restaurant", text: "od osmi. Jo, pro dva." },
] as const;

test("only what the restaurant really said is quoted", () => {
  const { facts } = withCheckedQuotes(
    {
      status: "partly",
      headline: "Volno mají od osmi",
      facts: [
        { label: "Čas", value: "20:00", quote: "V sedm ne, až od osmi." },
        { label: "Počet", value: "2", quote: "stůl pro dva" },
        { label: "Jméno", value: "Novák", quote: "" },
        { label: "Den", value: "sobota", quote: "Jo, pro" },
      ],
      unresolved: [],
      next: null,
    },
    [...TURNS],
  );
  assert.deepEqual(facts.map((fact) => fact.quote), ["V sedm ne, až od osmi.", null, null, "Jo, pro"]);
});

test("the outcome comes from the transcript and stays out of the logs", async () => {
  modelAnswer = JSON.stringify({
    status: "partly",
    headline: "V sobotu mají volno od osmi",
    facts: [{ label: "Čas", value: "20:00", quote: "od osmi" }],
    unresolved: ["Potvrď, jestli ti osm vyhovuje."],
    next: "Rozhodni se.",
  });
  const response = await post("/live/outcome", { call: CALL, turns: [...TURNS] });
  assert.equal(response.status, 200);
  assert.deepEqual(((await response.json()) as { facts: unknown }).facts, [{ label: "Čas", value: "20:00", quote: "od osmi" }]);
  const body = requests[0]?.body as Message & { text: { format: Message } };
  assert.equal(body.store, false);
  assert.equal(body.text.format.type, "json_schema");
  assert.match(String(body.input), /Podnik: V sedm ne, až/);

  modelAnswer = "Tajný nesmysl";
  assert.equal((await post("/live/outcome", { call: CALL, turns: [...TURNS] })).status, 502);
  assert.doesNotMatch(logs.join("\n"), /Tajný/);
});

test("the outcome needs the access code and something the restaurant said", async () => {
  assert.equal((await post("/live/outcome", { call: CALL, turns: [TURNS[1]] })).status, 400);
  process.env.LIVE_ACCESS_CODES = "abc";
  assert.equal((await post("/live/outcome", { call: CALL, turns: [...TURNS] })).status, 401);
  assert.equal((await post("/live/outcome", { call: CALL, turns: [TURNS[1]] }, { "x-live-access-code": "abc" })).status, 400);
  assert.equal(requests.length, 0);
});

test("the page is served and its script parses", async () => {
  const page = await (await liveRoutes.request("/live/zavolat")).text();
  assert.equal(page, CALL_PAGE);
  const script = page.match(/<script>([^]*)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script));
});
