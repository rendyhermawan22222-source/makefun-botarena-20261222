// BotArena screens: arena live duel, seed replay, round-robin leaderboard,
// version comparison, and the developer page (bot interface + log export/import).
import { BOTS, BOT_VERSIONS, BOT_INTERFACE, botById, versionById } from './bots.js';
import { runDuel, runLeague, compareVersions, flatRows, RULES } from './duel-engine.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './replay-log.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const roster = [...BOTS]; // custom bots registered on the developer page join here
const findBot = (id) => roster.find((b) => b.id === id) || botById(id);
const options = (list, sel) => list.map((b) => `<option value="${b.id}"${b.id === sel ? ' selected' : ''}>${esc(b.name)}</option>`).join('');

// ---------- shared duel stage (arena + replay) ----------
function botPanel(bot, side, log, step) {
  const rows = flatRows(log);
  const row = step > 0 ? rows[step - 1] : null;
  const leg = row ? row.leg : 1;
  const seat = leg === 1 ? (side === 'A' ? 0 : 1) : (side === 'A' ? 1 : 0);
  const bid = row ? (side === 'A' ? row.bidA : row.bidB) : null;
  const status = row ? (side === 'A' ? row.statusA : row.statusB) : 'sealed';
  const cap = row ? (side === 'A' ? row.capA : row.capB) : RULES.startCapacity;
  const score = row ? (side === 'A' ? row.runA : row.runB) : 0;
  const won = row && row.winner === bot.id;
  const cells = Array.from({ length: RULES.startCapacity }, (_, i) =>
    `<i class="${i < cap ? 'full' : ''}"></i>`).join('');
  return `<div class="botcard${won ? ' winner' : ''}" style="border-top:6px solid ${bot.color || '#6fd3ff'}">
    <div class="seat">LEG ${leg} · SEAT ${seat}${seat === RULES.seatPriority ? '<br><b>★ tie priority</b>' : ''}</div>
    <div class="botname" style="color:${bot.color || '#6fd3ff'}">${esc(bot.name)}</div>
    <div class="bottag">${esc(bot.tag || 'custom bot')} · bot ${side}</div>
    <div class="bid">${row ? (bid === null ? 'PASS' : bid) : '▦▦'}</div>
    <div class="bidlbl">sealed bid (points) · ${esc(status)}${won ? ` · <b style="color:var(--gold)">wins +${row.profit}</b>` : ''}</div>
    <div style="display:flex;justify-content:space-between;align-items:end;margin-top:8px">
      <div><div class="bottag">running score</div><div class="score">${score}</div></div>
      <div style="text-align:right"><div class="bottag">capacity left</div><div class="score">${cap}<span style="font-size:18px;color:var(--dim)">/24</span></div></div>
    </div>
    <div class="capbar">${cells}</div>
    <div class="caplbl"><span>capacity units</span><span>${cap} free · ${24 - cap} spent this leg</span></div>
  </div>`;
}

function orderCard(log, step) {
  const rows = flatRows(log);
  const row = step > 0 ? rows[step - 1] : { ...rows[0], reason: 'bids are sealed — step forward to reveal' };
  const nameOf = (id) => (log.bots.find((b) => b.id === id) || {}).name || id;
  const verdict = step === 60
    ? (log.winner ? `🏆 ${esc(nameOf(log.winner))} wins the duel ${log.totals[log.bots[0].id]}–${log.totals[log.bots[1].id]}`
                  : `Draw ${log.totals[log.bots[0].id]}–${log.totals[log.bots[1].id]}`)
    : row.winner && step > 0 ? `${esc(nameOf(row.winner))} takes order ${row.order} (+${row.profit})`
    : step > 0 ? 'Order unfilled' : 'Ready';
  return `<div class="ordercard">
    <div class="ord">Leg ${row.leg} of 2 · Order ${row.order} of 30 · step ${step}/60</div>
    <div class="size">${row.size} <span style="font-size:22px;color:var(--dim)">capacity units</span></div>
    <div class="ceil">ceiling ${row.ceiling} pts</div>
    <div class="note">cost 3×${row.size} = ${row.cost} · valid bid: ${row.cost + 1}–${row.ceiling} · profit = bid − ${row.cost}</div>
    <div class="why"><b>${verdict}</b><br>Why: ${esc(row.reason)}</div>
  </div>`;
}

function strips(log, step) {
  const rows = flatRows(log);
  const [a, b] = log.bots.map((x) => x.id);
  const strip = (leg) => `<div class="strip"><span class="leg">LEG ${leg} ${leg === 1 ? '(A seat 0)' : '(B seat 0)'}</span>` +
    rows.filter((r) => r.leg === leg).map((r) => {
      const idx = (leg - 1) * 30 + r.order;
      const cls = r.winner === a ? 'a' : r.winner === b ? 'b' : 'none';
      return `<span class="chip ${cls}${idx === step ? ' cur' : ''}${idx > step ? ' future' : ''}"
        title="order ${r.order}: size ${r.size}, ceiling ${r.ceiling}, ${esc(r.reason)}">${r.size}·${r.ceiling}</span>`;
    }).join('') + '</div>';
  return `<div class="strips"><div class="note" style="margin-bottom:2px">All 60 orders (size·ceiling) — blue = ${esc(log.bots[0].name)}, red = ${esc(log.bots[1].name)}, dark = unfilled</div>${strip(1)}${strip(2)}</div>`;
}

function stage(log, step) {
  const [a, b] = log.bots.map((x) => findBot(x.id).name === x.name ? findBot(x.id) : { ...findBot(x.id), name: x.name });
  return `<div class="stage">${botPanel(a, 'A', log, step)}${orderCard(log, step)}${botPanel(b, 'B', log, step)}</div>`;
}
function controls(step, prefix) {
  return `<div class="controls">
    <button class="btn" data-act="${prefix}-start">⏮</button>
    <button class="btn" data-act="${prefix}-back">◀ step back</button>
    <button class="btn primary" data-act="${prefix}-play">${prefix === 'arena' && arena.playing ? '⏸ pause' : '▶ play'}</button>
    <button class="btn" data-act="${prefix}-fwd">step forward ▶</button>
    <button class="btn" data-act="${prefix}-end">⏭</button>
    <input type="range" min="0" max="60" value="${step}" data-act="${prefix}-slider">
    <span class="mono">order ${step}/60</span></div>`;
}

// ---------- 1 · Arena ----------
const arena = { a: 'taktik', b: 'falke', seed: '20261222', step: 0, playing: false, timer: null, log: null };
function renderArena() {
  arena.log = runDuel(findBot(arena.a), findBot(arena.b), arena.seed);
  $('#screen-arena').innerHTML = `
    <div class="bar">
      <label>Bot A<select id="arena-a">${options(roster, arena.a)}</select></label>
      <label>Bot B<select id="arena-b">${options(roster, arena.b)}</select></label>
      <label>Seed<input type="text" id="arena-seed" value="${esc(arena.seed)}" size="12"></label>
      <button class="btn primary" id="arena-new">New duel</button>
      <button class="btn" id="arena-random">Random seed</button>
      <div class="seedhash"><div class="lbl">seed · duel-log hash</div>
        <div class="big">${esc(arena.seed)} · ${arena.log.hash}</div></div>
    </div>
    ${stage(arena.log, arena.step)}${controls(arena.step, 'arena')}${strips(arena.log, arena.step)}`;
  $('#arena-a').onchange = (e) => { arena.a = e.target.value; arena.step = 0; renderArena(); };
  $('#arena-b').onchange = (e) => { arena.b = e.target.value; arena.step = 0; renderArena(); };
  $('#arena-new').onclick = () => { arena.seed = $('#arena-seed').value.trim() || '1'; arena.step = 0; stopPlay(); renderArena(); };
  $('#arena-random').onclick = () => { arena.seed = String(Math.floor(Math.random() * 90000000 + 10000000)); arena.step = 0; renderArena(); };
  bindControls('arena', arena, renderArena);
}
function stopPlay() { arena.playing = false; clearInterval(arena.timer); }
function bindControls(prefix, state, render) {
  const root = $(`#screen-${prefix === 'arena' ? 'arena' : 'replay'}`);
  root.querySelectorAll('[data-act]').forEach((el) => {
    const act = el.dataset.act.split('-')[1];
    if (act === 'slider') el.oninput = () => { state.step = Number(el.value); render(); };
    else el.onclick = () => {
      if (act === 'start') state.step = 0;
      if (act === 'back') state.step = Math.max(0, state.step - 1);
      if (act === 'fwd') state.step = Math.min(60, state.step + 1);
      if (act === 'end') state.step = 60;
      if (act === 'play') {
        if (prefix === 'arena' && arena.playing) { stopPlay(); render(); return; }
        if (state.step >= 60) state.step = 0;
        if (prefix === 'arena') {
          arena.playing = true;
          arena.timer = setInterval(() => {
            arena.step = Math.min(60, arena.step + 1);
            if (arena.step >= 60) stopPlay();
            renderArena();
          }, 750);
        } else { // replay play: simple interval on its own state
          const t = setInterval(() => {
            replay.step = Math.min(60, replay.step + 1);
            if (replay.step >= 60) clearInterval(t);
            renderReplay();
          }, 750);
        }
      }
      render();
    };
  });
}

// ---------- 2 · Replay ----------
const replay = { a: 'taktik', b: 'falke', seed: '20261222', step: 38, log: null };
function renderReplay() {
  if (!replay.log || replay.log.seed !== String(replay.seed)
      || replay.log.bots[0].id !== replay.a || replay.log.bots[1].id !== replay.b) {
    replay.log = runDuel(findBot(replay.a), findBot(replay.b), replay.seed);
  }
  const log = replay.log, rows = flatRows(log);
  const nameOf = (id) => id ? esc((log.bots.find((x) => x.id === id) || {}).name || id) : '—';
  $('#screen-replay').innerHTML = `
    <div class="bar">
      <label>Bot A<select id="replay-a">${options(roster, replay.a)}</select></label>
      <label>Bot B<select id="replay-b">${options(roster, replay.b)}</select></label>
      <label>Seed<input type="text" id="replay-seed" value="${esc(replay.seed)}" size="12"></label>
      <button class="btn primary" id="replay-load">Open replay from seed</button>
      <span class="note">Same seed + same bots always rebuilds this exact log.<br>Final: ${esc(log.bots[0].name)} ${log.totals[log.bots[0].id]} — ${log.totals[log.bots[1].id]} ${esc(log.bots[1].name)}${log.winner ? ` · winner ${nameOf(log.winner)}` : ' · draw'}</span>
    </div>
    <div class="card" style="text-align:center;padding:6px 14px;margin-bottom:12px">
      <span class="note" style="letter-spacing:3px">SEED</span> <span class="bigseed">${esc(log.seed)}</span>
      <span class="note" style="letter-spacing:3px">&nbsp; LOG HASH</span> <span class="bigseed">${log.hash}</span>
    </div>
    ${stage(log, replay.step)}${controls(replay.step, 'replay')}
    <div class="scroll" style="margin-top:8px"><table>
      <tr><th>Leg·Order</th><th>Size</th><th>Ceiling</th><th>${esc(log.bots[0].name)} bid</th><th>${esc(log.bots[1].name)} bid</th>
      <th>Winner</th><th>Profit</th><th>Capacity A/B</th><th>Score A–B</th><th style="text-align:left">Why</th></tr>
      ${rows.map((r, i) => `<tr class="clickable${i + 1 === replay.step ? ' cur' : ''}" data-row="${i + 1}">
        <td>L${r.leg} #${r.order}</td><td>${r.size}u</td><td>${r.ceiling}</td>
        <td>${r.bidA === null ? 'pass' : r.bidA}</td><td>${r.bidB === null ? 'pass' : r.bidB}</td>
        <td>${nameOf(r.winner)}</td><td>${r.profit ? '+' + r.profit : '0'}</td>
        <td>${r.capA}/${r.capB}</td><td>${r.runA}–${r.runB}</td><td style="text-align:left">${esc(r.reason)}</td></tr>`).join('')}
    </table></div>`;
  $('#replay-a').onchange = (e) => { replay.a = e.target.value; replay.log = null; renderReplay(); };
  $('#replay-b').onchange = (e) => { replay.b = e.target.value; replay.log = null; renderReplay(); };
  $('#replay-load').onclick = () => { replay.seed = $('#replay-seed').value.trim() || '1'; replay.log = null; replay.step = 1; renderReplay(); };
  $('#screen-replay').querySelectorAll('[data-row]').forEach((tr) =>
    tr.onclick = () => { replay.step = Number(tr.dataset.row); renderReplay(); });
  bindControls('replay', replay, renderReplay);
}

// ---------- 3 · Leaderboard ----------
const league = { seed: '20261222' };
function renderLeague() {
  const { fixtures, standings } = runLeague(roster.slice(0, 6), league.seed);
  $('#screen-league').innerHTML = `
    <div class="bar"><label>League seed<input type="text" id="league-seed" value="${esc(league.seed)}" size="12"></label>
      <button class="btn primary" id="league-run">Run round-robin</button>
      <span class="note">6 bots · every pair in both seat orders = ${fixtures.length} duels · each duel 30 orders × 2 legs ·
      3 pts win / 1 draw · fixture seed = league seed + pairing, so seat order matters</span></div>
    <div class="cols">
      <div class="card"><h2>Standings</h2><table>
        <tr><th># Bot</th><th>P</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>For–Against</th></tr>
        ${standings.map((t, i) => `<tr${i === 0 ? ' class="cur"' : ''}><td><b style="color:${t.bot.color}">${i + 1}. ${esc(t.bot.name)}</b>
          <span class="note">${esc(t.bot.tag)}</span></td><td>${t.played}</td><td>${t.won}</td><td>${t.drawn}</td><td>${t.lost}</td>
          <td><b>${t.points}</b></td><td>${t.avgScore.toFixed(1)}</td><td>${t.scoreFor}–${t.scoreAgainst}</td></tr>`).join('')}
      </table>
      <div class="botgrid" style="grid-template-columns:1fr 1fr">
        ${standings.map((t) => `<div class="card"><b style="color:${t.bot.color}">${esc(t.bot.name)}</b>
          <div class="note">${esc(t.bot.blurb)}</div></div>`).join('')}
      </div></div>
      <div class="card"><h2>All ${fixtures.length} fixtures</h2><div class="scroll"><table>
        <tr><th>Fixture (seat order)</th><th>Score</th><th>Winner</th><th>Log hash</th></tr>
        ${fixtures.map((f) => `<tr><td>${esc(findBot(f.a).name)} vs ${esc(findBot(f.b).name)}</td>
          <td>${f.totals[f.a]}–${f.totals[f.b]}</td><td>${f.winner ? esc(findBot(f.winner).name) : 'draw'}</td>
          <td class="mono">${f.hash}</td></tr>`).join('')}
      </table></div></div>
    </div>`;
  $('#league-run').onclick = () => { league.seed = $('#league-seed').value.trim() || '1'; renderLeague(); };
}

// ---------- 4 · Version comparison ----------
const compare = { x: 'taktik-v1', y: 'taktik-v2', opps: ['sprint', 'marge', 'falke'], seed: 'cmp' };
function renderCompare() {
  const X = versionById(compare.x), Y = versionById(compare.y);
  const opponents = compare.opps.map(findBot);
  const seeds = [1, 2, 3].map((n) => `${compare.seed}-${n}`);
  const result = compareVersions(X, Y, opponents, seeds);
  const diff = result.yTotal - result.xTotal;
  $('#screen-compare').innerHTML = `
    <div class="bar">
      <label>Version X<select id="cmp-x">${options(BOT_VERSIONS, compare.x)}</select></label>
      <label>Version Y<select id="cmp-y">${options(BOT_VERSIONS, compare.y)}</select></label>
      ${compare.opps.map((o, i) => `<label>Opponent ${i + 1}<select id="cmp-opp-${i}">${options(roster, o)}</select></label>`).join('')}
      <label>Seed base<input type="text" id="cmp-seed" value="${esc(compare.seed)}" size="8"></label>
      <button class="btn primary" id="cmp-run">Compare on identical tasks</button>
      <span class="note">Same 3 opponents × same 3 seeds (${seeds.join(', ')}) = ${result.duels} duels per version</span>
    </div>
    <div class="card"><div class="vs">
      <div><div class="bottag">version X</div><div style="font-size:26px;font-weight:800;color:${X.color}">${esc(X.name)}</div>
        <div class="vstotal">${result.xTotal}</div><div class="note">total pts · ${result.xWins}/${result.duels} duels won</div></div>
      <div><div class="diff" style="color:${diff >= 0 ? 'var(--green)' : 'var(--red)'}">${diff >= 0 ? '+' : ''}${diff}</div>
        <div class="note">Y − X total<br>${result.changed.length} orders changed</div></div>
      <div><div class="bottag">version Y</div><div style="font-size:26px;font-weight:800;color:${Y.color}">${esc(Y.name)}</div>
        <div class="vstotal">${result.yTotal}</div><div class="note">total pts · ${result.yWins}/${result.duels} duels won</div></div>
    </div></div>
    <div class="cols" style="margin-top:14px">
      <div class="card"><h2>Per duel (identical seeds)</h2><table>
        <tr><th>Opponent · seed</th><th>${esc(X.name)}</th><th>${esc(Y.name)}</th><th>Δ</th></tr>
        ${result.runs.map((r) => `<tr><td>${esc(r.opponent.name)} · ${esc(r.seed)}</td>
          <td>${r.x.totals[X.id]} <span class="note">(opp ${r.x.totals[r.opponent.id]})</span></td>
          <td>${r.y.totals[Y.id]} <span class="note">(opp ${r.y.totals[r.opponent.id]})</span></td>
          <td>${r.y.totals[Y.id] - r.x.totals[X.id] >= 0 ? '+' : ''}${r.y.totals[Y.id] - r.x.totals[X.id]}</td></tr>`).join('')}
      </table><p class="note">${esc(X.name)}: ${esc(X.blurb || '')}<br>${esc(Y.name)}: ${esc(Y.blurb || '')}</p></div>
      <div class="card"><h2>Orders where the result changed (${result.changed.length})</h2>
        <div class="scroll"><table>
        <tr><th>Opponent · seed</th><th>Order</th><th>Size·Ceil</th><th>${esc(X.name)}</th><th>${esc(Y.name)}</th></tr>
        ${result.changed.map((c) => `<tr><td>${esc(c.opponent)} · ${esc(c.seed)}</td><td>L${c.leg} #${c.order}</td>
          <td>${c.size}u·${c.ceiling}</td><td>${esc(c.x)}</td><td>${esc(c.y)}</td></tr>`).join('')}
        </table></div></div>
    </div>`;
  $('#cmp-x').onchange = (e) => { compare.x = e.target.value; renderCompare(); };
  $('#cmp-y').onchange = (e) => { compare.y = e.target.value; renderCompare(); };
  compare.opps.forEach((_, i) => { $(`#cmp-opp-${i}`).onchange = (e) => { compare.opps[i] = e.target.value; renderCompare(); }; });
  $('#cmp-run').onclick = () => { compare.seed = $('#cmp-seed').value.trim() || 'cmp'; renderCompare(); };
}

// ---------- 5 · Developer ----------
function renderDev() {
  const log = arena.log || runDuel(findBot(arena.a), findBot(arena.b), arena.seed);
  $('#screen-dev').innerHTML = `
  <div class="cols">
    <div class="card"><h2>Bot interface</h2>
      <p class="note">A bot is a JavaScript function. On every order the engine calls it with only what
      that bot may see — the order and its own remaining capacity — and it returns one hidden integer
      bid, or <span class="mono">null</span> to pass. Lowest valid bid wins; equal bids go to seat 0.</p>
      <pre>// ${esc(BOT_INTERFACE)}
export function myBot(state) {
  const { size, ceiling, cost, capacity, ordersLeft } = state;
  if (capacity &lt; size) return null;          // cannot serve it
  if (ceiling - cost &lt; size) return null;    // margin too thin
  return cost + size;                        // 1 pt profit per unit
}
// Valid only when: cost &lt; bid &lt;= ceiling and capacity &gt;= size.
// Winner spends capacity, earns bid - cost. state.rng is a seeded
// PRNG stream (deterministic per seed + bot + leg) for random bots.</pre>
      <h2>Add your bot</h2>
      <label>Bot name<input type="text" id="custom-name" value="MyBot"></label>
      <textarea id="custom-code" rows="5">return state.ceiling - state.cost >= state.size * 2 ? state.cost + state.size : null;</textarea>
      <p><button class="btn primary" id="custom-add">Register bot (joins Arena/Replay/Compare pickers)</button>
      <span id="custom-msg" class="note"></span></p>
      <div class="botgrid" style="grid-template-columns:1fr 1fr">
        ${roster.map((b) => `<div class="card"><b style="color:${b.color || '#6fd3ff'}">${esc(b.name)}</b>
          <span class="note">${esc(b.tag || 'custom')}</span><div class="note">${esc(b.blurb || 'Registered on this page.')}</div></div>`).join('')}
      </div>
    </div>
    <div class="card"><h2>Duel log JSON — export / import</h2>
      <p class="note">Full log of the current arena duel (seed ${esc(log.seed)}, hash <span class="mono">${log.hash}</span>):
      seed, bots, 30 orders, both legs with every bid, status, winner, reason, capacity and score.</p>
      <textarea id="log-json" rows="14">${esc(exportDuelLogJson(log))}</textarea>
      <p><button class="btn" id="log-download">⬇ Download JSON</button>
      <button class="btn" id="log-copy">Copy</button>
      <button class="btn primary" id="log-import">Import &amp; open in Replay</button>
      <label style="display:inline-flex">or file<input type="file" id="log-file" accept=".json,application/json"></label></p>
      <p id="log-msg" class="note">Import recomputes the log hash and rejects a tampered or truncated log.</p>
    </div>
  </div>`;
  $('#log-download').onclick = () => downloadDuelLog(log);
  $('#log-copy').onclick = async () => { await navigator.clipboard.writeText($('#log-json').value); $('#log-msg').textContent = 'Copied.'; };
  const doImport = (text) => {
    try {
      const imported = importDuelLogJson(text);
      replay.log = imported; replay.seed = imported.seed;
      replay.a = imported.bots[0].id; replay.b = imported.bots[1].id; replay.step = 1;
      renderReplay(); showScreen('replay');
    } catch (err) { $('#log-msg').innerHTML = `<span class="bad">Import rejected: ${esc(err.message)}</span>`; }
  };
  $('#log-import').onclick = () => doImport($('#log-json').value);
  $('#log-file').onchange = async (e) => { if (e.target.files[0]) doImport(await e.target.files[0].text()); };
  $('#custom-add').onclick = () => {
    const name = $('#custom-name').value.trim() || 'MyBot';
    try {
      const fn = new Function('state', $('#custom-code').value);
      fn({ order: 1, ordersLeft: 30, leg: 1, seat: 0, size: 2, ceiling: 20, cost: 6, capacity: 24, rng: () => 0.5 });
      roster.push({ id: 'custom-' + roster.length, name, tag: 'custom bot', color: '#ffffff', bid: fn,
        blurb: 'Registered on the developer page.' });
      $('#custom-msg').innerHTML = `<span class="ok">${esc(name)} registered — pick it in the Arena.</span>`;
      renderArena(); renderDev();
    } catch (err) { $('#custom-msg').innerHTML = `<span class="bad">Bot code error: ${esc(err.message)}</span>`; }
  };
}

// ---------- tabs + screenshot states (?shot=arena|replay|league|compare) ----------
function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'screen-' + name));
}
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => showScreen(b.dataset.screen));

const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'arena') arena.step = 39;          // leg 2, order 9: Taktik takes the rich 5u order
if (shot === 'replay') replay.step = 38;        // equal bids 5–5, seat-0 priority decides
renderArena(); renderReplay(); renderLeague(); renderCompare(); renderDev();
if (shot) showScreen(shot === 'league' ? 'league' : shot);
