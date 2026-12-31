import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";

import { currentTimeLine } from "./session-config.js";
import { restaurantCallSchema } from "./restaurant-call.js";

const OUTCOME_TIMEOUT_MS = 25_000;
const OUTCOME_MAX_TOKENS = 6000;
/** A ten minute call has about half of that. */
const TRANSCRIPT_MAX_CHARS = 20_000;

const turnSchema = z.object({
  who: z.enum(["restaurant", "futrumi"]),
  text: z.string().trim().min(1).max(TRANSCRIPT_MAX_CHARS),
});

export const outcomeRequestSchema = z.object({
  call: restaurantCallSchema,
  turns: z
    .array(turnSchema)
    .max(300)
    .refine((turns) => turns.some((turn) => turn.who === "restaurant"), {
      message: "The restaurant has not said anything.",
    })
    .refine((turns) => turns.reduce((sum, turn) => sum + turn.text.length, 0) <= TRANSCRIPT_MAX_CHARS, {
      message: "The transcript is too long.",
    }),
});

export type OutcomeRequest = z.infer<typeof outcomeRequestSchema>;

const outcomeSchema = z.object({
  status: z.enum(["arranged", "partly", "not_arranged"]),
  headline: z.string(),
  facts: z.array(z.object({ label: z.string(), value: z.string(), quote: z.string() })),
  unresolved: z.array(z.string()),
  next: z.string().nullable(),
});

type RawOutcome = z.infer<typeof outcomeSchema>;

export interface CallOutcome extends Omit<RawOutcome, "facts"> {
  /** Without a quote the restaurant never said it, so the guest must not rely on it. */
  facts: { label: string; value: string; quote: string | null }[];
}

const RULES = `Z přepisu telefonátu sepiš hostovi, jak to dopadlo. Host hovor neslyšel a podle tebe někam půjde, takže každá chyba ho stojí zbytečnou cestu.

- Platí jen to, co řekl nebo odsouhlasil podnik. Co jen navrhlo Futrumi a podnik na to nekývl, domluvené není.
- Když podnik něco během hovoru změnil, platí poslední verze.
- Přepis vznikl z řeči a mohou v něm být chyby. Co není jasné, nedávej do facts, ale do unresolved.
- status: "arranged", když je domluveno všechno podstatné, co host chtěl (nebo zjištěno, na co se ptal); "partly", když jen část; "not_arranged", když nic. Nabídka, kterou má host teprve potvrdit, není domluvená.
- headline: nejvýš sedm slov, tykej, bez tečky. Nejdůležitější věc, třeba „Stůl máš v sobotu v osm“, „V sobotu mají plno“ nebo „Chtějí zálohu, rozhodni ty“.
- facts: jen to, co platí: den, čas, počet lidí, jméno, jídlo, cena, odpověď na otázku. label je jedno nebo dvě slova, value krátce. quote je doslovný úsek z toho, co řekl podnik, ze kterého to plyne, opsaný znak po znaku. Když podnik jen odsouhlasil, co řeklo Futrumi, je to ta odpověď, třeba „Jo, máte to tam.“ Když k tomu podnik nic neřekl, quote nech prázdné.
- unresolved: co host chtěl a nedořešilo se, nebo co podnik nabídl či požaduje a čeká to na hosta. Krátké věty, tykej.
- next: co má host teď udělat, jednou větou a tykej. Když nic, null.
- Piš obyčejnou češtinou, bez pomlček. Nic si nepřidávej.`;

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The model may make a quote up or cut it so that it says the opposite, so whole sentences from the transcript are shown. */
function sentencesWith(quote: string, turns: OutcomeRequest["turns"]): string | null {
  const sentences = turns
    .filter((turn) => turn.who === "restaurant")
    .flatMap((turn) => turn.text.split(/(?<=[!?]|\D\.)\s+/));
  const said = sentences.flatMap((sentence, index) => words(sentence).map((word) => ({ word, index })));
  const wanted = words(quote);
  if (wanted.length === 0) return null;
  // What they said last is what counts
  const start = said.map((_, i) => wanted.every((word, k) => said[i + k]?.word === word)).lastIndexOf(true);
  const first = said[start];
  const last = said[start + wanted.length - 1];
  return first && last ? sentences.slice(first.index, last.index + 1).join(" ") : null;
}

export function withCheckedQuotes(raw: RawOutcome, { call, turns }: OutcomeRequest): CallOutcome {
  const facts = raw.facts.map((fact) => ({ ...fact, quote: sentencesWith(fact.quote, turns) }));
  // The guest's name comes from the guest, a restaurant rarely repeats it
  const name = words(call.guest_name ?? "");
  const isName = (value: string) => name.length > 0 && name.every((word) => words(value).includes(word));
  const isUnsaid = facts.some((fact) => !fact.quote && !isName(fact.value));
  if (raw.status === "not_arranged" || !(isUnsaid || (raw.status === "arranged" && facts.length === 0))) {
    return { ...raw, facts };
  }
  return {
    ...raw,
    facts,
    status: "partly",
    headline: "Radši si to ještě ověř",
    next: raw.next || "Co podnik sám neřekl, za domluvené neber.",
  };
}

export async function summarizeCall(client: OpenAI, { call, turns }: OutcomeRequest): Promise<CallOutcome> {
  const response = await client.responses.parse(
    {
      model: process.env.LIVE_BACKEND_MODEL?.trim() || "gpt-6-luna",
      store: false,
      max_output_tokens: OUTCOME_MAX_TOKENS,
      instructions: `${RULES}\n\n${currentTimeLine()}`,
      input: JSON.stringify({
        podnik: call.place,
        prani_hosta: call.wish,
        jmeno_hosta: call.guest_name || null,
        prepis: turns.map((turn) => `${turn.who === "restaurant" ? "Podnik" : "Futrumi"}: ${turn.text}`),
      }),
      text: { format: zodTextFormat(outcomeSchema, "call_outcome") },
    },
    { timeout: OUTCOME_TIMEOUT_MS, maxRetries: 1 },
  );
  if (!response.output_parsed) throw new Error("The model returned no outcome.");
  return withCheckedQuotes(response.output_parsed, { call, turns });
}
