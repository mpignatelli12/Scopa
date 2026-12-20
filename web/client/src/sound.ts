/**
 * Tiny synthesized sound effects (Web Audio). Everything is generated in code,
 * so there are no audio files to download or license.
 *
 * Browsers only allow audio after a user gesture, so `unlockAudio()` is called
 * on the first tap (see main.tsx).
 */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null; // No Web Audio support: stay silent.
  }
}

function audio(): AudioContext | null {
  return enabled && ctx && ctx.state === 'running' ? ctx : null;
}

/** A short tone with a quick attack and exponential decay. */
function tone(ac: AudioContext, freq: number, at: number, duration: number, volume = 0.12, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
}

/** A filtered noise burst — sounds like a card snapping onto felt. */
function flick(ac: AudioContext, at: number, volume = 0.18, brightness = 2400) {
  const length = Math.floor(ac.sampleRate * 0.06);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = brightness;
  filter.Q.value = 0.8;
  const gain = ac.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(at);
}

export const sounds = {
  /** A card placed on the table. */
  place() {
    const ac = audio();
    if (ac) flick(ac, ac.currentTime);
  },
  /** Cards captured: a flick plus a bright two-note chime. */
  capture(count: number) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    flick(ac, t, 0.16, 3000);
    tone(ac, 660, t + 0.03, 0.18, 0.08, 'triangle');
    tone(ac, count > 2 ? 990 : 880, t + 0.1, 0.24, 0.08, 'triangle');
  },
  /** Scopa! A rising arpeggio. */
  scopa() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(ac, f, t + i * 0.07, 0.35, 0.1, 'triangle'));
  },
  /** New cards dealt to your hand. */
  deal() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    for (let i = 0; i < 3; i++) flick(ac, t + i * 0.09, 0.12, 2000 + i * 300);
  },
  /** Gentle ping: it's your turn (online games). */
  turn() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    tone(ac, 740, t, 0.22, 0.07);
    tone(ac, 988, t + 0.09, 0.3, 0.06);
  },
  win() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(ac, f, t + i * 0.12, 0.4, 0.1, 'triangle'));
  },
  lose() {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    [392, 349, 330].forEach((f, i) => tone(ac, f, t + i * 0.16, 0.45, 0.07));
  },
};
