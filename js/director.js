// Dynamic Tension Director: samples telemetry, counter-adapts, and logs every adaptation.
import { ABILITIES } from './config.js';

const TAU = Math.PI * 2;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const BUILD_MSG = {
  Dash: 'DASH BUILD DETECTED — LANCER TELEGRAPHS TIGHTENED',
  Offense: 'CLOSE-RANGE BUILD DETECTED — ZONING UNITS DEPLOYED',
};

export function createDirector(g, C) {
  const log = [], cooldown = {};
  let clock = 0, camp = 0, wall = 0;

  const fire = (id, msg, act) => {
    if (g.time - (cooldown[id] ?? -1e9) < C.cooldown) return;
    cooldown[id] = g.time;
    act();
    log.push({ t: +g.time.toFixed(1), id, msg });
    g.banner(`DIRECTOR // ${msg}`);
  };

  return {
    log,
    update(dt) {
      const p = g.player, A = g.arena, b = g.beacon;
      const anchor = b ?? { x: A / 2, y: A / 2 };
      const d = dist(p, anchor);
      camp = d < C.campDist && (!b || d > b.r) ? camp + dt : 0;
      const edge = Math.min(p.x, p.y, A - p.x, A - p.y) < C.wall;
      wall += ((edge ? 1 : 0) - wall) * Math.min(1, dt / 6); // ~6s rolling share near walls

      if ((clock += dt) < C.interval) return;
      clock = 0;

      // Rule 1: anti-camp
      if (camp > C.campTime) fire('camp', `${b ? 'BEACON' : 'CENTER'} CAMPING DETECTED — DEPLOYING FLUSHERS`, () => {
        const a0 = g.rand() * TAU, r = (b?.r ?? 100) + 40;
        [a0, a0 + Math.PI].forEach(a => g.spawn('pulser', anchor.x + Math.cos(a) * r, anchor.y + Math.sin(a) * r));
        camp = 0;
      });

      // Rule 2: greed bait behind the nearest enemy
      if (p.hp === 1 && g.unbanked > 0 && g.enemies.length) fire('bait', 'HULL CRITICAL — HIGH-VALUE BAIT DEPLOYED', () => {
        const e = g.enemies.reduce((m, o) => (dist(o, p) < dist(m, p) ? o : m));
        const l = dist(e, p) || 1;
        g.spawnCache(e.x + (e.x - p.x) / l * 160, e.y + (e.y - p.y) / l * 160, true);
      });

      // Rule 3: twin lancers parallel to the wall being hugged
      if (wall > C.wallShare) fire('edge', 'EDGE KITING DETECTED — FLANK LANCERS ARMED', () => {
        const wx = p.x < A / 2 ? 70 : A - 70, wy = p.y < A / 2 ? 70 : A - 70;
        const horizontal = Math.min(p.y, A - p.y) < Math.min(p.x, A - p.x);
        [-300, 300].forEach(o => (horizontal ? g.spawn('lancer', p.x + o, wy) : g.spawn('lancer', wx, p.y + o)));
        wall = 0;
      });

      // Rule 4: counter the dominant build tag
      const tally = {};
      for (const [id, r] of Object.entries(g.ranks)) tally[ABILITIES[id].tag] = (tally[ABILITIES[id].tag] || 0) + r;
      const top = Object.keys(BUILD_MSG).sort((a, b) => (tally[b] || 0) - (tally[a] || 0))[0];
      if (tally[top] && g.counter !== top) fire('build', BUILD_MSG[top], () => (g.counter = top));
    },
  };
}
