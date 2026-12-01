// UI state machine: binds input + the canvas loop to the DOM overlays.
import { CFG, ABILITIES } from './config.js';
import * as meta from './meta.js';
import { createGame } from './game.js';
import { toggleMute } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('c'), input = { x: 0, y: 0, dash: false, stick: null }, keys = new Set(), pv = { x: 0, y: 0 };
const btn = 'px-3 py-1 border border-cyan-400/60 text-cyan-300 hover:bg-cyan-400/10 disabled:opacity-30 disabled:hover:bg-transparent';
let game, lastRun, lastTap = 0, bannerT, prev = performance.now();

// ---- canvas sizing (no stretching: the game derives its scale from the pixel area) ----
const resize = () => { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; };
addEventListener('resize', resize); resize();

// ---- input ----
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'shift') input.dash = true;
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  keys.add(k);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (e.button === 2) return void (input.dash = true);
  const k = canvas.width / innerWidth, now = performance.now();
  if (e.pointerType === 'touch' && now - lastTap < 300) input.dash = true; // double-tap
  lastTap = now;
  canvas.setPointerCapture(e.pointerId);
  input.stick = { x0: e.clientX * k, y0: e.clientY * k, r: 60 * k, id: e.pointerId };
});
canvas.addEventListener('pointermove', e => {
  const st = input.stick;
  if (!st || e.pointerId !== st.id) return;
  const dx = e.clientX * (canvas.width / innerWidth) - st.x0, dy = e.clientY * (canvas.width / innerWidth) - st.y0, l = Math.hypot(dx, dy) || 1, m = Math.min(1, l / st.r);
  pv.x = (dx / l) * m; pv.y = (dy / l) * m;
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { input.stick = null; pv.x = pv.y = 0; });
$('dashbtn').addEventListener('pointerdown', e => { e.stopPropagation(); input.dash = true; });
if (matchMedia('(pointer: coarse)').matches) $('dashbtn').classList.remove('hidden');
$('mute').onclick = e => (e.target.textContent = toggleMute() ? '🔇' : '🔊');

// ---- overlays ----
const show = (id, on) => $(id).classList.toggle('hidden', !on);

const banner = msg => {
  const el = $('banner');
  el.textContent = msg; el.style.opacity = 1;
  clearTimeout(bannerT); bannerT = setTimeout(() => (el.style.opacity = 0), 3000);
};

const showDraft = (cards, pick) => {
  $('cards').innerHTML = cards.map(c => `<button data-id="${c.id}" class="w-64 text-left p-3 border border-cyan-400/50 bg-slate-900 hover:bg-slate-800">
    <div class="text-2xl text-cyan-300">${c.icon}</div><div class="text-slate-100">${c.name} <span class="text-amber-400">Rank ${c.rank}</span></div>
    <div class="text-xs text-slate-400 my-1">${c.desc}</div><div class="text-xs text-emerald-400">${c.tag}</div></button>`).join('');
  $('cards').onclick = e => {
    const b = e.target.closest('button');
    if (b) { show('draft', false); pick(b.dataset.id); }
  };
  show('draft', true);
};

const start = daily => {
  const date = meta.today();
  game = createGame(canvas, {
    rig: meta.save.rig, unlocked: meta.unlocked, input, onBanner: banner, onDraft: showDraft,
    rand: daily ? meta.mulberry(meta.seedOf(date)) : Math.random,
    onEnd: run => {
      lastRun = { run, claimed: meta.settle(run, daily && date) };
      show('hud', false); renderHangar();
    },
  });
  input.dash = false;
  show('hangar', false); show('hud', true); show('howto', !meta.save.seen);
};

const bar = (v, max) => `<div class="h-2 bg-slate-800"><div class="h-full bg-amber-400" style="width:${Math.min(100, (v / max) * 100)}%"></div></div>`;

const summary = ({ run: r, claimed }) => `<div class="border ${r.ok ? 'border-emerald-500/60' : 'border-red-500/60'} p-3 space-y-1">
  <div class="text-lg ${r.ok ? 'text-emerald-400' : 'text-red-400'}">${r.ok ? `Extracted +${r.banked} salvage (×${r.mult})` : `Rig destroyed. ${r.lost} salvage lost`}</div>
  <div class="text-xs text-slate-400">Sector ${r.sector}, ${r.time.toFixed(0)}s, ${r.log.length} Director adaptation(s)</div>
  ${claimed.map(c => `<div class="text-xs text-amber-300">Contract cleared: ${c.name} +${c.reward}</div>`).join('')}
  <details class="text-xs text-slate-400"><summary class="cursor-pointer">Director telemetry log</summary>
    ${r.log.map(l => `<div>${l.t}s · ${l.msg}</div>`).join('') || '<div>No adaptations triggered.</div>'}</details></div>`;

function renderHangar() {
  const s = meta.save, date = meta.today();
  $('hangarBody').innerHTML = `${lastRun ? summary(lastRun) : ''}
  <div>Salvage bank <b class="text-amber-400 text-xl">${s.salvage}</b></div>
  <section class="space-y-2"><h3 class="text-slate-400">Rig upgrades</h3>${Object.entries(CFG.rig).map(([k, t]) => {
    const r = s.rig[k], cost = t.costs[r];
    return `<div class="flex justify-between items-center gap-2"><span>${t.name} <span class="text-xs text-slate-500">${t.fx}</span> <span class="text-cyan-300">${'●'.repeat(r)}${'○'.repeat(3 - r)}</span></span>
      ${cost === undefined ? '<span class="text-slate-500">Max</span>' : `<button data-buy="${k}" ${s.salvage < cost ? 'disabled' : ''} class="${btn}">${cost}</button>`}</div>`;
  }).join('')}</section>
  <section class="space-y-2"><h3 class="text-slate-400">Blueprints</h3>${Object.entries(CFG.blueprints).map(([id, c]) =>
    `<div class="text-sm">${ABILITIES[id].name} <span class="text-slate-500">${Math.min(s.earned, c)}/${c}${s.earned >= c ? ' unlocked' : ''}</span>${bar(s.earned, c)}</div>`).join('')}</section>
  <section class="space-y-1"><h3 class="text-slate-400">Day-1 contracts</h3>${CFG.contracts.map(c =>
    `<div class="text-sm ${s.done[c.id] ? 'text-emerald-400' : ''}">${s.done[c.id] ? '✔' : '○'} ${c.name} <span class="text-xs text-slate-500">${c.desc} (+${c.reward})</span></div>`).join('')}</section>
  <div class="flex flex-wrap gap-3"><button data-run="std" class="${btn}">Standard run</button>
    <button data-run="daily" class="${btn}">Daily sector ${date} · best ${s.dailyBest[date] ?? '–'}</button></div>`;
  show('hangar', true);
}

$('hangar').addEventListener('click', e => {
  const t = e.target.closest('[data-buy],[data-run],[data-reset]');
  if (!t) return;
  e.preventDefault();
  if (t.dataset.buy) { meta.buy(t.dataset.buy); renderHangar(); }
  else if (t.dataset.run) start(t.dataset.run === 'daily');
  else if (confirm('Reset all progress and start fresh?')) { meta.reset(); lastRun = null; renderHangar(); }
});

// ---- main loop ----
const hud = () => {
  const p = game.player, mult = CFG.mult[Math.min(game.sector, 3)];
  $('hp').textContent = '▰'.repeat(Math.max(0, p.hp)) + '▱'.repeat(game.maxHp - Math.max(0, p.hp)) + '◈'.repeat(p.shield);
  $('salv').textContent = game.unbanked;
  $('mult').textContent = `×${mult.toFixed(2)} = ${Math.floor(game.unbanked * mult)}`;
  $('sector').textContent = `Sector ${game.sector + 1} · ${game.beacon ? `extraction closes in ${Math.ceil(game.beacon.life)}s` : `beacon in ${Math.ceil(CFG.beacon.every - game.sectorT)}s`}`;
  show('ext', !!game.beacon); $('extbar').style.width = `${(game.hold / game.holdTime) * 100}%`;
};

const frame = now => {
  requestAnimationFrame(frame);
  const dt = Math.min((now - prev) / 1000, 0.05); prev = now; // delta-time clamp
  if (!game) return;
  input.x = keys.has('d') + keys.has('arrowright') - keys.has('a') - keys.has('arrowleft') + pv.x;
  input.y = keys.has('s') + keys.has('arrowdown') - keys.has('w') - keys.has('arrowup') + pv.y;
  if (!$('howto').classList.contains('hidden') && Math.hypot(input.x, input.y) > 0.1) { show('howto', false); meta.save.seen = true; meta.persist(); }
  game.update(dt); game.draw(); hud();
};

renderHangar();
requestAnimationFrame(frame);
