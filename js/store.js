// Progress saved on the device (localStorage), with export/import for backup.
const KEY = 'fifths.v1';

const DEFAULTS = () => ({
  cards: {},            // cardId -> FSRS state
  nodes: {},            // nodeId -> { placed, lessonSeen }
  settings: { input: 'keyboard', labels: 'c', sound: true, dailyGoal: 20, micSensitivity: 0.5 },
  calib: { offsets: {}, global: 0, date: null },
  rating: { r: 800, n: 0, history: [] },
  rush: { best: 0 },
  sprint: { best: {} },
  daily: { date: null, result: null, streak: 0, lastSolved: null },
  streak: { count: 0, last: null },
  today: { date: null, done: 0 },
  xp: 0,
  noteStats: {},
});

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS();
    const s = JSON.parse(raw);
    const d = DEFAULTS();
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    s.settings = { ...d.settings, ...s.settings };
    return s;
  } catch (e) {
    return DEFAULTS();
  }
}

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
  }, 150);
}

export const S = () => state;

export const localDate = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function yesterday() { return localDate(Date.now() - 86400000); }

// Record activity for streak + daily goal
export function recordActivity(n = 1, xp = 0) {
  const today = localDate();
  if (state.today.date !== today) state.today = { date: today, done: 0 };
  state.today.done += n;
  state.xp += xp;
  if (state.streak.last !== today) {
    state.streak.count = state.streak.last === yesterday() ? state.streak.count + 1 : 1;
    state.streak.last = today;
  }
  save();
}

export function currentStreak() {
  const s = state.streak;
  if (s.last === localDate() || s.last === yesterday()) return s.count;
  return 0;
}

export function todayDone() {
  return state.today.date === localDate() ? state.today.done : 0;
}

export function exportJSON() { return JSON.stringify(state); }
export function importJSON(txt) {
  const s = JSON.parse(txt);
  if (!s || typeof s !== 'object' || !s.cards) throw new Error('Not a Fifths backup file');
  localStorage.setItem(KEY, JSON.stringify(s));
  state = load();
}
export function resetAll() { localStorage.removeItem(KEY); state = DEFAULTS(); }

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
