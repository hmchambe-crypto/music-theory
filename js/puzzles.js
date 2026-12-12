// Rated puzzles (chess-puzzle style), Puzzle Rush, and the daily puzzle.
import * as T from './theory.js';
import { S, save, localDate, recordActivity } from './store.js';

const { fmt } = T;
const b = (s) => `<b>${s}</b>`;
const names = (arr) => arr.map((n) => fmt(n)).join(' ');
const accCount = (n) => Math.abs(T.parse(n).acc);
const keyDiff = (k) => Math.abs(T.sigOf(k)) * 28;
const keyName = (k) => fmt(k) + ' major';
const ok = (notes) => notes.every((n) => Math.abs(T.parse(n).acc) <= 1);

function choice(prompt, correct, distractors, r, extra = {}) {
  const uniq = [...new Set(distractors.filter((d) => d !== correct))].slice(0, 3);
  const opts = T.shuffle([correct, ...uniq], r);
  return { prompt, answer: { type: 'choice', options: opts, correct: [opts.indexOf(correct)] }, ...extra };
}

const IV_DIFF = { P5: 0, P8: 0, P4: 20, M3: 60, m3: 60, M2: 40, m2: 50, M6: 120, m6: 140, m7: 150, M7: 160, A4: 170 };
const DEG = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

export const TEMPLATES = [
  {
    id: 'read', name: 'Read the note', gen(r) {
      const kind = T.pick(['treble', 'bass', 'ledger'], r);
      const pools = {
        treble: ['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5'],
        bass: ['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3'],
        ledger: ['A3', 'B3', 'C4', 'A5', 'B5', 'C6', 'C2', 'D2', 'E2', 'D4', 'E4'],
      };
      const n = T.pick(pools[kind], r);
      const clef = kind === 'ledger' ? (T.midiOf(n) >= 57 && !['D4', 'E4', 'C4'].includes(n) ? 'treble' : 'bass') : kind;
      return {
        rating: { treble: 420, bass: 520, ledger: 720 }[kind] + Math.round(r() * 60),
        q: { prompt: 'Play this note', staff: { clef, groups: [n] }, answer: { type: 'note', pc: T.pcOf(n), name: n }, explain: `That's ${b(fmt(n, true))}.` },
      };
    },
  },
  {
    id: 'acc', name: 'Accidentals', gen(r) {
      const clef = T.pick(['treble', 'bass'], r);
      const base = T.pick(clef === 'treble' ? ['F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5'] : ['A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3'], r);
      const n = base[0] + T.pick(['#', 'b'], r) + base.slice(1);
      const weird = ['E#', 'B#', 'Fb', 'Cb'].includes(T.stripOct(n));
      return {
        rating: 640 + (clef === 'bass' ? 80 : 0) + (weird ? 250 : 0) + Math.round(r() * 40),
        q: { prompt: 'Play this note', staff: { clef, groups: [n] }, answer: { type: 'note', pc: T.pcOf(n), name: n }, explain: `That's ${b(fmt(n, true))}${weird ? ` — played on the ${T.pcName(T.pcOf(n))} key` : ''}.` },
      };
    },
  },
  {
    id: 'int-build', name: 'Build an interval', gen(r) {
      const iv = T.pick(Object.keys(IV_DIFF), r);
      let root; let ans;
      for (let i = 0; i < 20; i++) { root = T.pick(T.ROOTS, r); ans = T.up(root, iv); if (ok([ans])) break; }
      return {
        rating: 640 + IV_DIFF[iv] + accCount(root) * 40 + accCount(ans) * 30,
        q: { prompt: `Play a ${b(T.INTERVALS[iv].name.toLowerCase())} above ${b(fmt(root))}`, answer: { type: 'note', pc: T.pcOf(ans), name: ans }, context: [T.pcOf(root)], explain: `${fmt(root)} → ${b(fmt(ans))} (${T.INTERVALS[iv].semis} half steps).` },
      };
    },
  },
  {
    id: 'int-id', name: 'Name the interval', gen(r) {
      const iv = T.pick(['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7'], r);
      let lo; let hi;
      for (let i = 0; i < 20; i++) { lo = T.pick(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb3', 'Eb4', 'F#4', 'Ab4', 'C#4'], r); hi = T.up(lo, iv); if (ok([hi])) break; }
      const dist = Object.keys(T.INTERVALS).filter((x) => x !== iv && !['P1', 'd7', 'A5', 'd5', 'A4'].includes(x) && Math.abs(T.INTERVALS[x].steps - T.INTERVALS[iv].steps) <= 1);
      return {
        rating: 800 + IV_DIFF[iv] + accCount(lo) * 30 + accCount(hi) * 30,
        q: choice('Name this interval', T.INTERVALS[iv].name, T.shuffle(dist, r).map((x) => T.INTERVALS[x].name), r, {
          staff: { clef: 'treble', groups: [lo, hi] }, explain: `${fmt(lo)} → ${fmt(hi)} = ${b(T.INTERVALS[iv].name)}.`,
        }),
      };
    },
  },
  {
    id: 'degree', name: 'Scale degree', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const d = 1 + Math.floor(r() * 6);
      const n = T.scale(k, 'major')[d];
      return {
        rating: 820 + keyDiff(k) + [0, 40, 60, 20, 0, 70, 90][d],
        q: { prompt: `Play the ${b(DEG[d])} note of ${b(keyName(k))}`, answer: { type: 'note', pc: T.pcOf(n), name: n }, context: [T.pcOf(k)], explain: `${keyName(k)}: ${names(T.scale(k, 'major'))}. The ${DEG[d]} is ${b(fmt(n))}.` },
      };
    },
  },
  {
    id: 'keysig', name: 'Key signature', gen(r) {
      const entry = T.pick(T.MAJOR_KEYS.filter((x) => Math.abs(x.sig) <= 6), r);
      const minor = r() < 0.4;
      const ans = minor ? fmt(T.relMinor(entry.k)) + ' minor' : keyName(entry.k);
      const others = T.shuffle(T.MAJOR_KEYS.filter((x) => x.sig !== entry.sig && Math.abs(x.sig) <= 6 && (Math.abs(x.sig - entry.sig) <= 2 || x.sig === -entry.sig)), r)
        .map((x) => (minor ? fmt(T.relMinor(x.k)) + ' minor' : keyName(x.k)));
      if (minor) others.unshift(keyName(entry.k));
      return {
        rating: 880 + Math.abs(entry.sig) * 30 + (minor ? 170 : 0),
        q: choice(`Which ${minor ? 'minor' : 'major'} key has this signature?`, ans, others, r, {
          staff: { clef: T.pick(['treble', 'bass'], r), sig: entry.sig }, explain: `${T.sigText(entry.sig)}: ${keyName(entry.k)} / ${fmt(T.relMinor(entry.k))} minor.`,
        }),
      };
    },
  },
  {
    id: 'chord', name: 'Spell the chord', gen(r) {
      const qual = T.pick(['maj', 'min', 'maj', 'min', 'dim', 'aug', 'dom7', 'maj7', 'min7', 'hdim7', 'dim7'], r);
      let root; let notes;
      for (let i = 0; i < 20; i++) { root = T.pick(T.ROOTS, r); notes = T.chord(root, qual); if (ok(notes)) break; }
      const base = { maj: 820, min: 860, dim: 1020, aug: 1060, dom7: 1150, maj7: 1180, min7: 1180, hdim7: 1320, dim7: 1360 }[qual];
      return {
        rating: base + accCount(root) * 40 + Math.round(r() * 40),
        q: { prompt: `Play ${b(T.chordSym(root, qual))} <span class="muted">(${fmt(root)} ${T.CHORDS[qual].name})</span>`, answer: { type: 'set', notes }, context: [T.pcOf(root)], explain: `${T.chordSym(root, qual)} = ${b(names(notes))}.` },
      };
    },
  },
  {
    id: 'relative', name: 'Relative keys', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const toMinor = r() < 0.6;
      if (toMinor) {
        const m = T.relMinor(k);
        return { rating: 980 + keyDiff(k), q: { prompt: `Play the tonic of the ${b('relative minor')} of ${b(keyName(k))}`, answer: { type: 'note', pc: T.pcOf(m), name: m }, explain: `${keyName(k)} ↔ ${b(fmt(m) + ' minor')}.` } };
      }
      const m = T.relMinor(k);
      return { rating: 1060 + keyDiff(k), q: { prompt: `Play the tonic of the ${b('relative major')} of ${b(fmt(m) + ' minor')}`, answer: { type: 'note', pc: T.pcOf(k), name: k }, explain: `${fmt(m)} minor ↔ ${b(keyName(k))}.` } };
    },
  },
  {
    id: 'missing', name: 'Missing chord', gen(r) {
      const progs = [['ii', 'V', 'I'], ['I', 'IV', 'V', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'vi', 'IV', 'V'], ['vi', 'IV', 'I', 'V']];
      const prog = T.pick(progs, r);
      const k = T.pick(T.COMMON_KEYS, r);
      const hole = Math.floor(r() * prog.length);
      const notes = T.diatonicTriad(k, T.numeralIndex(prog[hole]));
      const shown = prog.map((num, i) => (i === hole ? '<span class="hole">?</span>' : T.triadSym(T.diatonicTriad(k, T.numeralIndex(num))))).join(' – ');
      return {
        rating: 1180 + keyDiff(k) + (prog[0] === 'ii' ? 40 : 0),
        q: { prompt: `${b(prog.join('–'))} in ${b(keyName(k))}:<div class="prog">${shown}</div>Play the missing chord.`, answer: { type: 'set', notes }, explain: `The ${prog[hole]} chord in ${fmt(k)} is ${b(T.triadSym(notes))} (${names(notes)}).` },
      };
    },
  },
  {
    id: 'whichkey', name: 'Find the key', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const degs = T.shuffle([3, 4, T.pick([0, 1, 5], r), T.pick([1, 2, 5], r)].filter((x, i, a) => a.indexOf(x) === i), r);
      const syms = degs.map((d) => T.triadSym(T.diatonicTriad(k, d)));
      const i = T.CIRCLE.indexOf(k);
      const dist = [T.CIRCLE[(i + 1) % 12], T.CIRCLE[(i + 11) % 12], T.CIRCLE[(i + 2) % 12], T.CIRCLE[(i + 10) % 12]];
      return {
        rating: 1330 + keyDiff(k),
        q: choice(`These chords all belong to one major key:<div class="prog">${syms.join(' &nbsp; ')}</div>Which key?`, keyName(k), T.shuffle(dist, r).map(keyName), r, {
          explain: `All are diatonic to ${b(keyName(k))}: ${T.NUMERALS.map((n, d) => `${n}=${T.triadSym(T.diatonicTriad(k, d))}`).join(', ')}.`,
        }),
      };
    },
  },
  {
    id: 'harmonize', name: 'Harmonize the melody', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const sc = T.scale(k, 'major');
      const mel = T.pick(sc, r);
      const triads = [0, 1, 2, 3, 4, 5].map((d) => T.diatonicTriad(k, d));
      const fits = triads.filter((t) => t.includes(mel));
      const nofit = triads.filter((t) => !t.includes(mel));
      const ans = T.triadSym(T.pick(fits, r));
      return {
        rating: 1240 + keyDiff(k),
        q: choice(`In ${b(keyName(k))}, the melody lands on ${b(fmt(mel))}. Which chord harmonizes it?`, ans, T.shuffle(nofit, r).map(T.triadSym), r, {
          explain: `${b(ans)} contains ${fmt(mel)}. Chords containing ${fmt(mel)}: ${fits.map(T.triadSym).join(', ')}.`,
        }),
      };
    },
  },
  {
    id: 'minorV', name: 'Minor-key dominant', gen(r) {
      const m = T.pick(['A', 'E', 'D', 'G', 'C', 'B', 'F'], r);
      const dom = T.up(m, 'P5');
      const notes = T.chord(dom, 'maj');
      return {
        rating: 1520 + accCount(dom) * 40,
        q: { prompt: `Play the ${b('V')} chord of ${b(fmt(m) + ' harmonic minor')}`, answer: { type: 'set', notes }, explain: `Harmonic minor raises the 7th, so V is major: ${b(fmt(dom))} (${names(notes)}).` },
      };
    },
  },
  {
    id: 'secdom', name: 'Secondary dominant', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const target = T.pick([['V', 4], ['ii', 1], ['vi', 5], ['IV', 3]], r);
      const tRoot = T.scale(k, 'major')[target[1]];
      const root = T.up(tRoot, 'P5');
      const notes = T.chord(root, 'dom7');
      if (!ok(notes)) return null;
      return {
        rating: 1640 + keyDiff(k) + (target[0] === 'V' ? 0 : 60),
        q: { prompt: `In ${b(keyName(k))}, play ${b('V7/' + target[0])} <span class="muted">(the dominant 7th of ${fmt(tRoot)})</span>`, answer: { type: 'set', notes }, explain: `${target[0]} is ${fmt(tRoot)}; a 5th above is ${fmt(root)}, so V7/${target[0]} = ${b(fmt(root) + '7')} (${names(notes)}).` },
      };
    },
  },
  {
    id: 'borrowed', name: 'Borrowed chord', gen(r) {
      const k = T.pick(['C', 'G', 'D', 'F', 'Bb', 'A', 'Eb'], r);
      const opt = T.pick([['iv', T.up(k, 'P4'), 'min'], ['♭VI', T.up(k, 'm6'), 'maj'], ['♭VII', T.up(k, 'm7'), 'maj']], r);
      const notes = T.chord(opt[1], opt[2]);
      if (!ok(notes)) return null;
      return {
        rating: 1760 + keyDiff(k),
        q: { prompt: `In ${b(keyName(k))}, play the ${b(opt[0])} chord borrowed from ${fmt(k)} minor`, answer: { type: 'set', notes }, explain: `${opt[0]} in ${fmt(k)} = ${b(T.chordSym(opt[1], opt[2]))} (${names(notes)}).` },
      };
    },
  },
  {
    id: 'tritone', name: 'Tritone substitution', gen(r) {
      const k = T.pick(T.COMMON_KEYS, r);
      const v = T.up(k, 'P5');
      const sub = T.pcName(T.pcOf(v) + 6);
      const notes = T.chord(sub, 'dom7');
      if (!ok(notes)) return null;
      return {
        rating: 1880 + keyDiff(k),
        q: { prompt: `Replace ${b(fmt(v) + '7')} (V7 in ${fmt(k)}) with its ${b('tritone substitute')}. Play it.`, answer: { type: 'set', notes }, explain: `A tritone from ${fmt(v)} is ${fmt(sub)}: ${b(fmt(sub) + '7')} (${names(notes)}) shares the same 3rd and 7th.` },
      };
    },
  },
];

function generate(r) {
  for (let i = 0; i < 10; i++) {
    const t = T.pick(TEMPLATES, r);
    const out = t.gen(r);
    if (out) { out.q.template = t.id; out.q.templateName = t.name; return out; }
  }
  return TEMPLATES[0].gen(r);
}

// A puzzle near the target rating
export function puzzleNear(target, r = Math.random, tries = 40) {
  let best = null;
  for (let i = 0; i < tries; i++) {
    const p = generate(r);
    if (!best || Math.abs(p.rating - target) < Math.abs(best.rating - target)) best = p;
    if (Math.abs(p.rating - target) < 40 && r() < 0.5) break;
  }
  return best;
}

export function nextPuzzle() {
  const R = S().rating.r;
  return puzzleNear(R + (Math.random() * 160 - 60));
}

export function applyResult(puzzleRating, solved) {
  const st = S().rating;
  const k = st.n < 15 ? 40 : st.n < 50 ? 28 : 20;
  const exp = 1 / (1 + Math.pow(10, (puzzleRating - st.r) / 400));
  const delta = Math.round(k * ((solved ? 1 : 0) - exp));
  st.r = Math.max(100, st.r + delta);
  st.n += 1;
  st.history.push([Date.now(), st.r]);
  if (st.history.length > 200) st.history.shift();
  recordActivity(1, solved ? 15 : 3);
  save();
  return delta;
}

export function dailyPuzzle() {
  const d = localDate();
  const seed = [...d].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const r = T.rng(seed);
  const target = 900 + Math.floor(r() * 700);
  return puzzleNear(target, r, 60);
}

export function recordDaily(solved) {
  const dd = S().daily;
  const today = localDate();
  if (dd.date === today) return;
  const yest = localDate(Date.now() - 86400000);
  dd.date = today;
  dd.result = solved ? 'solved' : 'missed';
  if (solved) { dd.streak = dd.lastSolved === yest ? dd.streak + 1 : 1; dd.lastSolved = today; } else dd.streak = 0;
  save();
}

// Puzzle Rush difficulty ramps up as you go
export const rushPuzzle = (n) => puzzleNear(400 + n * 55 + Math.random() * 60, Math.random, 30);
