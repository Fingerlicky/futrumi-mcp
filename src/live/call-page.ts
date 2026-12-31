const LOGO = `<svg aria-hidden="true" viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg"><path d="m0 0h1080v1080h-1080z" fill="#fba3ea"/><path d="m808.13 552.67c7.29-21.77 4.5-44.4-7.87-63.73-8.88-13.88-22.28-25.43-38.76-33.41l-2.56-1.24 1.91-2.11c13.7-15.13 21.47-33.85 21.9-52.7.5-22.36-8.63-42.6-25.7-57.01-13.95-11.78-32.78-19.11-53.03-20.66-40.26-3.08-83.13 15.26-112.85 48.05l-3.92 4.33.4-10.89c.7-18.94-12.12-36.08-30.49-40.74-2.37-.6-58.75-14.78-122.23-14.78-38.26 0-69.91 3.69-94.07 10.96-20.15 6.06-66.99 25.49-66.99 74.81 0 12.16 2.8 24.09 8.32 35.45l.71 1.46-1.22 1.07c-8.76 7.69-13.78 18.79-13.78 30.43v78.04c0 17.19 10.91 32.55 27.14 38.22 3.56 1.24 7.26 1.98 11.01 2.2l1.99.11.02 1.99c.35 35.14-.99 99.49-13.81 135.69-4.39 12.37-2.48 26.16 5.09 36.88 7.58 10.72 19.94 17.13 33.07 17.13h189.16c14.21 0 27.54-7.59 34.8-19.8 6.77-11.41 19.75-40.72-6-66.55l-4.27-4.28 6.01.66c22.49 2.47 30.62 8.78 32.02 10.02 4.66 4.15 9.38 8.81 14.39 13.73 18.31 18.04 41.07 40.47 74.71 49.34 8.03 2.11 16.2 3.18 24.27 3.18 17.49 0 33.98-5.03 47.69-14.54 18.34-12.71 29.79-31.77 32.26-53.66 2.11-18.71-2.45-38.78-12.84-56.52-4.69-8-10.52-15.62-17.33-22.67l-2.4-2.48 3.3-1.03c2.46-.77 4.9-1.59 7.3-2.5 25.61-9.82 44.81-28.94 52.68-52.46zm-189.82-152.42c20.26-24.11 51.22-40.47 82.62-38.07 10.73.82 21.96 4.44 30 11.23 7 5.91 11.59 14.22 11.34 25.17-.29 13.11-7.95 24.7-18.25 32.81-24.45 19.24-56.77 20.12-86.53 26.75-27.49 6.13-51.33 30.37-54.78 34.25 3.07-24.89 15.34-68.04 35.6-92.15zm-71.12 56.62v83.13c-8.32-10.32-16.62-16.13-23.8-19.34-10.4-4.65-22.2 2.81-22.77 14.19-1.73 34.41-5.75 102.08 4.42 157.33 3.74 23.62 29.65 17.44 16.51 39.56h-189.15c20.42-57.61 16.41-164.56 14.57-197.77-.35-6.3-6.09-10.91-12.31-9.85-7.65 1.3-17.77 5.2-26.27 15.88v-78.04l82.1-3.37c5.63-.45 5.21-5.78 0-5.78-34.34 0-76.13-27.37-76.13-59.26 0-35.74 61.6-45.28 120.58-45.28s112.26 13.53 112.26 13.53l-2.98 80.03c-19.95-12.89-116.7-42.34-131.28-22.58-13.4 18.15 72.66 37.62 134.26 37.62zm190 228.92c-1.06 9.4-5.56 18.32-15.1 24.93-11.41 7.91-25.74 8.86-38.59 5.47-30.5-8.03-49.75-33.93-72.48-54.15-20.99-18.68-57.84-20.39-63.15-20.8 17.49-14.06 69.55-32.47 101.83-30.9 32.28 1.58 64.03 16.74 79.94 43.92 5.44 9.29 8.76 20.72 7.54 31.52zm32.55-145.97c-4.41 13.19-15.8 22.53-28.79 27.51-30.81 11.82-63.83 2.56-96.06-.06-29.77-2.42-66.02 6.3-70.73 9.15 14.41-29.33 41.39-55.75 69.48-73.82s64.59-24.92 95.65-12.63c10.61 4.2 20.85 11.39 26.87 20.79 5.24 8.18 7.28 18.04 3.59 29.06z" fill="#fff8f0"/><g fill="#e6332a"><path d="m765.86 452.95c13.23-15.51 20.72-34.36 21.16-53.37.53-23.67-9.13-45.11-27.22-60.36-14.63-12.35-34.32-20.04-55.46-21.65-39.83-3.06-82.04 14.14-112.41 45.27.47-20.69-13.62-39.3-33.72-44.41-2.39-.61-59.27-14.91-123.28-14.91-38.67 0-70.74 3.75-95.31 11.14-21.05 6.34-70.02 26.71-70.02 78.89 0 12.29 2.71 24.35 8.06 35.87-8.94 8.44-14.04 20.21-14.04 32.54v78.04c0 19 12.06 35.98 30 42.24 3.3 1.15 6.72 1.91 10.17 2.27.27 35.24-1.21 97.35-13.59 132.28-4.84 13.68-2.74 28.92 5.63 40.76 8.38 11.85 22.04 18.93 36.55 18.93h189.16c15.7 0 30.44-8.39 38.46-21.88 6.9-11.62 19.78-40.57-2.63-67.34 17.57 2.77 23.62 7.97 23.89 8.21 4.57 4.07 9.26 8.69 14.25 13.61 18.65 18.37 41.85 41.24 76.59 50.39 8.38 2.2 16.91 3.32 25.35 3.32 18.36 0 35.69-5.29 50.12-15.3 19.36-13.42 31.46-33.55 34.07-56.68 2.21-19.62-2.54-40.63-13.4-59.15-4.32-7.36-9.56-14.41-15.62-21 1.45-.49 2.9-1 4.32-1.55 26.81-10.28 46.92-30.36 55.2-55.08 7.7-23.02 4.75-46.95-8.32-67.38-8.85-13.83-21.95-25.44-37.99-33.7zm-17.71 154.68-3.3 1.03 2.4 2.48c6.82 7.04 12.65 14.67 17.33 22.67 10.39 17.74 14.95 37.81 12.84 56.52-2.47 21.89-13.93 40.95-32.26 53.66-13.72 9.51-30.21 14.54-47.69 14.54-8.07 0-16.24-1.07-24.27-3.18-33.64-8.87-56.4-31.29-74.71-49.34-5-4.93-9.73-9.59-14.39-13.73-1.4-1.24-9.53-7.55-32.02-10.02l-6.01-.66 4.27 4.28c25.76 25.82 12.78 55.14 6 66.55-7.26 12.21-20.59 19.8-34.8 19.8h-189.16c-13.13 0-25.49-6.4-33.07-17.13-7.57-10.72-9.48-24.51-5.09-36.88 12.83-36.21 14.16-100.56 13.81-135.69l-.02-1.99-1.99-.11c-3.75-.22-7.45-.96-11.01-2.2-16.23-5.67-27.14-21.03-27.14-38.22v-78.04c0-11.64 5.02-22.74 13.78-30.43l1.22-1.07-.71-1.46c-5.52-11.36-8.32-23.29-8.32-35.45 0-49.32 46.85-68.75 66.99-74.81 24.17-7.27 55.82-10.96 94.07-10.96 63.49 0 119.86 14.18 122.23 14.78 18.37 4.66 31.19 21.8 30.49 40.74l-.4 10.89 3.92-4.33c29.72-32.79 72.59-51.12 112.85-48.05 20.25 1.55 39.08 8.88 53.03 20.66 17.07 14.41 26.2 34.65 25.7 57.01-.43 18.85-8.21 37.57-21.9 52.7l-1.91 2.11 2.56 1.24c16.48 7.97 29.88 19.53 38.76 33.41 12.36 19.32 15.16 41.96 7.87 63.73-7.87 23.51-27.07 42.63-52.68 52.46-2.4.92-4.84 1.73-7.3 2.5z"/><path d="m544.21 441.83 2.98-80.03s-53.26-13.53-112.26-13.53-120.58 9.55-120.58 45.28c0 31.88 41.79 59.26 76.13 59.26 5.21 0 5.63 5.34 0 5.78l-82.1 3.37v78.04c8.5-10.68 18.62-14.58 26.27-15.88 6.23-1.06 11.96 3.54 12.31 9.85 1.84 33.21 5.85 140.15-14.57 197.77h189.15c13.15-22.11-12.77-15.94-16.51-39.56-10.17-55.25-6.15-122.92-4.42-157.33.57-11.38 12.37-18.83 22.77-14.19 7.19 3.21 15.49 9.02 23.8 19.34v-83.13c-61.6 0-147.65-19.47-134.26-37.62 14.57-19.76 111.32 9.69 131.28 22.58z"/><path d="m637.5 458.15c29.76-6.63 62.08-7.51 86.53-26.75 10.3-8.11 17.96-19.7 18.25-32.81.24-10.96-4.34-19.27-11.34-25.17-8.04-6.79-19.27-10.41-30-11.23-31.4-2.4-62.36 13.95-82.62 38.07-20.26 24.11-32.53 67.26-35.6 92.15 3.45-3.88 27.29-28.13 54.78-34.25z"/><path d="m739.29 489.96c-31.06-12.29-67.56-5.44-95.65 12.63s-55.07 44.49-69.48 73.82c4.71-2.85 40.96-11.57 70.73-9.15 32.23 2.62 65.25 11.88 96.06.06 12.99-4.98 24.38-14.32 28.79-27.51 3.69-11.02 1.65-20.88-3.59-29.06-6.02-9.4-16.25-16.59-26.87-20.79z"/><path d="m649.71 610.36c-32.28-1.58-84.34 16.84-101.83 30.9 5.3.41 42.16 2.12 63.15 20.8 22.72 20.22 41.98 46.12 72.48 54.15 12.86 3.39 27.18 2.44 38.59-5.47 9.54-6.61 14.04-15.53 15.1-24.93 1.22-10.8-2.1-22.23-7.54-31.52-15.92-27.18-47.67-42.34-79.94-43.92z"/></g></svg>`;

/** The restaurant is played by whoever opened the page; see restaurant-call.ts. */
export const CALL_PAGE = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#fba3ea">
<title>Futrumi zavolá za tebe</title>
<style>
@font-face { font-family: "Clash Display"; src: url("https://futrumi.cz/fonts/ClashDisplay-Variable.ttf"); font-weight: 200 700; font-display: swap; }
@font-face { font-family: "Satoshi"; src: url("https://futrumi.cz/fonts/Satoshi-Variable.ttf"); font-weight: 300 900; font-display: swap; }
:root { --pink: #fba3ea; --pink-strong: #a56398; --muted: #5d6264; --line: #e8ebeb; --gray: #f4f6f7; --red: #db340b; --green: #1c7f3c; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html { background: #fff; }
body { margin: 0; color: #000; font: 400 16px/1.5 Satoshi, system-ui, sans-serif; -webkit-text-size-adjust: 100%; }
main { max-width: 480px; min-height: 100dvh; margin: 0 auto; display: grid; }
.screen { display: flex; flex-direction: column; padding: calc(20px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom)); }
h1, h2 { font-family: "Clash Display", system-ui, sans-serif; font-weight: 700; margin: 0; text-wrap: balance; }
h1 { font-size: 32px; line-height: 1.12; }
h2 { font-size: 20px; line-height: 1.2; font-weight: 600; }
p { margin: 0; }
.muted { color: var(--muted); }
.small { font-size: 14px; line-height: 1.45; }
.logo { width: 64px; height: 64px; border-radius: 50%; overflow: hidden; }
.logo svg { display: block; width: 100%; height: 100%; }
button { font: 700 16px/1.25 Satoshi, system-ui, sans-serif; min-height: 52px; padding: 12px 20px; border: 0; border-radius: 99px; background: var(--line); color: #000; cursor: pointer; }
button.main { background: #000; color: #fff; }
button.pick { background: var(--green); color: #fff; }
button.hang { background: var(--red); color: #fff; }
button.plain { background: none; min-height: 44px; text-decoration: underline; text-underline-offset: 3px; }
#another, #otherRole { padding-left: 0; justify-self: start; }
button:disabled { opacity: .5; }
:focus-visible { outline: 3px solid var(--pink-strong); outline-offset: 2px; }
label { display: block; font-weight: 700; }
textarea, input { display: block; width: 100%; margin-top: 6px; padding: 14px; border: 1px solid #cfd4d5; border-radius: 8px; background: #fff; color: #000; font: 400 18px/1.4 Satoshi, system-ui, sans-serif; }
textarea { min-height: 134px; resize: vertical; }
.stack { display: grid; gap: 16px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.push { margin-top: auto; padding-top: 24px; }
.error { color: var(--red); font-weight: 700; }

#start header { margin: calc(-20px - env(safe-area-inset-top)) -20px 24px; padding: calc(24px + env(safe-area-inset-top)) 20px 24px; background: var(--pink); display: grid; gap: 8px; }

#ring { background: var(--pink); text-align: center; }
#ring .logo { width: 120px; height: 120px; margin: 9vh auto 20px; border: 4px solid #fff; animation: ring 1.6s ease-in-out infinite; }
@keyframes ring { 0%, 40%, 100% { transform: rotate(0); } 10%, 30% { transform: rotate(-7deg); } 20% { transform: rotate(7deg); } }
@media (prefers-reduced-motion: reduce) { #ring .logo { animation: none; } }
.role { background: #fff; border-radius: 16px; padding: 18px; text-align: left; display: grid; gap: 6px; }
#ring .role { margin-top: 32px; }
#ringRole { font-size: 20px; line-height: 1.35; font-weight: 700; }

#call { height: 100dvh; background: var(--gray); }
#call .role { padding: 14px 16px; border: 1px solid var(--line); }
#call .top { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 12px; }
#timer { font-variant-numeric: tabular-nums; }
#talk { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 0; display: flex; flex-direction: column; gap: 10px; }
.turn { max-width: 86%; padding: 10px 14px; border-radius: 16px; overflow-wrap: anywhere; }
.turn b { display: block; font-size: 14px; }
.turn.futrumi { background: var(--pink); align-self: flex-start; }
.turn.restaurant { background: #fff; border: 1px solid var(--line); align-self: flex-end; }

#result header { display: grid; gap: 10px; margin-bottom: 20px; }
#result header .logo { width: 44px; height: 44px; }
dl { margin: 0; border-top: 1px solid var(--line); }
dl div { display: grid; grid-template-columns: 112px 1fr; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line); }
dt { color: var(--muted); }
dd { margin: 0; font-weight: 700; }
dd span { display: block; font-weight: 400; font-size: 14px; line-height: 1.45; color: var(--muted); }
dd span.unsaid { color: var(--red); }
#openPart ul { margin: 6px 0 0; padding-left: 20px; }
details { border-bottom: 1px solid var(--line); padding: 12px 0; }
summary { font-weight: 700; cursor: pointer; min-height: 24px; }
details .turn { max-width: none; padding: 8px 0 0; background: none; border: 0; }
.verdict { margin-top: 24px; padding: 18px; border-radius: 16px; background: var(--pink); display: grid; gap: 12px; }
.verdict button { background: #fff; }
.verdict button[aria-pressed="true"] { background: #000; color: #fff; }
</style>
</head>
<body>
<main>
  <section class="screen" id="start">
    <header>
      <h1>Co má Futrumi zařídit?</h1>
      <p>Zavolá tobě a ty zahraješ číšníka. Do podniku se nevolá.</p>
    </header>
    <form class="stack" id="form">
      <div>
        <label for="wish">Co chceš</label>
        <textarea id="wish" maxlength="400" required></textarea>
        <button type="button" class="plain" id="another">Jiný příklad</button>
      </div>
      <div class="pair">
        <div><label for="place">Podnik</label><input id="place" maxlength="80" required autocomplete="off" value="Na Výtoni"></div>
        <div><label for="guest">Na jméno</label><input id="guest" maxlength="60" autocomplete="off" value="Novák"></div>
      </div>
      <div id="codeRow">
        <label for="code">Přístupový kód</label>
        <input id="code" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required>
        <p class="small muted" style="margin-top:6px">Stejný jako pro hlas v appce.</p>
      </div>
      <p class="error" id="error" role="alert" hidden></p>
      <button class="main" id="go">Zavolat</button>
      <p class="small muted">Hovor zpracuje umělá inteligence od OpenAI. Nenahráváme ho a stojí asi korunu za minutu.</p>
    </form>
  </section>

  <section class="screen" id="ring" hidden>
    <div class="logo">${LOGO}</div>
    <h1>Volá Futrumi</h1>
    <p id="ringPlace"></p>
    <div class="role">
      <p class="small muted" id="ringCount"></p>
      <p id="ringRole"></p>
      <button type="button" class="plain" id="otherRole">Chci hrát něco jiného</button>
    </div>
    <div class="pair push">
      <button type="button" class="hang" id="reject">Nezvedat</button>
      <button type="button" class="pick" id="answer">Zvednout</button>
    </div>
  </section>

  <section class="screen" id="call" hidden>
    <div class="top"><h2 id="callState">Spojuju…</h2><span id="timer">0:00</span></div>
    <div class="role"><p class="small"><b>Ty jsi číšník.</b> <span id="callRole"></span></p></div>
    <div id="talk" aria-live="polite"><p class="muted" id="hint">Ozvi se jako v podniku, třeba „Na Výtoni, dobrý den“.</p></div>
    <button type="button" id="unmute" hidden>Pustit zvuk</button>
    <button type="button" class="hang" id="hang">Zavěsit</button>
  </section>

  <section class="screen" id="result" hidden>
    <header>
      <div class="logo">${LOGO}</div>
      <p class="small muted">Teď jsi zase host. Tohle ti přijde do telefonu.</p>
      <h1 id="headline"></h1>
      <p id="next" hidden></p>
    </header>
    <div class="stack">
      <dl id="facts"></dl>
      <div id="openPart" hidden><h2>Zbývá na tobě</h2><ul id="open"></ul></div>
      <details id="transcript"><summary>Přepis hovoru</summary><div id="talkCopy"></div></details>
    </div>
    <div class="verdict" id="verdict">
      <h2>Sedí to s tím, co jste si řekli?</h2>
      <div class="pair">
        <button type="button" id="fits" aria-pressed="false">Sedí</button>
        <button type="button" id="wrong" aria-pressed="false">Nesedí</button>
      </div>
      <p id="tally" class="small"></p>
    </div>
    <div class="stack push">
      <button type="button" class="main" id="again">Další hovor</button>
      <button type="button" class="plain" id="edit">Změnit zadání</button>
    </div>
  </section>
  <audio id="audio" autoplay playsinline></audio>
</main>
<script>
const $ = (id) => document.getElementById(id);

const EXAMPLES = [
  "Stůl pro dva v sobotu v sedm, klidně do půl deváté. A ať nám schovají dvě kachny v lokši.",
  "Zeptej se, jestli můžu přijít se psem a jestli mají zítra v poledne ještě kachnu.",
  "Oslava v pátek od šesti pro dvanáct lidí, nejlíp vzadu. Kdyby neměli pátek, jde i sobota.",
  "Zruš mi dnešní rezervaci v osm a přesuň ji na zítra na stejnou hodinu.",
];
const ROLES = [
  "Máš klid a volno. Vyhov hostovi, jak to jen jde.",
  "V čas, který host chce, máš plno. Volno bude až o hodinu později.",
  "Spěcháš. Odpovídej jedním dvěma slovy.",
  "Nejlepší jídlo dneska došlo. Nabídni místo něj něco jiného.",
  "Chceš zálohu dvě stě korun na osobu.",
  "Řekni, že se jdeš podívat, a dvacet vteřin mlč.",
  "S robotem se ti mluvit nechce.",
  "Rezervace po telefonu neberete, jen přes web.",
  "Něco potvrď a na konci hovoru si to rozmysli.",
  "Mluv potichu, přes ruku, nebo si pusť v kuchyni hlasitou hudbu.",
];

// Private mode may refuse the storage, the demo works without it
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* nothing to do */ } },
};
// Shared with /live/demo
const CODE_KEY = "futrumi.live.accessCode";
const VERDICTS_KEY = "futrumi.call.verdicts";

let verdicts = [];
try { verdicts = JSON.parse(store.get(VERDICTS_KEY) || "[]"); } catch { verdicts = []; }
let example = 0;
let role = verdicts.length % ROLES.length;
let line = null;
let request = null;
let verdict = null;
let preparing = false;

function show(id) {
  for (const screen of document.querySelectorAll(".screen")) screen.hidden = screen.id !== id;
  scrollTo(0, 0);
}

function fail(text, field) {
  hangUpLine();
  $("codeRow").hidden = Boolean($("code").value) && field !== "code";
  $("error").textContent = text;
  $("error").hidden = false;
  $("go").disabled = false;
  show("start");
  if (field) $(field).focus();
}

function drawRole() {
  $("ringCount").textContent = "Hovor " + (verdicts.length + 1) + ". Teď jsi číšník:";
  $("ringRole").textContent = ROLES[role];
  $("callRole").textContent = ROLES[role];
}

// MARK: The line

/** Prepared while the phone rings, so that picking up connects at once. */
async function prepareLine() {
  const microphone = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const peer = new RTCPeerConnection();
  const prepared = { microphone, peer, channel: null, sdp: null, session: null, turns: [], clock: null, ended: null };
  for (const track of microphone.getAudioTracks()) {
    track.enabled = false;
    peer.addTrack(track, microphone);
  }
  peer.addEventListener("track", (event) => {
    $("audio").srcObject = new MediaStream([event.track]);
    $("audio").play().catch(() => { $("unmute").hidden = false; });
  });
  peer.addEventListener("connectionstatechange", () => {
    if (peer.connectionState === "failed" && line === prepared) finishCall();
  });
  // Has to exist before the offer, or it never gets negotiated
  prepared.channel = peer.createDataChannel("oai-events");
  prepared.channel.addEventListener("message", ({ data }) => {
    try { hear(prepared, JSON.parse(data)); } catch (error) { console.warn("bad event", error); }
  });
  prepared.channel.addEventListener("close", () => {
    prepared.ended?.();
    if (line === prepared) finishCall();
  });
  try {
    await peer.setLocalDescription(await peer.createOffer());
  } catch (error) {
    for (const track of microphone.getTracks()) track.stop();
    peer.close();
    throw error;
  }
  await gathered(peer);
  prepared.sdp = peer.localDescription.sdp;
  return prepared;
}

function gathered(peer) {
  return new Promise((resolve) => {
    if (peer.iceGatheringState === "complete") return resolve();
    setTimeout(resolve, 2000);
    peer.addEventListener("icegatheringstatechange", () => {
      if (peer.iceGatheringState === "complete") resolve();
    });
  });
}

function post(path, body) {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-live-access-code": $("code").value.trim() },
    body: JSON.stringify(body),
  });
}

/** The data channel closes only a call that got connected, this one closes any. */
function endSession(id) {
  if (!id) return;
  fetch("/live/session/" + encodeURIComponent(id), {
    method: "DELETE",
    keepalive: true,
    headers: { "x-live-access-code": $("code").value.trim() },
  }).catch(() => {});
}

function hangUpLine() {
  const old = line;
  line = null;
  stopRinging();
  if (!old) return;
  clearInterval(old.clock);
  endSession(old.session);
  for (const track of old.microphone.getTracks()) track.stop();
  old.peer.close();
  $("audio").srcObject = null;
}

function hear(from, event) {
  if (event.type === "session.started") return connected(from);
  if (event.type === "session.input_transcript.delta") return write(from, "restaurant", event.delta);
  if (event.type === "session.output_transcript.delta") return write(from, "futrumi", event.delta);
  if (event.type === "session.closed") {
    from.session = null;
    from.ended?.();
    if (line === from) finishCall();
  }
}

/** Words said before this are lost, so nobody is asked to speak sooner. */
function connected(from) {
  if (from.clock || from !== line || from.finishing) return;
  const startedAt = Date.now();
  from.clock = setInterval(() => {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    $("timer").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }, 500);
  $("callState").textContent = "Jsi na lince";
  $("hint").hidden = from.turns.length > 0;
}

function write(from, who, text) {
  connected(from);
  let turn = from.turns.at(-1);
  if (!turn || turn.who !== who) {
    turn = { who, text: "" };
    from.turns.push(turn);
    turn.element = bubble(turn);
    $("hint").hidden = true;
    $("talk").append(turn.element);
  }
  turn.text += text;
  turn.element.lastChild.textContent = turn.text;
  $("talk").scrollTop = $("talk").scrollHeight;
}

function bubble({ who, text }) {
  const element = document.createElement("p");
  element.className = "turn " + who;
  const name = document.createElement("b");
  name.textContent = who === "futrumi" ? "Futrumi" : "Ty jako číšník";
  const words = document.createElement("span");
  words.textContent = text;
  element.append(name, words);
  return element;
}

// MARK: Ringing

let ringing = null;

/** Safari lets a page make sounds only from a context created by a tap. */
function openSpeaker() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  return AudioContext ? new AudioContext() : null;
}

function startRinging(context) {
  const beep = () => {
    if (!context) return;
    for (const [delay, pitch] of [[0, 660], [0.18, 880], [0.36, 660], [0.54, 880]]) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      const at = context.currentTime + delay;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.12, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.17);
    }
  };
  void context?.resume();
  beep();
  ringing = { context, timer: setInterval(beep, 2000), giveUp: setTimeout(nobodyAnswered, 45000) };
}

function stopRinging() {
  if (!ringing) return;
  clearInterval(ringing.timer);
  clearTimeout(ringing.giveUp);
  void ringing.context?.close();
  ringing = null;
}

// MARK: Steps

async function ring() {
  if (preparing) return;
  $("error").hidden = true;
  $("go").disabled = true;
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
    return fail("Tenhle prohlížeč neumí hovor. Otevři stránku v Safari nebo v Chromu.");
  }
  request = { place: $("place").value.trim(), wish: $("wish").value.trim() };
  if ($("guest").value.trim()) request.guest_name = $("guest").value.trim();
  const speaker = openSpeaker();
  preparing = true;
  try {
    line = await prepareLine();
  } catch (error) {
    console.warn(error);
    void speaker?.close();
    return fail(
      ["NotAllowedError", "NotFoundError", "NotReadableError"].includes(error.name)
        ? "Bez mikrofonu to nepůjde. Povol ho téhle stránce a zkus to znovu."
        : "Hovor se nepodařilo připravit. Zkus to znovu.",
    );
  } finally {
    preparing = false;
  }
  startRinging(speaker);
  $("ringPlace").textContent = "do podniku " + request.place;
  $("hint").textContent = "Ozvi se jako v podniku, třeba „" + request.place + ", dobrý den“.";
  drawRole();
  show("ring");
}

async function answerCall() {
  const current = line;
  if (!current) return;
  stopRinging();
  $("talk").replaceChildren($("hint"));
  $("hint").hidden = true;
  $("unmute").hidden = true;
  $("callState").textContent = "Spojuju…";
  $("timer").textContent = "0:00";
  // It stands where the button to pick up was, so a double tap would hang up
  $("hang").disabled = true;
  setTimeout(() => {
    if (line === current && !current.finishing) $("hang").disabled = false;
  }, 700);
  show("call");
  let response;
  let body;
  try {
    response = await post("/live/session", { sdp: current.sdp, client: "web", call: request });
    body = await response.json().catch(() => ({}));
  } catch {
    if (line === current) fail("Nejde se spojit. Zkontroluj internet a zkus to znovu.");
    return;
  }
  if (line !== current) return endSession(body.session?.id);
  current.session = body.session?.id;
  if (response.status === 401) return fail("Tenhle kód neplatí.", "code");
  if (body.error === "provider_billing") return fail("U OpenAI došel kredit, bez něj hovor nejde.");
  if (response.status === 429) return fail("Teď volá moc lidí najednou. Zkus to za chvíli.");
  if (!response.ok) return fail("Hovor se nepodařilo spojit. Zkus to za chvíli znovu.");
  store.set(CODE_KEY, $("code").value.trim());
  try {
    await current.peer.setRemoteDescription({ type: "answer", sdp: body.transport.sdp });
  } catch (error) {
    console.warn(error);
    if (line === current) fail("Hovor se nepodařilo spojit. Zkus to za chvíli znovu.");
    return;
  }
  if (line !== current || current.finishing) return;
  for (const track of current.microphone.getAudioTracks()) track.enabled = true;
}

/** The last words are still on their way when somebody hangs up, so the line closes only after them. */
async function finishCall() {
  const current = line;
  if (!current || current.finishing) return;
  current.finishing = true;
  $("hang").disabled = true;
  $("callState").textContent = "Zapisuju, jak to dopadlo…";
  for (const track of current.microphone.getAudioTracks()) track.enabled = false;
  $("audio").muted = true;
  if (current.channel.readyState === "open") {
    await new Promise((resolve) => {
      current.ended = resolve;
      setTimeout(resolve, 5000);
      current.channel.send(JSON.stringify({ type: "session.close" }));
    });
  }
  $("audio").muted = false;
  if (line !== current) return;
  hangUpLine();
  const turns = current.turns.map(({ who, text }) => ({ who, text: text.trim() })).filter((turn) => turn.text);
  if (!turns.some((turn) => turn.who === "restaurant")) return nothingSaid("Hovor skončil dřív, než někdo promluvil");
  let outcome = null;
  try {
    const response = await post("/live/outcome", { call: request, turns });
    if (response.ok) outcome = await response.json();
  } catch (error) {
    console.warn(error);
  }
  drawResult(
    outcome || {
      headline: "Výsledek se nepodařilo sepsat",
      facts: [],
      unresolved: [],
      next: "Hovor proběhl, ale zápis z něj se nepovedl. Níž je celý přepis.",
    },
    turns,
    Boolean(outcome),
  );
}

function nothingSaid(headline) {
  hangUpLine();
  drawResult(
    { headline, facts: [], unresolved: [], next: "Nic domluvené není. Naostro by to Futrumi za chvíli zkusilo znovu." },
    [],
    false,
  );
}

function nobodyAnswered() {
  nothingSaid("Nikdo to nezvedl");
}

/** Czech doesn't leave a one-letter word at the end of a line. */
function tied(text) {
  return text.replace(/(^| )([aikosuvz]) /gi, "$1$2" + String.fromCharCode(160));
}

function drawResult(outcome, turns, canJudge) {
  $("headline").textContent = tied(outcome.headline);
  $("next").textContent = tied(outcome.next || "");
  $("next").hidden = !outcome.next;
  $("facts").hidden = outcome.facts.length === 0;
  $("facts").replaceChildren(...outcome.facts.map(({ label, value, quote }) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    const source = document.createElement("span");
    term.textContent = label;
    detail.textContent = value;
    source.textContent = quote ? "„" + quote + "“" : "Tohle podnik sám neřekl.";
    source.className = quote ? "" : "unsaid";
    detail.append(source);
    row.append(term, detail);
    return row;
  }));
  $("openPart").hidden = outcome.unresolved.length === 0;
  $("open").replaceChildren(...outcome.unresolved.map((text) => {
    const item = document.createElement("li");
    item.textContent = tied(text);
    return item;
  }));
  $("transcript").hidden = turns.length === 0;
  $("transcript").open = !canJudge;
  $("talkCopy").replaceChildren(...turns.map(bubble));
  $("verdict").hidden = !canJudge;
  verdict = null;
  drawVerdict();
  show("result");
}

function drawVerdict() {
  $("fits").setAttribute("aria-pressed", String(verdict === true));
  $("wrong").setAttribute("aria-pressed", String(verdict === false));
  const good = verdicts.filter(Boolean).length;
  $("tally").textContent = verdicts.length === 0
    ? "Zkus deset hovorů. Když jich nesedne aspoň osm, dál to nestavíme."
    : "Zatím sedí " + good + " z " + verdicts.length + ". Aby to mělo cenu stavět, musí sedět aspoň osm z deseti.";
}

function judge(value) {
  if (verdict === null) verdicts.push(value);
  else verdicts[verdicts.length - 1] = value;
  verdict = value;
  store.set(VERDICTS_KEY, JSON.stringify(verdicts));
  drawVerdict();
}

function nextCall() {
  role = (role + 1) % ROLES.length;
  void ring();
}

$("wish").value = EXAMPLES[0];
$("code").value = store.get(CODE_KEY) || "";
$("codeRow").hidden = Boolean($("code").value);
$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  void ring();
});
$("another").addEventListener("click", () => {
  example = (example + 1) % EXAMPLES.length;
  $("wish").value = EXAMPLES[example];
});
$("otherRole").addEventListener("click", () => {
  role = (role + 1) % ROLES.length;
  drawRole();
});
$("reject").addEventListener("click", nobodyAnswered);
$("answer").addEventListener("click", () => void answerCall());
$("hang").addEventListener("click", () => void finishCall());
$("unmute").addEventListener("click", () => {
  void $("audio").play();
  $("unmute").hidden = true;
});
$("fits").addEventListener("click", () => judge(true));
$("wrong").addEventListener("click", () => judge(false));
$("again").addEventListener("click", nextCall);
$("edit").addEventListener("click", () => {
  $("go").disabled = false;
  show("start");
});
addEventListener("pagehide", hangUpLine);
// A call left running in the background would cost money and nobody would be on it
let away = null;
document.addEventListener("visibilitychange", () => {
  clearTimeout(away);
  if (document.hidden) away = setTimeout(() => void finishCall(), 30000);
});
</script>
</body>
</html>
`;
