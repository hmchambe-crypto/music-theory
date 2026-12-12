// Simple piano-like synth using Web Audio.
import { midiToFreq } from './theory.js';
import { S } from './store.js';
import { bus } from './input.js';

let ctx = null;
let master = null;

export function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  return ctx;
}

// iOS: play through the silent switch and unlock audio on first touch
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
export function unlock() {
  const c = getCtx();
  if (c.state === 'suspended') c.resume();
  // a silent buffer unlocks older iOS versions
  const b = c.createBuffer(1, 1, 22050);
  const src = c.createBufferSource();
  src.buffer = b; src.connect(c.destination); src.start(0);
}
window.addEventListener('pointerdown', function once() { unlock(); window.removeEventListener('pointerdown', once); }, { passive: true });

export function playNote(midi, dur = 1.2, when = 0, vel = 0.8) {
  if (!S().settings.sound) return;
  const c = getCtx();
  if (c.state === 'suspended') c.resume();
  const t = c.currentTime + when + 0.01;
  bus.busyUntil = Math.max(bus.busyUntil || 0, Date.now() + (when + Math.min(dur, 1.2)) * 1000);
  const f = midiToFreq(midi);
  const out = c.createGain();
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(12000, f * 8), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2), t + dur);
  lp.connect(out);
  out.connect(master);
  const g = 0.32 * vel * Math.min(1, 300 / f + 0.5);
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(g, t + 0.008);
  out.gain.exponentialRampToValueAtTime(g * 0.4, t + 0.25);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const partials = [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.12, 'sine'], [4, 0.05, 'sine']];
  for (const [h, a, type] of partials) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f * h * (1 + (h - 1) * 0.0008);
    const og = c.createGain();
    og.gain.value = a;
    o.connect(og); og.connect(lp);
    o.start(t); o.stop(t + dur + 0.05);
  }
}

export function playChord(midis, dur = 1.6, when = 0) {
  midis.forEach((m) => playNote(m, dur, when, 0.6));
}

export function playSeq(midis, gap = 0.45, dur = 0.9) {
  midis.forEach((m, i) => playNote(m, dur, i * gap));
  return midis.length * gap;
}

// Soft pad + bass + tick for the improvisation backing track
export function playPad(midis, when, dur) {
  if (!S().settings.sound) return;
  const c = getCtx();
  const t = c.currentTime + when;
  midis.forEach((m) => {
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    o.type = 'sawtooth'; o2.type = 'sawtooth';
    o.frequency.value = midiToFreq(m); o2.frequency.value = midiToFreq(m) * 1.004;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.15);
    g.gain.setValueAtTime(0.035, t + dur - 0.2);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  });
}

export function playBass(midi, when, dur) {
  if (!S().settings.sound) return;
  const c = getCtx();
  const t = c.currentTime + when;
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.value = midiToFreq(midi);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export function playTick(when, accent = false) {
  if (!S().settings.sound) return;
  const c = getCtx();
  const t = c.currentTime + when;
  const len = 0.04;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(); src.buffer = buf;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
  const g = c.createGain(); g.gain.value = accent ? 0.12 : 0.06;
  src.connect(hp); hp.connect(g); g.connect(master);
  src.start(t);
}

export function chime(good) {
  if (!S().settings.sound) return;
  const c = getCtx();
  const t = c.currentTime;
  const freqs = good ? [880, 1318.5] : [220, 207.65];
  freqs.forEach((f, i) => {
    const o = c.createOscillator(); o.type = good ? 'sine' : 'square';
    o.frequency.value = f;
    const g = c.createGain();
    const st = t + i * 0.08;
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(good ? 0.08 : 0.03, st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.25);
    o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.3);
  });
}
