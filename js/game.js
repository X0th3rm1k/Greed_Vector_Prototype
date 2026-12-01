// Core simulation + rendering: physics, enemy AI, abilities, juice.
import { CFG, ABILITIES } from './config.js';
import { createDirector } from './director.js';
import { sfx } from './audio.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGame(canvas, { rig, unlocked, rand, input, onBanner, onDraft, onEnd }) {
  const ctx = canvas.getContext('2d'), A = CFG.arena, R = CFG.playerR;
  const p = { x: A / 2, y: A / 2, vx: 0, vy: 0, dx: 1, dy: 0, hp: CFG.hp + rig.hull, shield: 0, inv: 0, dashT: 0, dashCd: 0, ghostT: 0, combo: 0, comboT: 0, boosts: [], emp: CFG.emp.every };
  const g = {
    state: 'play', time: 0, sector: 0, sectorT: 0, spawnT: CFG.spawn.first, unbanked: 0, hold: 0, beacon: null, ranks: {}, counter: null,
    player: p, arena: A, rand, maxHp: p.hp, holdTime: CFG.beacon.hold - 0.3 * rig.booster, banner: onBanner,
    enemies: [], shards: [], caches: [], rings: [], decoys: [], arcs: [], ghosts: [], fx: [], freeze: 0, shake: { x: 0, y: 0, m: 0 }, cam: { x: A / 2, y: A / 2 },
  };
  const rk = id => g.ranks[id] || 0, rr = (a, b) => a + rand() * (b - a);
  const director = createDirector(g, CFG.director);

  // ---- helpers (cosmetics use Math.random so the seeded stream stays deterministic) ----
  const burst = (x, y, color, n = 10, spd = 200) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = spd * (0.3 + Math.random() * 0.7);
      g.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, color });
    }
  };
  const text = (x, y, s, color) => g.fx.push({ x, y, vx: 0, vy: -55, life: 0.9, max: 0.9, s, color });
  const kick = (x, y, m) => (g.shake = { x, y, m });
  const setMode = (e, m) => { e.mode = m; e.t = 0; };

  g.spawn = (type, x, y) => g.enemies.push({ type, ...CFG.enemies[type], x: clamp(x, 20, A - 20), y: clamp(y, 20, A - 20), mode: 'chase', t: 0, stun: 0, hitCd: 0 });
  g.spawnCache = (x, y, gold) => g.caches.push({ x: clamp(x, 60, A - 60), y: clamp(y, 60, A - 60), prog: 0, gold, value: gold ? CFG.goldValue : CFG.cacheValue });
  const spawnLoot = () => {
    for (let i = 0; i < CFG.loot.shards; i++) g.shards.push({ x: rr(60, A - 60), y: rr(60, A - 60) });
    for (let i = 0; i < CFG.loot.caches; i++) g.spawnCache(rr(120, A - 120), rr(120, A - 120), false);
  };
  const spawnWave = () => {
    const s = g.sector, W = { swarmer: 70, lancer: 12 + 6 * s, pulser: (8 + 3 * s) * (g.counter === 'Offense' ? 3 : 1), hunter: s ? 4 : 0 };
    let n = rand() * Object.values(W).reduce((a, b) => a + b, 0);
    const type = Object.keys(W).find(k => (n -= W[k]) < 0), a = rand() * TAU;
    g.spawn(type, p.x + Math.cos(a) * 620, p.y + Math.sin(a) * 620);
  };

  const damage = (e, n) => {
    if (e.dead) return;
    e.hp -= n;
    if (e.hp > 0) return;
    e.dead = true;
    burst(e.x, e.y, e.color, 14, 240);
    if (e.type === 'hunter') { g.spawnCache(e.x, e.y, true); g.freeze = CFG.hitstop; kick(1, 0, 10); }
    if (rk('chainNova')) {
      const r = 45 + 25 * rk('chainNova');
      g.rings.push({ x: e.x, y: e.y, r: 5, speed: 300, max: r, hostile: false });
      for (const o of g.enemies) if (!o.dead && dist(o, e) < r) damage(o, 1);
    }
  };

  const finish = ok => {
    const mult = CFG.mult[Math.min(g.sector, 3)];
    g.state = 'over'; g.endT = ok ? 0.5 : 0.9;
    g.result = { ok, mult, banked: ok ? Math.floor(g.unbanked * mult) : 0, lost: ok ? 0 : g.unbanked, sector: g.sector + 1, time: g.time, log: director.log };
    if (ok) sfx.hum(); else burst(p.x, p.y, '#22d3ee', 40, 350);
  };

  const hurt = from => {
    if (p.inv > 0 || g.state !== 'play') return;
    p.inv = CFG.iframes; g.freeze = CFG.hitstop; sfx.hit();
    const a = Math.atan2(p.y - from.y, p.x - from.x);
    kick(Math.cos(a), Math.sin(a), 14); burst(p.x, p.y, '#22d3ee', 14);
    if (p.shield) p.shield--; else if (--p.hp <= 0) finish(false);
  };

  const dash = () => {
    p.dashT = CFG.dash.time; p.ghostT = 0; p.inv = Math.max(p.inv, CFG.dash.time); // i-frames
    p.dashCd = CFG.dash.cooldown * (1 - 0.15 * rig.thruster);
    sfx.dash();
    if (rk('phaseZap')) {
      g.enemies.filter(e => dist(e, p) < 300).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 1 + rk('phaseZap'))
        .forEach(e => { e.stun = 0.8; g.arcs.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, life: 0.2 }); });
    }
    if (rk('decoy')) g.decoys.push({ x: p.x, y: p.y, life: 2 + 0.5 * rk('decoy') });
  };

  const collect = () => {
    g.unbanked += CFG.shardValue; p.combo++; p.comboT = 1.2;
    sfx.pickup(p.combo); text(p.x, p.y - 14, `+${CFG.shardValue}`, '#fbbf24'); burst(p.x, p.y, '#fbbf24', 5, 120);
    if (rk('overdrive')) { p.boosts.push(1 + rk('overdrive')); if (p.boosts.length > 3) p.boosts.shift(); }
  };

  const draft = () => {
    const pool = Object.keys(ABILITIES).filter(id => rk(id) < 3 && unlocked(id)), picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
    if (!picks.length) return;
    g.state = 'draft'; sfx.levelUp();
    onDraft(picks.map(id => ({ id, rank: rk(id) + 1, ...ABILITIES[id] })), id => { g.ranks[id] = rk(id) + 1; g.state = 'play'; input.dash = false; });
  };

  const crack = c => {
    c.done = true; g.unbanked += c.value;
    sfx.crack(); kick(0, 1, 9); burst(c.x, c.y, '#fde047', 24, 260); text(c.x, c.y - 20, `+${c.value}`, '#fde047');
    if (rk('aegis')) p.shield = Math.min(rk('aegis'), p.shield + 1);
    draft();
  };

  const spawnBeacon = () => {
    const here = (p.x > A / 2 ? 1 : 0) + (p.y > A / 2 ? 2 : 0), open = [0, 1, 2, 3].filter(q => q !== here), q = open[Math.floor(rand() * open.length)];
    g.beacon = { x: (q % 2 ? A / 2 : 0) + rr(150, A / 2 - 150), y: (q > 1 ? A / 2 : 0) + rr(150, A / 2 - 150), r: CFG.beacon.r, life: CFG.beacon.life };
    g.hold = 0; sfx.hum();
  };

  const nextSector = () => {
    g.beacon = null; g.hold = 0; g.sector++; g.sectorT = 0;
    for (const e of g.enemies) if (e.type === 'hunter') { g.spawnCache(e.x, e.y, true); e.dead = true; } // avoided hunters drop loot
    spawnLoot();
    onBanner(`SECTOR ${g.sector + 1} // THREAT TIER UP — PAYOUT ×${CFG.mult[Math.min(g.sector, 3)]}`);
  };

  const saws = () => Array.from({ length: rk('orbitSaw') }, (_, i, { length }) => {
    const a = g.time * 4 + (i * TAU) / length;
    return { x: p.x + Math.cos(a) * 62, y: p.y + Math.sin(a) * 62, r: 10 };
  });

  // ---- simulation ----
  g.update = dt => {
    if (g.freeze > 0) return void (g.freeze -= dt); // hitstop
    if (g.state === 'draft') return;
    g.time += dt;
    g.shake.m -= g.shake.m * Math.min(1, 9 * dt);
    for (const f of g.fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; }
    for (const l of [g.arcs, g.ghosts, g.decoys]) for (const o of l) o.life -= dt;
    g.fx = g.fx.filter(f => f.life > 0); g.arcs = g.arcs.filter(o => o.life > 0);
    g.ghosts = g.ghosts.filter(o => o.life > 0); g.decoys = g.decoys.filter(o => o.life > 0);
    g.cam.x += (p.x - g.cam.x) * Math.min(1, 6 * dt); g.cam.y += (p.y - g.cam.y) * Math.min(1, 6 * dt);
    if (g.state === 'over') { if ((g.endT -= dt) <= 0 && !g.ended) { g.ended = true; onEnd(g.result); } return; }

    // player
    const il = Math.hypot(input.x, input.y), k = il > 1 ? 1 / il : 1;
    if (il > 0.1) { p.dx = input.x / il; p.dy = input.y / il; }
    if (input.dash) { input.dash = false; if (p.dashCd <= 0) dash(); }
    p.inv -= dt; p.dashCd -= dt; p.comboT -= dt; if (p.comboT <= 0) p.combo = 0;
    p.boosts = p.boosts.map(t => t - dt).filter(t => t > 0);
    if (p.dashT > 0) {
      p.dashT -= dt; p.vx = p.dx * CFG.dash.speed; p.vy = p.dy * CFG.dash.speed;
      if ((p.ghostT -= dt) <= 0) { g.ghosts.push({ x: p.x, y: p.y, life: 0.35, a: Math.atan2(p.dy, p.dx) }); p.ghostT = CFG.dash.time / CFG.dash.ghosts; }
    } else {
      const f = Math.exp(-CFG.friction * dt), top = CFG.speed * (1 + 0.15 * p.boosts.length);
      p.vx = (p.vx + input.x * k * CFG.accel * dt) * f; p.vy = (p.vy + input.y * k * CFG.accel * dt) * f;
      const v = Math.hypot(p.vx, p.vy);
      if (v > top) { const c = Math.max(top / v, 1 - 10 * dt); p.vx *= c; p.vy *= c; }
    }
    p.x = clamp(p.x + p.vx * dt, R, A - R); p.y = clamp(p.y + p.vy * dt, R, A - R);

    // abilities
    const blades = saws();
    if (rk('emp') && (p.emp -= dt) <= 0) {
      p.emp = CFG.emp.every - 0.6 * (rk('emp') - 1);
      g.rings.push({ x: p.x, y: p.y, r: 10, speed: 600, max: CFG.emp.radius, hostile: false });
      for (const e of g.enemies) if (dist(e, p) < CFG.emp.radius) {
        const l = dist(e, p) || 1; e.x += (e.x - p.x) / l * CFG.emp.push; e.y += (e.y - p.y) / l * CFG.emp.push;
        if (e.mode === 'aim') setMode(e, 'rest');
      }
    }
    g.rings = g.rings.filter(r => {
      r.r += r.speed * dt;
      if (r.hostile && Math.abs(dist(r, p) - r.r) < 10 + R) hurt(r);
      return r.r < r.max;
    });

    // enemies
    const L = CFG.lancer, ramp = 1 + CFG.spawn.speedRamp * g.sector;
    for (const e of g.enemies) {
      e.t += dt; e.hitCd -= dt; e.stun -= dt;
      const tgt = g.decoys.find(o => dist(o, e) < 420) || p;
      const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy) || 1, spd = e.speed * ramp;
      if (e.stun <= 0) {
        if (e.type === 'lancer') {
          if (e.mode === 'chase') { e.x += dx / d * spd * dt; e.y += dy / d * spd * dt; if (d < L.range) setMode(e, 'aim'); }
          else if (e.mode === 'aim') {
            const lead = g.counter === 'Dash' && tgt === p ? 0.35 : 0;
            if (e.t < L.telegraph - 0.2) e.ang = Math.atan2(dy + p.vy * lead, dx + p.vx * lead);
            if (e.t >= L.telegraph) setMode(e, 'lunge');
          } else if (e.mode === 'lunge') {
            e.x += Math.cos(e.ang) * L.lunge * dt; e.y += Math.sin(e.ang) * L.lunge * dt;
            if (e.t > L.lungeTime) setMode(e, 'rest');
          } else if (e.t > L.rest) setMode(e, 'chase');
        } else if (e.type === 'pulser') {
          if (d > CFG.pulser.keep) { e.x += dx / d * spd * dt; e.y += dy / d * spd * dt; }
          e.ring ??= CFG.pulser.every;
          if ((e.ring -= dt) <= 0) { e.ring = CFG.pulser.every; g.rings.push({ x: e.x, y: e.y, r: 10, speed: CFG.pulser.speed, max: CFG.pulser.max, hostile: true }); }
        } else { e.x += dx / d * spd * dt; e.y += dy / d * spd * dt; }
      }
      e.x = clamp(e.x, 10, A - 10); e.y = clamp(e.y, 10, A - 10);
      for (const b of blades) if (e.hitCd <= 0 && dist(e, b) < e.r + b.r) { damage(e, 1); e.hitCd = 0.35; burst(b.x, b.y, '#a5f3fc', 4, 150); }
      if (dist(e, p) < e.r + R) {
        if (p.dashT > 0 && e.hitCd <= 0) { damage(e, 1); e.hitCd = 0.3; }
        else if (e.type !== 'lancer' || e.mode === 'lunge') { hurt(e); if (e.type === 'swarmer') damage(e, 9); }
      }
    }
    g.enemies = g.enemies.filter(e => !e.dead);

    // shards (magnet pull) and caches (capture rings)
    const pickup = CFG.shardR * (1 + 0.3 * rig.magnet);
    g.shards = g.shards.filter(s => {
      const d = dist(s, p);
      if (d < R + 6) { collect(); return false; }
      if ((s.pulled = d < pickup)) { s.x += (p.x - s.x) / d * 450 * dt; s.y += (p.y - s.y) / d * 450 * dt; }
      return true;
    });
    for (const c of g.caches) {
      if (dist(c, p) < CFG.cacheR) {
        const sip = rk('siphon');
        c.prog += dt * (1 + sip);
        if (sip) for (const e of g.enemies) if (dist(e, c) < 150) damage(e, dt * sip);
        if (c.prog >= CFG.crackTime) { crack(c); break; }
      } else c.prog = Math.max(0, c.prog - dt * 0.5);
    }
    g.caches = g.caches.filter(c => !c.done);

    // beacon / sectors
    g.sectorT += dt;
    if (!g.beacon && g.sectorT >= CFG.beacon.every) spawnBeacon();
    if (g.beacon) {
      g.hold = clamp(g.hold + (dist(g.beacon, p) < g.beacon.r ? dt : -2 * dt), 0, g.holdTime);
      if (g.hold >= g.holdTime) return finish(true);
      if ((g.beacon.life -= dt) <= 0) nextSector();
    }

    if ((g.spawnT -= dt) <= 0 && g.enemies.length < CFG.spawn.max + CFG.spawn.perSector * g.sector) {
      spawnWave(); g.spawnT = CFG.spawn.every / (1 + CFG.spawn.ramp * g.sector);
    }
    director.update(dt);
  };
  spawnLoot();

  // ---- rendering ----
  const poly = (x, y, r, n, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.lineTo(x + Math.cos(rot + (i * TAU) / n) * r, y + Math.sin(rot + (i * TAU) / n) * r);
    ctx.closePath();
  };
  const shape = (x, y, r, n, rot, color) => { poly(x, y, r, n, rot); ctx.fillStyle = color + '33'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke(); };
  const ring = (x, y, r, color, w, a = 1, end = TAU) => {
    ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + end);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); ctx.globalAlpha = 1;
  };
  const line = (x1, y1, x2, y2, color, w, a = 1) => {
    ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1;
  };

  g.draw = () => {
    const W = canvas.width, H = canvas.height, s = Math.sqrt(W * H) / CFG.viewSize, vw = W / s, vh = H / s, u = W / innerWidth;
    const cx = vw < A + 240 ? clamp(g.cam.x, vw / 2 - 120, A - vw / 2 + 120) : A / 2;
    const cy = vh < A + 240 ? clamp(g.cam.y, vh / 2 - 120, A - vh / 2 + 120) : A / 2;
    const sh = Math.sin(g.time * 80) * g.shake.m;
    const tx = W / 2 - (cx + g.shake.x * sh) * s, ty = H / 2 - (cy + g.shake.y * sh) * s;

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0B0F19'; ctx.fillRect(0, 0, W, H);
    for (const [step, f, a] of [[160, 0.5, 0.05], [100, 1, 0.07]]) { // parallax grid layers
      const st = step * s;
      ctx.strokeStyle = `rgba(148,163,184,${a})`; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = (((W / 2 - cx * f * s) % st) + st) % st; x < W; x += st) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = (((H / 2 - cy * f * s) % st) + st) % st; y < H; y += st) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
    }

    ctx.setTransform(s, 0, 0, s, tx, ty);
    ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(0, 0, A, A);
    ctx.shadowColor = '#818cf8'; ctx.shadowBlur = 18; ring(0, 0, 0, '#000', 0); ctx.strokeStyle = '#818cf8'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, A, A); ctx.shadowBlur = 0;

    const b = g.beacon;
    if (b) {
      ctx.fillStyle = 'rgba(52,211,153,0.08)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      ring(b.x, b.y, b.r * (1 + 0.04 * Math.sin(g.time * 6)), '#34d399', 4, 0.9);
      if (g.hold > 0) ring(b.x, b.y, b.r - 10, '#6ee7b7', 8, 1, (TAU * g.hold) / g.holdTime);
    }
    for (const c of g.caches) {
      const col = c.gold ? '#fde047' : '#f59e0b';
      ring(c.x, c.y, CFG.cacheR, col, 2, 0.5);
      if (c.prog > 0) ring(c.x, c.y, CFG.cacheR, col, 6, 1, (TAU * c.prog) / CFG.crackTime);
      shape(c.x, c.y, c.gold ? 17 : 12, 4, Math.PI / 4, col);
    }
    for (const sd of g.shards) {
      if (sd.pulled) line(sd.x, sd.y, p.x, p.y, '#fbbf24', 1.5, 0.3 + 0.3 * Math.sin(g.time * 25)); // magnet tether
      shape(sd.x, sd.y, 5, 4, 0, '#fbbf24');
    }
    for (const r of g.rings) ring(r.x, r.y, r.r, r.hostile ? '#fb923c' : '#22d3ee', r.hostile ? 5 : 3, 1 - r.r / r.max * 0.6);
    for (const d of g.decoys) { ring(d.x, d.y, 16, '#67e8f9', 2, 0.6); shape(d.x, d.y, 8, 3, -Math.PI / 2, '#67e8f9'); }
    for (const e of g.enemies) {
      if (e.mode === 'aim') line(e.x, e.y, e.x + Math.cos(e.ang) * 1400, e.y + Math.sin(e.ang) * 1400, '#ef4444', 2, 0.25 + 0.6 * (e.t / CFG.lancer.telegraph));
      ctx.globalAlpha = e.stun > 0 ? 0.45 : 1;
      shape(e.x, e.y, e.r, e.sides, e.type === 'swarmer' ? Math.atan2(p.y - e.y, p.x - e.x) : 0, e.color);
      ctx.globalAlpha = 1;
    }
    for (const gh of g.ghosts) { ctx.globalAlpha = (gh.life / 0.35) * 0.4; shape(gh.x, gh.y, R + 2, 3, gh.a, '#22d3ee'); }
    ctx.globalAlpha = 1;
    for (const bl of saws()) shape(bl.x, bl.y, bl.r, 6, g.time * 12, '#a5f3fc');
    for (const a of g.arcs) {
      ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(a.x1, a.y1);
      for (let i = 1; i < 5; i++) ctx.lineTo(a.x1 + (a.x2 - a.x1) * i / 5 + (Math.random() - 0.5) * 22, a.y1 + (a.y2 - a.y1) * i / 5 + (Math.random() - 0.5) * 22);
      ctx.lineTo(a.x2, a.y2); ctx.stroke();
    }
    if (!(g.state === 'over' && !g.result.ok)) {
      ctx.globalAlpha = p.inv > 0 && Math.floor(g.time * 20) % 2 ? 0.4 : 1;
      shape(p.x, p.y, R + 3, 3, Math.atan2(p.dy, p.dx), '#22d3ee');
      if (p.shield) ring(p.x, p.y, 20, '#93c5fd', 2);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'center'; ctx.font = 'bold 16px ui-monospace, monospace';
    for (const f of g.fx) {
      ctx.globalAlpha = f.life / f.max; ctx.fillStyle = f.color;
      if (f.s) ctx.fillText(f.s, f.x, f.y); else ctx.fillRect(f.x - 2, f.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // screen-space overlays: beacon edge arrow + thumb-stick
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (b) {
      const bx = tx + b.x * s, by = ty + b.y * s;
      if (bx < 0 || bx > W || by < 0 || by > H) {
        const m = 36 * u, a = Math.atan2(by - H / 2, bx - W / 2);
        poly(clamp(bx, m, W - m), clamp(by, m, H - m), 14 * u, 3, a); ctx.fillStyle = '#34d399'; ctx.fill();
      }
    }
    if (input.stick) {
      const st = input.stick;
      ctx.globalAlpha = 0.3; ctx.strokeStyle = ctx.fillStyle = '#22d3ee'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(st.x0, st.y0, st.r, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(st.x0 + clamp(input.x, -1, 1) * st.r, st.y0 + clamp(input.y, -1, 1) * st.r, 14 * u, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  return g;
}
