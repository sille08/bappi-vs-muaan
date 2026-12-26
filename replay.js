// ---------- Watching a finished game, move by move ----------
const words = { p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king" };
const css = `
#rep{width:min(96vw,560px);padding:14px;text-align:center}
#rep h2{margin:4px 44px 20px}
#rep select{font:inherit;font-size:16px;width:100%;min-height:44px;border-radius:12px;border:0;padding:0 10px;background:#5f4f88;color:#fff}
#rep .b{display:grid;grid-template-columns:repeat(8,1fr);width:min(100%,56vh);margin:10px auto;border:6px solid #6b3a22;border-radius:12px;overflow:hidden}
#rep .b div{position:relative;aspect-ratio:1;display:grid;place-items:center;container-type:size;background:var(--lt)}
#rep .b .d{background:var(--dk)}
#rep .b .m::before{content:"";position:absolute;inset:0;background:#ffd84a80}
#rep .b svg{position:relative;width:88%;height:88%}
#rep p{margin:0 0 6px;min-height:48px;line-height:1.3}
#rep input{width:100%;height:32px;accent-color:#ffd84a}
#rep button{background:#5f4f88;color:#fff}
#rep .go{background:#ffd84a;color:#2b2140}
#rep .x{position:absolute;right:10px;top:10px;width:44px;padding:0;font-size:20px}`;

let box;
export function openReplay({ Chess, piece, name, me, games }) {
  if (!box) {
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    box = document.createElement("dialog"); box.id = "rep";
    box.innerHTML = `<h2>Replay</h2><button class="x" aria-label="Close">✕</button>
<select id="rg" aria-label="Choose a game"></select><div class="b" role="img"></div><p role="status"></p>
<input id="rs" type="range" min="0" step="1" aria-label="Move">
<div class="row"><button id="rb">◀ Back</button><button id="rp" class="go">Play</button><button id="rn">Next ▶</button></div>`;
    document.body.append(box);
  }
  const q = s => box.querySelector(s), other = s => (s === "dad" ? "kid" : "dad");
  let game, steps, at, timer;

  const result = g => (g.winner === "draw" ? "Draw" : `${name(g.winner)} won`);
  function load(i) {
    stop();
    game = games[i];
    const c = new Chess();
    try { for (const m of game.moves) c.move(m); } catch {}
    steps = c.history({ verbose: true });
    q("#rs").max = steps.length;
    show(0);
  }
  function say() {
    if (!at) return steps.length ? `The start. ${name(game.white)} is White.` : "Nobody moved in this game.";
    const m = steps[at - 1], who = name(at % 2 ? game.white : other(game.white));
    const did = m.san.startsWith("O-O") ? `${who} castled` :
      `${who}: ${words[m.piece]} to ${m.to}${m.captured ? `, takes a ${words[m.captured]}` : ""}${m.promotion ? `, becomes a ${words[m.promotion]}` : ""}`;
    const last = at === steps.length ? `. ${result(game)}.` : "";
    return `Move ${at} of ${steps.length}. ${did}${m.san.endsWith("#") ? ". Checkmate!" : m.san.endsWith("+") ? ". Check!" : last ? "" : "."}${m.san.endsWith("#") || m.san.endsWith("+") ? last.slice(1) : last}`;
  }
  function show(n) {
    at = Math.max(0, Math.min(steps.length, n));
    const m = steps[at - 1], view = m ? new Chess(m.after) : new Chess(), flip = game.white !== me;
    q(".b").replaceChildren(...Array.from({ length: 64 }, (_, i) => {
      const r = i >> 3, c = i % 8, sq = "abcdefgh"[flip ? 7 - c : c] + (flip ? r + 1 : 8 - r), el = document.createElement("div"), p = view.get(sq);
      el.className = ((r + c) % 2 ? "d" : "") + (m && (sq === m.from || sq === m.to) ? " m" : "");
      if (p) el.append(piece(p.type, p.color));
      return el;
    }));
    q("p").textContent = say(); q(".b").setAttribute("aria-label", q("p").textContent);
    q("#rs").value = at; q("#rb").disabled = !at; q("#rn").disabled = at === steps.length; q("#rp").disabled = !steps.length;
  }
  function stop() { clearInterval(timer); timer = 0; q("#rp").textContent = "Play"; }
  q("#rg").replaceChildren(...games.map((g, i) => new Option(`Game ${g.num}: ${result(g)}, ${g.moves.length} moves`, i)));
  q("#rg").onchange = e => load(+e.target.value);
  q("#rs").oninput = e => { stop(); show(+e.target.value); };
  q("#rb").onclick = () => { stop(); show(at - 1); };
  q("#rn").onclick = () => { stop(); show(at + 1); };
  q("#rp").onclick = () => {
    if (timer) return stop();
    if (at === steps.length) show(0);
    q("#rp").textContent = "Pause";
    timer = setInterval(() => { show(at + 1); if (at === steps.length) stop(); }, 1500);
  };
  q(".x").onclick = () => box.close();
  box.onclose = stop;
  load(0);
  box.showModal();
}
