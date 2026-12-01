// Central tuning file: edit numbers here to rebalance the game.
export const CFG = {
  arena: 1400, viewSize: 820, playerR: 11, speed: 250, accel: 1800, friction: 5,
  hp: 3, iframes: 1.0, hitstop: 0.045,
  dash: { time: 0.22, speed: 760, cooldown: 1.4, ghosts: 5 },
  shardValue: 5, shardR: 70, cacheValue: 25, goldValue: 75, cacheR: 48, crackTime: 1.4,
  loot: { shards: 22, caches: 3 },
  beacon: { every: 22, life: 10, r: 80, hold: 2.2 },
  mult: [1, 1.75, 2.75, 4],
  spawn: { first: 2, every: 1.5, ramp: 0.3, max: 7, perSector: 3, speedRamp: 0.12 },
  enemies: {
    swarmer: { hp: 1, speed: 135, r: 9, sides: 3, color: '#ef4444' },
    lancer: { hp: 2, speed: 75, r: 13, sides: 4, color: '#e879f9' },
    pulser: { hp: 3, speed: 45, r: 15, sides: 6, color: '#fb923c' },
    hunter: { hp: 6, speed: 215, r: 21, sides: 8, color: '#b91c1c' },
  },
  lancer: { range: 420, telegraph: 0.85, lunge: 650, lungeTime: 0.55, rest: 0.8 },
  pulser: { keep: 300, every: 3.5, speed: 220, max: 270 },
  emp: { every: 5, radius: 230, push: 150 },
  director: { interval: 3, cooldown: 14, campDist: 280, campTime: 4, wall: 90, wallShare: 0.6 },
  rig: {
    hull: { name: 'Hull Plating', fx: '+1 max HP', costs: [60, 160, 350] },
    thruster: { name: 'Thruster Core', fx: '-15% dash cooldown', costs: [50, 130, 280] },
    magnet: { name: 'Magnet Coil', fx: '+30% pickup radius', costs: [40, 110, 240] },
    booster: { name: 'Extraction Booster', fx: '-0.3s hold time', costs: [70, 180, 380] },
  },
  blueprints: { chainNova: 150, siphon: 300 },
  contracts: [
    { id: 'haul', name: 'First Haul', desc: 'Extract safely with any salvage', reward: 40, test: r => r.ok && r.banked > 0 },
    { id: 'luck', name: 'Push Your Luck', desc: 'Extract at 1.75x or higher', reward: 75, test: r => r.ok && r.mult >= 1.75 },
    { id: 'machine', name: 'Outsmart the Machine', desc: 'Survive 2 Director adaptations in one run', reward: 100, test: r => r.log.length >= 2 },
  ],
};

export const ABILITIES = {
  phaseZap: { name: 'Phase Zap', tag: 'Dash', icon: '⚡', desc: 'Dashing arcs lightning to nearby enemies, stunning them 0.8s.' },
  orbitSaw: { name: 'Orbiting Saw', tag: 'Offense', icon: '✹', desc: 'A plasma blade orbits you and shreds enemies.' },
  emp: { name: 'EMP Pulse', tag: 'Defense', icon: '◎', desc: 'Every 5s, push enemies back and cancel Lancer telegraphs.' },
  overdrive: { name: 'Salvage Overdrive', tag: 'Greed', icon: '»', desc: 'Pickups grant +15% move speed for a few seconds (stacks 3x).' },
  decoy: { name: 'Holo Decoy', tag: 'Utility', icon: '◈', desc: 'Dashing leaves a decoy that taunts nearby chasers.' },
  aegis: { name: 'Aegis Capacitor', tag: 'Defense', icon: '⬡', desc: 'Cracking a cache restores a temporary shield point.' },
  chainNova: { name: 'Chain Nova', tag: 'Offense', icon: '✺', desc: 'Killed enemies explode, damaging adjacent threats.' },
  siphon: { name: 'Siphon Field', tag: 'Greed', icon: '◍', desc: 'Inside a cache ring: drain nearby enemies, crack faster.' },
};
