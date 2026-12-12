// Microphone pitch detection (YIN) with per-key calibration for an out-of-tune piano.
import { getCtx } from './audio.js';
import { S, save } from './store.js';
import { bus } from './input.js';
import { freqToMidiFloat } from './theory.js';

const MIN_F = 40, MAX_F = 2200;

function yin(buf, sr) {
  const W = Math.floor(buf.length / 2);
  const minTau = Math.floor(sr / MAX_F);
  const maxTau = Math.min(W - 1, Math.ceil(sr / MIN_F));
  const d = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; sum += x * x; }
    d[tau] = sum;
  }
  // cumulative mean normalized difference
  let run = 0;
  const cm = new Float32Array(maxTau + 1);
  cm[minTau] = 1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    run += d[tau];
    cm[tau] = run ? d[tau] * (tau - minTau + 1) / run : 1;
  }
  let tau = -1;
  for (let t = minTau + 1; t < maxTau; t++) {
    if (cm[t] < 0.15) {
      while (t + 1 < maxTau && cm[t + 1] < cm[t]) t++;
      tau = t; break;
    }
  }
  if (tau < 0) return { f: 0, clarity: 0 };
  // parabolic interpolation
  const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1];
  const denom = a + c - 2 * b;
  const shift = denom ? (a - c) / (2 * denom) : 0;
  return { f: sr / (tau + shift), clarity: 1 - b };
}

// Calibrated offset (cents) for a key, interpolated from measured keys.
export function offsetFor(midi) {
  const off = S().calib.offsets;
  if (off[midi] !== undefined) return off[midi];
  const keys = Object.keys(off).map(Number).sort((a, b) => a - b);
  if (!keys.length) return S().calib.global || 0;
  let lo = null, hi = null;
  for (const k of keys) { if (k < midi) lo = k; else if (k > midi && hi === null) hi = k; }
  if (lo === null) return off[hi];
  if (hi === null) return off[lo];
  return off[lo] + (off[hi] - off[lo]) * (midi - lo) / (hi - lo);
}

// Map a detected frequency to the piano key it most likely came from.
export function freqToKey(f) {
  const m = freqToMidiFloat(f);
  const r = Math.round(m - (S().calib.global || 0) / 100);
  let best = r, bestErr = Infinity;
  for (let k = r - 1; k <= r + 1; k++) {
    const err = Math.abs(m * 100 - (k * 100 + offsetFor(k)));
    if (err < bestErr) { bestErr = err; best = k; }
  }
  return { key: best, cents: m * 100 - best * 100, err: bestErr };
}

class Mic {
  constructor() {
    this.running = false;
    this.listeners = new Set(); // raw frame listeners (calibration, meter)
    this.current = null;
    this.pending = null; this.pendingCount = 0;
    this.prevRms = 0;
    this.noise = 0.005;
    this.armed = true;
  }

  async start() {
    if (this.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser has no microphone access');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const c = getCtx();
    if (c.state === 'suspended') await c.resume();
    this.src = c.createMediaStreamSource(this.stream);
    this.an = c.createAnalyser();
    this.an.fftSize = 4096;
    this.src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    this.running = true;
    this.tick = 0;
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (this.tick++ % 2) return;
      this.analyse();
    };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.src) this.src.disconnect();
  }

  analyse() {
    this.an.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    // track noise floor
    if (rms < this.noise * 2) this.noise = this.noise * 0.98 + rms * 0.02;
    const sens = S().settings.micSensitivity ?? 0.5;
    const gate = Math.max(0.006 + (1 - sens) * 0.03, this.noise * 3);
    let frame = { rms, gate, f: 0, clarity: 0, key: null, cents: 0 };
    if (rms > gate) {
      const { f, clarity } = yin(this.buf, getCtx().sampleRate);
      frame.f = f; frame.clarity = clarity;
      if (f && clarity > 0.8) Object.assign(frame, freqToKey(f));
    }
    for (const fn of this.listeners) fn(frame);
    this.detect(frame);
    this.prevRms = this.prevRms * 0.7 + rms * 0.3;
  }

  detect(fr) {
    // re-arm when sound drops or a new attack happens
    if (fr.rms < fr.gate * 0.8) { this.current = null; this.armed = true; this.pending = null; return; }
    if (fr.rms > this.prevRms * 1.8 && fr.rms > fr.gate * 1.5) this.armed = true;
    if (fr.key === null) return;
    if (Date.now() < (bus.busyUntil || 0)) { this.current = fr.key; this.armed = false; return; } // don't hear our own speaker
    if (fr.key === this.pending) this.pendingCount++; else { this.pending = fr.key; this.pendingCount = 1; }
    if (this.pendingCount >= 2 && (this.armed || fr.key !== this.current)) {
      // ignore octave jumps of the sustained note (harmonics)
      if (this.current !== null && !this.armed && Math.abs(fr.key - this.current) === 12) return;
      this.current = fr.key;
      this.armed = false;
      bus.emit(fr.key, 'mic');
    }
  }

  onFrame(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  // Listen for a stable pitch close to `expected` (midi). Resolves with measured cents offset.
  measure(expected, timeoutMs = 15000) {
    return new Promise((resolve) => {
      const samples = [];
      const t0 = Date.now();
      const off = this.onFrame((fr) => {
        if (Date.now() - t0 > timeoutMs) { off(); resolve(null); return; }
        if (!fr.f || fr.clarity < 0.85) return;
        let cents = freqToMidiFloat(fr.f) * 100 - expected * 100;
        // fold octave errors
        while (cents > 600) cents -= 1200;
        while (cents < -600) cents += 1200;
        if (Math.abs(cents) > 75) { samples.length = 0; return; }
        samples.push(cents);
        if (samples.length >= 8) {
          off();
          const sorted = samples.slice().sort((a, b) => a - b);
          resolve(sorted[Math.floor(sorted.length / 2)]);
        }
      });
    });
  }
}

export const mic = new Mic();

export function saveCalibration(offsets) {
  const c = S().calib;
  Object.assign(c.offsets, offsets);
  const vals = Object.values(c.offsets);
  c.global = vals.length ? vals.slice().sort((a, b) => a - b)[Math.floor(vals.length / 2)] : 0;
  c.date = Date.now();
  save();
}
