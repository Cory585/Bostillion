// Every sound is synthesized here, so there are no audio files to license or load.
import { load, save } from './storage.js';

let ctx = null;
let muted = load('bos-muted') === '1';

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  save('bos-muted', muted ? '1' : '0');
  return muted;
}
// Browsers only allow audio after a tap, so call this from a click handler.
// Without Web Audio the game plays silently.
export function wake() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    ctx ??= new Audio();
    // A phone call or screen lock can leave audio paused, so check on every wake.
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { ctx = null; }
}

function tone(freq, length, { type = 'triangle', gain = 0.12, to = freq, delay = 0 } = {}) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  vol.gain.setValueAtTime(gain, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(vol).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length);
}
function noise(length, gain = 0.15, cutoff = 900) {
  if (muted || !ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const vol = ctx.createGain();
  src.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  vol.gain.value = gain;
  src.connect(filter).connect(vol).connect(ctx.destination);
  src.start();
}

const NOTES = [262, 330, 392, 523, 659];
export const sounds = {
  tick: () => tone(880, 0.05, { type: 'square', gain: 0.04 }),
  go: () => tone(523, 0.12),
  nope: () => tone(196, 0.16, { to: 147, gain: 0.1 }),
  slide: () => tone(700, 0.5, { type: 'sine', to: 180, gain: 0.1 }),
  bounce: (i) => { tone(NOTES[i], 0.22, { gain: 0.16 }); noise(0.05, 0.08); },
  land: () => noise(0.18, 0.16, 500),
  crash: () => { noise(0.6, 0.35, 1400); tone(110, 0.4, { type: 'sawtooth', to: 50, gain: 0.1 }); },
  legend: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, { delay: i * 0.1, gain: 0.14 }));
    tone(600, 0.45, { type: 'sine', to: 900, delay: 0.45, gain: 0.07 });
    tone(900, 0.45, { type: 'sine', to: 600, delay: 0.9, gain: 0.07 });
  },
  finish: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, { delay: i * 0.13 })),
};
