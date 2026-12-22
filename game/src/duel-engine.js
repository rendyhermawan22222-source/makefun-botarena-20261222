// BotArena duel engine: 30 sealed-bid delivery orders, played twice with seats
// swapped. Pure and deterministic — same seed + same bots = identical duel log.
export const RULES = { orders: 30, sizeMin: 1, sizeMax: 5, ceilingMin: 8, ceilingMax: 28,
  startCapacity: 24, costPerUnit: 3, seatPriority: 0 }; // seat 0 wins equal bids, always

// String seed -> 32-bit hash (xmur3-style), then mulberry32 PRNG stream.
export function seedHash(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
}
export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function rngFor(seed, stream) { return mulberry32(seedHash(String(seed) + '::' + stream)()); }

// The 30 orders of a seed: size 1-5 capacity units, ceiling 8-28 points.
export function ordersForSeed(seed) {
  const rng = rngFor(seed, 'orders');
  return Array.from({ length: RULES.orders }, (_, i) => {
    const size = RULES.sizeMin + Math.floor(rng() * (RULES.sizeMax - RULES.sizeMin + 1));
    // Ceiling scales loosely with size (still always 8-28): some orders are
    // rich, some are below cost and nobody can profitably take them.
    const raw = Math.round(size * (2.7 + rng() * 4.3) + rng() * 3);
    return { order: i + 1, size,
      ceiling: Math.max(RULES.ceilingMin, Math.min(RULES.ceilingMax, raw)) };
  });
}

// Why a single bid counts or not: 'valid' | 'pass' | 'invalid: …' | 'no capacity'.
export function bidStatus(bid, order, capacity) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'invalid: not an integer';
  if (capacity < order.size) return 'no capacity';
  if (bid <= RULES.costPerUnit * order.size) return 'invalid: at or below cost';
  if (bid > order.ceiling) return 'invalid: above ceiling';
  return 'valid';
}

// Play one leg: seat0 bot has fixed priority on equal bids. Capacity resets to 24.
export function playLeg(seed, leg, seatBots) {
  const orders = ordersForSeed(seed);
  const capacity = [RULES.startCapacity, RULES.startCapacity];
  const score = [0, 0];
  const rngs = seatBots.map((bot) => rngFor(seed, `bot:${bot.id}:leg${leg}`));
  const rows = orders.map((order, i) => {
    const cost = RULES.costPerUnit * order.size;
    const bids = seatBots.map((bot, seat) => {
      const raw = bot.bid({ order: order.order, ordersLeft: RULES.orders - i, leg, seat,
        size: order.size, ceiling: order.ceiling, cost, capacity: capacity[seat], rng: rngs[seat] });
      return raw === undefined ? null : raw;
    });
    const status = bids.map((bid, seat) => bidStatus(bid, order, capacity[seat]));
    const valid = status.map((s) => s === 'valid');
    let winnerSeat = null, reason;
    if (valid[0] && valid[1]) {
      if (bids[0] === bids[1]) { winnerSeat = RULES.seatPriority; reason = `equal bids ${bids[0]} — seat ${RULES.seatPriority} priority wins`; }
      else { winnerSeat = bids[0] < bids[1] ? 0 : 1; reason = `lower valid bid ${bids[winnerSeat]} beats ${bids[1 - winnerSeat]}`; }
    } else if (valid[0] || valid[1]) {
      winnerSeat = valid[0] ? 0 : 1;
      reason = `only valid bid (${seatBots[1 - winnerSeat].name}: ${status[1 - winnerSeat]})`;
    } else {
      reason = status[0] === 'pass' && status[1] === 'pass' ? 'both passed — order unfilled'
        : `no valid bid (${status[0]} / ${status[1]}) — order unfilled`;
    }
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    return { leg, order: order.order, size: order.size, ceiling: order.ceiling, cost,
      seats: seatBots.map((b) => b.id), bids, status, winnerSeat,
      winner: winnerSeat === null ? null : seatBots[winnerSeat].id, reason, profit,
      capacityAfter: [...capacity], scoreAfter: [...score] };
  });
  return { leg, seats: seatBots.map((b) => b.id), rows, legScore: score };
}

// Full duel: the same 30 orders twice, seats swapped, capacity reset each leg.
// Higher total wins; equal totals draw. Returns the complete replayable log.
export function runDuel(botA, botB, seed) {
  const legs = [playLeg(seed, 1, [botA, botB]), playLeg(seed, 2, [botB, botA])];
  const totals = {
    [botA.id]: legs[0].legScore[0] + legs[1].legScore[1],
    [botB.id]: legs[0].legScore[1] + legs[1].legScore[0],
  };
  const winner = totals[botA.id] === totals[botB.id] ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = { format: 'botarena-duel/v1', seed: String(seed),
    bots: [{ id: botA.id, name: botA.name }, { id: botB.id, name: botB.name }],
    rules: { ...RULES }, orders: ordersForSeed(seed), legs, totals, winner };
  log.hash = duelLogHash(log);
  return log;
}

// Short stable hash of the canonical duel log (FNV-1a over the JSON, 12 hex chars).
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ (text.charCodeAt(i) + i), 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

// Flat 60-row view (leg 1 orders 1-30, then leg 2) with running duel totals.
export function flatRows(log) {
  const [a, b] = log.bots.map((x) => x.id);
  let runA = 0, runB = 0;
  return log.legs.flatMap((leg) => leg.rows.map((row) => {
    if (row.winner === a) runA += row.profit;
    if (row.winner === b) runB += row.profit;
    const seatOf = (id) => leg.seats.indexOf(id);
    return { ...row, bidA: row.bids[seatOf(a)], bidB: row.bids[seatOf(b)],
      statusA: row.status[seatOf(a)], statusB: row.status[seatOf(b)],
      capA: row.capacityAfter[seatOf(a)], capB: row.capacityAfter[seatOf(b)],
      runA, runB };
  }));
}

// Round-robin league: every pair, both seat orders (fixture seed differs per
// seat order), 3 points per win, 1 per draw, average duel score.
export function runLeague(bots, seed) {
  const table = new Map(bots.map((b) => [b.id, { bot: b, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0, scoreAgainst: 0 }]));
  const fixtures = [];
  for (let i = 0; i < bots.length; i++) for (let j = 0; j < bots.length; j++) {
    if (i === j) continue;
    const fixtureSeed = `${seed}-${bots[i].id}-vs-${bots[j].id}`;
    const duel = runDuel(bots[i], bots[j], fixtureSeed);
    fixtures.push({ a: bots[i].id, b: bots[j].id, seed: fixtureSeed, totals: duel.totals, winner: duel.winner, hash: duel.hash });
    for (const [me, opp] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
      const t = table.get(me.id);
      t.played++; t.scoreFor += duel.totals[me.id]; t.scoreAgainst += duel.totals[opp.id];
      if (duel.winner === null) { t.drawn++; t.points += 1; }
      else if (duel.winner === me.id) { t.won++; t.points += 3; }
      else t.lost++;
    }
  }
  const standings = [...table.values()]
    .map((t) => ({ ...t, avgScore: t.scoreFor / t.played }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
  return { seed: String(seed), fixtures, standings };
}

// Version comparison: X and Y face the same opponents on the same seeds;
// list every order whose winner or profit changed between the versions.
export function compareVersions(versionX, versionY, opponents, seeds) {
  const runs = opponents.flatMap((opp) => seeds.map((seed) => {
    const x = runDuel(versionX, opp, seed);
    const y = runDuel(versionY, opp, seed);
    const rowsX = flatRows(x), rowsY = flatRows(y);
    const changed = [];
    rowsX.forEach((rx, k) => {
      const ry = rowsY[k];
      const xWon = rx.winner === versionX.id, yWon = ry.winner === versionY.id;
      if (xWon !== yWon || (xWon && rx.profit !== ry.profit)) {
        changed.push({ opponent: opp.name, seed: String(seed), leg: rx.leg, order: rx.order,
          size: rx.size, ceiling: rx.ceiling,
          x: xWon ? `won +${rx.profit}` : rx.winner ? 'lost' : 'unfilled',
          y: yWon ? `won +${ry.profit}` : ry.winner ? 'lost' : 'unfilled' });
      }
    });
    return { opponent: opp, seed: String(seed), x, y, changed };
  }));
  const sum = (key, id) => runs.reduce((s, r) => s + r[key].totals[id], 0);
  const wins = (key, id) => runs.filter((r) => r[key].winner === id).length;
  return { runs, changed: runs.flatMap((r) => r.changed),
    xTotal: sum('x', versionX.id), yTotal: sum('y', versionY.id),
    xWins: wins('x', versionX.id), yWins: wins('y', versionY.id), duels: runs.length };
}
