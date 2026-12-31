import { randomUUID } from "node:crypto";

import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { FunctionTool, ResponseFunctionToolCall, ResponseInputItem, ResponseOutputItem } from "openai/resources/responses/responses";
import { z } from "zod";

import { WRITTEN_INSTRUCTIONS } from "./app-instructions.js";
import { APP_CLIENT_TOOL_NAMES, SENTENCE_TOOL, WRITTEN_TOOLS } from "./app-tools.js";
import { appBackendInstructions, backendModel, type LiveClientContext } from "./session-config.js";
import { capToolPayload, LiveSessionLimitError, positiveIntEnv, ToolSessionState } from "./tool-session.js";

/** As long as the app keeps an answer when somebody leaves it. */
const IDLE_MS = 30 * 60_000;
/** Nobody tells the server that an answer was closed, so a quiet conversation gives way to a new one. */
const QUIET_MS = 2 * 60_000;
/** Even with the one retry the app gets its answer before it gives up after a minute. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Includes what the model thinks before it writes. */
const MAX_OUTPUT_TOKENS = 10_000;
/** A question needs about five, a menu of every place a few more. In the last one the model has to answer with what it has. */
const MAX_MODEL_CALLS = 16;
const MAX_QUESTIONS = 30;

const answerSchema = z.object({ note: z.string().nullable() });

/** What the app should do next: answer the calls, or show the note when there are none. */
export interface TextTurn {
  calls: { call_id: string; name: string; arguments: string }[];
  note: string | null;
}

export interface ClientAnswer {
  call_id: string;
  result: unknown;
}

/** Another question came in the meantime, so nobody waits for this answer. */
export class SupersededError extends Error {}

export class TextSessionError extends Error {}

/** The one nobody has used for the longest comes first. */
const sessions = new Map<string, TextSession>();

export function getTextSession(id: string): TextSession | undefined {
  return sessions.get(id);
}

/**
 * Written questions go to the same model with the same tools as the spoken ones, only
 * without a voice: every request returns what the app has to look up next. The
 * conversation lives in the memory of the server and nowhere else.
 */
export class TextSession {
  readonly id = randomUUID();
  private readonly state: ToolSessionState;
  private readonly input: ResponseInputItem[] = [];
  private running = new AbortController();
  private modelCalls = 0;
  private questions = 0;
  private usedAt = 0;
  private answered: { ids: string; turn: Promise<TextTurn> } | null = null;
  private idleTimer: NodeJS.Timeout | null = null;

  private constructor(
    private readonly client: OpenAI,
    context: LiveClientContext,
  ) {
    this.state = new ToolSessionState({ ...context.location }, context.screen?.trim() || null, true);
  }

  static create(client: OpenAI, context: LiveClientContext): TextSession {
    const limit = positiveIntEnv("LIVE_MAX_TEXT_SESSIONS", 50);
    while (sessions.size >= limit) {
      const [oldest] = sessions.values();
      if (!oldest || Date.now() - oldest.usedAt < QUIET_MS) throw new LiveSessionLimitError(limit);
      oldest.end();
    }
    const session = new TextSession(client, context);
    session.keepAlive();
    return session;
  }

  /** Otherwise the app starts another conversation, as with one the server has forgotten. */
  get takesQuestions(): boolean {
    return this.questions < MAX_QUESTIONS;
  }

  end(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.running.abort();
    sessions.delete(this.id);
  }

  ask(question: string, screen?: string): Promise<TextTurn> {
    this.running.abort();
    this.running = new AbortController();
    this.questions += 1;
    if (screen) this.state.setScreen(screen);
    this.modelCalls = 0;
    // The model refuses a conversation where any of its calls stayed without an answer
    this.input.push(
      ...this.openCalls().map((call) => output(call, { error: "Uživatel mezitím napsal něco dalšího." })),
      { role: "user", content: question },
    );
    this.log(`written question (${question.length} chars)`);
    return this.run(true);
  }

  answer(answers: ClientAnswer[]): Promise<TextTurn> {
    const ids = answers.map((answer) => answer.call_id).sort().join();
    // The app sends the results again when the connection drops before the answer comes
    if (this.answered?.ids === ids) return this.answered.turn;
    const open = this.openCalls();
    const results = new Map(answers.map((answer) => [answer.call_id, answer.result]));
    if (open.length === 0 || !open.every((call) => results.has(call.call_id))) {
      throw new TextSessionError("The results don't belong to the open calls.");
    }
    this.input.push(...open.map((call) => output(call, results.get(call.call_id))));
    this.answered = { ids, turn: this.run(false) };
    return this.answered.turn;
  }

  private async run(startsWithSentence: boolean): Promise<TextTurn> {
    this.keepAlive();
    const { signal } = this.running;
    let showsSentence = startsWithSentence;
    while (this.modelCalls < MAX_MODEL_CALLS) {
      this.modelCalls += 1;
      const started = Date.now();
      const response = await this.client.responses.create(
        {
          model: backendModel(),
          store: false,
          instructions: appBackendInstructions(
            this.state.screen,
            typeof this.state.context.latitude === "number",
            WRITTEN_INSTRUCTIONS,
          ),
          input: this.input,
          tools: WRITTEN_TOOLS as FunctionTool[],
          tool_choice: showsSentence
            ? { type: "function", name: SENTENCE_TOOL.name }
            : this.modelCalls < MAX_MODEL_CALLS ? "auto" : "none",
          parallel_tool_calls: false,
          reasoning: { effort: "low" },
          text: { verbosity: "low", format: zodTextFormat(answerSchema, "answer") },
          include: ["reasoning.encrypted_content"],
          max_output_tokens: MAX_OUTPUT_TOKENS,
          prompt_cache_key: "futrumi-text",
        },
        { timeout: REQUEST_TIMEOUT_MS, maxRetries: 1, signal },
      ).catch((error: unknown) => {
        throw signal.aborted ? new SupersededError() : error;
      });
      if (signal.aborted) throw new SupersededError();
      showsSentence = false;
      this.log(
        `model ${Date.now() - started}ms in=${response.usage?.input_tokens ?? "-"} cached=${response.usage?.input_tokens_details?.cached_tokens ?? "-"} out=${response.usage?.output_tokens ?? "-"}`,
      );
      if (response.status !== "completed") throw new TextSessionError(`The model stopped (${response.status ?? "unknown"}).`);
      this.input.push(...(response.output as ResponseInputItem[]));

      const calls = this.openCalls();
      if (calls.length === 0) return { calls: [], note: readNote(response.output) };
      for (const call of calls.filter((call) => !isForApp(call))) {
        const result = await this.execute(call);
        if (signal.aborted) throw new SupersededError();
        this.input.push(output(call, result));
      }
      const forApp = calls.filter(isForApp);
      if (forApp.length > 0) {
        return { calls: forApp.map(({ call_id, name, arguments: args }) => ({ call_id, name, arguments: args })), note: null };
      }
    }
    throw new TextSessionError("The model asked for too many tools.");
  }

  private async execute(call: ResponseFunctionToolCall): Promise<unknown> {
    const started = Date.now();
    try {
      return await this.state.execute(call.name, call.arguments);
    } catch (error) {
      // The message can quote what the user asked for
      this.log(`tool ${call.name} failed (${error instanceof Error ? error.name : "unknown"})`);
      return { error: error instanceof Error ? error.message : String(error) };
    } finally {
      this.log(`tool ${call.name} ${Date.now() - started}ms`);
    }
  }

  private openCalls(): ResponseFunctionToolCall[] {
    const answered = new Set(this.input.flatMap((item) => (item.type === "function_call_output" ? [item.call_id] : [])));
    return this.input.filter(
      (item): item is ResponseFunctionToolCall => item.type === "function_call" && !answered.has(item.call_id),
    );
  }

  private keepAlive(): void {
    this.usedAt = Date.now();
    sessions.delete(this.id);
    sessions.set(this.id, this);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.end(), IDLE_MS);
    this.idleTimer.unref();
  }

  private log(message: string): void {
    console.log(`[text ${this.id.slice(-6)}] ${message}`);
  }
}

function isForApp(call: ResponseFunctionToolCall): boolean {
  return call.name === SENTENCE_TOOL.name || APP_CLIENT_TOOL_NAMES.has(call.name);
}

function output(call: ResponseFunctionToolCall, result: unknown): ResponseInputItem {
  return { type: "function_call_output", call_id: call.call_id, output: capToolPayload(result).json };
}

/** Only the last message counts, the model may comment on its work before it. */
function readNote(items: ResponseOutputItem[]): string | null {
  const message = items.filter((item) => item.type === "message").at(-1);
  const text = message?.content.map((part) => (part.type === "output_text" ? part.text : "")).join("") ?? "";
  try {
    return answerSchema.parse(JSON.parse(text)).note?.trim() || null;
  } catch {
    throw new TextSessionError("The model returned no answer.");
  }
}
