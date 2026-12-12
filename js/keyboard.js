// On-screen piano keyboard with multi-touch.
import { playNote } from './audio.js';
import { mod, pcName, midiName } from './theory.js';
import { S } from './store.js';
import { bus } from './input.js';

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const isBlack = (m) => !WHITE_PCS.includes(mod(m, 12));

export class Keyboard {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.marks = new Map();
    this.keys = new Map();
    this.enabled = true;
    this.build();
    this.ro = new ResizeObserver(() => this.maybeRebuild());
    this.ro.observe(el);
  }

  range() {
    const w = this.el.clientWidth || window.innerWidth;
    let whites = Math.floor(w / (this.opts.keyWidth || 50));
    whites = Math.max(10, Math.min(29, whites));
    let octaves = Math.max(1, Math.floor((whites - 1) / 7));
    if (this.opts.octaves) octaves = Math.min(octaves, this.opts.octaves);
    const startOct = 4 - Math.floor(octaves / 2);
    const low = (startOct + 1) * 12;
    const high = low + octaves * 12;
    return [low, high];
  }

  maybeRebuild() {
    const [l, h] = this.range();
    if (l !== this.low || h !== this.high) this.build();
  }

  build() {
    const [low, high] = this.range();
    this.low = low; this.high = high;
    this.el.innerHTML = '';
    this.el.classList.add('kb');
    this.keys.clear();
    const whites = [];
    for (let m = low; m <= high; m++) if (!isBlack(m)) whites.push(m);
    const ww = 100 / whites.length;
    let wi = 0;
    for (let m = low; m <= high; m++) {
      const k = document.createElement('div');
      k.dataset.midi = m;
      if (isBlack(m)) {
        k.className = 'key black';
        k.style.left = `calc(${wi * ww}% - ${ww * 0.31}%)`;
        k.style.width = `${ww * 0.62}%`;
      } else {
        k.className = 'key white';
        k.style.left = `${wi * ww}%`;
        k.style.width = `${ww}%`;
        wi++;
      }
      const lab = document.createElement('span');
      lab.className = 'lab';
      k.appendChild(lab);
      this.el.appendChild(k);
      this.keys.set(m, k);
    }
    this.updateLabels();
    for (const [m, cls] of this.marks) this.keys.get(m)?.classList.add(...cls);
    this.el.onpointerdown = (e) => {
      const k = e.target.closest('.key');
      if (!k || !this.enabled) return;
      e.preventDefault();
      const m = +k.dataset.midi;
      k.classList.add('down');
      setTimeout(() => k.classList.remove('down'), 180);
      playNote(m);
      bus.emit(m, 'kb');
    };
  }

  updateLabels() {
    const mode = this.opts.labels || S().settings.labels; // 'none' | 'c' | 'all'
    for (const [m, k] of this.keys) {
      const lab = k.querySelector('.lab');
      let t = '';
      if (mode === 'all' && !isBlack(m)) t = pcName(m);
      if (mode === 'all' && isBlack(m)) t = '';
      if ((mode === 'c' || mode === 'all') && mod(m, 12) === 0) t = midiName(m);
      lab.textContent = t;
    }
  }

  // Persistent highlight on keys (by midi or by pitch class with pcs: true)
  mark(midis, cls) {
    for (const m of midis) {
      const k = this.keys.get(m);
      if (!this.marks.has(m)) this.marks.set(m, []);
      this.marks.get(m).push(cls);
      if (k) k.classList.add(cls);
    }
  }
  markPcs(pcs, cls) {
    const list = [];
    for (let m = this.low; m <= this.high; m++) if (pcs.includes(mod(m, 12))) list.push(m);
    this.mark(list, cls);
  }
  clear(cls) {
    for (const [m, arr] of this.marks) {
      const k = this.keys.get(m);
      const rm = cls ? arr.filter((c) => c === cls) : arr;
      if (k && rm.length) k.classList.remove(...rm);
      const rest = cls ? arr.filter((c) => c !== cls) : [];
      if (rest.length) this.marks.set(m, rest); else this.marks.delete(m);
    }
  }
  flash(midi, cls, ms = 450) {
    let k = this.keys.get(midi);
    if (!k) { // out of range: flash same pitch class
      for (const [m, kk] of this.keys) if (mod(m, 12) === mod(midi, 12)) { k = kk; break; }
    }
    if (!k) return;
    k.classList.add(cls);
    setTimeout(() => k.classList.remove(cls), ms);
  }
  // nearest on-screen midi for a pitch class (around middle C)
  nearest(pc, around = 60) {
    let best = null;
    for (let m = this.low; m <= this.high; m++) {
      if (mod(m, 12) === mod(pc, 12) && (best === null || Math.abs(m - around) < Math.abs(best - around))) best = m;
    }
    return best;
  }
  destroy() { this.ro.disconnect(); this.el.onpointerdown = null; }
}
