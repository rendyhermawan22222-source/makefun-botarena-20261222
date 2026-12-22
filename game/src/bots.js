// BotArena bot interface: a bot is a function bid(state) -> integer bid | null (pass).
// state = { order, ordersLeft, leg, seat, size, ceiling, cost, capacity, rng }
// A bid is valid only when cost < bid <= ceiling and capacity >= size.
export const BOT_INTERFACE = 'bid({order, ordersLeft, leg, seat, size, ceiling, cost, capacity, rng}) -> integer | null';

const clampBid = (state, bid) => {
  if (state.capacity < state.size) return null;
  if (bid <= state.cost) return null;
  return Math.min(bid, state.ceiling);
};
// Profit per capacity unit the ceiling would allow on this order.
const headroomPerUnit = (s) => (s.ceiling - s.cost) / s.size;

// Sprint: bids the minimum profitable price to win volume, whatever the ceiling.
export function sprintBot(state) {
  return clampBid(state, state.cost + state.size);
}
// Marge: bids for margin — keeps about two thirds of the headroom, passes thin orders.
export function margeBot(state) {
  if (headroomPerUnit(state) < 1.1) return null;
  return clampBid(state, state.cost + Math.max(2, Math.round((state.ceiling - state.cost) * 0.5)));
}
// Taktik v1 (old version, kept for the version comparison): fixed 2 points margin per unit.
export function taktikV1Bot(state) {
  if (headroomPerUnit(state) < 2) return null;
  return clampBid(state, state.cost + 2 * state.size);
}
// Taktik v2: adapts margin to capacity pressure — selective while capacity is scarce
// relative to orders left, cheaper near the end so no capacity is stranded.
export function taktikV2Bot(state) {
  const pressure = state.capacity / Math.max(1, state.ordersLeft); // units it can spend per order
  const late = state.ordersLeft <= 6;
  const wantPerUnit = late ? 1.1 : pressure > 1.6 ? 1.5 : pressure > 1.0 ? 2.0 : 2.6;
  if (headroomPerUnit(state) < wantPerUnit * 0.72) return null;
  const margin = Math.max(1, Math.round(state.size * wantPerUnit));
  return clampBid(state, state.cost + margin);
}
// Zufall-fix: seeded pseudo-random bids from the engine rng — same seed, same bids.
export function zufallFixBot(state) {
  if (state.capacity < state.size || state.ceiling <= state.cost) return null;
  if (state.rng() < 0.14) return null;
  const span = state.ceiling - state.cost;
  return state.cost + 1 + Math.floor(state.rng() * span);
}
// Falke (sniper): ignores ordinary orders, strikes only when the ceiling pays
// at least 2.3 points of headroom per unit, then bids hard to take it.
export function falkeSniperBot(state) {
  if (headroomPerUnit(state) < 2.3) return null;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(state.size * 1.1)));
}
// Tresor (hoarder): guards capacity for the endgame; only exceptional orders
// tempt it early, then it spends everything down in the last ten orders.
export function tresorHoarderBot(state) {
  const exceptional = headroomPerUnit(state) >= 3.4;
  if (state.ordersLeft > 10 && !exceptional) return null;
  if (headroomPerUnit(state) < 0.8 && state.ordersLeft > 3) return null;
  return clampBid(state, state.cost + (exceptional ? Math.ceil(state.size * 1.4) : 1));
}

export const BOTS = [
  { id: 'sprint', name: 'Sprint', tag: 'volume', color: '#ffb454', bid: sprintBot,
    blurb: 'Bids cost+1 to win almost every order it can serve. Burns capacity fast.' },
  { id: 'marge', name: 'Marge', tag: 'margin', color: '#7ee2a8', bid: margeBot,
    blurb: 'Keeps ~50% of the headroom and passes thin orders. Wins rarely, earns well.' },
  { id: 'taktik', name: 'Taktik v2', tag: 'adaptive', color: '#6fd3ff', bid: taktikV2Bot,
    blurb: 'Prices by capacity pressure: selective early, spends down late.' },
  { id: 'zufall', name: 'Zufall-fix', tag: 'seeded random', color: '#e58cff', bid: zufallFixBot,
    blurb: 'Seeded PRNG bids across the whole range. Deterministic per seed.' },
  { id: 'falke', name: 'Falke', tag: 'sniper', color: '#ff7a7a', bid: falkeSniperBot,
    blurb: 'Waits for rich ceilings (headroom ≥ 2.3/unit), then bids to take them.' },
  { id: 'tresor', name: 'Tresor', tag: 'endgame hoarder', color: '#ffe066', bid: tresorHoarderBot,
    blurb: 'Hoards all 24 capacity for the last ten orders, then spends it cheap.' },
];

// Selectable versions for the comparison screen: Taktik ships v1 and v2.
export const BOT_VERSIONS = [
  { id: 'taktik-v1', name: 'Taktik v1', color: '#3f8fb8', bid: taktikV1Bot,
    blurb: 'Fixed 2 points margin per unit, passes below that.' },
  { id: 'taktik-v2', name: 'Taktik v2', color: '#6fd3ff', bid: taktikV2Bot,
    blurb: 'Adaptive capacity-pressure pricing (current roster bot).' },
  ...BOTS.filter((b) => b.id !== 'taktik').map((b) => ({ ...b, id: b.id + '-v1', name: b.name + ' (roster)' })),
];

export function botById(id) { return BOTS.find((b) => b.id === id) || BOTS[0]; }
export function versionById(id) { return BOT_VERSIONS.find((b) => b.id === id) || BOT_VERSIONS[1]; }
