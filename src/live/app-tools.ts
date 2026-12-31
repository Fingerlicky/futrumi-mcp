import type { FunctionTool } from "openai/resources/live/live";

import { DATA_TOOLS, SESSION_TOOLS, type JsonRecord } from "./tools.js";

/**
 * Tools for apps that send `app_tools: 2`. The app answers them from the same data
 * its screens show, so what is said and what is on the screen can't differ.
 */
export const APP_TOOLS_VERSION = 2;

/** Read from the feed in the app, which covers the whole country instead of Brno. */
const REPLACED_BY_APP = new Set(["search_menu_items", "get_daily_menu"]);

const businessId = { type: "string", description: "business_id z výsledku nástroje. Nikdy ho nevymýšlej." };
const place = {
  type: "string",
  description: "Město, čtvrť nebo adresa, např. „Brno“ nebo „Praha, Karlín“. Vynech pro okolí uživatele.",
};
const businessTypes = {
  type: "array",
  items: {
    type: "string",
    enum: [
      "restaurant",
      "bistro",
      "bakery",
      "pub",
      "cafe",
      "confectionery",
      "shop",
      "bar",
      "ice_cream",
      "farm",
      "food_truck",
    ],
  },
  description: "Typy podniků. Prázdné pole filtr zruší.",
};
const day = (description: string): JsonRecord => ({ type: "string", description: `${description} Tvar RRRR-MM-DD.` });

function appTool(
  name: string,
  description: string,
  properties: JsonRecord = {},
  required: string[] = [],
): FunctionTool {
  return {
    type: "function",
    name,
    description,
    strict: false,
    parameters: {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
      additionalProperties: false,
    },
  };
}

export const APP_CLIENT_TOOLS: FunctionTool[] = [
  appTool(
    "show_results",
    "Ukáže podniky nebo akce, o kterých budeš mluvit, jako seznam a na mapě. Zavolej VŽDY těsně před odpovědí, v pořadí, v jakém je řekneš. Vrátí, co je opravdu vidět: přesnou vzdálenost, jestli mají teď otevřeno a cenu z lístku.",
    {
      items: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: {
          type: "object",
          properties: {
            business_id: businessId,
            dish: { type: "string", description: "Přesný název položky ze search_menus nebo get_menu, když jde o konkrétní jídlo." },
            event_id: { type: "string", description: "event_id z find_events, když jde o akci." },
          },
          required: ["business_id"],
          additionalProperties: false,
        },
      },
      date: { type: "string", description: "YYYY-MM-DD, když uživatel nechce jít dnes. Podniky pak ukážou otevírací dobu toho dne." },
    },
    ["items"],
  ),
  appTool(
    "search_menus",
    "Najde jídlo nebo pití v lístcích podniků po celém Česku: kde ho mají, za kolik a odkud ta cena je. Na „phở do 250“, „kde mají svíčkovou“, „kolik stojí flat white“.",
    {
      query: { type: "string", description: "Jídlo nebo pití v základním tvaru, např. „phở“, „svíčková“, „flat white“." },
      max_price_czk: { type: "number", description: "Nejvyšší cena v korunách, když ji uživatel řekl." },
      place,
      open_now: { type: "boolean", description: "true, když chce jít hned." },
    },
    ["query"],
  ),
  appTool(
    "get_menu",
    "Lístek jednoho podniku: jídla, pití, ceny, polední nebo degustační menu a z kdy a odkud ceny jsou.",
    {
      business_id: businessId,
      query: { type: "string", description: "Jen položky, které odpovídají, např. „polévka“, „víno“, „bez lepku“. Vynech pro přehled." },
    },
    ["business_id"],
  ),
  appTool(
    "find_events",
    "Akce v podnicích: degustace, husí hody, Silvestr, Nový rok, koncerty, společné večeře. Vrací jen akce, na které se dá ještě jít.",
    {
      business_id: { ...businessId, description: "Jen akce tohohle podniku. Vynech pro všechny." },
      place,
      from: day("První den, který uživatele zajímá."),
      to: day("Poslední den, který uživatele zajímá."),
      query: { type: "string", description: "O co má jít, např. „degustace vína“, „Silvestr“." },
    },
  ),
  appTool(
    "check_opening",
    "Jestli mají podniky ve zvolený den otevřeno: běžná otevírací doba a zavření, která podnik sám oznámil (svátky, dovolená). Použij na každé „mají otevřeno?“, „jak mají přes svátky?“.",
    {
      business_ids: { type: "array", items: businessId, minItems: 1, maxItems: 10 },
      date: day("Den, na který se ptá. Vynech pro dnešek."),
    },
    ["business_ids"],
  ),
  appTool(
    "get_saved_places",
    "Podniky, které má uživatel uložené v Oblíbených nebo v Chci navštívit.",
    { list: { type: "string", enum: ["favorites", "want_to_visit"], description: "Vynech pro obojí." } },
  ),
  appTool(
    "save_place",
    "Uloží podnik do Oblíbených nebo do Chci navštívit, nebo ho odebere. Jen když o to uživatel řekne.",
    {
      business_id: businessId,
      list: { type: "string", enum: ["favorites", "want_to_visit"] },
      saved: { type: "boolean", description: "false pro odebrání. Výchozí true." },
    },
    ["business_id", "list"],
  ),
  appTool(
    "open_screen",
    "Otevře obrazovku v aplikaci: detail podniku nebo experta, přehled akcí, novinky, experty nebo uložená místa. Jen když si o to uživatel řekne.",
    {
      screen: {
        type: "string",
        enum: ["business", "expert", "events", "news", "experts", "favorites", "want_to_visit"],
      },
      business_id: { ...businessId, description: "Pro screen business." },
      expert_id: { type: "string", description: "Pro screen expert: expert_id z výsledku nástroje." },
    },
    ["screen"],
  ),
  appTool(
    "set_map",
    "Přesune mapu na místo a nastaví její filtry. Použij, když uživatel chce prohlížet mapu sám („ukaž mi kavárny v Karlíně“, „jen co je otevřené“, „kde se dá snídat“). Co neuvedeš, zůstane, jak je.",
    {
      place,
      open_now: { type: "boolean", description: "Filtr Otevřeno." },
      types: businessTypes,
      meal: { type: "string", enum: ["breakfast", "lunch", "dinner", "none"], description: "Snídaně, Oběd nebo Večeře; none režim zruší." },
    },
  ),
  appTool(
    "plan_route",
    "Naplánuje cestu autem v režimu Po cestě a najde podniky, kde se vyplatí zastavit: kde na trase leží a o kolik cestu prodlouží. Zavolej znovu při každé změně.",
    {
      destination: { type: "string", description: "Cíl, např. „Vimperk“. „current_location“, když jede sem." },
      origin: { type: "string", description: "Start. Vynech, když vyjíždí odsud." },
      departure_time: { type: "string", description: "Odjezd v ISO 8601 s časovou zónou. Vynech pro odjezd hned." },
      avoid_highways: { type: "boolean", description: "true, když nemá dálniční známku. Vynech, když to neřekl." },
      types: businessTypes,
    },
    ["destination"],
  ),
  appTool(
    "start_navigation",
    "Otevře navigaci k podniku. Hovor tím skončí, proto až na výslovné přání.",
    {
      business_id: businessId,
      app: {
        type: "string",
        enum: ["google_maps", "waze", "apple_maps", "mapy_cz"],
        description: "Vynech, když aplikaci neřekl, uživatel si vybere na obrazovce.",
      },
    },
    ["business_id"],
  ),
  appTool(
    "prepare_call",
    "Připraví telefonát do podniku, vytočí ho až uživatel. Hovor s tebou tím skončí. Jen na výslovné přání.",
    { business_id: businessId },
    ["business_id"],
  ),
  appTool(
    "prepare_calendar_event",
    "Připraví událost do kalendáře, uloží ji až uživatel. U akce stačí event_id.",
    {
      business_id: businessId,
      event_id: { type: "string", description: "event_id z find_events, když jde o akci." },
      starts_at: { type: "string", description: "Začátek v ISO 8601 s časovou zónou, když nejde o akci." },
    },
    ["business_id"],
  ),
  appTool("end_call", "Ukončí hovor. Zavolej, když se uživatel loučí nebo už nic nepotřebuje. Nejdřív se krátce rozluč."),
];

export const APP_CLIENT_TOOL_NAMES = new Set(APP_CLIENT_TOOLS.map((tool) => tool.name));

/** Only for written questions: what is said shows as a transcript, which needs no such reading back. */
export const SENTENCE_TOOL: FunctionTool = {
  ...appTool(
    "show_sentence",
    "Ukáže nahoře jednou větou, co jsi z celého rozhovoru pochopil. Zavolej jako první po každé zprávě uživatele.",
    {
      parts: {
        type: "array",
        items: {
          type: "object",
          properties: {
            text: {
              type: "string",
              description: "Kus věty i s předložkou, bez čárek a tečky na konci, např. „Večeře“, „v Brně“, „dnes v 19:00“, „do 300 Kč“.",
            },
            comma: { type: "boolean", description: "true, když za tímhle kusem má být čárka." },
            assumed: { type: "boolean", description: "true, když to uživatel neřekl a domyslel sis to." },
          },
          required: ["text", "comma", "assumed"],
          additionalProperties: false,
        },
        description: "Kusy věty v pořadí, v jakém se čtou. Prázdné, když uživatel nic nehledá, třeba když se ptá na podnik, který už vidí.",
      },
    },
    ["parts"],
  ),
  // The app drops a sentence that misses anything
  strict: true,
};

const GET_BUSINESS_DESCRIPTION =
  "Detail podniku: kdo ho doporučuje a proč, co si tam dát, kde je. Otevírací dobu z něj neříkej, na tu je check_opening.";

const APP_PLACE_DESCRIPTION =
  'Město, čtvrť nebo kraj, např. "Brno" nebo "Jihomoravský kraj". Pro celou republiku „Česko“, vynech pro okolí uživatele.';

/** Without coordinates, which the model could only make up. The server fills in the rough ones it has. */
function forApp(tool: FunctionTool): FunctionTool {
  const { properties, ...parameters } = tool.parameters as { properties?: JsonRecord } & JsonRecord;
  const { latitude: _latitude, longitude: _longitude, ...kept } = properties ?? {};
  if (tool.name === "top_businesses") {
    kept.locationQuery = { type: "string", description: APP_PLACE_DESCRIPTION };
  }
  return {
    ...tool,
    ...(tool.name === "get_business" ? { description: GET_BUSINESS_DESCRIPTION } : {}),
    parameters: { ...parameters, properties: kept },
  };
}

export const APP_LIVE_TOOLS: FunctionTool[] = [
  ...DATA_TOOLS.filter((tool) => !REPLACED_BY_APP.has(tool.name)).map(forApp),
  ...SESSION_TOOLS,
  ...APP_CLIENT_TOOLS,
];

/** Nobody hangs up on a written question. */
export const WRITTEN_TOOLS: FunctionTool[] = [
  SENTENCE_TOOL,
  ...APP_LIVE_TOOLS.filter((tool) => tool.name !== "end_call").map((tool) => (tool.name === "show_results" ? withNote(tool) : tool)),
];

/** A note that came only after the places would push them down under the finger. */
function withNote(tool: FunctionTool): FunctionTool {
  const parameters = tool.parameters as JsonRecord & { properties: JsonRecord };
  const note = { type: "string", description: "Poznámka nad podniky, když nesplňují celou větu nebo když něco nevíme. Jinak vynech." };
  return { ...tool, parameters: { ...parameters, properties: { ...parameters.properties, note } } };
}

export const APP_LIVE_TOOL_NAMES = new Set(APP_LIVE_TOOLS.map((tool) => tool.name));

/**
 * The server knows only where the user roughly is, so a distance it computed must not
 * sound exact. The exact one comes from the app with show_results.
 */
export function withRoughDistances(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withRoughDistances);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as JsonRecord).map(([key, entry]) =>
      key === "distanceMeters"
        ? ["rough_distance_km", typeof entry === "number" ? Math.max(1, Math.round(entry / 1000)) : null]
        : [key, withRoughDistances(entry)],
    ),
  );
}
