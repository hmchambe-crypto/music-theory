// Skill tree: topics, lessons, and question generators for every card.
import * as T from './theory.js';
import { renderStaff } from './staff.js';

const { fmt, pick, shuffle } = T;
const b = (s) => `<b>${s}</b>`;
const names = (arr) => arr.map((n) => fmt(n)).join(' ');

// ---------- helpers ----------
const LINE_MNEMONIC = {
  treble: { lines: 'E G B D F — “Every Good Boy Does Fine”', spaces: 'F A C E — spells “FACE”' },
  bass: { lines: 'G B D F A — “Good Boys Do Fine Always”', spaces: 'A C E G — “All Cows Eat Grass”' },
};
const BOTTOM = { treble: 30, bass: 18 };
const ORD = ['1st', '2nd', '3rd', '4th', '5th'];

export function describePos(clef, n) {
  const off = T.diatonic(n) - BOTTOM[clef];
  if (T.stripOct(n) === 'C' && T.octOf(n) === 4) return 'Middle C — one ledger line ' + (clef === 'treble' ? 'below the treble staff' : 'above the bass staff');
  if (off >= 0 && off <= 8) {
    if (off % 2 === 0) return `${ORD[off / 2]} line from the bottom`;
    return `${ORD[(off - 1) / 2]} space from the bottom`;
  }
  if (off === -1) return 'just below the bottom line';
  if (off === 9) return 'just above the top line';
  if (off < 0) {
    const ledgers = Math.floor(-off / 2);
    return off % 2 === 0 ? `on ${ledgers} ledger line${ledgers > 1 ? 's' : ''} below` : `below ${ledgers} ledger line${ledgers > 1 ? 's' : ''}`;
  }
  const ledgers = Math.floor((off - 8) / 2);
  return off % 2 === 0 ? `on ${ledgers} ledger line${ledgers > 1 ? 's' : ''} above` : `above ${ledgers} ledger line${ledgers > 1 ? 's' : ''}`;
}

const KEY_TIPS = {
  0: 'C is the white key just left of the group of two black keys.',
  2: 'D sits in the middle of the two black keys.',
  4: 'E is just right of the two black keys.',
  5: 'F is just left of the group of three black keys.',
  7: 'G is between the 1st and 2nd black keys of the group of three.',
  9: 'A is between the 2nd and 3rd black keys of the group of three.',
  11: 'B is just right of the three black keys.',
  1: 'C♯/D♭ is the black key between C and D (left of the pair).',
  3: 'D♯/E♭ is the black key between D and E (right of the pair).',
  6: 'F♯/G♭ is the first black key of the group of three.',
  8: 'G♯/A♭ is the middle black key of the group of three.',
  10: 'A♯/B♭ is the last black key of the group of three.',
};

function noteAnswer(n) { return { type: 'note', pc: T.pcOf(n), name: n }; }

function choiceQ(prompt, correct, distractors, extra = {}) {
  const opts = shuffle([correct, ...distractors.filter((d) => d !== correct).slice(0, 3)]);
  return { prompt, answer: { type: 'choice', options: opts, correct: [opts.indexOf(correct)] }, ...extra };
}

const simpleRoots = (filterFn) => T.ROOTS.filter(filterFn || (() => true));
const okSpelling = (notes) => notes.every((n) => Math.abs(T.parse(n).acc) <= 1);

function rootFor(build, tries = 30) {
  for (let i = 0; i < tries; i++) {
    const r = pick(T.ROOTS);
    if (okSpelling(build(r))) return r;
  }
  return 'C';
}

const keyName = (k) => fmt(k) + ' major';
const minorName = (k) => fmt(k) + ' minor';

// ---------- nodes ----------
export const NODES = [];
const node = (n) => { NODES.push(n); return n; };

// Tier 0 -----------------------------------------------------------------
node({
  id: 'keys', title: 'Piano Keys', icon: '🎹', tier: 0, col: 1, prereqs: [],
  blurb: 'Find every note on the keyboard.',
  lesson: `<p>The piano repeats the same 12 keys over and over. Find your way by the <b>black-key groups</b>: twos and threes.</p>
  <ul><li>White keys use the letters <b>A B C D E F G</b>, then repeat.</li>
  <li><b>C</b> is always just left of the two black keys. Use it as your anchor.</li>
  <li>A black key is named from its neighbours: the key right of C is <b>C♯</b> (“C sharp”, one step up from C) and also <b>D♭</b> (“D flat”, one step down from D). Same key, two names.</li></ul>
  <p>Each key to the next (white or black) is a <b>half step</b>.</p>`,
  cards: ['C', 'E', 'D', 'F', 'G', 'B', 'A', 'C#', 'Bb', 'F#', 'Eb', 'Ab'].map((n) => 'kbd:' + n),
  q(id) {
    const n = id.split(':')[1];
    const pc = T.pcOf(n);
    const label = [1, 3, 6, 8, 10].includes(pc) ? T.pcBoth(pc) : fmt(n);
    return { prompt: `Play ${b(label)}`, answer: noteAnswer(n), explain: KEY_TIPS[pc] };
  },
});

// Tier 1 -----------------------------------------------------------------
function readingQ(clef, n, extra = '') {
  const mn = LINE_MNEMONIC[clef];
  return {
    prompt: 'Play this note',
    staff: { clef, groups: [n] },
    answer: noteAnswer(n),
    explain: `${b(fmt(n, true))} — ${describePos(clef, n)}.${extra} <span class="muted">Lines: ${mn.lines}. Spaces: ${mn.spaces}.</span>`,
  };
}

node({
  id: 'treble', title: 'Treble Clef', icon: 'mus:\uE050', tier: 1, col: 0, prereqs: ['keys'],
  blurb: 'Read notes for the right hand.',
  lesson: `<p>The <b>treble clef</b> (G clef) curls around the 2nd line, marking it as <b>G above middle C</b>. It's usually your right hand.</p>
  <div class="center">${renderStaff({ clef: 'treble', groups: ['E4', 'G4', 'B4', 'D5', 'F5'] })}</div>
  <p><b>Lines</b> bottom to top: E G B D F — “Every Good Boy Does Fine”.</p>
  <div class="center">${renderStaff({ clef: 'treble', groups: ['F4', 'A4', 'C5', 'E5'] })}</div>
  <p><b>Spaces</b> spell <b>F A C E</b>. Middle C sits on a little ledger line below the staff.</p>
  <p class="muted">Tip: don't count up from the bottom every time. Learn a few landmark notes (G line, middle C, the top F) and read from the nearest one.</p>`,
  cards: ['E4', 'G4', 'B4', 'D5', 'F5', 'F4', 'A4', 'C5', 'E5', 'C4', 'D4', 'G5', 'A5'].map((n) => 'read:treble:' + n),
  q(id) { const [, clef, n] = id.split(':'); return readingQ(clef, n); },
});

node({
  id: 'bass', title: 'Bass Clef', icon: 'mus:\uE062', tier: 1, col: 1, prereqs: ['keys'],
  blurb: 'Read notes for the left hand.',
  lesson: `<p>The <b>bass clef</b> (F clef) has two dots around the 4th line, marking it as <b>F below middle C</b>. It's usually your left hand.</p>
  <div class="center">${renderStaff({ clef: 'bass', groups: ['G2', 'B2', 'D3', 'F3', 'A3'] })}</div>
  <p><b>Lines</b>: G B D F A — “Good Boys Do Fine Always”.</p>
  <div class="center">${renderStaff({ clef: 'bass', groups: ['A2', 'C3', 'E3', 'G3'] })}</div>
  <p><b>Spaces</b>: A C E G — “All Cows Eat Grass”. Middle C sits on a ledger line just above.</p>`,
  cards: ['G2', 'B2', 'D3', 'F3', 'A3', 'A2', 'C3', 'E3', 'G3', 'C4', 'B3', 'F2', 'E2'].map((n) => 'read:bass:' + n),
  q(id) { const [, clef, n] = id.split(':'); return readingQ(clef, n); },
});

node({
  id: 'steps', title: 'Half & Whole Steps', icon: '↕️', tier: 1, col: 2, prereqs: ['keys'],
  blurb: 'The building blocks of scales.',
  lesson: `<p>A <b>half step</b> is the very next key, black or white. A <b>whole step</b> is two half steps, skipping one key.</p>
  <ul><li>E→F and B→C are half steps with no black key between them.</li>
  <li>C→D is a whole step (it skips C♯).</li></ul>
  <p>Every scale is a pattern of half and whole steps, so this is worth making automatic.</p>`,
  cards: ['step:H:up', 'step:W:up', 'step:H:down', 'step:W:down'],
  q(id) {
    const [, s, dir] = id.split(':');
    const iv = s === 'H' ? 'm2' : 'M2';
    const root = pick(['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'F#']);
    const ans = dir === 'up' ? T.up(root, iv) : T.down(root, iv);
    return {
      prompt: `Play a ${b((s === 'H' ? 'half' : 'whole') + ' step ' + (dir === 'up' ? 'above' : 'below'))} ${b(fmt(root))}`,
      answer: noteAnswer(ans), context: [T.pcOf(root)],
      explain: `${fmt(root)} → ${fmt(ans)} (${s === 'H' ? '1 half step' : '2 half steps'}).`,
    };
  },
});

// Tier 2 -----------------------------------------------------------------
node({
  id: 'ledger', title: 'Ledger Lines', icon: '➖', tier: 2, col: 0, prereqs: ['treble', 'bass'],
  blurb: 'Notes above and below the staff.',
  lesson: `<p><b>Ledger lines</b> extend the staff. Keep the line–space pattern going: line, space, line…</p>
  <div class="center">${renderStaff({ clef: 'treble', groups: ['A3', 'C4', 'A5', 'C6'] })}</div>
  <p>Landmarks: two ledger lines above treble is <b>C6</b> (high C). Two ledger lines below bass is <b>C2</b>. The treble notes just below middle C (B3, A3) are the same notes as the top of the bass clef.</p>`,
  cards: ['read:treble:A3', 'read:treble:B5', 'read:bass:D4', 'read:bass:C2', 'read:treble:C6', 'read:bass:E4',
    'read:treble:G3', 'read:bass:D2', 'read:treble:D6', 'read:bass:F4', 'read:treble:B3', 'read:bass:B1'],
  q(id) { const [, clef, n] = id.split(':'); return readingQ(clef, n); },
});

node({
  id: 'accidentals', title: 'Sharps & Flats', icon: '♯', tier: 2, col: 1, prereqs: ['treble'],
  blurb: 'Read accidentals on the staff.',
  lesson: `<p>An <b>accidental</b> sits just before a note:</p>
  <ul><li><b>♯ sharp</b>: one half step higher (next key to the right)</li>
  <li><b>♭ flat</b>: one half step lower (next key to the left)</li>
  <li><b>♮ natural</b>: cancels a sharp or flat</li></ul>
  <div class="center">${renderStaff({ clef: 'treble', groups: ['F#4', 'Bb4', 'C#5', 'Eb5'] })}</div>
  <p>Sometimes a sharp or flat lands on a white key: E♯ is F, and C♭ is B.</p>`,
  cards: ['acc:treble:F#4', 'acc:treble:Bb4', 'acc:treble:C#5', 'acc:treble:Eb5', 'acc:treble:G#4', 'acc:treble:Ab4',
    'acc:bass:Bb2', 'acc:bass:F#3', 'acc:treble:Db5', 'acc:bass:Eb3', 'acc:treble:E#4', 'acc:bass:C#3'],
  q(id) {
    const [, clef, n] = id.split(':');
    const p = T.parse(n);
    return {
      prompt: 'Play this note', staff: { clef, groups: [n] }, answer: noteAnswer(n),
      explain: `${b(fmt(n))}: ${p.L} ${describePos(clef, n)}, ${p.acc > 0 ? 'raised' : 'lowered'} a half step.${n.startsWith('E#') ? ' E♯ is played on the F key.' : ''}`,
    };
  },
});

node({
  id: 'major', title: 'Major Scales', icon: '🎼', tier: 2, col: 2, prereqs: ['steps'],
  blurb: 'Build all 12 major scales.',
  lesson: `<p>A <b>major scale</b> uses 7 notes with this pattern of steps:</p>
  <p class="big center">W W H W W W H</p>
  <p>Starting on C, that's all white keys: C D E F G A B (C). Start anywhere else and you'll need black keys to keep the pattern.</p>
  <p><b>Spelling rule:</b> every letter appears exactly once. That's why F major has B♭, not A♯.</p>
  <p>Play the 7 notes going up from the tonic. You don't need to repeat the top note.</p>`,
  cards: T.COMMON_KEYS.map((k) => 'scale:major:' + k),
  q: scaleQ,
});

function scaleQ(id) {
  const [, type, k] = id.split(':');
  const root = k === 'any' ? rootFor((r) => T.scale(r, type)) : k;
  const notes = T.scale(root, type);
  const pattern = { major: 'W W H W W W H', minor: 'W H W W H W W', hminor: 'W H W W H (W+H) H', majpent: 'major scale minus 4th and 7th', minpent: 'minor scale minus 2nd and 6th', blues: 'minor pentatonic plus the ♭5 “blue note”' }[type];
  return {
    prompt: `Play the ${b(fmt(root) + ' ' + T.SCALES[type].name.toLowerCase())} scale, going up`,
    answer: { type: 'seq', notes }, context: [T.pcOf(root)],
    staff: null,
    explain: `${b(names(notes))} <span class="muted">(${pattern})</span>`,
    reveal: { clef: 'treble', groups: T.withOctaves(notes, 4) },
  };
}

const IV_BUILD = ['P5', 'P4', 'P8', 'M3', 'm3', 'M2', 'm2', 'M6', 'm6', 'm7', 'M7', 'A4'];
const IV_HINT = {
  m2: '1 half step', M2: '2 half steps', m3: '3 half steps', M3: '4 half steps', P4: '5 half steps', A4: '6 half steps — exactly half an octave',
  P5: '7 half steps', m6: '8 half steps', M6: '9 half steps', m7: '10 half steps', M7: '11 half steps — one below the octave', P8: '12 half steps',
};
node({
  id: 'intervals', title: 'Intervals', icon: '📏', tier: 2, col: 3, prereqs: ['steps'],
  blurb: 'The distance between two notes.',
  lesson: `<p>An <b>interval</b> is the distance between two notes. Count the letters for the number (C→E is a 3rd: C, D, E), then the half steps for the quality.</p>
  <table class="tbl"><tr><th>Interval</th><th>Half steps</th><th>From C</th></tr>
  ${IV_BUILD.slice().sort((a, b2) => T.INTERVALS[a].semis - T.INTERVALS[b2].semis).map((iv) => `<tr><td>${T.INTERVALS[iv].name}</td><td>${T.INTERVALS[iv].semis}</td><td>C→${fmt(T.up('C', iv))}</td></tr>`).join('')}
  </table>
  <p class="muted">Shortcut: in a major scale, every note above the tonic is a major or perfect interval.</p>`,
  cards: [...IV_BUILD.map((iv) => 'int:' + iv), 'intid:P5', 'intid:M3', 'intid:m3', 'intid:P4', 'intid:M6', 'intid:m7', 'intid:P8'],
  q(id) {
    const [kind, iv] = id.split(':');
    if (kind === 'int') {
      const root = rootFor((r) => [T.up(r, iv)]);
      const ans = T.up(root, iv);
      return {
        prompt: `Play a ${b(T.INTERVALS[iv].name.toLowerCase())} above ${b(fmt(root))}`,
        answer: noteAnswer(ans), context: [T.pcOf(root)],
        explain: `${fmt(root)} → ${b(fmt(ans))} (${IV_HINT[iv]}).`,
      };
    }
    // identify on the staff
    let lo;
    for (let i = 0; i < 30; i++) {
      lo = pick(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb3', 'Eb4', 'B3', 'F#4']);
      if (okSpelling([T.up(lo, iv)])) break;
    }
    const hi = T.up(lo, iv);
    const pool = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];
    const near = shuffle(pool.filter((x) => x !== iv && Math.abs(T.INTERVALS[x].steps - T.INTERVALS[iv].steps) <= 1));
    const q = choiceQ('Name this interval', T.INTERVALS[iv].name, near.map((x) => T.INTERVALS[x].name), {
      staff: { clef: 'treble', groups: [lo, hi] },
      audio: { midis: [T.midiOf(lo), T.midiOf(hi)], mode: 'seq' },
      explain: `${fmt(lo)} → ${fmt(hi)}: ${T.INTERVALS[iv].steps + 1} letters, ${T.INTERVALS[iv].semis} half steps = ${b(T.INTERVALS[iv].name)}.`,
    });
    return q;
  },
});

// Tier 3 -----------------------------------------------------------------
function sigDistractors(sig) {
  const cands = T.MAJOR_KEYS.filter((k) => Math.abs(k.sig) <= 6 && k.sig !== sig && (Math.abs(k.sig - sig) <= 2 || k.sig === -sig));
  return shuffle(cands).map((k) => k.k);
}
const sigLabel = (sig) => (sig === 0 ? 'No sharps or flats' : T.sigText(sig).replace(/^./, (c) => c.toUpperCase()));

node({
  id: 'keysigs', title: 'Key Signatures', icon: '🔑', tier: 3, col: 2, prereqs: ['major'],
  blurb: 'Recognise any key at a glance.',
  lesson: `<p>A <b>key signature</b> lists the sharps or flats of a scale once, at the start of each line, so you don't need to write them on every note.</p>
  <p><b>Order of sharps</b>: F C G D A E B — “Father Charles Goes Down And Ends Battle”.<br>
  <b>Order of flats</b>: the same backwards, B E A D G C F.</p>
  <div class="center">${renderStaff({ clef: 'treble', sig: 4 })} ${renderStaff({ clef: 'treble', sig: -3 })}</div>
  <p><b>Sharp keys:</b> the key is a half step above the last sharp (4 sharps, last is D♯, so E major).<br>
  <b>Flat keys:</b> the key is the second-to-last flat (3 flats: B♭ E♭ <b>A♭</b>, so E♭ major). One flat is F major.</p>`,
  cards: (() => {
    const out = ['order:sharps'];
    T.COMMON_KEYS.forEach((k, i) => { out.push('sig2key:' + k); out.push('key2sig:' + k); if (i === 2) out.push('order:flats'); });
    return out;
  })(),
  q(id) {
    const [kind, k] = id.split(':');
    if (kind === 'order') {
      const seq = k === 'sharps' ? T.SHARP_ORDER : T.FLAT_ORDER;
      return {
        prompt: `Tap the ${b('order of ' + k)}`, answer: { type: 'letters', seq },
        explain: k === 'sharps' ? 'F C G D A E B — “Father Charles Goes Down And Ends Battle”.' : 'B E A D G C F — the sharps backwards (“BEAD Greatest Common Factor”).',
      };
    }
    const sig = T.sigOf(k);
    const tip = sig > 0 ? `last sharp is ${fmt(T.SHARP_ORDER[sig - 1] + '#')}, a half step below ${fmt(k)}` : sig < -1 ? `second-to-last flat is ${fmt(T.FLAT_ORDER[-sig - 2] + 'b')}` : sig === -1 ? 'one flat is always F major' : 'C major has none';
    if (kind === 'sig2key') {
      return choiceQ('Which major key has this signature?', keyName(k), sigDistractors(sig).map(keyName), {
        staff: { clef: 'treble', sig }, explain: `${sigLabel(sig)} = ${b(keyName(k))} (${tip}).`,
      });
    }
    const opts = [sig, sig + 1, sig - 1, -sig, sig + 2, sig - 2].filter((x, i, a) => Math.abs(x) <= 7 && a.indexOf(x) === i);
    return choiceQ(`What is the key signature of ${b(keyName(k))}?`, sigLabel(sig), shuffle(opts.slice(1)).map(sigLabel), {
      explain: `${keyName(k)}: ${b(sigLabel(sig).toLowerCase())} (${tip}).`, revealStaff: { clef: 'treble', sig },
    });
  },
});

node({
  id: 'minor', title: 'Minor Scales', icon: '🌙', tier: 3, col: 1, prereqs: ['major'],
  blurb: 'Natural and harmonic minor.',
  lesson: `<p>The <b>natural minor</b> scale has the pattern <b>W H W W H W W</b>. Compared with major, the 3rd, 6th and 7th are lowered.</p>
  <p>A minor = A B C D E F G: all white keys, the same notes as C major. A minor is the <b>relative minor</b> of C major.</p>
  <p>The <b>harmonic minor</b> raises the 7th back up (A minor → G♯). That gives a strong pull back to the tonic and an exotic gap between the 6th and 7th.</p>`,
  cards: ['A', 'E', 'D', 'B', 'G', 'C', 'F#', 'F', 'C#', 'Bb', 'G#', 'Eb'].map((k) => 'scale:minor:' + k)
    .concat(['A', 'E', 'D', 'G', 'C', 'B'].map((k) => 'scale:hminor:' + k)),
  q: scaleQ,
});

const TRIAD_ROOTS = T.COMMON_KEYS;
node({
  id: 'triads', title: 'Triads', icon: '🔺', tier: 3, col: 3, prereqs: ['intervals'],
  blurb: 'Major, minor, diminished, augmented.',
  lesson: `<p>A <b>triad</b> stacks two 3rds: root, 3rd, 5th.</p>
  <table class="tbl"><tr><th>Type</th><th>Recipe</th><th>On C</th></tr>
  <tr><td>Major</td><td>M3 + m3 (4 + 3 half steps)</td><td>C E G</td></tr>
  <tr><td>Minor</td><td>m3 + M3 (3 + 4)</td><td>C E♭ G</td></tr>
  <tr><td>Diminished</td><td>m3 + m3 (3 + 3)</td><td>C E♭ G♭</td></tr>
  <tr><td>Augmented</td><td>M3 + M3 (4 + 4)</td><td>C E G♯</td></tr></table>
  <p>Play the notes one at a time or together, in any order. Major sounds bright, minor dark, diminished tense, augmented dreamy and unresolved.</p>`,
  cards: (() => {
    const out = [];
    TRIAD_ROOTS.forEach((r, i) => { out.push('triad:maj:' + r); out.push('triad:min:' + (T.relMinor(r))); if (i === 4) out.push('triad:dim:any'); if (i === 7) out.push('triad:aug:any'); });
    return out;
  })(),
  q(id) {
    const [, qual, r0] = id.split(':');
    const root = r0 === 'any' ? rootFor((r) => T.chord(r, qual)) : r0;
    const notes = T.chord(root, qual);
    return {
      prompt: `Play ${b(fmt(root) + ' ' + T.CHORDS[qual].name)} <span class="muted">(${T.chordSym(root, qual)})</span>`,
      answer: { type: 'set', notes }, context: [T.pcOf(root)],
      explain: `${T.chordSym(root, qual)} = ${b(names(notes))}`,
      reveal: { clef: 'treble', groups: [T.withOctaves(notes, 4)] },
    };
  },
});

const EAR_IVS = ['P5', 'P8', 'M3', 'm3', 'P4', 'M2', 'M6', 'm2', 'm7', 'm6', 'M7', 'A4'];
const EAR_SONGS = {
  m2: '“Jaws”', M2: '“Happy Birthday” (Hap-py)', m3: '“Greensleeves” (A-las)', M3: '“When the Saints” (Oh when)', P4: '“Here Comes the Bride”',
  A4: '“The Simpsons” (The Simp-)', P5: '“Twinkle Twinkle” (Twin-kle… lit-)', m6: '“The Entertainer” (opening leap)', M6: '“My Bonnie” (My Bon-)', m7: '“Somewhere” (There’s a)', M7: '“Take On Me” (chorus leap)', P8: '“Somewhere Over the Rainbow” (Some-where)',
};
node({
  id: 'ear-int', title: 'Ear: Intervals', icon: '👂', tier: 3, col: 4, prereqs: ['intervals'],
  blurb: 'Recognise intervals by sound.',
  lesson: `<p>You'll hear two notes, first one after the other, then together. Name the interval.</p>
  <p>Linking each interval to the start of a song you know helps a lot:</p>
  <ul>${EAR_IVS.map((iv) => `<li><b>${T.INTERVALS[iv].name}</b>: ${EAR_SONGS[iv]}</li>`).join('')}</ul>`,
  cards: EAR_IVS.map((iv) => 'ear:int:' + iv),
  q(id, ctx) {
    const iv = id.split(':')[2];
    const known = (ctx && ctx.known && ctx.known.length >= 3 ? ctx.known : EAR_IVS.slice(0, 4)).filter((x) => x !== iv);
    const lo = 55 + Math.floor(Math.random() * 10);
    const hi = lo + T.INTERVALS[iv].semis;
    return choiceQ('Which interval do you hear?', T.INTERVALS[iv].name, shuffle(known).map((x) => T.INTERVALS[x].name), {
      audio: { midis: [lo, hi], mode: 'both' }, autoplay: true,
      explain: `${b(T.INTERVALS[iv].name)} — ${T.INTERVALS[iv].semis} half steps. Think ${EAR_SONGS[iv]}.`,
    });
  },
});

// Tier 4 -----------------------------------------------------------------
node({
  id: 'circle', title: 'Circle of Fifths', icon: '⭕', tier: 4, col: 2, prereqs: ['keysigs'],
  blurb: 'The map of all keys.',
  lesson: `<p>Arrange the 12 keys so each is a <b>perfect 5th</b> above the last and you get the <b>circle of fifths</b>. Tap a key to hear its chord.</p>
  <div class="center" id="circle-slot"></div>
  <ul><li><b>Clockwise</b> (up a 5th) adds one sharp: C → G → D → A…</li>
  <li><b>Counter-clockwise</b> (up a 4th) adds one flat: C → F → B♭ → E♭…</li>
  <li>The inner ring shows each key's <b>relative minor</b>, a minor 3rd below (or a major 6th above) with the same key signature.</li>
  <li>Neighbours on the circle share 6 of 7 notes, so they're the easiest keys to move between. Progressions often step around it, e.g. ii → V → I.</li></ul>`,
  cards: (() => {
    const out = [];
    T.CIRCLE.forEach((k) => { out.push('cof:cw:' + k); out.push('cof:ccw:' + k); out.push('rel:' + k); });
    return out;
  })(),
  q(id) {
    const parts = id.split(':');
    if (parts[0] === 'rel') {
      const k = parts[1];
      const m = T.relMinor(k);
      return { prompt: `What is the ${b('relative minor')} of ${b(keyName(k))}? Play its tonic.`, answer: noteAnswer(m), context: [T.pcOf(k)], explain: `${keyName(k)} → ${b(minorName(m))} (down a minor 3rd). Both have ${T.sigText(T.sigOf(k))}.` };
    }
    const [, dir, k] = parts;
    const i = T.CIRCLE.indexOf(k);
    const next = T.CIRCLE[(i + (dir === 'cw' ? 1 : 11)) % 12];
    return {
      prompt: `On the circle of fifths, which key comes ${b(dir === 'cw' ? 'clockwise' : 'counter-clockwise')} after ${b(fmt(k))}?`,
      answer: noteAnswer(next), context: [T.pcOf(k)],
      explain: `${fmt(k)} → ${b(fmt(next))} (${dir === 'cw' ? 'up a perfect 5th, one more sharp / one less flat' : 'up a perfect 4th, one more flat / one less sharp'}). ${keyName(next)}: ${T.sigText(T.sigOf(next))}.`,
    };
  },
});

node({
  id: 'diatonic', title: 'Chords in a Key', icon: '🏛️', tier: 4, col: 3, prereqs: ['triads', 'major'],
  blurb: 'Roman numerals I to vii°.',
  lesson: `<p>Build a triad on each note of a major scale, using only notes from that scale, and you get the key's 7 <b>diatonic chords</b>:</p>
  <p class="big center">I &nbsp; ii &nbsp; iii &nbsp; IV &nbsp; V &nbsp; vi &nbsp; vii°</p>
  <p>Uppercase = major, lowercase = minor, ° = diminished. The pattern is the same in every major key.</p>
  <p>In C: C, Dm, Em, F, G, Am, B°. In G: G, Am, Bm, C, D, Em, F♯°.</p>`,
  cards: ['I', 'V', 'IV', 'vi', 'ii', 'iii', 'vii°'].flatMap((n, i) => (i % 2 === 0 ? ['dia:' + n, 'qual:' + n] : ['dia:' + n, 'qual:' + n])),
  q(id) {
    const [kind, num] = id.split(':');
    const deg = T.numeralIndex(num);
    if (kind === 'qual') {
      const qual = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'diminished'][deg];
      return choiceQ(`In any major key, the ${b(num)} chord is…`, qual, ['major', 'minor', 'diminished', 'augmented'], {
        explain: `${num} is ${b(qual)}. Pattern: I ii iii IV V vi vii° → Major, minor, minor, Major, Major, minor, diminished.`,
      });
    }
    const key = pick(T.COMMON_KEYS);
    const notes = T.diatonicTriad(key, deg);
    return {
      prompt: `In ${b(keyName(key))}, play the ${b(num)} chord`,
      answer: { type: 'set', notes }, context: [T.pcOf(key)],
      explain: `${num} in ${fmt(key)} = ${b(T.triadSym(notes))} (${names(notes)}). Scale: ${names(T.scale(key, 'major'))}.`,
      reveal: { clef: 'treble', groups: [T.withOctaves(notes, 4)], sig: T.sigOf(key), hideAcc: true },
    };
  },
});

node({
  id: 'sevenths', title: 'Seventh Chords', icon: '7️⃣', tier: 4, col: 4, prereqs: ['triads'],
  blurb: 'Richer, jazzier chords.',
  lesson: `<p>Add another 3rd on top of a triad to get a <b>seventh chord</b>.</p>
  <table class="tbl"><tr><th>Name</th><th>Symbol</th><th>On C</th></tr>
  <tr><td>Major 7th</td><td>Cmaj7</td><td>C E G B</td></tr>
  <tr><td>Dominant 7th</td><td>C7</td><td>C E G B♭</td></tr>
  <tr><td>Minor 7th</td><td>Cm7</td><td>C E♭ G B♭</td></tr>
  <tr><td>Half-diminished</td><td>Cø7</td><td>C E♭ G♭ B♭</td></tr>
  <tr><td>Diminished 7th</td><td>C°7</td><td>C E♭ G♭ B𝄫 (A)</td></tr></table>
  <p>The <b>dominant 7th</b> is built on the V of a key and pulls hard toward I. In C major that's G7.</p>`,
  cards: ['sev:dom7', 'sev:maj7', 'sev:min7', 'sev:V7', 'sev:hdim7', 'sev:dim7'],
  q(id) {
    const qual = id.split(':')[1];
    if (qual === 'V7') {
      const key = pick(T.COMMON_KEYS);
      const notes = T.diatonicSeventh(key, 4);
      return { prompt: `Play the ${b('V7')} (dominant 7th) chord of ${b(keyName(key))}`, answer: { type: 'set', notes }, context: [T.pcOf(key)], explain: `V7 in ${fmt(key)} = ${b(fmt(notes[0]) + '7')} (${names(notes)}).` };
    }
    const root = rootFor((r) => T.chord(r, qual));
    const notes = T.chord(root, qual);
    return {
      prompt: `Play ${b(T.chordSym(root, qual))} <span class="muted">(${fmt(root)} ${T.CHORDS[qual].name})</span>`,
      answer: { type: 'set', notes }, context: [T.pcOf(root)], explain: `${T.chordSym(root, qual)} = ${b(names(notes))}`,
      reveal: { clef: 'treble', groups: [T.withOctaves(notes, 4)] },
    };
  },
});

node({
  id: 'pent', title: 'Pentatonic & Blues', icon: '🎷', tier: 4, col: 1, prereqs: ['major', 'minor'],
  blurb: 'The improviser’s scales.',
  lesson: `<p><b>Pentatonic</b> scales have 5 notes and no half steps, so almost nothing sounds wrong over the right chords. They're the best place to start improvising.</p>
  <ul><li><b>Major pentatonic</b>: 1 2 3 5 6 (C D E G A)</li>
  <li><b>Minor pentatonic</b>: 1 ♭3 4 5 ♭7 (A C D E G). Same notes as C major pentatonic!</li>
  <li><b>Blues</b>: minor pentatonic + ♭5 (A C D E♭ E G)</li></ul>
  <p class="muted">Fun fact: the black keys alone form a G♭ major / E♭ minor pentatonic scale.</p>`,
  cards: ['scale:majpent:C', 'scale:minpent:A', 'scale:blues:A', 'scale:majpent:any', 'scale:minpent:any', 'scale:blues:any', 'scale:majpent:G', 'scale:minpent:E', 'scale:blues:E'],
  q: scaleQ,
});

const EAR_CH = ['maj', 'min', 'dim', 'aug'];
node({
  id: 'ear-chord', title: 'Ear: Chords', icon: '🎧', tier: 4, col: 5, prereqs: ['triads', 'ear-int'],
  blurb: 'Hear major vs minor and more.',
  lesson: `<p>You'll hear a triad, broken then together. Name its quality.</p>
  <ul><li><b>Major</b>: bright, stable, happy</li><li><b>Minor</b>: darker, sad or serious</li>
  <li><b>Diminished</b>: tense, squeezed, spooky</li><li><b>Augmented</b>: floating, unresolved, dreamlike</li></ul>`,
  cards: ['ear:ch:maj', 'ear:ch:min', 'ear:ch:dim', 'ear:ch:aug'],
  q(id, ctx) {
    const qual = id.split(':')[2];
    const known = (ctx && ctx.known && ctx.known.length >= 2 ? ctx.known : ['maj', 'min']).filter((x) => x !== qual);
    const base = 52 + Math.floor(Math.random() * 10);
    const midis = T.CHORDS[qual].ivs.map((iv) => base + T.INTERVALS[iv].semis);
    return choiceQ('What kind of chord is this?', T.CHORDS[qual].name, known.map((x) => T.CHORDS[x].name), {
      audio: { midis, mode: 'both' }, autoplay: true, explain: `That was ${b(T.CHORDS[qual].name)}.`,
    });
  },
});

// Tier 5 -----------------------------------------------------------------
export const PROGS = {
  'I-IV-V-I': ['I', 'IV', 'V', 'I'],
  'I-V-vi-IV': ['I', 'V', 'vi', 'IV'],
  'ii-V-I': ['ii', 'V', 'I'],
  'I-vi-IV-V': ['I', 'vi', 'IV', 'V'],
  'vi-IV-I-V': ['vi', 'IV', 'I', 'V'],
  'I-IV-vi-V': ['I', 'IV', 'vi', 'V'],
};
const FUNC = { I: 'Tonic', iii: 'Tonic', vi: 'Tonic', ii: 'Predominant', IV: 'Predominant', V: 'Dominant', 'vii°': 'Dominant' };
node({
  id: 'progressions', title: 'Progressions', icon: '🔁', tier: 5, col: 3, prereqs: ['diatonic'],
  blurb: 'Common chord progressions in any key.',
  lesson: `<p>Chords have jobs, called <b>functions</b>:</p>
  <ul><li><b>Tonic</b> (I, vi, iii): home, rest</li><li><b>Predominant</b> (IV, ii): moving away</li><li><b>Dominant</b> (V, vii°): tension that wants to resolve home</li></ul>
  <p>Most songs cycle tonic → predominant → dominant → tonic. Progressions to know:</p>
  <ul><li><b>I–IV–V–I</b>: folk, blues, rock</li><li><b>I–V–vi–IV</b>: countless pop songs</li><li><b>ii–V–I</b>: the backbone of jazz</li><li><b>I–vi–IV–V</b>: 50s doo-wop</li></ul>
  <p>Learning them by numeral lets you play them in any key.</p>`,
  cards: ['prog:I-IV-V-I', 'func:V', 'prog:I-V-vi-IV', 'func:IV', 'prog:ii-V-I', 'func:ii', 'prog:I-vi-IV-V', 'func:vi', 'prog:vi-IV-I-V', 'func:vii°', 'prog:I-IV-vi-V'],
  q(id) {
    const [kind, p] = id.split(':');
    if (kind === 'func') {
      return choiceQ(`What is the function of the ${b(p)} chord?`, FUNC[p], ['Tonic', 'Predominant', 'Dominant'], {
        explain: `${p} is ${b(FUNC[p].toLowerCase())}. Tonic: I iii vi. Predominant: ii IV. Dominant: V vii°.`,
      });
    }
    const key = pick(T.COMMON_KEYS);
    const chords = PROGS[p].map((num) => {
      const notes = T.diatonicTriad(key, T.numeralIndex(num));
      return { label: num, sym: T.triadSym(notes), notes };
    });
    return {
      prompt: `Play ${b(PROGS[p].join(' – '))} in ${b(keyName(key))}`,
      answer: { type: 'chords', chords }, context: [T.pcOf(key)],
      explain: chords.map((c) => `${c.label} = ${b(c.sym)}`).join(', '),
    };
  },
});

node({
  id: 'improv', title: 'Improvise', icon: '✨', tier: 5, col: 1, prereqs: [], sandbox: true,
  blurb: 'Jam over backing tracks.',
  cards: [],
});

export const nodeById = Object.fromEntries(NODES.map((n) => [n.id, n]));
export const cardNode = (cardId) => NODES.find((n) => n.cards.includes(cardId));
export const ALL_CARDS = NODES.flatMap((n) => n.cards.map((c) => ({ card: c, node: n.id })));

// Questions sometimes need context (which ear items are already known)
export function makeQuestion(cardId, nodeId, ctx) {
  const n = nodeById[nodeId] || cardNode(cardId);
  const q = n.q(cardId, ctx);
  q.card = cardId; q.node = n.id;
  return q;
}

// Prerequisite closure (all ancestors)
export function ancestors(id, acc = new Set()) {
  for (const p of nodeById[id].prereqs) { if (!acc.has(p)) { acc.add(p); ancestors(p, acc); } }
  return acc;
}
