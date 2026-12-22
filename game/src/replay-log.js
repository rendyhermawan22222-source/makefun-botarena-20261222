// Duel-log JSON export and import for the developer page: a full log carries
// seed, bots, orders, both legs with every bid, totals, winner and its hash.
import { duelLogHash } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

// Parse and validate an imported log; recomputes the hash so a tampered or
// truncated log is rejected instead of replayed.
export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { throw new Error('not valid JSON'); }
  if (log.format !== 'botarena-duel/v1') throw new Error('format must be botarena-duel/v1');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('log needs exactly 2 legs');
  for (const leg of log.legs) {
    if (!Array.isArray(leg.rows) || leg.rows.length !== 30) throw new Error('each leg needs 30 orders');
  }
  if (!Array.isArray(log.bots) || log.bots.length !== 2) throw new Error('log needs 2 bots');
  const actual = duelLogHash(log);
  if (log.hash !== actual) throw new Error(`hash mismatch: log says ${log.hash}, recomputed ${actual}`);
  return log;
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
