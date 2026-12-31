import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";

import { currentTimeLine } from "./session-config.js";
import { restaurantCallSchema } from "./restaurant-call.js";

const OUTCOME_TIMEOUT_MS = 40_000;

const turnSchema = z.object({
  who: z.enum(["restaurant", "futrumi"]),
  text: z.string().trim().min(1).max(2000),
});

export const outcomeRequestSchema = z.object({
  call: restaurantCallSchema,
  turns: z
    .array(turnSchema)
    .max(300)
    .refine((turns) => turns.some((turn) => turn.who === "restaurant"), {
      message: "The restaurant has not said anything.",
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
- facts: jen to, co platí: den, čas, počet lidí, jméno, jídlo, cena, odpověď na otázku. label je jedno nebo dvě slova, value krátce. quote je doslovný úsek z toho, co řekl podnik, ze kterého to plyne, opsaný znak po znaku. Když k tomu podnik nic neřekl, quote nech prázdné.
- unresolved: co host chtěl a nedořešilo se, nebo co podnik nabídl či požaduje a čeká to na hosta. Krátké věty, tykej.
- next: co má host teď udělat, jednou větou a tykej. Když nic, null.
- Piš obyčejnou češtinou, bez pomlček. Nic si nepřidávej.`;

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The model may make a quote up, so only what really stands in the transcript is shown as one. */
export function withCheckedQuotes(raw: RawOutcome, turns: OutcomeRequest["turns"]): CallOutcome {
  const said = ` ${plain(
    turns
      .filter((turn) => turn.who === "restaurant")
      .map((turn) => turn.text)
      .join(" "),
  )} `;
  return {
    ...raw,
    facts: raw.facts.map(({ label, value, quote }) => {
      const words = plain(quote);
      return { label, value, quote: words && said.includes(` ${words} `) ? quote.trim() : null };
    }),
  };
}

export async function summarizeCall(client: OpenAI, { call, turns }: OutcomeRequest): Promise<CallOutcome> {
  const response = await client.responses.parse(
    {
      model: process.env.LIVE_BACKEND_MODEL?.trim() || "gpt-6-luna",
      store: false,
      instructions: `${RULES}\n\n${currentTimeLine()}`,
      input: JSON.stringify({
        podnik: call.place,
        prani_hosta: call.wish,
        jmeno_hosta: call.guest_name || null,
        prepis: turns.map((turn) => `${turn.who === "restaurant" ? "Podnik" : "Futrumi"}: ${turn.text}`),
      }),
      text: { format: zodTextFormat(outcomeSchema, "call_outcome") },
    },
    { timeout: OUTCOME_TIMEOUT_MS },
  );
  if (!response.output_parsed) throw new Error("The model returned no outcome.");
  return withCheckedQuotes(response.output_parsed, turns);
}
