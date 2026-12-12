// Renders one question and collects the answer from the keyboard, mic, or buttons.
import * as T from './theory.js';
import { renderStaff } from './staff.js';
import { bus } from './input.js';
import { playNote, playChord, playSeq, chime } from './audio.js';
import { S } from './store.js';

const FAST = { note: [2500, 8000], seq: [9000, 25000], set: [5000, 15000], chords: [15000, 45000], choice: [3000, 10000], letters: [7000, 20000] };
export const speedLimits = (q) => FAST[q.answer.type];

export function answerMidis(q, kb) {
  const a = q.answer;
  const near = (n) => {
    const p = T.parse(n);
    if (p.oct !== null) { const m = T.midiOf(n); if (!kb || (m >= kb.low && m <= kb.high)) return m; }
    return kb ? kb.nearest(T.pcOf(n), 60) : 60 + T.pcOf(n);
  };
  if (a.type === 'note') return [near(a.name)];
  if (a.type === 'seq') return T.voice(a.notes, kb ? Math.max(kb.low, 55) : 60);
  if (a.type === 'set') return T.voice(a.notes, kb ? Math.max(kb.low, 55) : 60);
  if (a.type === 'chords') return a.chords.map((c) => T.voice(c.notes, 55));
  return [];
}

function playAnswer(q, kb) {
  const a = q.answer;
  const m = answerMidis(q, kb);
  if (a.type === 'note') playNote(m[0]);
  else if (a.type === 'seq') playSeq(m, 0.28, 0.6);
  else if (a.type === 'set') { playSeq(m, 0.12, 1.2); }
  else if (a.type === 'chords') m.forEach((c, i) => playChord(c, 0.9, i * 0.8));
  else if (q.audio) playAudio(q.audio);
}

export function playAudio(au) {
  if (au.mode === 'chord') playChord(au.midis);
  else if (au.mode === 'seq') playSeq(au.midis, 0.6, 1.0);
  else { const t = playSeq(au.midis, 0.6, 1.0); playChord(au.midis, 1.4, t + 0.3); }
}

const usesKeyboard = (q) => ['note', 'seq', 'set', 'chords'].includes(q.answer.type);

/**
 * opts: { kb, mode: 'quiz'|'teach', strict (puzzles: first mistake fails), fast (rush), onDone(result), showExplainOnCorrect }
 */
export function runQuestion(root, q, opts) {
  const kb = opts.kb;
  const a = q.answer;
  let done = false;
  let mistakes = 0;
  let off = () => {};
  let heardTimer;
  let t0 = performance.now();
  window.__q = q; // handy for debugging
  const el = document.createElement('div');
  el.className = 'q';
  el.innerHTML = `
    <div class="q-prompt">${q.prompt}</div>
    <div class="q-staff">${q.staff ? renderStaff(q.staff) : ''}</div>
    ${q.audio ? '<div class="q-audio"><button class="btn ghost" data-act="replay">🔊 Hear it again</button></div>' : ''}
    <div class="q-slots"></div>
    <div class="q-choices"></div>
    <div class="q-feedback"></div>`;
  root.innerHTML = '';
  root.appendChild(el);
  const slots = el.querySelector('.q-slots');
  const choices = el.querySelector('.q-choices');
  const fb = el.querySelector('.q-feedback');
  if (kb) { kb.clear(); kb.el.parentElement.classList.toggle('dim', !usesKeyboard(q)); kb.enabled = usesKeyboard(q); }
  if (kb && q.context && opts.mode !== 'teach') kb.markPcs(q.context, 'ctx');

  const replay = el.querySelector('[data-act=replay]');
  if (replay) replay.onclick = () => playAudio(q.audio);
  if (q.audio && (q.autoplay || opts.mode === 'teach')) setTimeout(() => playAudio(q.audio), 250);

  // ----- progress slots
  let idx = 0;           // seq/letters index, or chord index
  let got = new Set();   // collected pcs for set/chords
  const renderSlots = () => {
    if (a.type === 'seq') {
      slots.innerHTML = a.notes.map((n, i) => `<span class="slot ${i < idx ? 'on' : ''}">${i < idx ? T.fmt(n) : '·'}</span>`).join('');
    } else if (a.type === 'set') {
      slots.innerHTML = a.notes.map((n) => `<span class="slot ${got.has(T.pcOf(n)) ? 'on' : ''}">${got.has(T.pcOf(n)) ? T.fmt(n) : '·'}</span>`).join('');
    } else if (a.type === 'chords') {
      slots.innerHTML = a.chords.map((c, i) => {
        const inner = i < idx ? c.sym : i === idx ? c.notes.map((n) => (got.has(T.pcOf(n)) ? T.fmt(n) : '·')).join(' ') : '?';
        return `<span class="slot chord ${i < idx ? 'on' : ''} ${i === idx ? 'cur' : ''}"><small>${c.label}</small>${inner}</span>`;
      }).join('');
    } else if (a.type === 'letters') {
      slots.innerHTML = a.seq.map((L, i) => `<span class="slot ${i < idx ? 'on' : ''}">${i < idx ? L : '·'}</span>`).join('');
    }
  };
  renderSlots();

  // ----- teach mode: show the answer, wait for "Got it"
  if (opts.mode === 'teach') {
    el.classList.add('teach');
    el.querySelector('.q-prompt').insertAdjacentHTML('afterbegin', '<div class="tag">New</div>');
    revealAnswer(true);
    fb.innerHTML += '<button class="btn primary" data-act="next">Got it</button>';
    fb.querySelector('[data-act=next]').onclick = () => finishTeach();
    if (a.type === 'choice' || a.type === 'letters') renderButtons(true);
    return { destroy: cleanup };
  }

  function revealAnswer(teaching) {
    if (a.type === 'choice') {
      fb.innerHTML = `<div class="explain">${q.explain || ''}</div>`;
    } else if (a.type === 'letters') {
      fb.innerHTML = `<div class="explain">${q.explain || ''}</div>`;
    } else {
      const m = answerMidis(q, kb);
      if (kb) kb.clear('ctx');
      if (kb) (a.type === 'chords' ? m.flat() : m).forEach((x) => kb.mark([x], 'ans'));
      const staff = q.reveal ? `<div class="reveal-staff">${renderStaff(q.reveal)}</div>` : '';
      fb.innerHTML = `<div class="explain">${q.explain || ''}</div>${staff}`;
      if (teaching || !(S().settings.input === 'mic' && !teaching)) playAnswer(q, kb);
    }
    if (q.revealStaff) fb.insertAdjacentHTML('beforeend', `<div class="reveal-staff">${renderStaff(q.revealStaff)}</div>`);
  }

  function finishTeach() { cleanup(); opts.onDone({ teach: true }); }

  // ----- buttons for choice / letters
  function renderButtons(teaching) {
    if (a.type === 'choice') {
      choices.innerHTML = a.options.map((o, i) => `<button class="choice" data-i="${i}">${o}</button>`).join('');
      if (teaching) {
        a.correct.forEach((i) => choices.children[i].classList.add('good'));
        [...choices.children].forEach((c) => (c.disabled = true));
        return;
      }
      choices.onclick = (e) => {
        const btn = e.target.closest('.choice');
        if (!btn || done) return;
        const i = +btn.dataset.i;
        const ok = a.correct.includes(i);
        btn.classList.add(ok ? 'good' : 'bad');
        if (!ok) a.correct.forEach((j) => choices.children[j].classList.add('good'));
        finish(ok);
      };
    } else if (a.type === 'letters') {
      choices.innerHTML = T.LETTERS.map((L) => `<button class="choice letter" data-l="${L}">${L}</button>`).join('');
      if (teaching) { slots.innerHTML = a.seq.map((L) => `<span class="slot on">${L}</span>`).join(''); return; }
      choices.onclick = (e) => {
        const btn = e.target.closest('.choice');
        if (!btn || done) return;
        const L = btn.dataset.l;
        if (L === a.seq[idx]) { idx++; renderSlots(); btn.classList.add('flash-good'); setTimeout(() => btn.classList.remove('flash-good'), 250); if (idx === a.seq.length) finish(mistakes < 2); }
        else { mistakes++; btn.classList.add('flash-bad'); setTimeout(() => btn.classList.remove('flash-bad'), 300); if (opts.strict || mistakes >= 3) finish(false); }
      };
    }
  }
  renderButtons(false);

  // ----- note input
  off = bus.on((midi, src) => {
    if (done || !usesKeyboard(q)) return;
    const pc = T.mod(midi, 12);
    const good = () => kb && kb.flash(midi, 'hit-good');
    const bad = () => { kb && kb.flash(midi, 'hit-bad', 600); mistakes++; };
    if (src === 'mic') showHeard(midi);
    if (a.type === 'note') {
      if (pc === a.pc) { good(); finish(true); } else { bad(); finish(false); }
    } else if (a.type === 'seq') {
      const exp = a.notes.map(T.pcOf);
      if (pc === exp[idx]) { good(); idx++; renderSlots(); if (idx === exp.length) finish(mistakes < 2); }
      else if (idx > 0 && pc === exp[idx - 1]) { /* repeated note: ignore */ }
      else if (idx === exp.length) { /* ignore */ }
      else { bad(); if (opts.strict || mistakes >= 3) finish(false); }
    } else if (a.type === 'set') {
      const exp = a.notes.map(T.pcOf);
      if (exp.includes(pc) && !got.has(pc)) { good(); got.add(pc); renderSlots(); if (got.size === exp.length) finish(mistakes < 2); }
      else if (got.has(pc)) { /* ignore */ }
      else { bad(); if (opts.strict || mistakes >= 3) finish(false); }
    } else if (a.type === 'chords') {
      const exp = a.chords[idx].notes.map(T.pcOf);
      if (exp.includes(pc) && !got.has(pc)) {
        good(); got.add(pc);
        if (got.size === exp.length) { idx++; got = new Set(); }
        renderSlots();
        if (idx === a.chords.length) finish(mistakes < 2);
      } else if (got.has(pc)) { /* ignore */ }
      else { bad(); if (opts.strict || mistakes >= 3) finish(false); }
    }
  });

  function showHeard(midi) {
    let h = el.querySelector('.heard');
    if (!h) { h = document.createElement('div'); h.className = 'heard'; el.querySelector('.q-prompt').after(h); }
    h.textContent = '🎤 heard ' + T.pcBoth(midi);
    clearTimeout(heardTimer);
    heardTimer = setTimeout(() => h.remove(), 1500);
  }

  function finish(correct) {
    if (done) return;
    done = true;
    const ms = performance.now() - t0;
    if (opts.strict && mistakes > 0) correct = false;
    el.classList.add(correct ? 'is-good' : 'is-bad');
    chime(correct);
    const result = { correct, ms, mistakes, q };
    if (correct) {
      if (a.type !== 'choice' && a.type !== 'letters') {
        if (kb) kb.clear('ctx');
        if (S().settings.input !== 'mic' && a.type !== 'note') setTimeout(() => playAnswer(q, kb), 150);
      }
      if (opts.fast) { setTimeout(() => { cleanup(); opts.onDone(result); }, 350); return; }
      const showWhy = opts.showExplainOnCorrect || mistakes > 0;
      fb.innerHTML = `<div class="verdict good">${mistakes ? 'Got there ✓' : pickPraise()}</div>${showWhy && q.explain ? `<div class="explain">${q.explain}</div>` : ''}`;
      const delay = showWhy ? 1800 : (a.type === 'note' || a.type === 'choice' ? 650 : 1100);
      if (opts.manualNext) addNext(result); else setTimeout(() => { cleanup(); opts.onDone(result); }, delay);
    } else {
      if (opts.fast) {
        revealAnswer(false);
        fb.insertAdjacentHTML('afterbegin', '<div class="verdict bad">✗</div>');
        setTimeout(() => { cleanup(); opts.onDone(result); }, 1500);
        return;
      }
      revealAnswer(false);
      fb.insertAdjacentHTML('afterbegin', '<div class="verdict bad">Not quite. Here’s the answer:</div>');
      addNext(result);
    }
  }

  function addNext(result) {
    fb.insertAdjacentHTML('beforeend', '<button class="btn primary" data-act="next">Continue</button>');
    const btn = fb.querySelector('[data-act=next]');
    btn.onclick = () => { cleanup(); opts.onDone(result); };
    btn.focus({ preventScroll: true });
    btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function cleanup() { off(); clearTimeout(heardTimer); if (kb) { kb.clear(); kb.el.parentElement.classList.remove('dim'); kb.enabled = true; } }
  // let the timer start after any autoplay
  if (q.autoplay) t0 += 1500;
  return { destroy: () => { done = true; cleanup(); } };
}

const PRAISE = ['Nice!', 'Correct ✓', 'Yes!', 'Spot on', 'Great', '✓'];
const pickPraise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
