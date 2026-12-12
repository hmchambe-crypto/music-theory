// Core music theory: note spelling, intervals, scales, keys, chords.
// Notes are strings like "C", "F#", "Bb", "C##" with an optional octave ("Eb4").

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export const mod = (n, m) => ((n % m) + m) % m;

export function parse(n) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d+)?$/.exec(n);
  if (!m) throw new Error('Bad note ' + n);
  const acc = m[2] ? (m[2][0] === '#' ? m[2].length : -m[2].length) : 0;
  return { L: m[1], li: LETTERS.indexOf(m[1]), acc, oct: m[3] !== undefined ? +m[3] : null };
}

export const pcOf = (n) => { const p = parse(n); return mod(LETTER_PC[p.li] + p.acc, 12); };

export function midiOf(n) {
  const p = parse(n);
  return (p.oct + 1) * 12 + LETTER_PC[p.li] + p.acc;
}

export const stripOct = (n) => n.replace(/-?\d+$/, '');
export const octOf = (n) => parse(n).oct;

const accStr = (a) => (a > 0 ? '♯'.repeat(a) : a < 0 ? '♭'.repeat(-a) : '');

// Pretty display: "Bb4" -> "B♭" (octave dropped unless keepOct)
export function fmt(n, keepOct = false) {
  const p = parse(n);
  return p.L + accStr(p.acc) + (keepOct && p.oct !== null ? p.oct : '');
}

// Diatonic index for staff placement (C4 = 28)
export function diatonic(n) { const p = parse(n); return p.oct * 7 + p.li; }

// Move a note by `steps` letters and `semis` semitones, keeping correct spelling.
export function move(n, steps, semis) {
  const p = parse(n);
  const li = p.li + steps;
  const L = LETTERS[mod(li, 7)];
  const startPc = LETTER_PC[p.li] + p.acc;
  let target = startPc + semis;
  let natural = LETTER_PC[mod(li, 7)] + 12 * Math.floor(li / 7);
  let acc = target - natural;
  let out = L + (acc > 0 ? '#'.repeat(acc) : acc < 0 ? 'b'.repeat(-acc) : '');
  if (p.oct !== null) out += p.oct + Math.floor(li / 7);
  return out;
}

export const INTERVALS = {
  P1: { name: 'Unison', steps: 0, semis: 0 },
  m2: { name: 'Minor 2nd', steps: 1, semis: 1 },
  M2: { name: 'Major 2nd', steps: 1, semis: 2 },
  m3: { name: 'Minor 3rd', steps: 2, semis: 3 },
  M3: { name: 'Major 3rd', steps: 2, semis: 4 },
  P4: { name: 'Perfect 4th', steps: 3, semis: 5 },
  A4: { name: 'Tritone (Aug 4th)', steps: 3, semis: 6 },
  d5: { name: 'Diminished 5th', steps: 4, semis: 6 },
  P5: { name: 'Perfect 5th', steps: 4, semis: 7 },
  A5: { name: 'Augmented 5th', steps: 4, semis: 8 },
  m6: { name: 'Minor 6th', steps: 5, semis: 8 },
  M6: { name: 'Major 6th', steps: 5, semis: 9 },
  d7: { name: 'Diminished 7th', steps: 6, semis: 9 },
  m7: { name: 'Minor 7th', steps: 6, semis: 10 },
  M7: { name: 'Major 7th', steps: 6, semis: 11 },
  P8: { name: 'Octave', steps: 7, semis: 12 },
};

export function up(n, iv) { const i = INTERVALS[iv]; return move(n, i.steps, i.semis); }
export function down(n, iv) { const i = INTERVALS[iv]; return move(n, -i.steps, -i.semis); }

// Identify interval between two octave-bearing notes (lower first)
export function intervalBetween(a, b) {
  const steps = diatonic(b) - diatonic(a);
  const semis = midiOf(b) - midiOf(a);
  for (const [k, v] of Object.entries(INTERVALS)) {
    if (v.steps === steps && v.semis === semis) return k;
  }
  return null;
}

export const SCALES = {
  major: { name: 'Major', ivs: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'] },
  minor: { name: 'Natural minor', ivs: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'] },
  hminor: { name: 'Harmonic minor', ivs: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'] },
  majpent: { name: 'Major pentatonic', ivs: ['P1', 'M2', 'M3', 'P5', 'M6'] },
  minpent: { name: 'Minor pentatonic', ivs: ['P1', 'm3', 'P4', 'P5', 'm7'] },
  blues: { name: 'Blues', ivs: ['P1', 'm3', 'P4', 'd5', 'P5', 'm7'] },
};

export const scale = (tonic, type) => SCALES[type].ivs.map((iv) => up(tonic, iv));

export const CHORDS = {
  maj: { name: 'major', sym: '', ivs: ['P1', 'M3', 'P5'] },
  min: { name: 'minor', sym: 'm', ivs: ['P1', 'm3', 'P5'] },
  dim: { name: 'diminished', sym: '°', ivs: ['P1', 'm3', 'd5'] },
  aug: { name: 'augmented', sym: '+', ivs: ['P1', 'M3', 'A5'] },
  maj7: { name: 'major 7th', sym: 'maj7', ivs: ['P1', 'M3', 'P5', 'M7'] },
  dom7: { name: 'dominant 7th', sym: '7', ivs: ['P1', 'M3', 'P5', 'm7'] },
  min7: { name: 'minor 7th', sym: 'm7', ivs: ['P1', 'm3', 'P5', 'm7'] },
  hdim7: { name: 'half-diminished 7th', sym: 'ø7', ivs: ['P1', 'm3', 'd5', 'm7'] },
  dim7: { name: 'diminished 7th', sym: '°7', ivs: ['P1', 'm3', 'd5', 'd7'] },
};

export const chord = (root, q) => CHORDS[q].ivs.map((iv) => up(root, iv));
export const chordSym = (root, q) => fmt(root) + CHORDS[q].sym;

export function chordQuality(notes) {
  const r = notes[0];
  const ivs = notes.map((n) => {
    const steps = mod(parse(n).li - parse(r).li, 7);
    const semis = mod(pcOf(n) - pcOf(r), 12);
    return Object.keys(INTERVALS).find((k) => INTERVALS[k].steps === steps && INTERVALS[k].semis === semis);
  });
  for (const [q, c] of Object.entries(CHORDS)) {
    if (c.ivs.length === ivs.length && c.ivs.every((v, i) => v === ivs[i])) return q;
  }
  return null;
}

// Major keys with signature (+ sharps, - flats)
export const MAJOR_KEYS = [
  { k: 'C', sig: 0 }, { k: 'G', sig: 1 }, { k: 'D', sig: 2 }, { k: 'A', sig: 3 }, { k: 'E', sig: 4 },
  { k: 'B', sig: 5 }, { k: 'F#', sig: 6 }, { k: 'C#', sig: 7 },
  { k: 'F', sig: -1 }, { k: 'Bb', sig: -2 }, { k: 'Eb', sig: -3 }, { k: 'Ab', sig: -4 },
  { k: 'Db', sig: -5 }, { k: 'Gb', sig: -6 }, { k: 'Cb', sig: -7 },
];
// The 12 everyday keys, in a sensible learning order
export const COMMON_KEYS = ['C', 'G', 'F', 'D', 'Bb', 'A', 'Eb', 'E', 'Ab', 'B', 'Db', 'F#'];
// Circle of fifths order (clockwise from C)
export const CIRCLE = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
export const CIRCLE_MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D'];
export const MINOR_KEYS = ['A', 'E', 'D', 'B', 'G', 'C', 'F#', 'F', 'C#', 'Bb', 'G#', 'Eb'];

export const sigOf = (key) => MAJOR_KEYS.find((x) => x.k === key).sig;
export const relMinor = (key) => up(key, 'M6');
export const relMajor = (minorKey) => up(minorKey, 'm3');
export function sigText(sig) {
  if (sig === 0) return 'no sharps or flats';
  const n = Math.abs(sig);
  return `${n} ${sig > 0 ? 'sharp' : 'flat'}${n > 1 ? 's' : ''}`;
}
export const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// Diatonic chords
export const NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
export const MINOR_NUMERALS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];
export function diatonicTriad(key, degree, mode = 'major') {
  const s = scale(key, mode);
  return [s[degree], s[(degree + 2) % 7], s[(degree + 4) % 7]];
}
export function diatonicSeventh(key, degree) {
  const s = scale(key, 'major');
  return [s[degree], s[(degree + 2) % 7], s[(degree + 4) % 7], s[(degree + 6) % 7]];
}
export function numeralIndex(num) { return NUMERALS.indexOf(num); }
export function triadSym(notes) { return chordSym(notes[0], chordQuality(notes)); }

// Roots used for "any key" questions: avoids awkward spellings
export const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Prefer a readable name for a pitch class (flats except F#)
const PC_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PC_BOTH = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
export const pcName = (pc) => PC_NAMES[mod(pc, 12)];
export const pcBoth = (pc) => PC_BOTH[mod(pc, 12)];
export const midiName = (m) => PC_NAMES[mod(m, 12)] + (Math.floor(m / 12) - 1);

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidiFloat = (f) => 69 + 12 * Math.log2(f / 440);

// Place a pitch-class list into a sensible octave for playback
export function voice(notes, base = 60) {
  let prev = base - 1;
  return notes.map((n) => {
    let m = pcOf(n) + 12 * Math.floor(base / 12);
    while (m <= prev) m += 12;
    prev = m;
    return m;
  });
}
// Notes with octave for staff display, stacking upward from a starting octave
export function withOctaves(notes, startOct = 4) {
  let oct = startOct; let prevD = -Infinity;
  return notes.map((n) => {
    let s = n + oct;
    while (diatonic(s) <= prevD) { oct++; s = n + oct; }
    prevD = diatonic(s);
    return s;
  });
}

// Seeded RNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
export function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
