import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import OpenAI from "openai";
import { z } from "zod";

import { CALL_PAGE } from "./call-page.js";
import { outcomeRequestSchema, summarizeCall } from "./call-outcome.js";
import { DEMO_PAGE } from "./demo-page.js";
import {
  GeminiLiveSession,
  GeminiNotConfiguredError,
  geminiConfigured,
  geminiModel,
} from "./gemini-session.js";
import { LiveConciergeSession, openaiClient } from "./live-session.js";
import { restaurantCallSchema } from "./restaurant-call.js";
import { BUILT_IN_VOICES, DEFAULT_GEMINI_VOICE, GEMINI_VOICES, roughLocation } from "./session-config.js";
import {
  capToolPayload,
  getLiveSession,
  LiveSessionLimitError,
  liveSessionCount,
} from "./tool-session.js";
import { getTextSession, SupersededError, TextSession, TextSessionError, type TextTurn } from "./text-session.js";
import { LIVE_TOOL_NAMES } from "./tools.js";

const SCREEN_MAX_CHARS = 600;
const QUESTION_MAX_CHARS = 300;
/** An offer has a few kB and results over 12 000 characters are refused anyway. */
const BODY_MAX_BYTES = 256 * 1024;

const clientFields = {
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .transform(roughLocation)
    .optional(),
  locale: z.string().max(35).optional(),
  client: z.enum(["ios", "web"]).optional(),
  screen: z.string().max(SCREEN_MAX_CHARS).optional(),
};

const sessionRequestSchema = z
  .object({
    provider: z.enum(["openai", "gemini"]).default("openai"),
    sdp: z.string().min(1).optional(),
    voice: z.string().optional(),
    ...clientFields,
    app_tools: z.number().int().nonnegative().optional(),
    question: z.string().trim().max(QUESTION_MAX_CHARS).optional(),
    call: restaurantCallSchema.optional(),
  })
  // Gemini has no WebRTC path: the client opens the websocket itself with the
  // ephemeral token, so there is no offer to exchange.
  .refine((body) => body.provider !== "openai" || Boolean(body.sdp), {
    message: 'sdp is required when provider is "openai".',
    path: ["sdp"],
  })
  .refine((body) => body.provider !== "gemini" || !body.question, {
    message: "question is only for the openai provider.",
    path: ["question"],
  })
  .refine((body) => !body.call || (body.provider === "openai" && !body.question && !body.app_tools), {
    message: "call is only for the openai provider and stands alone.",
    path: ["call"],
  });

const contextRequestSchema = z.object({
  screen: z.string().min(1).max(SCREEN_MAX_CHARS),
});

const questionRequestSchema = z.object({
  text: z.string().trim().min(1).max(QUESTION_MAX_CHARS),
});

const textRequestSchema = z.object({ ...clientFields, question: questionRequestSchema.shape.text });

const textQuestionSchema = questionRequestSchema.extend({ screen: clientFields.screen });

const toolRequestSchema = z.object({
  name: z.string().min(1).max(64),
  args: z.union([z.record(z.string(), z.unknown()), z.string()]).optional(),
  // Only for client tools: the app already computed the answer and relays it with the call.
  result: z.record(z.string(), z.unknown()).optional(),
});

const clientResultSchema = z.object({
  call_id: z.string().min(1).max(128),
  result: z.record(z.string(), z.unknown()),
});

const textResultsSchema = z.object({ results: z.array(clientResultSchema).min(1).max(8) });

const liveEnabled = (): boolean => process.env.LIVE_ENABLED !== "false";

function accessCodes(): string[] {
  return (process.env.LIVE_ACCESS_CODES ?? "")
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean);
}

/** Empty LIVE_ACCESS_CODES means local development: no gate. */
const requireAccessCode: MiddlewareHandler = async (c, next) => {
  const codes = accessCodes();
  if (codes.length > 0) {
    const provided = c.req.header("x-live-access-code")?.trim();
    if (!provided || !codes.includes(provided)) {
      return c.json({ error: "invalid_access_code" }, 401);
    }
  }
  await next();
};

function upstreamStatus(status: number | undefined): ContentfulStatusCode {
  // To the client the other 4xx mean its own request: 401 a wrong access code, 404 a forgotten session
  if (status === 429 || (typeof status === "number" && status >= 500 && status <= 599)) {
    return status as ContentfulStatusCode;
  }
  return 502;
}

/** OpenAI answers these with 429 as well, but waiting doesn't help: somebody has to pay or raise a limit. */
const BILLING_CODES = new Set([
  "insufficient_quota",
  "credit_balance_exhausted",
  "billing_not_active",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded",
]);

function isBillingError(error: InstanceType<typeof OpenAI.APIError>): boolean {
  return BILLING_CODES.has(error.code ?? "") || BILLING_CODES.has(error.type ?? "");
}

function openaiFailure(c: Context, error: unknown, action: string, message: string): Response {
  if (error instanceof LiveSessionLimitError) {
    console.warn(`[live] rejected: ${error.message}`);
    return c.json({ error: "Too many concurrent sessions.", detail: error.message }, 429);
  }
  if (error instanceof OpenAI.APIError) {
    console.error(`[live] ${action} failed ${error.status ?? "?"} ${error.code ?? error.type ?? ""}`);
    if (isBillingError(error)) return c.json({ error: "provider_billing" }, 503);
    return c.json({ error: message, detail: error.message }, upstreamStatus(error.status));
  }
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`[live] ${action} failed (${error instanceof Error ? error.name : "unknown"})`);
  return c.json({ error: message, detail }, 502);
}

export const liveRoutes = new Hono();

liveRoutes.use("/live/*", async (c, next) => {
  if (!liveEnabled()) return c.notFound();
  await next();
});

liveRoutes.use("/live/session", requireAccessCode);
liveRoutes.use("/live/session/*", requireAccessCode);
liveRoutes.use("/live/session/*", bodyLimit({ maxSize: BODY_MAX_BYTES }));

liveRoutes.use("/live/text", requireAccessCode, bodyLimit({ maxSize: BODY_MAX_BYTES }));
liveRoutes.use("/live/text/*", requireAccessCode, bodyLimit({ maxSize: BODY_MAX_BYTES }));

liveRoutes.use("/live/outcome", requireAccessCode, bodyLimit({ maxSize: BODY_MAX_BYTES }));

liveRoutes.get("/live/demo", (c) => c.html(DEMO_PAGE));
liveRoutes.get("/live/zavolat", (c) => c.html(CALL_PAGE));

liveRoutes.get("/live/voices", (c) => {
  const provider = c.req.query("provider");
  const gemini = {
    available: geminiConfigured(),
    model: geminiModel(),
    voices: GEMINI_VOICES,
    default: DEFAULT_GEMINI_VOICE,
  };
  const openai = {
    available: Boolean(process.env.OPENAI_API_KEY?.trim()),
    voices: BUILT_IN_VOICES,
  };
  if (provider === "gemini") return c.json({ ...gemini, sessions: liveSessionCount() });
  return c.json({
    voices: BUILT_IN_VOICES,
    sessions: liveSessionCount(),
    providers: { openai, gemini },
  });
});

liveRoutes.post("/live/session", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = sessionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }

  const clientContext = {
    voice: parsed.data.voice,
    location: parsed.data.location,
    locale: parsed.data.locale,
    client: parsed.data.client,
    screen: parsed.data.screen,
    appTools: parsed.data.app_tools,
    question: parsed.data.question,
    call: parsed.data.call,
  };

  if (parsed.data.provider === "gemini") {
    if (!geminiConfigured()) {
      return c.json(
        {
          error: "GEMINI_API_KEY is not set on the server.",
          detail: "Set GEMINI_API_KEY to enable the gemini provider.",
        },
        503,
      );
    }
    try {
      const created = await GeminiLiveSession.create(clientContext);
      return c.json(
        {
          session: { id: created.session.id, provider: "gemini" as const },
          gemini: {
            token: created.token,
            model: created.model,
            wsUrl: created.wsUrl,
            voice: created.voice,
            expiresAt: created.expiresAt,
            newSessionExpiresAt: created.newSessionExpiresAt,
          },
        },
        201,
      );
    } catch (error) {
      if (error instanceof GeminiNotConfiguredError) {
        return c.json({ error: error.message }, 503);
      }
      if (error instanceof LiveSessionLimitError) {
        console.warn(`[live] rejected: ${error.message}`);
        return c.json({ error: "Too many concurrent sessions.", detail: error.message }, 429);
      }
      const detail = error instanceof Error ? error.message : String(error);
      console.error(`[live] gemini session create failed (${error instanceof Error ? error.name : "unknown"})`);
      return c.json({ error: "Live session creation failed.", detail }, 502);
    }
  }

  if (!process.env.OPENAI_API_KEY?.trim()) {
    return c.json({ error: "OPENAI_API_KEY is not set on the server." }, 503);
  }

  try {
    const { result } = await LiveConciergeSession.create(parsed.data.sdp as string, clientContext);
    return c.json(result, 201);
  } catch (error) {
    return openaiFailure(c, error, "session create", "Live session creation failed.");
  }
});

/** For a client that leaves before its data channel opens and so cannot send session.close. */
liveRoutes.delete("/live/session/:id", (c) => {
  getLiveSession(c.req.param("id"))?.close?.();
  return c.body(null, 204);
});

liveRoutes.post("/live/session/:id/context", async (c) => {
  const session = getLiveSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);

  const body = await c.req.json().catch(() => null);
  const parsed = contextRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }

  await session.setScreen(parsed.data.screen);
  return c.body(null, 204);
});

/** A question the user wrote or tapped instead of saying it. */
liveRoutes.post("/live/session/:id/question", async (c) => {
  const session = getLiveSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);

  const body = await c.req.json().catch(() => null);
  const parsed = questionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }
  if (!session.ask) return c.json({ error: "This provider takes only spoken questions." }, 400);

  session.ask(parsed.data.text);
  return c.body(null, 204);
});

/**
 * Tool relay. Gemini talks to the client, not to us, so the client forwards each
 * toolCall here; the server keeps owning the data, the instructions and the ids
 * the model is allowed to name. OpenAI sessions can use it too — their tool calls
 * normally arrive on the sideband instead.
 */
liveRoutes.post("/live/session/:id/tool", async (c) => {
  const session = getLiveSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);

  const body = await c.req.json().catch(() => null);
  const parsed = toolRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }

  const { name, args, result: clientResult } = parsed.data;
  if (!LIVE_TOOL_NAMES.has(name)) {
    return c.json({ error: `Unknown tool: ${name}` }, 400);
  }

  const started = Date.now();
  try {
    const result = await session.state.execute(name, args ?? {}, { result: clientResult });
    const capped = capToolPayload(result);
    console.log(
      `[live ${session.provider} ${session.id.slice(-6)}] tool ${name} out=${capped.json.length}B ${Date.now() - started}ms`,
    );
    return c.json({ result: capped.value }, 200);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[live ${session.provider}] tool ${name} failed (${error instanceof Error ? error.name : "unknown"})`);
    // The model still needs an answer it can speak around, so the failure is the
    // tool result rather than an HTTP error the client would have to invent one for.
    return c.json({ result: { error: detail } }, 200);
  }
});

/**
 * Result of a client tool on an OpenAI session. The call reached the app over the
 * data channel; the sideband handler is waiting for this to answer the model.
 */
liveRoutes.post("/live/session/:id/client-result", async (c) => {
  const session = getLiveSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);

  const body = await c.req.json().catch(() => null);
  const parsed = clientResultSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }

  session.state.deliverClientResult(parsed.data.call_id, parsed.data.result);
  return c.body(null, 204);
});

async function textTurn(c: Context, session: TextSession, turn: () => Promise<TextTurn>): Promise<Response> {
  try {
    return c.json({ session: { id: session.id }, ...(await turn()) }, 200);
  } catch (error) {
    if (error instanceof SupersededError) return c.json({ error: "superseded" }, 409);
    if (error instanceof TextSessionError) {
      console.warn(`[text ${session.id.slice(-6)}] ${error.message}`);
      return c.json({ error: error.message }, 422);
    }
    return openaiFailure(c, error, "text", "The question could not be answered.");
  }
}

/** A written question. The answer says what the app should look up next, or how it ended. */
liveRoutes.post("/live/text", async (c) => {
  const parsed = textRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }
  if (!process.env.OPENAI_API_KEY?.trim()) {
    return c.json({ error: "OPENAI_API_KEY is not set on the server." }, 503);
  }
  const { question, ...context } = parsed.data;
  let session: TextSession;
  try {
    session = TextSession.create(openaiClient(), context);
  } catch (error) {
    return openaiFailure(c, error, "text", "The question could not be answered.");
  }
  const response = await textTurn(c, session, async () => session.ask(question));
  // The app has no id to come back with
  if (!response.ok) session.end();
  return response;
});

liveRoutes.post("/live/text/:id/question", async (c) => {
  const session = getTextSession(c.req.param("id"));
  if (!session?.takesQuestions) return c.json({ error: "Unknown session." }, 404);
  const parsed = textQuestionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }
  return textTurn(c, session, async () => session.ask(parsed.data.text, parsed.data.screen));
});

liveRoutes.post("/live/text/:id/results", async (c) => {
  const session = getTextSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);
  const parsed = textResultsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }
  return textTurn(c, session, async () => session.answer(parsed.data.results));
});

/** What a finished call to a restaurant means for the guest. */
liveRoutes.post("/live/outcome", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = outcomeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request body.", detail: z.prettifyError(parsed.error) }, 400);
  }
  if (!process.env.OPENAI_API_KEY?.trim()) {
    return c.json({ error: "OPENAI_API_KEY is not set on the server." }, 503);
  }
  try {
    return c.json(await summarizeCall(openaiClient(), parsed.data), 200);
  } catch (error) {
    // The message can quote the call
    console.error(`[live] outcome failed (${error instanceof Error ? error.name : "unknown"})`);
    if (error instanceof OpenAI.APIError && isBillingError(error)) return c.json({ error: "provider_billing" }, 503);
    return c.json({ error: "outcome_failed" }, 502);
  }
});

liveRoutes.get("/live/session/:id/choices", (c) => {
  const session = getLiveSession(c.req.param("id"));
  if (!session) return c.json({ error: "Unknown session." }, 404);
  const choices = session.state.choices;
  if (!choices) return c.json({ error: "No choices presented yet." }, 404);
  return c.json(choices, 200);
});
