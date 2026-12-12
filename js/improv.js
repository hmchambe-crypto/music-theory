// Improvisation sandbox: backing loop + "safe notes" highlighting that can fade.
import * as T from './theory.js';
import { getCtx, playPad, playBass, playTick } from './audio.js';
import { bus } from './input.js';

const PROGS = {
  'I–V–vi–IV (pop)': { mode: 'major', degs: [0, 4, 5, 3] },
  'I–IV–V–IV (rock)': { mode: 'major', degs: [0, 3, 4, 3] },
  'ii–V–I–I (jazz)': { mode: 'major', degs: [1, 4, 0, 0], sevenths: true },
  '12-bar blues': { mode: 'blues' },
  'i–VI–III–VII (minor)': { mode: 'minor', degs: [0, 5, 2, 6] },
  'i–iv (minor groove)': { mode: 'minor', degs: [0, 0, 3, 3] },
};
const SCALE_FOR = {
  major: [['majpent', 'Major pentatonic (easiest)'], ['major', 'Major scale'], ['chord', 'Chord tones only']],
  minor: [['minpent', 'Minor pentatonic (easiest)'], ['minor', 'Natural minor'], ['blues', 'Blues scale'], ['chord', 'Chord tones only']],
  blues: [['blues', 'Blues scale'], ['minpent', 'Minor pentatonic'], ['majpent', 'Major pentatonic'], ['chord', 'Chord tones only']],
};

function chordsFor(key, progName) {
  const p = PROGS[progName];
  if (p.mode === 'blues') {
    const I = T.chord(key, 'dom7'), IV = T.chord(T.up(key, 'P4'), 'dom7'), V = T.chord(T.up(key, 'P5'), 'dom7');
    return [I, I, I, I, IV, IV, I, I, V, IV, I, V];
  }
  if (p.mode === 'minor') return p.degs.map((d) => T.diatonicTriad(key, d, 'minor'));
  return p.degs.map((d) => (p.sevenths ? T.diatonicSeventh(key, d) : T.diatonicTriad(key, d)));
}

export function mountImprov(el, kb) {
  let st = { key: 'C', prog: 'I–V–vi–IV (pop)', scale: 'majpent', bpm: 84, hint: 'full', playing: false };
  let timer = null; let bar = 0; let nextTime = 0; let chords = [];
  let playedCount = 0;

  function render() {
    const p = PROGS[st.prog];
    const scales = SCALE_FOR[p.mode];
    if (!scales.find((s) => s[0] === st.scale)) st.scale = scales[0][0];
    const keys = p.mode === 'minor' ? T.MINOR_KEYS : T.COMMON_KEYS;
    if (!keys.includes(st.key)) st.key = keys[0];
    el.innerHTML = `
      <h2>Improvise</h2>
      <p class="muted">Pick a groove and play along. Highlighted keys always sound good. Glowing keys are in the current chord, the strongest notes to land on. As you get comfortable, fade the hints.</p>
      <div class="form">
        <label>Progression <select data-k="prog">${Object.keys(PROGS).map((n) => `<option ${n === st.prog ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Key <select data-k="key">${keys.map((k) => `<option value="${k}" ${k === st.key ? 'selected' : ''}>${T.fmt(k)}${p.mode === 'minor' ? ' minor' : ''}</option>`).join('')}</select></label>
        <label>Scale <select data-k="scale">${scales.map(([v, n]) => `<option value="${v}" ${v === st.scale ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Tempo <input type="range" min="60" max="140" value="${st.bpm}" data-k="bpm"><span>${st.bpm} bpm</span></label>
        <label>Hints <select data-k="hint">${[['full', 'Full'], ['faint', 'Faint'], ['chord', 'Chord tones only'], ['off', 'Off']].map(([v, n]) => `<option value="${v}" ${v === st.hint ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <div class="improv-now"><div class="chordline"></div></div>
      <div class="row center"><button class="btn primary big" data-act="play">${st.playing ? '■ Stop' : '▶ Start the groove'}</button></div>
      <p class="muted center small">Notes played: <span data-played>${playedCount}</span></p>`;
    el.querySelectorAll('[data-k]').forEach((inp) => {
      inp.oninput = () => {
        const k = inp.dataset.k;
        st[k] = k === 'bpm' ? +inp.value : inp.value;
        if (k === 'bpm') { inp.nextElementSibling.textContent = st.bpm + ' bpm'; return; }
        chords = chordsFor(st.key, st.prog);
        render(); highlight(bar % chords.length);
      };
    });
    el.querySelector('[data-act=play]').onclick = () => (st.playing ? stop() : start());
    chords = chordsFor(st.key, st.prog);
    drawChordLine(st.playing ? bar % chords.length : -1);
    highlight(st.playing ? bar % chords.length : 0);
  }

  function drawChordLine(cur) {
    const line = el.querySelector('.chordline');
    if (!line) return;
    line.innerHTML = chords.map((c, i) => `<span class="${i === cur ? 'cur' : ''}">${symOf(c)}</span>`).join('');
  }
  const symOf = (c) => { const q = T.chordQuality(c); return q ? T.chordSym(c[0], q) : T.fmt(c[0]); };

  function scaleNotes() {
    const p = PROGS[st.prog];
    if (st.scale === 'chord') return [];
    return T.scale(st.key, st.scale);
  }

  function highlight(i) {
    kb.clear('safe'); kb.clear('safe-faint'); kb.clear('chordtone');
    if (st.hint === 'off') return;
    const cls = st.hint === 'faint' ? 'safe-faint' : 'safe';
    if (st.hint !== 'chord') kb.markPcs(scaleNotes().map(T.pcOf), cls);
    if (chords[i]) kb.markPcs(chords[i].map(T.pcOf), st.hint === 'faint' ? 'safe-faint' : 'chordtone');
  }

  function schedule() {
    const c = getCtx();
    const beat = 60 / st.bpm;
    while (nextTime < c.currentTime + 0.3) {
      const i = bar % chords.length;
      const when = nextTime - c.currentTime;
      const ch = chords[i];
      const midis = T.voice(ch, 52);
      playPad(midis, when, beat * 4);
      const root = 36 + T.pcOf(ch[0]);
      playBass(root, when, beat * 1.5);
      playBass(root + (ch.length > 2 ? T.mod(T.pcOf(ch[2]) - T.pcOf(ch[0]), 12) : 7), when + beat * 2, beat * 1.5);
      for (let k = 0; k < 4; k++) playTick(when + k * beat, k === 0);
      const delay = Math.max(0, when * 1000);
      setTimeout(() => { if (st.playing) { drawChordLine(i); highlight(i); } }, delay);
      nextTime += beat * 4;
      bar++;
    }
  }

  function start() {
    const c = getCtx(); if (c.state === 'suspended') c.resume();
    st.playing = true; bar = 0; nextTime = c.currentTime + 0.1;
    render();
    schedule();
    timer = setInterval(schedule, 100);
  }
  function stop() { st.playing = false; clearInterval(timer); render(); }

  const off = bus.on(() => { playedCount++; const s = el.querySelector('[data-played]'); if (s) s.textContent = playedCount; });
  render();
  return () => { stop(); off(); kb.clear(); };
}
