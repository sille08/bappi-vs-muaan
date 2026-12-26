import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js";
import { settings as cfg } from "./settings.js";
import { config } from "./config.js";
import { openReplay } from "./replay.js";

const $ = id => document.getElementById(id);
const other = s => (s === "dad" ? "kid" : "dad");
const name = s => cfg.names[s];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ---------- Drawing the pieces ----------
const base = '<path d="M10 40v-3q0-3 5-4h15q5 1 5 4v3z"/>';
const art = {
  p: '<path d="M16 33q5-6 4-12h5q-1 6 4 12z"/><circle cx="22.5" cy="15" r="6.5"/>',
  r: '<path d="M14 33l2-15h13l2 15z"/><path d="M11 18V7h5v4h4V7h5v4h4V7h5v11z"/>',
  n: '<path d="M14 33q0-8 7-13-5 1-7 5l-5-3q0-7 7-11l1-6 5 4q13 2 12 24z"/><circle class="e" cx="18.5" cy="14.5" r="1.5"/>',
  b: '<path d="M15 33q6-4 5-8h5q-1 4 5 8z"/><path d="M22.5 8q9 7 7 13-2 5-7 5t-7-5q-2-6 7-13z"/><circle cx="22.5" cy="6" r="2.5"/><path class="l" d="M24 19l4-5"/>',
  q: '<path d="M13 33L8 14l7 7 2-12 5.5 11L28 9l2 12 7-7-5 19z"/><circle cx="8" cy="12" r="2.5"/><circle cx="17" cy="7.5" r="2.5"/><circle cx="28" cy="7.5" r="2.5"/><circle cx="37" cy="12" r="2.5"/>',
  k: '<path d="M14 33Q6 24 11 18q6-5 11.5 2 5.5-7 11.5-2 5 6-3 15z"/><path d="M21 17v-5h-4V8h4V4h3v4h4v4h-4v5z"/>',
};
const words = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
function piece(type, color) {
  if (cfg.pieces === "ocean") {
    const i = document.createElement("i");
    i.className = "oc " + color;
    i.textContent = cfg.ocean[words[type]];
    return i;
  }
  const t = document.createElement("template");
  const [fill, line] = color === "w" ? ["#fffdf5", "#12303b"] : ["#12303b", "#e9f6f4"];
  t.innerHTML = `<svg viewBox="0 0 45 45" aria-hidden="true" fill="${fill}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round">${base}${art[type]}</svg>`;
  const s = t.content.firstChild;
  s.querySelector(".e")?.setAttribute("fill", line);
  return s;
}

// ---------- Sounds ----------
let soundOn = store.get("chess-sound") !== "off", audio;
function play(kind) {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    cfg.sounds[kind].forEach((hz, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.12;
      o.type = "triangle"; o.frequency.value = hz;
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.24);
    });
  } catch {}
}

// ---------- Where the game lives ----------
// Private links look like  page#abc123...  The key stays on this device.
const fromLink = location.hash.slice(1);
if (/^[a-f0-9]{32,}$/.test(fromLink)) store.set("chess-key", fromLink);
const token = /^[a-f0-9]{32,}$/.test(fromLink) ? fromLink : store.get("chess-key");
const online = !!(config.url && config.key && token);

async function rpc(fn, body) {
  const r = await fetch(`${config.url}/rest/v1/rpc/${fn}`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { apikey: config.key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (r.ok) return r.json();
  const e = new Error((await r.json().catch(() => ({}))).message || "server");
  e.refused = r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408;
  throw e;
}

// One-screen game: same actions, saved on this device only.
const freshGame = (num, white, minutes, version) => ({ num, white, moves: [], winner: null, reason: null, undo_by: null, draw_by: null,
  minutes, white_ms: minutes && minutes * 6e4, black_ms: minutes && minutes * 6e4, turn_at: null, version });
let local;
function localAct(action, data = {}) {
  const g = local.game, n = g.moves.length, now = Date.now();
  const turn = n % 2 ? other(g.white) : g.white, key = n % 2 ? "black_ms" : "white_ms";
  const spent = g.minutes && g.turn_at ? now - g.turn_at : 0;
  const end = (w, why) => { g.winner = w; g.reason = why; g.turn_at = null; local.score[w]++;
    local.past = [{ num: g.num, white: g.white, moves: [...g.moves], winner: w, reason: why }, ...(local.past || [])].slice(0, 100); };
  g.version++;
  if (action === "new") local.game = freshGame(g.winner ? g.num + 1 : g.num, data.white || (g.winner ? other(g.white) : g.white), data.minutes, g.version);
  else if (action === "react") local.reaction = { by: turn, e: data.e, at: now };
  else if (action === "move") {
    if (g.minutes) g[key] -= spent;
    g.moves.push(data.san); g.turn_at = now;
    if (data.end) end(data.end === "draw" ? "draw" : turn, data.end === "draw" ? data.reason : "checkmate");
  } else if (action === "undo_ask") { if (g.minutes) g[key] -= spent; g.moves.pop(); g.turn_at = g.moves.length ? now : null; }
  else if (action === "draw_ask") end("draw", "agreed");
  else if (action === "resign") end(other(turn), "resign");
  else if (action === "timeout" && g.minutes && g[key] - spent <= 0) { g[key] = 0; end(other(turn), "time"); }
  store.set("chess-local", JSON.stringify(local));
  return structuredClone({ ...local, now });
}

// ---------- Game state ----------
let S = null, chess = new Chess(), sel = null, busy = false, failed = false, skew = 0, lastReact = 0;
const G = () => S.game;
const turnSide = () => (G().moves.length % 2 ? other(G().white) : G().white);
const myTurn = () => !G().winner && (!online || turnSide() === S.me);

function accept(s) {
  if (S && s.game.version < G().version) return;
  const old = S;
  S = s; skew = s.now - Date.now(); failed = false;
  const changed = !old || old.game.version !== s.game.version || old.game.moves.length !== s.game.moves.length;
  if (changed) {
    chess = new Chess();
    try { for (const m of G().moves) chess.move(m); } catch { console.warn("Could not read a saved move"); }
    if (!old || old.game.moves.join() !== G().moves.join()) { sel = null; if ($("prom").open) $("prom").close(); }
    if (old && G().winner && !old.game.winner) play("win");
    else if (old && G().moves.length > old.game.moves.length && !(online && turnSide() !== S.me)) { noise(); if (online) popUp(chess.inCheck() ? "Check! Your turn" : "Your turn!"); }
  }
  if (s.reaction && s.reaction.at > lastReact) {
    if (old && (!online || s.reaction.by !== s.me)) fly(s.reaction.e);
    lastReact = s.reaction.at;
  }
  draw();
}
// The big message when the other player has moved. It fades by itself and never blocks a tap.
const pop = document.createElement("div");
pop.style.cssText = "position:fixed;left:50%;top:42%;width:max-content;max-width:90vw;transform:translate(-50%,-50%);z-index:9;pointer-events:none;background:#ffd84a;color:#2b2140;font-size:34px;font-weight:700;line-height:1.15;text-align:center;padding:18px 28px;border-radius:22px;box-shadow:0 10px 40px #000a";
pop.hidden = true; pop.setAttribute("aria-hidden", "true"); document.body.append(pop);
let popTimer;
function popUp(text) { pop.textContent = text; pop.hidden = false; clearTimeout(popTimer); popTimer = setTimeout(() => { pop.hidden = true; }, 2500); }
function noise() {
  const m = chess.history().at(-1) || "";
  play(/[+#]/.test(m) ? "check" : m.includes("x") ? "capture" : "move");
}
function fly(e) { const f = $("fly"); f.textContent = e; f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); }

const wait = ms => new Promise(r => setTimeout(r, ms));
async function act(action, data = {}) {
  if (!online) return accept(localAct(action, data));
  if (busy) return;
  busy = true; draw();
  const version = G().version;
  // Keep trying through bad internet. The version number stops a move counting twice.
  for (let i = 0; ; i++) {
    try { const s = await rpc("chess_act", { p_token: token, p_action: action, p_version: version, p_data: data }); busy = false; accept(s); return; }
    catch (e) {
      if (e.refused) { busy = false; S.game.version = 0; return poll(); }
      failed = true; draw(); await wait(Math.min(1500 * (i + 1), 8000));
      if (action === "react" && i > 1) { busy = false; return draw(); }
    }
  }
}
let polling = false;
async function poll() {
  if (busy || polling) return;
  polling = true;
  try { const s = await rpc("chess_state", { p_token: token }); if (!busy) accept(s); }
  catch (e) {
    if (e.message === "bad_link") { $("say").textContent = `This link doesn't work. Ask ${name("dad")} for a new one.`; dead = true; }
    else { failed = true; S ? draw() : ($("say").textContent = "No internet yet. Still trying."); }
  }
  polling = false;
}
let dead = false;

// ---------- Moving ----------
const legal = sq => chess.moves({ square: sq, verbose: true });
async function tap(sq) {
  if (!myTurn() || busy) return;
  const p = chess.get(sq);
  if (sel) {
    const ms = legal(sel).filter(m => m.to === sq);
    if (ms.length) {
      let m = ms[0];
      if (m.promotion) { const pick = await promote(m.color); m = ms.find(x => x.promotion === pick); if (!m) return; }
      return makeMove(m.san);
    }
  }
  sel = p && p.color === chess.turn() && sq !== sel ? sq : null;
  draw();
}
function promote(color) {
  return new Promise(done => {
    const d = $("prom");
    d.returnValue = "";
    $("promb").replaceChildren(..."qrbn".split("").map(t => {
      const b = document.createElement("button");
      b.setAttribute("aria-label", words[t]); b.append(piece(t, color)); b.onclick = () => d.close(t);
      return b;
    }));
    d.onclose = () => done(d.returnValue);
    d.showModal();
  });
}
function makeMove(san) {
  const n = new Chess(); n.loadPgn(chess.pgn()); n.move(san);
  const data = { san };
  if (n.isCheckmate()) data.end = "checkmate";
  else if (n.isStalemate()) Object.assign(data, { end: "draw", reason: "stalemate" });
  else if (n.isInsufficientMaterial()) Object.assign(data, { end: "draw", reason: "too few pieces" });
  else if (n.isThreefoldRepetition()) Object.assign(data, { end: "draw", reason: "same position three times" });
  else if (n.isDraw()) Object.assign(data, { end: "draw", reason: "fifty quiet moves" });
  sel = null;
  if (online) { chess = n; noise(); } // show it at once, then save it
  act("move", data);
}

// ---------- Drawing the page ----------
const cells = {};
function buildBoard(flip) {
  const b = $("board"); b.replaceChildren(); b.dataset.flip = flip;
  for (let i = 0; i < 64; i++) {
    const r = i >> 3, c = i % 8, file = "abcdefgh"[flip ? 7 - c : c], rank = flip ? r + 1 : 8 - r, sq = file + rank;
    const el = document.createElement("button");
    el.dataset.sq = sq; el.className = el.dataset.k = (r + c) % 2 ? "d" : "";
    el.onclick = () => tap(sq);
    cells[sq] = el; b.append(el);
  }
}
const ago = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const colorOf = side => (G().white === side ? "w" : "b");

function draw() {
  if (!S) return;
  const g = G(), me = online ? S.me : "dad", you = other(me), flip = colorOf(me) === "b", over = !!g.winner;
  if ($("board").dataset.flip !== String(flip)) buildBoard(flip);
  const last = chess.history({ verbose: true }).at(-1), can = sel ? legal(sel) : [];
  for (const [sq, el] of Object.entries(cells)) {
    const p = chess.get(sq), to = can.find(m => m.to === sq);
    el.className = [el.dataset.k, last && (sq === last.from || sq === last.to) && "last", p?.type === "k" && p.color === chess.turn() && chess.inCheck() && "chk",
      sq === sel && "sel", to && "to", to?.captured && "x"].filter(Boolean).join(" ");
    el.setAttribute("aria-label", `${sq}${p ? `, ${p.color === "w" ? "white" : "black"} ${words[p.type]}` : ""}${to ? ", can move here" : ""}`);
    const kids = [];
    if (sq[0] === (flip ? "h" : "a")) { const s = document.createElement("small"); s.textContent = sq[1]; kids.push(s); }
    if (sq[1] === (flip ? "8" : "1")) { const s = document.createElement("small"); s.className = "f"; s.textContent = sq[0]; kids.push(s); }
    if (p) kids.push(piece(p.type, p.color));
    el.replaceChildren(...kids);
  }
  // names, taken pieces, score
  $("topn").textContent = name(you); $("botn").textContent = online ? `${name(me)} (you)` : name(me);
  const took = { w: [], b: [] };
  for (const m of chess.history({ verbose: true })) if (m.captured) took[m.color].push(m.captured);
  for (const [id, side] of [["topc", you], ["botc", me]]) {
    const c = colorOf(side);
    $(id).replaceChildren(...took[c].sort((a, b) => "qrbnp".indexOf(a) - "qrbnp".indexOf(b)).map(t => piece(t, c === "w" ? "b" : "w")));
  }
  const t = S.now - (S.other_seen || 0);
  $("seen").textContent = !online ? "" : !S.other_seen ? "not here yet" : t < 12000 ? "here now" : ago(Math.max(t, 6e4));
  $("sd").textContent = S.score.dad; $("sk").textContent = S.score.kid;
  $("nd").textContent = name("dad"); $("nk").textContent = name("kid");
  $("title").textContent = `${name("dad")} vs ${name("kid")}`;
  $("mode").textContent = `Game ${g.num}${S.score.draw ? ` · ${S.score.draw} drawn` : ""}`;
  $("boat").style.transform = `translate(${over ? 300 : turnSide() === "dad" ? 245 : 355}px,0)`;
  // message
  const why = { resign: "by resigning", time: "on time", checkmate: "by checkmate" }[g.reason] || g.reason;
  $("say").textContent = failed ? "Weak internet. Still trying." : busy ? "Sending." :
    over ? (g.winner === "draw" ? `${cfg.draw} (${why})` : `${g.winner === "dad" ? cfg.dadWins : cfg.kidWins} Won ${why}.`) :
    (online && turnSide() === me ? "Your turn" : `${name(turnSide())}'s turn`) + (chess.inCheck() ? ". Check!" : "");
  // questions
  const u = online && g.undo_by, d = online && g.draw_by, asked = u === you ? "undo" : d === you ? "draw" : "";
  $("ask").hidden = !(u || d) || over; $("ask").dataset.k = asked;
  $("askt").textContent = asked === "undo" ? `${name(you)} wants to take back a move.` : asked === "draw" ? `${name(you)} offers a draw.` : `Waiting for ${name(you)} to answer.`;
  $("yes").hidden = $("no").hidden = !asked;
  const n = g.moves.length;
  $("again").hidden = !over;
  $("undo").disabled = busy || over || !!u || n < (online && turnSide() === me ? 2 : 1);
  $("draw").disabled = busy || over || !!d || !n; $("resign").disabled = busy || over || !n;
  $("timer").hidden = n > 0 && !over; $("timer").textContent = g.minutes ? `Timer: ${g.minutes} min` : "Timer: off"; $("timer").disabled = busy || over;
  $("yes").disabled = $("no").disabled = $("again").disabled = busy;
  $("snd").textContent = soundOn ? "Sound on" : "Sound off"; $("snd").setAttribute("aria-pressed", soundOn);
  const h = chess.history(), rows = [];
  for (let i = 0; i < h.length; i += 2) { const li = document.createElement("li"); li.textContent = `${i / 2 + 1}. ${h[i]} ${h[i + 1] || ""}`; rows.push(li); }
  $("log").replaceChildren(...rows);
  tick();
}
let claimed = 0;
const sideBtn = document.createElement("button");
sideBtn.textContent = "White or Black?"; $("timer").before(sideBtn);
function tick() {
  if (!S) return;
  const g = G(), me = online ? S.me : "dad";
  replayBtn.hidden = !(S.score.dad + S.score.kid + S.score.draw);
  sideBtn.hidden = g.moves.length > 0; sideBtn.disabled = busy;
  for (const [id, side] of [["topk", other(me)], ["botk", me]]) {
    const el = $(id); el.hidden = !g.minutes; if (!g.minutes) continue;
    const running = !g.winner && g.turn_at && turnSide() === side;
    const left = (colorOf(side) === "w" ? g.white_ms : g.black_ms) - (running ? Date.now() + skew - g.turn_at : 0);
    el.textContent = clock(left); el.classList.toggle("low", left < 30000);
    if (running && left <= 0 && !busy && claimed < Date.now() - 2000) { claimed = Date.now(); act("timeout"); return; }
  }
}

// ---------- Buttons ----------
function ask(title, text, options) {
  $("dt").textContent = title; $("dp").textContent = text;
  $("db").replaceChildren(...options.map(([label, fn, main]) => {
    const b = document.createElement("button"); b.textContent = label; if (main) b.className = "go";
    b.onclick = () => { $("dlg").close(); fn?.(); }; return b;
  }));
  $("dlg").showModal();
}
const pickTimer = white => ask(G().winner ? "Start the next game" : "Set a timer",
  "No timer is best when you play a move here and there. A timer is for when you are both online.",
  [["No timer", () => act("new", { minutes: null, white }), 1], ...[5, 10, 20].map(m => [`${m} min each`, () => act("new", { minutes: m, white })])]);
// Who gets the white pieces? White always moves first.
const pickSide = then => ask("Choose your colour", "White moves first.", online
  ? [["I'll be White", () => then(S.me)], ["I'll be Black", () => then(other(S.me))]]
  : [[`${name("dad")} is White`, () => then("dad")], [`${name("kid")} is White`, () => then("kid")]]);
$("again").onclick = () => pickSide(pickTimer);
$("timer").onclick = () => pickTimer(G().white);
sideBtn.onclick = () => pickSide(white => act("new", { minutes: G().minutes, white }));
$("undo").onclick = () => act("undo_ask");
$("draw").onclick = () => ask("Offer a draw?", "The game ends with no winner if you both agree.", [["Offer draw", () => act("draw_ask"), 1], ["Keep playing"]]);
$("resign").onclick = () => ask("Give up this game?", `${name(other(online ? S.me : turnSide()))} gets the point.`, [["Keep playing", null, 1], ["Resign", () => act("resign")]]);
$("yes").onclick = () => act($("ask").dataset.k + "_yes");
$("no").onclick = () => act("no");
$("snd").onclick = () => { soundOn = !soundOn; store.set("chess-sound", soundOn ? "on" : "off"); draw(); play("move"); };
$("react").append(...cfg.reactions.map(e => {
  const b = document.createElement("button"); b.textContent = e; b.setAttribute("aria-label", `Send ${e}`);
  b.onclick = () => { if (!S || busy) return; if (online) fly(e); act("react", { e }); }; return b;
}));

// ---------- Replay ----------
const replayBtn = document.createElement("button");
replayBtn.textContent = "Replay a game"; replayBtn.hidden = true; $("again").after(replayBtn);
replayBtn.onclick = async () => {
  replayBtn.disabled = true;
  try {
    const games = online ? await rpc("chess_history", { p_token: token }) : local.past || [];
    if (games.length) openReplay({ Chess, piece, name, me: online ? S.me : "dad", games });
    else ask("No games to replay yet", "Finish a game first.", [["Okay", null, 1]]);
  } catch { ask("Couldn't open the replay", "The internet may be weak. Try again in a moment.", [["Okay", null, 1]]); }
  replayBtn.disabled = false;
};

// ---------- Start ----------
document.documentElement.style.setProperty("--lt", cfg.lightSquares);
document.documentElement.style.setProperty("--dk", cfg.darkSquares);
if (online) {
  $("say").textContent = "Opening your game.";
  const loop = async () => { if (dead) return; if (!document.hidden) await poll(); setTimeout(loop, 2500); };
  loop();
  document.addEventListener("visibilitychange", () => !document.hidden && !dead && poll());
} else {
  try { local = JSON.parse(store.get("chess-local")); } catch {}
  if (!local?.game?.moves) local = { me: "dad", score: { dad: 0, kid: 0, draw: 0 }, reaction: null, game: freshGame(1, "dad", null, 1) };
  accept(structuredClone({ ...local, now: Date.now() }));
}
setInterval(tick, 500);
