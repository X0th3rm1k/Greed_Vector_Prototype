// localStorage persistence, contracts, and the daily seeded PRNG.
import { CFG } from './config.js';

const KEY = 'greedVector.v1';
const fresh = () => ({ salvage: 0, earned: 0, seen: false, rig: { hull: 0, thruster: 0, magnet: 0, booster: 0 }, done: {}, dailyBest: {} });
const read = () => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh(); } };

export let save = read();
export const persist = () => localStorage.setItem(KEY, JSON.stringify(save));
export const reset = () => { save = fresh(); persist(); };

export const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
export const seedOf = str => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
export const mulberry = a => () => {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Blueprints unlock from lifetime salvage earned; non-blueprint abilities are always available.
export const unlocked = id => !(id in CFG.blueprints) || save.earned >= CFG.blueprints[id];

export const buy = key => {
  const cost = CFG.rig[key].costs[save.rig[key]];
  if (cost === undefined || save.salvage < cost) return;
  save.salvage -= cost; save.rig[key]++; persist();
};

// Banks the run, auto-claims contracts, records the daily best. Returns the contracts cleared.
export const settle = (run, date) => {
  const claimed = CFG.contracts.filter(c => !save.done[c.id] && c.test(run));
  claimed.forEach(c => (save.done[c.id] = true));
  const gain = run.banked + claimed.reduce((n, c) => n + c.reward, 0);
  save.salvage += gain; save.earned += gain;
  if (date) save.dailyBest[date] = Math.max(save.dailyBest[date] || 0, run.banked);
  persist();
  return claimed;
};
