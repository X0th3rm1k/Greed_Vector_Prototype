// Procedural Web Audio SFX: no audio files.
let ac, muted = false;

const tone = (type, f0, f1, dur, vol = 0.1, delay = 0) => {
  if (muted) return;
  ac ??= new AudioContext();
  if (ac.state === 'suspended') ac.resume();
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur);
};

export const sfx = {
  pickup: combo => { const f = 520 * 1.06 ** Math.min(combo, 20); tone('sine', f, f * 1.5, 0.12, 0.08); },
  dash: () => tone('sawtooth', 1000, 120, 0.22, 0.06),
  crack: () => { tone('square', 220, 50, 0.25, 0.1); tone('triangle', 900, 300, 0.15, 0.08, 0.05); },
  hit: () => tone('sawtooth', 180, 35, 0.3, 0.16),
  hum: () => { tone('sine', 110, 330, 0.9, 0.12); tone('triangle', 220, 660, 0.9, 0.06); },
  levelUp: () => [523, 659, 784].forEach(f => tone('triangle', f, f * 1.01, 0.5, 0.07)),
};

export const toggleMute = () => (muted = !muted);
