# makefun-botarena-20261222

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rendyhermawan22222-source/makefun-botarena-20261222/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rendyhermawan22222-source/makefun-botarena-20261222/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BOTARENA — replayable sealed-bid duels for autonomous bots.** 6 deterministic
bots, 30 delivery orders × 2 legs (seats swapped), 24 capacity per leg,
step-through replay with seed + duel-log hash, a 30-duel round-robin league,
Taktik v1-vs-v2 version comparison on identical tasks, and a developer page
with the bot interface plus JSON log export/import. Static files, no build
step, no network requests.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 in desktop Chrome
# or serve game/ with any static HTTP server; game/index.html is the app
```

Screenshot states are reproducible: `?shot=arena`, `?shot=replay`,
`?shot=league`, `?shot=compare` (fixed seed 20261222, stepped to a fixed order).

## The discipline: sealed-bid delivery orders

- A duel is exactly **30 orders**; each needs **1–5 capacity units** and pays
  at most **8–28 points** (ceiling). Each bot starts each leg with **24 capacity**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid or pass.
- A bid is valid only if **cost < bid ≤ ceiling** (cost = 3 points/unit) and
  the bot has enough capacity. **Lowest valid bid wins**; equal bids go to the
  fixed **seat 0** priority (shown on screen). No valid bid → order unfilled.
- The winner spends the capacity and earns **profit = bid − 3×size**.
- The same 30 orders are played **twice with seats swapped** (capacity reset);
  higher total wins, equal totals draw.
- **Determinism:** same seed + same bots = identical duel log, verified by the
  12-hex log hash shown in the arena and replay.

## The 6 bots

| Bot | Strategy |
|---|---|
| Sprint | Bids cost+1/unit to win volume; burns capacity fast |
| Marge | Keeps ~50% of the headroom, passes thin orders |
| Taktik v2 | Adaptive: prices by capacity pressure, spends down late (v1 shipped too, for comparison) |
| Zufall-fix | Seeded PRNG bids across the range — same seed, same bids |
| Falke | Sniper: only strikes when headroom ≥ 2.3 points/unit |
| Tresor | Hoarder: guards capacity for the last ten orders, then spends cheap |

## Screens

1. **Arena** — pick bot A, bot B, seed; play/pause/step forward/back through
   all 60 orders with both bids, winner, capacity bars and running score.
2. **Replay** — reopen any duel from its seed, step every order, read why each
   order was won/lost (lower bid, seat-priority tie, pass, invalid, no
   capacity), click any log row to jump. Seed + log hash in large type.
3. **Leaderboard** — round-robin of all 6 bots, each pair in both seat
   orders = 30 duels, W/D/L, league points (3/1/0), average score, all fixtures.
4. **Version comparison** — version X vs Y (default Taktik v1 vs v2) against
   the same 3 opponents on the same 3 seeds: totals, per-duel diff, and every
   order whose result changed.
5. **Developer** — bot interface docs, register your own bot live, and JSON
   export/import of the full duel log (import recomputes and checks the hash).

## Bot interface — how to add a bot

A bot is a JavaScript function that receives the visible state and returns an
integer bid or `null` to pass:

```js
// bid({order, ordersLeft, leg, seat, size, ceiling, cost, capacity, rng})
//   -> integer bid | null
export function myBot(state) {
  const { size, ceiling, cost, capacity } = state;
  if (capacity < size) return null;        // cannot serve it
  if (ceiling - cost < size) return null;  // margin too thin
  return cost + size;                      // 1 pt profit per unit
}
```

`state.rng` is a seeded PRNG stream (deterministic per seed + bot + leg) for
randomised bots. To ship a bot permanently, add its function and a roster
entry in `game/src/bots.js`; to try one quickly, paste its body on the
Developer screen and register it — it joins the Arena/Replay/Compare pickers.

## Layout

- `game/index.html` — shell, styles, 5 screens (opens directly, no build step)
- `game/src/duel-engine.js` — deterministic engine: orders, legs, hash, league, version diff
- `game/src/bots.js` — bot interface, the 6 bots, Taktik v1/v2 versions
- `game/src/replay-log.js` — duel-log JSON export/import with hash validation
- `game/src/screens.js` — arena, replay, leaderboard, comparison, developer UI
- `main.ts` — Node 22 hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare (1280×800)

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
