// Tiny WebAudio synth: no audio files, everything is generated.
let ctx = null;
let muted = false;
let musicTimer = null;

export function setMuted(v) { muted = v; if (v) stopMusic(); }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, "triangle", 0.06),
  move: () => tone(330, 0.09, "sine", 0.05, 440),
  hit: () => { tone(180, 0.14, "square", 0.10, 90); tone(720, 0.06, "triangle", 0.05); },
  crit: () => { tone(220, 0.2, "square", 0.13, 70); tone(990, 0.16, "triangle", 0.09, 1320); },
  miss: () => tone(520, 0.12, "sine", 0.05, 300),
  heal: () => { tone(523, 0.16, "sine", 0.08); tone(784, 0.22, "sine", 0.08, null, 0.1); },
  fire: () => tone(140, 0.35, "sawtooth", 0.10, 50),
  fall: () => tone(392, 0.5, "triangle", 0.11, 98),
  echo: () => { tone(880, 0.4, "sine", 0.09, 440); tone(1318, 0.4, "sine", 0.05, 659, 0.08); },
  turn: () => tone(440, 0.09, "triangle", 0.06, 587),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, "triangle", 0.1, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, "triangle", 0.1, null, i * 0.16)),
};

// A slow ink-and-water arpeggio under the battle.
const SCALE = [220, 261.6, 329.6, 392, 523.3, 392, 329.6, 261.6];
export function startMusic() {
  if (muted || musicTimer) return;
  let step = 0;
  musicTimer = setInterval(() => {
    tone(SCALE[step % SCALE.length], 0.55, "sine", 0.028);
    if (step % 4 === 0) tone(110, 1.1, "triangle", 0.035);
    step++;
  }, 620);
}
export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
