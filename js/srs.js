// FSRS-5 spaced repetition scheduler (default parameters).
// Grades: 1 Again, 2 Hard, 3 Good, 4 Easy.

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const RETENTION = 0.9;
const DAY = 86400000;
const MAX_IVL = 365;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const initS = (g) => W[g - 1];
const initD = (g) => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

export const retrievability = (elapsedDays, s) => Math.pow(1 + FACTOR * elapsedDays / s, DECAY);

function nextD(d, g) {
  const delta = -W[6] * (g - 3);
  const d1 = d + delta * (10 - d) / 9;
  return clamp(W[7] * initD(4) + (1 - W[7]) * d1, 1, 10);
}

function successS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}

function failS(d, s, r) {
  const f = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.min(f, s);
}

const shortTermS = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]));

function intervalDays(s) {
  const ivl = (s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1);
  return clamp(Math.round(ivl), 1, MAX_IVL);
}

// Returns an updated card. `card` may be undefined for a new card.
export function review(card, grade, now = Date.now()) {
  const c = card ? { ...card } : { reps: 0, lapses: 0 };
  if (!card || !c.s) {
    c.s = initS(grade);
    c.d = initD(grade);
  } else {
    const elapsed = Math.max(0, (now - c.last) / DAY);
    if (elapsed < 0.5) {
      c.s = shortTermS(c.s, grade);
    } else {
      const r = retrievability(elapsed, c.s);
      c.s = grade === 1 ? failS(c.d, c.s, r) : successS(c.d, c.s, r, grade);
    }
    c.d = nextD(c.d, grade);
  }
  c.s = Math.max(0.1, c.s);
  c.reps += 1;
  if (grade === 1) {
    c.lapses += 1;
    c.due = now + 10 * 60000; // see it again in 10 minutes
  } else if (grade === 2 && c.s < 1) {
    c.due = now + 4 * 3600000;
  } else {
    c.due = now + intervalDays(c.s) * DAY;
  }
  c.last = now;
  return c;
}

// Convert a result into a grade using answer speed
export function gradeFor(correct, ms, mistakes, fastMs, slowMs) {
  if (!correct) return 1;
  if (mistakes > 0) return 2;
  if (ms <= fastMs) return 4;
  if (ms <= slowMs) return 3;
  return 2;
}

export const isDue = (c, now = Date.now()) => c && c.due <= now;
