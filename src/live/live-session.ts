import OpenAI from "openai";
import type { LiveCreateResponse } from "openai/resources/live/live";
import type { ConnectClientEvent, ConnectServerEvent } from "openai/resources/live/sideband/sideband";
import { SidebandWS } from "openai/resources/live/sideband/ws";

import { appGreetingText, writtenQuestionText } from "./app-instructions.js";
import { buildCallConfig, CALL_CONNECTED, CALL_OPENING, callTiming, NO_BACKEND } from "./restaurant-call.js";
import { type JsonRecord, type ToolContext } from "./tools.js";
import {
  capToolPayload,
  LiveSessionLimitError,
  liveSessionCount,
  maxSessions,
  maxSessionSeconds,
  registerLiveSession,
  ToolSessionState,
  unregisterLiveSession,
  type LiveProvider,
  type LiveSessionRecord,
} from "./tool-session.js";
import {
  appBackendInstructions,
  backendInstructionsWithScreen,
  buildSessionConfig,
  greetingText,
  screenContextLine,
  usesAppTools,
  type LiveClientContext,
} from "./session-config.js";

const ACK_TIMEOUT_MS = 4000;
// A phone on a slow network may take this long to bring the audio up.
const APPEND_DEADLINE_MS = 15_000;
const APPEND_RETRY_MS = 500;

/**
 * Static instructions do not make the model open the call — measured: it stays
 * silent until the user speaks. An append does. commentary.append (spoken text
 * the model paraphrases) beat instructions.append by ~2 s to first audio, so the
 * greeting goes out as commentary.
 */
const GREETING_SPOKEN_WINDOW_MS = 10000;

export type ScreenContextTransport = "session.update" | "session.thinking.append";

interface PendingFunctionCall {
  callId: string;
  name: string;
  arguments: string;
}

interface PendingAck {
  resolve: () => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/** Without the message, which can quote what the user said or asked. */
class LiveRefusal extends Error {
  /** Live refuses appends until the audio of the call flows. */
  readonly isTooEarly: boolean;

  constructor(error: { type?: string | null; code?: string | null; param?: string | null; message?: string | null }) {
    super([error.type, error.code, error.param].filter(Boolean).join("/") || "unknown");
    this.isTooEarly = `${error.code} ${error.message}`.includes("context_injection_incomplete");
  }
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function readFunctionCall(event: ConnectServerEvent): PendingFunctionCall | null {
  if (event.type !== "response.event") return null;
  const nested = asRecord(event.event);
  if (!nested || nested.type !== "response.output_item.done") return null;
  const item = asRecord(nested.item);
  if (!item || item.type !== "function_call") return null;
  const { call_id: callId, name, arguments: args } = item;
  if (typeof callId !== "string" || typeof name !== "string") return null;
  return { callId, name, arguments: typeof args === "string" ? args : "{}" };
}

let client: OpenAI | null = null;

export function openaiClient(): OpenAI {
  client ??= new OpenAI({ maxRetries: 0 });
  return client;
}

export class LiveConciergeSession implements LiveSessionRecord {
  readonly id: string;
  readonly provider: LiveProvider = "openai";
  readonly state: ToolSessionState;
  private readonly shortId: string;
  private readonly ws: SidebandWS;
  private readonly handledCalls = new Set<string>();
  private readonly pendingAcks = new Map<string, PendingAck>();
  private toolQueue: Promise<void> = Promise.resolve();
  private lifetimeTimer: NodeJS.Timeout | null = null;
  private greetingRequestedAt: number | null = null;
  private greetingSpoken = false;
  private ackSeq = 0;
  /** Only the latest thing to say is repeated, or a late greeting would follow a question. */
  private speechSeq = 0;
  private closed = false;
  private abandonedTimer: NodeJS.Timeout | null = null;
  private heardSomebody = false;

  private constructor(
    id: string,
    context: ToolContext,
    screen: string | null,
    forApp: boolean,
    private readonly openingQuestion: string | null,
    /** Futrumi calls a restaurant, so the other side is the one who picks up. */
    private readonly isRestaurantCall: boolean,
  ) {
    this.id = id;
    this.shortId = id.slice(-6);
    this.state = new ToolSessionState(context, screen, forApp);
    this.ws = new SidebandWS(openaiClient(), { session_id: id });
    this.ws.on("event", (event) => this.handleEvent(event));
    this.ws.on("error", (error) => {
      // Errors of the session come as events too, those are logged there
      if (!error.error) this.log(`sideband error (${error.message})`);
    });
    this.ws.on("close", (code, reason) => {
      this.log(`sideband closed (${code} ${reason || "-"})`);
      this.dispose();
    });
    this.startLifetimeTimer();
    if (isRestaurantCall) this.startAbandonedTimer();
  }

  static async create(
    sdp: string,
    clientContext: LiveClientContext,
  ): Promise<{ result: LiveCreateResponse; session: LiveConciergeSession }> {
    // The demo call leaves one place for the guide in the app
    const limit = clientContext.call ? Math.max(1, maxSessions() - 1) : maxSessions();
    if (liveSessionCount() >= limit) throw new LiveSessionLimitError(limit);

    const sessionConfig = clientContext.call
      ? buildCallConfig(clientContext.call, clientContext.voice)
      : buildSessionConfig(clientContext);
    const result = await openaiClient().live.create({
      session: sessionConfig,
      transport: { type: "webrtc", sdp },
    });

    const context: ToolContext = clientContext.location
      ? {
          latitude: clientContext.location.latitude,
          longitude: clientContext.location.longitude,
        }
      : {};
    const session = new LiveConciergeSession(
      result.session.id,
      context,
      clientContext.screen?.trim() || null,
      usesAppTools(clientContext),
      clientContext.question?.trim() || null,
      Boolean(clientContext.call),
    );
    registerLiveSession(session);
    session.log(
      `created voice=${String(sessionConfig.audio?.output?.voice)} client=${clientContext.client ?? "-"} location=${clientContext.location ? "yes" : "no"} screen=${session.state.screen ? "yes" : "no"}`,
    );
    return { result, session };
  }

  /**
   * Docs prefer session.update for supported settings inside an existing delegation
   * mode; thinking.append is the fallback when the update is rejected.
   */
  async setScreen(screen: string): Promise<ScreenContextTransport> {
    this.state.setScreen(screen);
    const eventId = `screen-${(this.ackSeq += 1)}`;
    try {
      await this.sendAndAwaitAck(
        {
          type: "session.update",
          event_id: eventId,
          session: {
            delegation: {
              type: "responses",
              responses: {
                instructions: this.state.usesAppTools
                  ? appBackendInstructions(screen, typeof this.state.context.latitude === "number")
                  : backendInstructionsWithScreen(screen),
              },
            },
          },
        },
        eventId,
      );
      this.log(`screen via session.update (${screen.length} chars)`);
      return "session.update";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log(`session.update rejected (${message}) — falling back to session.thinking.append`);
      this.ws.send({
        type: "session.thinking.append",
        delegation_id: null,
        content: screenContextLine(screen),
      });
      this.log(`screen via session.thinking.append (${screen.length} chars)`);
      return "session.thinking.append";
    }
  }

  ask(question: string): void {
    this.log(`written question (${question.length} chars)`);
    // Asked before the call has opened, it takes the place of the greeting
    this.greetingRequestedAt ??= Date.now();
    void this.say("session.instructions.append", writtenQuestionText(question));
  }

  close(): void {
    if (this.closed) return;
    try {
      this.ws.send({ type: "session.close" });
    } catch (error) {
      console.error(`[live ${this.shortId}] session.close failed`, error);
    }
    if (this.isRestaurantCall) setTimeout(() => this.dispose(), callTiming.closeMs).unref();
  }

  /** Without a connected browser Live may keep the session, and it would block the others. */
  private startAbandonedTimer(): void {
    this.abandonedTimer = setTimeout(() => {
      if (this.heardSomebody) return;
      this.log("nobody spoke, closing the call");
      this.close();
    }, callTiming.abandonedMs);
    this.abandonedTimer.unref();
  }

  private startLifetimeTimer(): void {
    const seconds = maxSessionSeconds();
    this.lifetimeTimer = setTimeout(() => {
      this.log(`auto-closed after ${seconds}s (LIVE_MAX_SESSION_SECONDS)`);
      this.close();
    }, seconds * 1000);
    this.lifetimeTimer.unref?.();
  }

  private sendAndAwaitAck(event: ConnectClientEvent, eventId: string): Promise<void> {
    if (this.closed) return Promise.reject(new Error("Session already closed."));
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAcks.delete(eventId);
        reject(new Error(`No acknowledgement within ${ACK_TIMEOUT_MS}ms.`));
      }, ACK_TIMEOUT_MS);
      timer.unref?.();
      this.pendingAcks.set(eventId, { resolve, reject, timer });
      try {
        this.ws.send(event);
      } catch (error) {
        this.settleAck(eventId, error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private settleAck(eventId: string | undefined, error: Error | null): boolean {
    if (!eventId) return false;
    const pending = this.pendingAcks.get(eventId);
    if (!pending) return false;
    this.pendingAcks.delete(eventId);
    clearTimeout(pending.timer);
    if (error) pending.reject(error);
    else pending.resolve();
    return true;
  }

  private log(message: string): void {
    console.log(`[live ${this.shortId}] ${message}`);
  }

  /** Repeated while it comes before the audio of the call, which is when Live refuses it. */
  private async say(
    type: "session.commentary.append" | "session.instructions.append" | "session.thinking.append",
    content: string,
  ): Promise<void> {
    const speech = (this.speechSeq += 1);
    const deadline = Date.now() + APPEND_DEADLINE_MS;
    while (!this.closed && speech === this.speechSeq && Date.now() < deadline) {
      const eventId = `append-${(this.ackSeq += 1)}`;
      try {
        await this.sendAndAwaitAck({ type, event_id: eventId, delegation_id: null, content }, eventId);
        this.log(`${type} acked`);
        return;
      } catch (error) {
        this.log(`${type} failed (${error instanceof Error ? error.message : "unknown"})`);
        if (!(error instanceof LiveRefusal && error.isTooEarly)) return;
        await new Promise((resolve) => setTimeout(resolve, APPEND_RETRY_MS));
      }
    }
  }

  /** The model waits for the user unless something is appended to the session. */
  private requestGreeting(): void {
    if (this.closed || this.greetingRequestedAt !== null) return;
    if (this.isRestaurantCall) {
      void this.openAfterSilence();
      return;
    }
    this.greetingRequestedAt = Date.now();
    if (this.openingQuestion) {
      this.ask(this.openingQuestion);
      return;
    }
    this.log("greeting requested");
    void this.say("session.commentary.append", this.state.usesAppTools ? appGreetingText() : greetingText());
  }

  /** The session starts before its audio flows, and only then can anybody break the silence. */
  private async openAfterSilence(): Promise<void> {
    await this.say("session.thinking.append", CALL_CONNECTED);
    await new Promise((resolve) => setTimeout(resolve, callTiming.patienceMs));
    if (this.closed || this.heardSomebody) return;
    this.log("opening requested after silence");
    this.greetingRequestedAt = Date.now();
    await this.say("session.commentary.append", CALL_OPENING);
  }

  private noteGreetingSpoken(): void {
    if (this.greetingSpoken || this.greetingRequestedAt === null) return;
    const elapsed = Date.now() - this.greetingRequestedAt;
    this.greetingSpoken = true;
    if (elapsed <= GREETING_SPOKEN_WINDOW_MS) this.log(`greeting spoken (+${elapsed}ms)`);
  }

  private handleEvent(event: ConnectServerEvent): void {
    switch (event.type) {
      case "session.started":
        this.log(`sideband attached to running session ${event.session.id}`);
        this.requestGreeting();
        return;
      case "session.input_transcript.delta":
        this.heardSomebody = true;
        return;
      case "session.output_transcript.delta":
        this.heardSomebody = true;
        this.noteGreetingSpoken();
        return;
      case "session.commentary.appended":
      case "session.instructions.appended":
      case "session.thinking.appended":
        this.settleAck(event.client_event_id, null);
        return;
      case "session.delegation.created":
        this.log(`delegation ${event.delegation.target} ${event.delegation.id}`);
        if (this.isRestaurantCall) {
          this.ws.send({ type: "session.instructions.append", delegation_id: event.delegation.id, content: NO_BACKEND });
        }
        return;
      case "session.updated":
        this.settleAck(event.client_event_id, null);
        return;
      case "error": {
        const clientEventId = event.client_event_id ?? event.error.client_event_id;
        const refusal = new LiveRefusal(event.error);
        const claimed = this.settleAck(clientEventId, refusal);
        if (!claimed) {
          this.log(`error ${refusal.message}${clientEventId ? ` (client_event_id ${clientEventId})` : ""}`);
        }
        return;
      }
      case "session.closed":
        this.log(`closed reason=${event.reason} usage=${JSON.stringify(event.usage)}`);
        this.dispose();
        return;
      case "info":
        this.log(`info ${event.code}`);
        return;
      default:
        break;
    }

    const call = readFunctionCall(event);
    if (!call || this.handledCalls.has(call.callId)) return;
    this.handledCalls.add(call.callId);
    // parallel_tool_calls is off, so one call runs at a time; the chain keeps the
    // result/continue pair for each call from interleaving with the next one.
    this.toolQueue = this.toolQueue.then(() => this.executeCall(call)).catch((error) => {
      console.error(`[live ${this.shortId}] tool chain error (${error instanceof Error ? error.name : "unknown"})`);
    });
  }

  private async executeCall(call: PendingFunctionCall): Promise<void> {
    if (this.closed) return;
    const started = Date.now();
    let output: string;
    try {
      output = capToolPayload(await this.state.execute(call.name, call.arguments, { callId: call.callId })).json;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // The message can quote what the user asked for
      this.log(`tool ${call.name} failed (${error instanceof Error ? error.name : "unknown"})`);
      output = JSON.stringify({ error: message });
    }
    this.log(`tool ${call.name} out=${output.length}B ${Date.now() - started}ms`);
    if (this.closed) return;
    this.ws.send({ type: "response.item.create", item: { type: "function_call_output", call_id: call.callId, output } });
    // Appending a result never resumes the delegated response on its own.
    this.ws.send({ type: "response.create" });
  }

  private dispose(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.lifetimeTimer) {
      clearTimeout(this.lifetimeTimer);
      this.lifetimeTimer = null;
    }
    if (this.abandonedTimer) clearTimeout(this.abandonedTimer);
    for (const eventId of [...this.pendingAcks.keys()]) {
      this.settleAck(eventId, new Error("Session closed before acknowledgement."));
    }
    unregisterLiveSession(this.id);
    try {
      this.ws.close();
    } catch {
      // Socket may already be gone; nothing left to clean up.
    }
  }
}
