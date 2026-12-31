# Hlasový concierge — kontrakt pro klienty

Dva providery za jedním API:

| Provider | Model | Transport | Kdo vykonává tooly |
|---|---|---|---|
| `openai` (default) | `gpt-live-1` + Responses delegace | WebRTC | server přes sideband |
| `gemini` | `gemini-3.8-live` | WebSocket přímo z klienta | server přes relay endpoint |

U OpenAI mluví klient přímo s OpenAI přes WebRTC; náš server session vytvoří,
sleduje ji sidebandem a vykonává tooly. U Gemini se klient připojuje přímo na
Gemini WebSocket s **ephemeral tokenem** a tool cally, které mu přijdou,
přeposílá na `POST /live/session/{id}/tool`. V obou případech zůstávají data
i instrukce na serveru — klient je nikdy nevidí.

Base URL: `https://mcp.futrumi.cz` (lokálně `http://localhost:8090`).

## Autorizace

Hlavička `x-live-access-code: <kód>` na všech `/live/session*` endpointech
(včetně `/tool`). Kódy jsou v env `LIVE_ACCESS_CODES` (oddělené čárkou). Když je
env prázdná (lokální vývoj), gate se neuplatní. `GET /live/demo` a
`GET /live/voices` jsou vždy volné.

`GET /live/voices` vrací hlasy obou providerů a jestli je provider nakonfigurovaný:

```json
{
  "voices": ["alloy", "…"],
  "sessions": 0,
  "providers": {
    "openai": { "available": true, "voices": ["…"] },
    "gemini": { "available": false, "model": "gemini-3.8-live",
                "voices": ["Aoede", "…"], "default": "Kore" }
  }
}
```

`GET /live/voices?provider=gemini` vrátí rovnou jen gemini větev.

## `POST /live/session`

Headers: `content-type: application/json`, `x-live-access-code`.

```json
{
  "provider": "openai",
  "sdp": "v=0\r\no=- ...",
  "voice": "marin",
  "location": { "latitude": 49.2, "longitude": 16.61 },
  "locale": "cs-CZ",
  "client": "ios",
  "screen": "Detail podniku Eggo Bistro (business_id abc123), sekce doporučení.",
  "app_tools": 2,
  "question": "Phở do 250 korun"
}
```

`provider` je volitelný, default `openai`. Pro `openai` je povinné `sdp` (SDP
offer klienta, musí obsahovat audio track a data kanál `oai-events`); pro
`gemini` se `sdp` neposílá. `screen` je volitelný a projeví se jako developer
message pro hlasový model i jako součást instrukcí backendu.

`app_tools: 2` posílá appka, která si nástroje nad svými daty vykonává sama (viz
„Nástroje appky“). Bez něj dostane klient původní sadu. `question` je dotaz, který
uživatel napsal nebo na který klepl: hovor místo pozdravem začne odpovědí. Poloha
se na serveru zaokrouhlí na dvě desetinná místa, přesnější tedy neposílej.

Odpovědi:

| Status | Tělo |
|---|---|
| 201 | `{ "session": { "id": "…" }, "transport": { "type": "webrtc", "sdp": "…" } }` |
| 400 | `{ "error": "Invalid request body.", "detail": "…" }` nebo detail chyby z OpenAI |
| 401 | `{ "error": "invalid_access_code" }` |
| 429 | `{ "error": "Too many concurrent sessions.", "detail": "…" }`, nebo dočasný limit z OpenAI |
| 503 | `{ "error": "OPENAI_API_KEY is not set on the server." }` |
| 503 | `{ "error": "provider_billing" }`, když u OpenAI došel kredit nebo je vyčerpaný limit útraty |

Klient pak nastaví `transport.sdp` jako remote description. `session.start`
neposílá — session už běží.

### Větev `provider: "gemini"`

Request je stejný, jen bez `sdp` a s `voice` z Gemini sady
(`Aoede`, `Charon`, `Fenrir`, `Kore`, `Leda`, `Orus`, `Puck`, `Zephyr`;
default `Kore`, neznámý hlas spadne na default).

Odpověď 201:

```json
{
  "session": { "id": "0f0a…-uuid", "provider": "gemini" },
  "gemini": {
    "token": "auth_tokens/…",
    "model": "gemini-3.8-live",
    "wsUrl": "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=auth_tokens/…",
    "voice": "Kore",
    "expiresAt": "2026-09-16T20:10:00.000Z",
    "newSessionExpiresAt": "2026-09-16T20:01:00.000Z"
  }
}
```

- `session.id` je **naše** UUID, ne Gemini session id. Používá se ve všech
  ostatních `/live/session/{id}/…` endpointech.
- `token` je ephemeral token, ne náš API klíč. Je jednorázový (`uses: 1`),
  socket se s ním musí otevřít do `newSessionExpiresAt` (60 s) a session končí
  nejpozději v `expiresAt` (= `LIVE_MAX_SESSION_SECONDS`).
- Token má zamčený model, `responseModalities: [AUDIO]`, system instruction,
  seznam toolů i hlas. Cokoli z toho klient v `setup` pošle, server ignoruje —
  a instrukce ani nevidí.
- 503 `{ "error": "GEMINI_API_KEY is not set on the server." }`, když klíč chybí.

Připojení (klient):

1. otevři WebSocket na `wsUrl` (hotový, není potřeba skládat),
2. pošli `{"setup":{"model":"models/gemini-3.8-live"}}` — `config` nech prázdný,
3. počkej na `{"setupComplete":{}}`,
4. audio nahoru: `{"realtimeInput":{"audio":{"data":"<base64 PCM16 16 kHz mono>","mimeType":"audio/pcm;rate=16000"}}}`,
5. audio dolů: `serverContent.modelTurn.parts[].inlineData.data` = base64 PCM16 **24 kHz**,
6. přepisy: `serverContent.inputTranscription.text` a `serverContent.outputTranscription.text`,
7. barge-in: na `serverContent.interrupted` zahoď frontu přehrávání,
8. tool cally: `toolCall.functionCalls[] = { id, name, args }` → viz relay níže.

VAD a barge-in jedou na defaultech (`automaticActivityDetection`), klient nic
nenastavuje.

Oficiální SDK `@google/genai` skládá URL se dvěma lomítky (`…com//ws/…`); obě
varianty fungují, my vracíme kanonickou s jedním.

### Úvodní pozdrav

Hlas začíná hovor sám, klient o to nemusí žádat. Statické `instructions` na to
nestačí (naměřeno: model mlčí, dokud uživatel nepromluví), takže server po
prvním sidebandovém eventu (`session.started`) pošle
`session.commentary.append` s `delegation_id: null` a textem pozdravu, který
model parafrázuje. `session.instructions.append` funguje taky, ale k první
slyšitelné odpovědi je o ~2 s pomalejší.

Pozdrav je vázaný na tok médií: dokud WebRTC spojení klienta nestojí, model
nemluví a append skončí chybou `context_injection_incomplete`, server ho proto
opakuje až 15 s. Napsaný dotaz jde přes `session.instructions.append` a pozdrav,
který ještě nezazněl, zruší. V logu jsou k tomu řádky `greeting requested`,
`session.commentary.append acked` a
`greeting spoken (+Xms)`.

### Futrumi volá do podniku (`call`)

Zkouška, ne hotová funkce: Futrumi telefonuje za hosta a číšníka hraje ten, kdo
otevřel `GET /live/zavolat`. Žádná telefonní linka v tom není.

`POST /live/session` s `call` místo průvodce založí telefonát:

```json
{ "sdp": "…", "client": "web",
  "call": { "place": "Na Výtoni", "wish": "Stůl pro dva v sobotu v sedm", "guest_name": "Novák" } }
```

Pravidla hovoru jsou v `restaurant-call.ts`: hned na začátku řekne, že je umělá
inteligence, dohodne jen to, co host napsal, a nic si nedomýšlí. Nástroje průvodce
nemá. Čeká, až se podnik ozve, a teprve po 4 s ticha od spojení zvuku začne sám.
`call` jde jen s `provider: "openai"` a bez `question` a `app_tools`.

Telefonát nesmí zabrat všechna místa, jedno z `LIVE_MAX_SESSIONS` nechává průvodci.
Když do 30 s nikdo nepromluví, server ho ukončí. Kdo odejde dřív, než se otevře
datový kanál, ukončí session přes `DELETE /live/session/{id}` (vždy 204).

`POST /live/outcome` (stejný přístupový kód) z přepisu sepíše, co z hovoru pro
hosta plyne: `{ "call": {…}, "turns": [{ "who": "restaurant", "text": "…" }] }`
vrátí `status`, `headline`, `facts` (`label`, `value`, `quote`), `unresolved`
a `next`. `quote` je celá věta podniku z přepisu, nebo `null`, když nic takového
neřekl. S takovým údajem nemůže být `status` `arranged`. Přepis smí mít nejvýš
20 000 znaků. Nic z hovoru se neukládá ani neloguje.

## `POST /live/session/{id}/context`

Aktuální obrazovka uživatele. Volej při vstupu na detail podniku/experta a při
každé podstatné změně.

```json
{ "screen": "Detail podniku Eggo Bistro (business_id abc123)." }
```

- 204 — přijato (server to modelu předá přes `session.update`, při chybě přes
  `session.thinking.append`)
- 400 — prázdný nebo delší než 600 znaků
- 404 — neznámá session

Backend si obsah může vyžádat i sám nástrojem `get_screen_context`. Funguje pro
oba providery; u Gemini se jen uloží, model si ho vytáhne toolem.

## `POST /live/session/{id}/question`

Dotaz, který uživatel během hovoru napsal nebo na který klepl. Model na něj odpoví
nahlas. Jen pro `openai`.

```json
{ "text": "Co se děje na svátky?" }
```

- 204 přijato, 400 prázdný nebo delší než 300 znaků, 404 neznámá session

## `POST /live/session/{id}/tool`

Relay tool cally. Gemini posílá tool cally klientovi, ne nám — klient je tedy
přepošle sem, server je vykoná nad stavem session a vrátí výsledek, který klient
pošle zpátky do Gemini jako `toolResponse`.

Request:

```json
{ "name": "top_businesses", "args": { "locationQuery": "Brno", "limit": 5 } }
```

`args` je objekt (Gemini `functionCall.args`), přijímá se i JSON string kvůli
OpenAI tvaru. Odpověď:

```json
{ "result": { "header": "Nejdoporučovanější podniky…", "businesses": [ … ] } }
```

- 200 — i když tool selhal; chyba přijde jako `{ "result": { "error": "…" } }`,
  aby měl model co říct. Výsledek nad 12 000 znaků se nahradí hláškou, ať se
  session nezahltí.
- 400 — nevalidní tělo nebo tool, který není v seznamu
- 401 — chybí/nesedí `x-live-access-code`
- 404 — neznámá session

Zpátky do Gemini:

```json
{ "toolResponse": { "functionResponses": [
  { "id": "<functionCall.id>", "name": "top_businesses", "response": { "output": { … } } }
] } }
```

U `present_choices`, `open_business`, `open_expert` a `show_on_map` musí klient
kromě přeposlání výsledku udělat i akci v UI — server odpoví
`{ ok: true, handled_by: "app", … }` hned, aby hlas nečekal na obrazovku.

## `GET /live/session/{id}/choices`

Karty, které backend naposledy vybral přes `present_choices`.

```json
{
  "primary": {
    "business_id": "abc123",
    "name": "Eggo Bistro",
    "expert": "Marko Jelič",
    "quote": "Nejlepší snídaně v Brně.",
    "deeplink": "https://futrumi.cz/business/abc123",
    "reason": "Snídaně do 11:00, blízko Lužánek.",
    "latitude": 49.2038,
    "longitude": 16.6089
  },
  "backups": [],
  "presented_at": "2026-09-11T08:12:44.512Z"
}
```

- 404 — session neexistuje, nebo ještě žádné karty nepadly
- `latitude`/`longitude` chybí, když je podnik nemá v datech

## Data kanál (`oai-events`)

Klient **posílá** jen:

```json
{ "type": "session.close" }
```

Klient **čte**:

| Event | K čemu |
|---|---|
| `session.started` | `session.id`, od teď je možné mluvit |
| `session.input_transcript.delta` | `delta` — přepis uživatele |
| `session.output_transcript.delta` | `delta` — přepis asistenta |
| `response.event` | obálka; zajímá nás vnořený `response.output_item.done` s `item.type == "function_call"` |
| `session.closed` | `{ reason, usage }` |
| `error` | `{ error: { code, message, type } }` |

App tooly z `function_call` (`item.name`, `item.arguments` je JSON string):

| `name` | `arguments` | Reakce UI |
|---|---|---|
| `present_choices` | `{ primary, backups }` | stáhnout `GET /live/session/{id}/choices` a vykreslit karty |
| `open_business` | `{ business_id }` | otevřít detail podniku |
| `open_expert` | `{ expert_id }` | otevřít profil experta |
| `show_on_map` | `{ business_id }` | ukázat podnik na mapě (souřadnice jsou v `choices`) |

Server na app tooly odpovídá modelu hned (`{ ok: true, handled_by: "app", … }`),
takže hlas nečeká na UI.

## Nástroje

Oba providery vidí stejný seznam (`LIVE_TOOLS` v `tools.ts`). Pro Gemini se
překládá na `functionDeclarations` v `gemini-tools.ts` — typy jdou na velká
písmena (`OBJECT`, `STRING`), `minItems`/`maxItems` na stringy a
`additionalProperties` se zahazuje, protože Gemini ho odmítá.

Data tooly: `search_recommendations`, `find_recommendations_near`,
`top_businesses`, `get_business`, `get_recommendation`, `get_expert`,
`list_experts`. Session tool: `get_screen_context`. App tooly:
`present_choices`, `open_business`, `open_expert`, `show_on_map`. Klientský
tool: `find_food_along_route`.

### `find_food_along_route` (počítá klient)

Jídlo po cestě autem. Trasu a zajížďky počítá appka přes Apple Mapy (na
zařízení zdarma, na serveru nedostupné); server jen čeká na výsledek a podniky
z `stops` si zapamatuje, aby na ně šlo `present_choices` a `open_business`.

Argumenty: `destination` (povinné), `origin` (vynechat = aktuální poloha),
`via`, `avoid_tolls` (bez dálniční známky), `departure_time` (ISO 8601),
`stop_position` (`middle` | `early` | `late` | `anywhere`), `kind`
(`food` | `coffee` | `any`), `max_detour_minutes`, `route_index` (volba z
`alternatives`). `origin` i `destination` berou `current_location`.

Doručení výsledku:

- **OpenAI** — klient uvidí `function_call` v datovém kanálu (`item.call_id`),
  spočítá výsledek a pošle `POST /live/session/{id}/client-result`
  `{ "call_id": "…", "result": { … } }` → 204. Sideband čeká max. 30 s, pak
  modelu vrátí chybu. Výsledek, který dorazí dřív než sideband, se neztratí.
- **Gemini** — klient ho nerelayuje hned, ale až s výsledkem:
  `POST /live/session/{id}/tool` `{ "name", "args", "result": { … } }`.

Tvar výsledku (čte ho instrukce backendu):

```json
{
  "origin": "Tvoje poloha", "destination": "Vimperk", "travel_minutes": 179,
  "distance_km": 271, "avoids_highways": false, "vignette_known": false,
  "departure_time": "08:00", "route_index": 0,
  "alternatives": [{ "route_index": 1, "name": "Silnice 408", "travel_minutes": 212, "distance_km": 262 }],
  "stops": [
    { "business_id": "…", "name": "Triko Tábor", "type": "Bistro", "experts_count": 6,
      "detour_minutes": 15, "minutes_from_start": 108, "share_of_route_percent": 60,
      "arrival_time": "09:55", "open_at_arrival": true, "latitude": 49.41, "longitude": 14.66 }
  ]
}
```

Chyba: `{ "error": "…", "stops": [] }`.

Po výsledku appka sama otevře obrazovku Po cestě a ukáže trasu na mapě. Průvodce
pak ovládá výběr dvěma app tooly (server odpoví hned `{ ok, handled_by: "app" }`,
`business_id` musí být ze `stops` posledního výsledku):

| Tool | Argumenty | Co udělá appka |
|---|---|---|
| `select_route_stop` | `{ business_id }` | zvýrazní zastávku na mapě i v seznamu |
| `navigate_to_stop` | `{ business_id, app? }` (`google_maps` / `waze` / `apple_maps` / `mapy_cz`) | otevře navigaci; bez `app` použije zapamatovanou (`navigation_app` ve výsledku) | Apple Mapy české dálnice na známku
nepovažují za zpoplatněné, takže „bez známky“ appka řeší vyhnutím se dálnicím.

### `top_businesses`

Žebříček podniků podle počtu expertů, kteří je doporučují
(`expertsWithRecommendationCount`), sestupně, při shodě blíž = dřív.

```json
{ "locationQuery": "Jihomoravský kraj", "businessType": "kavárna", "limit": 10 }
```

Lokalita se řeší stejně jako u `find_recommendations_near` (souřadnice nebo
Nominatim). Default radius je 5 km pro bod a větší podle typu místa pro města a
kraje; strop je 50 km. **Radius je kruh kolem středu, tedy okolí, ne přesná
hranice města nebo kraje** — instrukce to modelu říkají, ať to nevydává za
katastr. Kandidáti se stránkují do stropu `TOP_BUSINESSES_CEILING` (600), protože
backend řadí podle vzdálenosti a nejdoporučovanější podnik skoro nikdy není na
první stránce.

## Limity

- `LIVE_MAX_SESSIONS` (default 3) — souběžné session na proces napříč oběma
  providery, jinak 429.
- `LIVE_MAX_SESSION_SECONDS` (default 600) — u OpenAI po uplynutí server pošle
  `session.close`; u Gemini je to `expireTime` tokenu, takže spojení ukončí
  Google. Záznam session na serveru žije ještě 120 s navíc, aby doběhl poslední
  tool call a stažení karet.

## Nástroje appky (`app_tools: 2`)

Seznam je v `app-tools.ts`, instrukce v `app-instructions.ts`. Data tooly a
`get_screen_context` vykoná server jako dřív, jen bez `search_menu_items` a
`get_daily_menu`: lístky, akce, zavření a uložená místa čte appka ze stejných dat,
ze kterých kreslí obrazovky.

Ostatní nástroje vykoná appka. `function_call` vidí na data kanálu a výsledek pošle
na `POST /live/session/{id}/client-result` jako `{ "call_id": "…", "result": { … } }`.
Na výsledek se čeká 30 s. Výsledek nad 12 000 znaků se modelu nepošle.

| Nástroj | Co appka vrátí |
|---|---|
| `show_results` | co je v seznamu a na mapě: vzdálenost, otevřeno, cena |
| `search_menus`, `get_menu` | položky lístků s cenou, zdrojem a datem |
| `find_events`, `check_opening` | akce, běžná doba a oznámená zavření |
| `get_saved_places`, `save_place` | uložená místa, nebo `needs_login` |
| `open_screen`, `set_map` | co se otevřelo nebo nastavilo |
| `plan_route` | zastávky po cestě |
| `start_navigation`, `prepare_call`, `prepare_calendar_event` | jestli je to připravené k potvrzení |
| `end_call` | nic neposílej, server na výsledek nečeká; appka po rozloučení zavěsí |

Co Futrumi umí a kde to v appce je, stojí v `APP_GUIDE`. Po nové funkci v appce ho
doplň, novou verzi appky to nepotřebuje.

## Napsaný dotaz (`/live/text`)

Stejný model, data i nástroje jako u hovoru, jen bez hlasu, WebRTC a data kanálu.
Každý požadavek vrátí, co má appka udělat dál, a appka na něj odpoví dalším.

| Endpoint | Tělo |
|---|---|
| `POST /live/text` | `{ "question": "…", "location": …, "client": "ios", "screen": "…" }` |
| `POST /live/text/{id}/results` | `{ "results": [{ "call_id": "…", "result": { … } }] }`, vždy ke všem otevřeným `calls` najednou |
| `POST /live/text/{id}/question` | `{ "text": "levněji", "screen": "…" }`, další zpráva ve stejném rozhovoru, i uprostřed hledání |

Všechny tři vrací stejný tvar:

```json
{
  "session": { "id": "…" },
  "calls": [{ "call_id": "…", "name": "show_results", "arguments": "{…}" }],
  "note": null
}
```

Dokud jsou v `calls` nástroje, appka je vykoná a pošle výsledky. Prázdné `calls`
znamenají hotovo a `note` je buď `null`, nebo jedna či dvě věty pod větou nahoře:
co model povolil, co Futrumi neví, nebo odpověď na otázku.

Nástroje jsou stejné jako u hovoru, jen bez `end_call` a navíc s `show_sentence`.
Ten přijde jako první po každé zprávě: `{ "parts": [{ "text": "v Brně", "comma":
false, "assumed": false }] }` je celé zadání, jak ho model chápe, a `assumed`
označuje, co si domyslel. Prázdné `parts` znamenají, že člověk nic
nehledá, třeba se ptá na podnik ze seznamu, a seznam zůstává.

| Status | Kdy |
|---|---|
| 404 | rozhovor server nezná, třeba po 30 minutách ticha, po 30 otázkách nebo po nasazení. Pošli `POST /live/text` |
| 409 | `{ "error": "superseded" }`, mezitím přišla další zpráva |
| 422 | výsledky nepatří k otevřeným nástrojům, nebo model nedošel k odpovědi |

Ostatní chyby jsou stejné jako u `POST /live/session`. Souběžných rozhovorů je
nejvýš `LIVE_MAX_TEXT_SESSIONS` (default 50), rozhovor dvě minuty v klidu ustoupí novému, a do `LIVE_MAX_SESSIONS` se nepočítají.

## Soukromí

Server nikam nezapisuje, co kdo řekl, napsal, hledal nebo má na obrazovce, ani
polohu. Napsaný rozhovor drží jen v paměti a po 30 minutách ticha ho zahodí. V logu jsou jen názvy nástrojů, velikosti, časy a kódy chyb.
