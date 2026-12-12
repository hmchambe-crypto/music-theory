import * as T from './theory.js';
import { NODES, nodeById, makeQuestion } from './content.js';
import { S, save, currentStreak, todayDone, exportJSON, importJSON, resetAll, recordActivity, localDate } from './store.js';
import { Keyboard } from './keyboard.js';
import { runQuestion } from './drill.js';
import * as SS from './session.js';
import * as PZ from './puzzles.js';
import { renderStaff, TREBLE_STAFF, BASS_STAFF, TREBLE_LEDGER, BASS_LEDGER } from './staff.js';
import { mic, saveCalibration, freqToKey } from './mic.js';
import { mountImprov } from './improv.js';
import { playChord, unlock } from './audio.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const kbWrap = $('#kbwrap');
let kb = null;
let cleanupFns = [];
const onCleanup = (fn) => cleanupFns.push(fn);

// ---------------- chrome ----------------
function toast(msg, ms = 3000) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

function updateHeader() {
  $('#st-streak').textContent = currentStreak();
  $('#st-stars').textContent = SS.totalStars();
  $('#st-rating').textContent = S().rating.r;
  const goal = S().settings.dailyGoal;
  const done = Math.min(goal, todayDone());
  $('#st-goal').style.setProperty('--p', `${(done / goal) * 100}%`);
  $('#st-goal').title = `Today: ${todayDone()} / ${goal}`;
  $('#st-goal-n').textContent = `${todayDone()}/${goal}`;
  const due = SS.dueCount();
  const badge = $('#tab-review .badge');
  badge.textContent = due; badge.hidden = !due;
}

function showKeyboard(show) {
  kbWrap.hidden = !show;
  document.body.classList.toggle('with-kb', show);
  if (show && !kb) kb = new Keyboard($('#kb'));
  if (show && kb) { kb.updateLabels(); kb.maybeRebuild(); }
}

function focusMode(on) { document.body.classList.toggle('focus', on); }

// ---------------- mic handling ----------------
let micWanted = false;
async function startMicIfWanted() {
  const btn = $('#mic-btn');
  micWanted = S().settings.input === 'mic';
  btn.hidden = false;
  if (!micWanted) { btn.className = 'mic-btn off'; btn.innerHTML = '🎤 <span>Mic off</span>'; return; }
  try {
    btn.className = 'mic-btn wait'; btn.innerHTML = '🎤 <span>Starting…</span>';
    await mic.start();
    btn.className = 'mic-btn on'; btn.innerHTML = '🎤 <span>Listening</span><i class="lvl"></i>';
    const lvl = btn.querySelector('.lvl');
    const off = mic.onFrame((f) => { lvl.style.transform = `scaleX(${Math.min(1, f.rms / (f.gate * 4))})`; lvl.classList.toggle('loud', f.rms > f.gate); });
    onCleanup(off);
  } catch (e) {
    console.warn(e);
    btn.className = 'mic-btn off'; btn.innerHTML = '🎤 <span>Mic unavailable</span>';
    toast('Couldn’t use the microphone, so the on-screen keyboard is active. Tap the mic button to retry.', 4500);
  }
}
$('#mic-btn').onclick = async () => {
  if (mic.running) { mic.stop(); S().settings.input = 'keyboard'; save(); startMicIfWanted(); toast('Mic off: using the on-screen keyboard'); }
  else { S().settings.input = 'mic'; save(); unlock(); await startMicIfWanted(); }
};

// ---------------- router ----------------
const routes = [
  [/^#?\/?$/, mapView],
  [/^#\/node\/([\w-]+)$/, nodeView],
  [/^#\/learn\/([\w-]+)$/, (id) => learn(id)],
  [/^#\/review(?:\/([\w-]+))?$/, (id) => reviewSession(id)],
  [/^#\/placement\/([\w-]+)$/, (id) => placement(id)],
  [/^#\/puzzles$/, puzzlesView],
  [/^#\/puzzle$/, puzzlePlay],
  [/^#\/rush$/, rushView],
  [/^#\/daily$/, dailyView],
  [/^#\/practice$/, practiceView],
  [/^#\/sprint\/(\w+)$/, sprintView],
  [/^#\/improv$/, improvView],
  [/^#\/settings$/, settingsView],
  [/^#\/calibrate$/, calibrateView],
  [/^#\/mictest$/, micTestView],
];

function route() {
  cleanupFns.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  cleanupFns = [];
  if (mic.running && !location.hash.match(/learn|review|placement|puzzle|rush|daily|sprint|improv|calibrate|mictest/)) mic.stop();
  showKeyboard(false); focusMode(false);
  $('#mic-btn').hidden = true;
  const h = location.hash || '#/';
  const tab = h.startsWith('#/puzzle') || h.startsWith('#/rush') || h.startsWith('#/daily') ? 'puzzles'
    : h.startsWith('#/review') ? 'review' : h.startsWith('#/practice') || h.startsWith('#/sprint') || h.startsWith('#/improv') ? 'practice'
      : h.startsWith('#/settings') || h.startsWith('#/calibrate') || h.startsWith('#/mictest') ? 'settings' : 'learn';
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) { view.scrollTop = 0; window.scrollTo(0, 0); fn(...m.slice(1)); updateHeader(); return; }
  }
  mapView();
}
window.addEventListener('hashchange', route);
// A link to the page you're already on (e.g. "Learn 4 more" or "Try again") doesn't fire
// hashchange, so re-run the route ourselves.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); route(); }
});
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };

// ---------------- map ----------------
function mapView() {
  const due = SS.dueCount();
  const next = SS.nextSuggestion();
  const daily = S().daily.date === localDate() ? S().daily.result : null;
  const tiers = {};
  NODES.forEach((n) => (tiers[n.tier] = tiers[n.tier] || []).push(n));
  view.innerHTML = `
    <section class="hero">
      <div class="hero-cards">
        <a class="hcard ${due ? 'hot' : ''}" href="#/review"><b>${due ? due + ' to review' : 'All caught up'}</b><span>${due ? 'Mixed review of everything you’ve learned' : 'Nothing due. Learn something new or practise ahead.'}</span></a>
        ${next ? `<a class="hcard" href="#/node/${next.id}"><b>Continue: ${next.title}</b><span>${next.blurb}</span></a>` : ''}
        <a class="hcard" href="#/daily"><b>Daily puzzle ${daily ? (daily === 'solved' ? '✓' : '✗') : ''}</b><span>${daily ? 'Come back tomorrow for a new one' : 'One puzzle a day keeps the streak alive'}</span></a>
      </div>
    </section>
    <h2 class="section-title">Skill map</h2>
    <p class="muted small">Start anywhere. If a topic needs things you haven't covered, a short placement check lets you skip ahead.</p>
    <div class="tree">${Object.keys(tiers).sort().map((t) => `<div class="tier">${tiers[t].sort((a, b) => a.col - b.col).map(nodeTile).join('')}</div>`).join('')}<svg class="links"></svg></div>`;
  requestAnimationFrame(drawLinks);
  const ro = new ResizeObserver(drawLinks); ro.observe($('.tree'));
  onCleanup(() => ro.disconnect());
}

function iconHTML(icon) { return icon.startsWith('mus:') ? `<span class="mus-icon">${icon.slice(4)}</span>` : icon; }

function nodeTile(n) {
  const open = SS.isOpen(n.id);
  const p = SS.nodeProgress(n.id);
  const due = n.cards.length ? SS.dueCount(n.id) : 0;
  const placed = S().nodes[n.id] && S().nodes[n.id].placed && p.frac < 1;
  const stars = n.sandbox ? '' : `<div class="stars">${[1, 2, 3].map((i) => `<i class="${p.stars >= i ? 'on' : ''}">★</i>`).join('')}</div>`;
  return `<a class="node ${open ? '' : 'locked'} ${p.frac >= 1 ? 'done' : ''}" href="#/node/${n.id}" data-id="${n.id}">
    <div class="ico">${iconHTML(n.icon)}</div>
    <div class="nt">${n.title}</div>
    ${n.sandbox ? '<div class="small muted">Sandbox</div>' : `<div class="prog"><i style="width:${p.frac * 100}%"></i></div>${stars}`}
    ${due ? `<span class="badge">${due}</span>` : ''}
    ${!open ? '<span class="lock">🔒</span>' : ''}
    ${placed ? '<span class="placed">placed</span>' : ''}
  </a>`;
}

function drawLinks() {
  const tree = $('.tree'); if (!tree) return;
  const svg = $('.links', tree);
  const box = tree.getBoundingClientRect();
  svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
  let paths = '';
  NODES.forEach((n) => n.prereqs.forEach((p) => {
    const a = tree.querySelector(`[data-id="${p}"]`), c = tree.querySelector(`[data-id="${n.id}"]`);
    if (!a || !c) return;
    const ra = a.getBoundingClientRect(), rc = c.getBoundingClientRect();
    const x1 = ra.left + ra.width / 2 - box.left, y1 = ra.bottom - box.top;
    const x2 = rc.left + rc.width / 2 - box.left, y2 = rc.top - box.top;
    const my = (y1 + y2) / 2;
    paths += `<path d="M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}" class="${SS.isComplete(p) ? 'lit' : ''}"/>`;
  }));
  svg.innerHTML = paths;
}

// ---------------- node page ----------------
function nodeView(id) {
  const n = nodeById[id];
  if (!n) return mapView();
  if (n.sandbox) return go('#/improv');
  const open = SS.isOpen(id);
  const p = SS.nodeProgress(id);
  const fresh = SS.newCards(id, 99).length;
  const due = SS.dueCount(id);
  const st = S().nodes[id] || {};
  const firstVisit = !st.lessonSeen;
  const missing = n.prereqs.filter((x) => !SS.isComplete(x));
  view.innerHTML = `
    <a class="back" href="#/">‹ Skill map</a>
    <div class="node-head"><div class="ico big">${iconHTML(n.icon)}</div><div><h1>${n.title}</h1><p class="muted">${n.blurb}</p>
      <div class="prog wide"><i style="width:${p.frac * 100}%"></i></div><div class="small muted">${p.seen} of ${p.total} learned · ${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)}</div>
      <div class="small muted">${['★ Learn every item in this topic.', '★★ Answer quickly and correctly so your memory lasts about a week.', '★★★ Keep passing reviews over the next few weeks until most items stick for a month or more.', 'Mastered: most items will stick for a month or more.'][p.stars]}</div></div></div>
    ${open ? `<div class="actions">
        ${fresh ? `<a class="btn primary big" href="#/learn/${id}">${p.seen ? 'Learn next' : 'Start learning'} <small>(${Math.min(SS.BATCH, fresh)} new)</small></a>` : ''}
        ${p.seen ? `<a class="btn big ${fresh ? '' : 'primary'}" href="#/review/${id}">Practise ${due ? `<small>(${due} due)</small>` : '<small>(ahead)</small>'}</a>` : ''}
      </div>` : `<div class="locked-box">
        <p>This topic builds on <b>${missing.map((x) => nodeById[x].title).join('</b> and <b>')}</b>.</p>
        <p>Already know that? Take a quick placement check (8 questions). Pass it to unlock this topic now. Miss a few and you'll get a short refresher on just those bits.</p>
        <div class="actions"><a class="btn primary big" href="#/placement/${id}">Take placement check</a>
        ${missing.map((x) => `<a class="btn" href="#/node/${x}">Go to ${nodeById[x].title}</a>`).join('')}</div></div>`}
    <details class="lesson" ${firstVisit || !p.seen ? 'open' : ''}><summary>Lesson</summary><div class="lesson-body">${n.lesson}</div></details>`;
  if (id === 'circle') mountCircle($('#circle-slot'));
  $('.lesson').addEventListener('toggle', () => { S().nodes[id] = { ...(S().nodes[id] || {}), lessonSeen: true }; save(); });
  if (firstVisit && open) { S().nodes[id] = { ...st, lessonSeen: true }; save(); }
}

function mountCircle(el) {
  if (!el) return;
  const R = 150, r2 = 100, cx = 170, cy = 170;
  let s = `<svg viewBox="0 0 340 340" class="circle5">`;
  T.CIRCLE.forEach((k, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * R * 0.86, y = cy + Math.sin(a) * R * 0.86;
    const xm = cx + Math.cos(a) * r2 * 0.78, ym = cy + Math.sin(a) * r2 * 0.78;
    const sig = T.sigOf(k);
    s += `<g class="seg" data-k="${k}"><circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y + 6}">${T.fmt(k)}</text>
      <text class="sig" x="${x}" y="${y + 19}">${sig === 0 ? '' : Math.abs(sig) + (sig > 0 ? '♯' : '♭')}</text></g>
      <g class="seg minor" data-m="${T.CIRCLE_MINOR[i]}"><circle cx="${xm}" cy="${ym}" r="17"/><text x="${xm}" y="${ym + 5}">${T.fmt(T.CIRCLE_MINOR[i])}m</text></g>`;
  });
  s += `<text x="${cx}" y="${cy + 5}" class="center-lbl">tap a key</text></svg>`;
  el.innerHTML = s;
  el.onclick = (e) => {
    const g = e.target.closest('.seg'); if (!g) return;
    const notes = g.dataset.k ? T.chord(g.dataset.k, 'maj') : T.chord(g.dataset.m, 'min');
    playChord(T.voice(notes, 57));
    el.querySelector('.center-lbl').textContent = g.dataset.k ? `${T.fmt(g.dataset.k)} major: ${T.sigText(T.sigOf(g.dataset.k))}` : `${T.fmt(g.dataset.m)} minor`;
  };
}

// ---------------- sessions ----------------
function runSession({ title, steps, kind, nodeId, onEnd }) {
  focusMode(true);
  showKeyboard(true);
  startMicIfWanted();
  let i = 0, xp = 0, correct = 0, answered = 0, learned = 0;
  const results = [];
  const retried = new Set();
  view.innerHTML = `<div class="session">
    <div class="sess-top"><button class="x" aria-label="Close">✕</button><div class="bar"><i></i></div><span class="cnt"></span></div>
    <div class="sess-title small muted">${title}</div>
    <div class="sess-body"></div></div>`;
  $('.x').onclick = () => go(nodeId ? `#/node/${nodeId}` : '#/');
  const body = $('.sess-body');
  let active = null;
  onCleanup(() => active && active.destroy());

  const next = () => {
    $('.bar i').style.width = `${(i / steps.length) * 100}%`;
    $('.cnt').textContent = `${Math.min(i + 1, steps.length)} / ${steps.length}`;
    if (i >= steps.length) return finish();
    const step = steps[i];
    const q = SS.questionFor(step);
    active = runQuestion(body, q, {
      kb, mode: step.mode, showExplainOnCorrect: step.fresh,
      onDone(res) {
        if (res.teach) { learned++; i++; return next(); }
        answered++;
        if (res.correct) correct++;
        if (kind === 'placement') {
          results.push({ card: step.card, node: step.node, correct: res.correct });
        } else {
          const r = SS.applyResult(step, res);
          xp += r.xp;
          if (!res.correct && !retried.has(step.card)) {
            retried.add(step.card);
            steps.splice(Math.min(steps.length, i + 3), 0, { ...step, mode: 'quiz', fresh: false });
          }
        }
        updateHeader();
        i++; next();
      },
    });
  };

  const finish = () => {
    if (onEnd) return onEnd({ results, correct, answered, xp, learned });
    const pct = answered ? Math.round((correct / answered) * 100) : 0;
    const more = nodeId && SS.newCards(nodeId, 1).length;
    showKeyboard(false); focusMode(false); $('#mic-btn').hidden = true;
    view.innerHTML = `<div class="summary">
      <div class="big-emoji">${pct >= 90 ? '🎉' : pct >= 70 ? '👏' : '💪'}</div>
      <h1>${kind === 'learn' ? 'Lesson complete' : 'Review complete'}</h1>
      <div class="statrow"><div><b>${correct}/${answered}</b><span>correct</span></div><div><b>+${xp}</b><span>XP</span></div><div><b>${currentStreak()}🔥</b><span>day streak</span></div></div>
      ${learned ? `<p>You learned <b>${learned}</b> new item${learned > 1 ? 's' : ''}. They'll come back for review just before you'd forget them.</p>` : ''}
      <div class="actions center">
        ${more ? `<a class="btn primary big" href="#/learn/${nodeId}">Learn ${Math.min(SS.BATCH, SS.newCards(nodeId, 99).length)} more</a>` : ''}
        ${nodeId ? `<a class="btn big" href="#/node/${nodeId}">Back to ${nodeById[nodeId].title}</a>` : ''}
        <a class="btn big" href="#/">Skill map</a>
      </div></div>`;
    updateHeader();
  };
  next();
}

function learn(id) {
  if (!SS.isOpen(id)) return go(`#/node/${id}`);
  const steps = SS.learnQueue(id);
  if (!steps.length) return go(`#/review/${id}`);
  runSession({ title: `Learning · ${nodeById[id].title}`, steps, kind: 'learn', nodeId: id });
}

function reviewSession(id) {
  const { items, ahead } = SS.reviewQueue(id || null);
  if (!items.length) {
    view.innerHTML = `<div class="summary"><div class="big-emoji">🌱</div><h1>Nothing to review yet</h1><p>Learn a topic first and your reviews will show up here.</p>
      <div class="actions center"><a class="btn primary big" href="#/">Open the skill map</a></div></div>`;
    return;
  }
  if (ahead) toast('Nothing due right now, so here’s some practice ahead of schedule.');
  runSession({ title: id ? `Practice · ${nodeById[id].title}` : 'Mixed review', steps: items, kind: 'review', nodeId: id || null });
}

function placement(id) {
  const steps = SS.placementQueue(id);
  if (!steps.length) { S().nodes[id] = { ...(S().nodes[id] || {}), unlocked: true }; save(); return go(`#/node/${id}`); }
  runSession({
    title: `Placement check · ${nodeById[id].title}`, steps, kind: 'placement', nodeId: id,
    onEnd({ results }) {
      const r = SS.finishPlacement(id, results);
      showKeyboard(false); focusMode(false); $('#mic-btn').hidden = true;
      const missed = Object.entries(r.missedNodes);
      view.innerHTML = `<div class="summary">
        <div class="big-emoji">${r.passed ? '🔓' : '📚'}</div>
        <h1>${r.passed ? `${nodeById[id].title} unlocked!` : 'Almost there'}</h1>
        <p><b>${r.correct} / ${r.total}</b> correct.</p>
        ${missed.length ? `<p>${r.passed ? 'A few things to brush up (they’ll show up in your reviews):' : 'Here’s what to brush up first. A quick refresher on just these:'}</p>
          <ul class="missed">${missed.map(([nid, cards]) => `<li><b>${nodeById[nid].title}</b>: ${cards.length} missed <button class="btn small" data-refresh="${nid}">Refresher</button></li>`).join('')}</ul>` : ''}
        <div class="actions center">
          ${r.passed ? `<a class="btn primary big" href="#/node/${id}">Go to ${nodeById[id].title}</a>` : `<a class="btn primary big" href="#/placement/${id}">Try again</a>`}
          <a class="btn big" href="#/">Skill map</a></div></div>`;
      view.querySelectorAll('[data-refresh]').forEach((b) => {
        b.onclick = () => refresher(b.dataset.refresh, r.missedNodes[b.dataset.refresh], id);
      });
      updateHeader();
    },
  });
}

function refresher(nodeId, cards, backTo) {
  cleanupFns.forEach((f) => f()); cleanupFns = [];
  const n = nodeById[nodeId];
  view.innerHTML = `<div class="refresh-lesson"><h2>Refresher: ${n.title}</h2><div class="lesson-body">${n.lesson}</div>
    <div class="actions center"><button class="btn primary big" data-go>Practise the ones I missed</button></div></div>`;
  if (nodeId === 'circle') mountCircle($('#circle-slot'));
  $('[data-go]').onclick = () => {
    const steps = [];
    cards.forEach((c) => steps.push({ card: c, node: nodeId, mode: 'teach' }));
    T.shuffle(cards).forEach((c) => steps.push({ card: c, node: nodeId, mode: 'quiz', fresh: true }));
    runSession({
      title: `Refresher · ${n.title}`, steps, kind: 'learn', nodeId,
      onEnd({ correct, answered }) {
        showKeyboard(false); focusMode(false); $('#mic-btn').hidden = true;
        view.innerHTML = `<div class="summary"><div class="big-emoji">✅</div><h1>Refreshed</h1><p>${correct}/${answered} correct.</p>
          <div class="actions center"><a class="btn primary big" href="#/placement/${backTo}">Retry the placement check</a><a class="btn big" href="#/node/${nodeId}">Study ${n.title}</a></div></div>`;
      },
    });
  };
}

// ---------------- puzzles ----------------
function sparkline(hist) {
  if (hist.length < 2) return '';
  const pts = hist.slice(-40);
  const ys = pts.map((p) => p[1]);
  const min = Math.min(...ys) - 20, max = Math.max(...ys) + 20;
  const w = 300, h = 60;
  const d = pts.map((p, i) => `${(i / (pts.length - 1)) * w},${h - ((p[1] - min) / (max - min)) * h}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" class="spark"><polyline points="${d}"/></svg>`;
}

function puzzlesView() {
  const r = S().rating;
  const dd = S().daily;
  const doneToday = dd.date === localDate();
  view.innerHTML = `
    <h1>Puzzles</h1>
    <div class="rating-card"><div><span class="muted small">Your puzzle rating</span><b>${r.r}</b><span class="small muted">${r.n} puzzles solved or attempted</span></div>${sparkline(r.history)}</div>
    <div class="grid3">
      <a class="pcard" href="#/puzzle"><div class="ico">🧩</div><b>Rated puzzles</b><span>Puzzles matched to your rating. Solve to climb, miss and it dips. One mistake fails a puzzle, just like chess puzzles.</span></a>
      <a class="pcard" href="#/rush"><div class="ico">⚡</div><b>Puzzle Rush</b><span>3 minutes. 3 strikes. They get harder as you go. Best: <b>${S().rush.best}</b></span></a>
      <a class="pcard" href="#/daily"><div class="ico">📅</div><b>Daily puzzle</b><span>${doneToday ? (dd.result === 'solved' ? 'Solved today ✓' : 'Missed today, back tomorrow') : 'A new one every day.'} Streak: <b>${dd.streak}</b></span></a>
    </div>
    <p class="muted small">Puzzles cover everything from note reading to secondary dominants and tritone substitutions. You'll meet harder themes as your rating grows.</p>`;
}

function puzzleShell(title) {
  focusMode(true); showKeyboard(true); startMicIfWanted();
  view.innerHTML = `<div class="session"><div class="sess-top"><button class="x">✕</button><div class="ptitle">${title}</div></div><div class="pmeta"></div><div class="sess-body"></div><div class="pfoot"></div></div>`;
  $('.x').onclick = () => go('#/puzzles');
  return { body: $('.sess-body'), meta: $('.pmeta'), foot: $('.pfoot') };
}

function puzzlePlay() {
  const { body, meta, foot } = puzzleShell('Rated puzzles');
  let active = null;
  onCleanup(() => active && active.destroy());
  const nextP = () => {
    foot.innerHTML = '';
    const p = PZ.nextPuzzle();
    meta.innerHTML = `<span class="chip">${p.q.templateName}</span><span class="chip">Puzzle ${p.rating}</span><span class="chip">You ${S().rating.r}</span>`;
    active = runQuestion(body, p.q, {
      kb, strict: true, manualNext: true, showExplainOnCorrect: true,
      onDone() { nextP(); },
    });
    // rating changes as soon as it's answered
    const origDone = active;
    watchResult(body, (ok) => {
      const d = PZ.applyResult(p.rating, ok);
      meta.innerHTML += `<span class="chip ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</span>`;
      updateHeader();
    });
  };
  nextP();
}

// Observe the question element for its verdict class
function watchResult(body, fn) {
  const q = body.querySelector('.q');
  if (!q) return;
  const mo = new MutationObserver(() => {
    if (q.classList.contains('is-good') || q.classList.contains('is-bad')) { mo.disconnect(); fn(q.classList.contains('is-good')); }
  });
  mo.observe(q, { attributes: true, attributeFilter: ['class'] });
  onCleanup(() => mo.disconnect());
}

function rushView() {
  focusMode(false);
  view.innerHTML = `<div class="summary"><div class="big-emoji">⚡</div><h1>Puzzle Rush</h1>
    <p>Solve as many puzzles as you can in <b>3 minutes</b>. Three wrong answers and the run ends. They start easy and get harder.</p>
    <p class="muted">Best score: <b>${S().rush.best}</b></p>
    <div class="actions center"><button class="btn primary big" data-start>Start</button><a class="btn big" href="#/puzzles">Back</a></div></div>`;
  $('[data-start]').onclick = () => { unlock(); rushRun(); };
}

function rushRun() {
  const { body, meta } = puzzleShell('Puzzle Rush');
  let score = 0, strikes = 0, n = 0, active = null;
  const end = Date.now() + 180000;
  let over = false;
  const tick = setInterval(() => {
    const left = Math.max(0, end - Date.now());
    const t = $('.rush-time');
    if (t) t.textContent = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
    if (left <= 0) finish();
  }, 250);
  onCleanup(() => { clearInterval(tick); active && active.destroy(); });
  const drawMeta = () => { meta.innerHTML = `<span class="chip rush-time">3:00</span><span class="chip">Score <b>${score}</b></span><span class="chip strikes">${'✗'.repeat(strikes)}${'○'.repeat(3 - strikes)}</span>`; };
  const nextP = () => {
    if (over) return;
    drawMeta();
    const p = PZ.rushPuzzle(n++);
    active = runQuestion(body, p.q, {
      kb, strict: true, fast: true,
      onDone(res) {
        if (res.correct) score++; else strikes++;
        if (strikes >= 3) return finish();
        nextP();
      },
    });
  };
  function finish() {
    if (over) return; over = true;
    clearInterval(tick); active && active.destroy();
    const best = score > S().rush.best;
    if (best) S().rush.best = score;
    recordActivity(score, score * 5);
    save();
    showKeyboard(false); focusMode(false); $('#mic-btn').hidden = true;
    view.innerHTML = `<div class="summary"><div class="big-emoji">${best ? '🏆' : '⚡'}</div><h1>${score} solved</h1>
      <p>${best ? 'New personal best!' : `Best: ${S().rush.best}`}</p>
      <div class="actions center"><button class="btn primary big" data-again>Go again</button><a class="btn big" href="#/puzzles">Puzzles</a></div></div>`;
    $('[data-again]').onclick = () => rushRun();
    updateHeader();
  }
  nextP();
}

function dailyView() {
  const dd = S().daily;
  if (dd.date === localDate()) {
    view.innerHTML = `<div class="summary"><div class="big-emoji">${dd.result === 'solved' ? '✅' : '🌙'}</div><h1>Daily puzzle ${dd.result}</h1>
      <p>Daily streak: <b>${dd.streak}</b>. A new puzzle unlocks at midnight.</p>
      <div class="actions center"><a class="btn primary big" href="#/puzzle">Rated puzzles</a><a class="btn big" href="#/puzzles">Back</a></div></div>`;
    return;
  }
  const p = PZ.dailyPuzzle();
  const { body, meta } = puzzleShell('Daily puzzle');
  meta.innerHTML = `<span class="chip">${p.q.templateName}</span><span class="chip">Rating ${p.rating}</span><span class="chip">One try!</span>`;
  let active = runQuestion(body, p.q, { kb, strict: true, manualNext: true, showExplainOnCorrect: true, onDone() { go('#/daily'); } });
  onCleanup(() => active.destroy());
  watchResult(body, (ok) => { PZ.recordDaily(ok); recordActivity(1, ok ? 20 : 2); updateHeader(); });
}

// ---------------- practice ----------------
function practiceView() {
  const best = S().sprint.best;
  view.innerHTML = `<h1>Practice</h1>
    <h2 class="section-title">Note-reading sprint</h2>
    <p class="muted small">60 seconds: name as many notes as you can. Notes you miss or answer slowly come up more often.</p>
    <div class="grid4">
      ${[['treble', 'Treble'], ['bass', 'Bass'], ['grand', 'Both clefs'], ['ledger', 'Ledger lines']].map(([m, n]) => `<a class="pcard small" href="#/sprint/${m}"><b>${n}</b><span>Best: ${best[m] || 0}</span></a>`).join('')}
    </div>
    <h2 class="section-title">Play</h2>
    <div class="grid3">
      <a class="pcard" href="#/improv"><div class="ico">✨</div><b>Improvise</b><span>Backing grooves with safe-note hints that you can fade out.</span></a>
      <a class="pcard" href="#/node/ear-int"><div class="ico">👂</div><b>Ear training</b><span>Intervals and chord qualities by sound.</span></a>
      <a class="pcard" href="#/settings"><div class="ico">🎤</div><b>Play on your piano</b><span>Switch to mic input and calibrate for your piano.</span></a>
    </div>
    ${noteStatsHTML()}`;
}

function noteStatsHTML() {
  const ns = Object.entries(S().noteStats).filter(([, v]) => v.seen >= 3);
  if (!ns.length) return '';
  ns.sort((a, b) => (b[1].wrong / b[1].seen + b[1].avg / 10000) - (a[1].wrong / a[1].seen + a[1].avg / 10000));
  return `<h2 class="section-title">Your trickiest notes</h2><div class="tricky">${ns.slice(0, 8).map(([k, v]) => {
    const [clef, n] = k.split(':');
    return `<div class="trick">${renderStaff({ clef, groups: [n], gap: 40 })}<span>${Math.round((1 - v.wrong / v.seen) * 100)}% · ${(v.avg / 1000).toFixed(1)}s</span></div>`;
  }).join('')}</div>`;
}

function sprintPool(mode) {
  const t = TREBLE_STAFF.map((n) => 'treble:' + n), bs = BASS_STAFF.map((n) => 'bass:' + n);
  if (mode === 'treble') return t;
  if (mode === 'bass') return bs;
  if (mode === 'ledger') return TREBLE_LEDGER.map((n) => 'treble:' + n).concat(BASS_LEDGER.map((n) => 'bass:' + n));
  return t.concat(bs);
}

function sprintView(mode) {
  view.innerHTML = `<div class="summary"><div class="big-emoji">⏱️</div><h1>Note sprint: ${mode}</h1><p>60 seconds. Play each note as fast as you can.</p>
    <div class="actions center"><button class="btn primary big" data-start>Start</button><a class="btn big" href="#/practice">Back</a></div></div>`;
  $('[data-start]').onclick = () => { unlock(); sprintRun(mode); };
}

function sprintRun(mode) {
  focusMode(true); showKeyboard(true); startMicIfWanted();
  const pool = sprintPool(mode);
  view.innerHTML = `<div class="session"><div class="sess-top"><button class="x">✕</button><div class="ptitle">Note sprint</div></div><div class="pmeta"></div><div class="sess-body"></div></div>`;
  $('.x').onclick = () => go('#/practice');
  const body = $('.sess-body'), meta = $('.pmeta');
  let score = 0, wrong = 0, active = null, over = false, last = null;
  const end = Date.now() + 60000;
  const tick = setInterval(() => { const l = Math.max(0, end - Date.now()); const t = $('.rush-time'); if (t) t.textContent = Math.ceil(l / 1000) + 's'; if (l <= 0) finish(); }, 200);
  onCleanup(() => { clearInterval(tick); active && active.destroy(); });
  const weight = (k) => { const s = S().noteStats[k]; if (!s) return 2; return 1 + 3 * (s.wrong / s.seen) + Math.min(2, s.avg / 3000); };
  const pickNote = () => {
    const ws = pool.map((k) => (k === last ? 0 : weight(k)));
    let x = Math.random() * ws.reduce((a, b2) => a + b2, 0);
    for (let i = 0; i < pool.length; i++) { x -= ws[i]; if (x <= 0) return pool[i]; }
    return pool[0];
  };
  const nextN = () => {
    if (over) return;
    meta.innerHTML = `<span class="chip rush-time">60s</span><span class="chip">✓ ${score}</span><span class="chip">✗ ${wrong}</span>`;
    const k = pickNote(); last = k;
    const [clef, n] = k.split(':');
    const q = { prompt: 'Play this note', staff: { clef, groups: [n] }, answer: { type: 'note', pc: T.pcOf(n), name: n }, explain: T.fmt(n, true) };
    active = runQuestion(body, q, {
      kb, fast: true,
      onDone(res) {
        const s = S().noteStats[k] || { seen: 0, wrong: 0, avg: 2000 };
        s.seen++; if (!res.correct) s.wrong++;
        s.avg = s.avg * 0.7 + Math.min(res.ms, 8000) * 0.3;
        S().noteStats[k] = s;
        if (res.correct) score++; else wrong++;
        nextN();
      },
    });
  };
  function finish() {
    if (over) return; over = true; clearInterval(tick); active && active.destroy();
    const best = score > (S().sprint.best[mode] || 0);
    if (best) S().sprint.best[mode] = score;
    recordActivity(score, score * 2); save();
    showKeyboard(false); focusMode(false); $('#mic-btn').hidden = true;
    view.innerHTML = `<div class="summary"><div class="big-emoji">${best ? '🏆' : '⏱️'}</div><h1>${score} notes</h1><p>${wrong} wrong${best ? ' · New best!' : ` · Best: ${S().sprint.best[mode]}`}</p>
      <div class="actions center"><button class="btn primary big" data-again>Again</button><a class="btn big" href="#/practice">Practice</a></div>${noteStatsHTML()}</div>`;
    $('[data-again]').onclick = () => sprintRun(mode);
    updateHeader();
  }
  nextN();
}

function improvView() {
  focusMode(true); showKeyboard(true); startMicIfWanted();
  view.innerHTML = '<a class="back" href="#/practice">‹ Practice</a><div class="improv"></div>';
  onCleanup(mountImprov($('.improv'), kb));
}

// ---------------- settings, mic, calibration ----------------
function settingsView() {
  const st = S().settings;
  const cal = S().calib;
  const ncal = Object.keys(cal.offsets).length;
  view.innerHTML = `<h1>Settings</h1>
    <div class="card">
      <h3>How you answer</h3>
      <div class="seg-ctl" data-set="input">
        <button data-v="keyboard" class="${st.input === 'keyboard' ? 'on' : ''}">🎹 On-screen keyboard</button>
        <button data-v="mic" class="${st.input === 'mic' ? 'on' : ''}">🎤 My piano (mic)</button>
      </div>
      <p class="muted small">With the mic on you can play answers on your real piano, and the on-screen keyboard still works as a backup. For chords, play the notes one at a time (arpeggiate). That's far more reliable than a block chord.</p>
      <div class="actions"><a class="btn" href="#/calibrate">Calibrate my piano ${ncal ? `<small>(${ncal} keys done)</small>` : ''}</a><a class="btn" href="#/mictest">Test the mic</a></div>
      <label class="row">Mic sensitivity <input type="range" min="0" max="1" step="0.05" value="${st.micSensitivity}" data-num="micSensitivity"></label>
    </div>
    <div class="card">
      <h3>Keyboard labels</h3>
      <div class="seg-ctl" data-set="labels">
        ${[['none', 'None'], ['c', 'C only'], ['all', 'All white keys']].map(([v, n]) => `<button data-v="${v}" class="${st.labels === v ? 'on' : ''}">${n}</button>`).join('')}
      </div>
      <p class="muted small">Fewer labels means more real recall. “C only” is a good middle ground.</p>
    </div>
    <div class="card">
      <h3>Sound & goals</h3>
      <label class="row"><input type="checkbox" data-bool="sound" ${st.sound ? 'checked' : ''}> Sound effects and playback</label>
      <label class="row">Daily goal <select data-num="dailyGoal">${[10, 20, 30, 50].map((n) => `<option ${n === st.dailyGoal ? 'selected' : ''}>${n}</option>`).join('')}</select> answers</label>
    </div>
    <div class="card">
      <h3>Your progress</h3>
      <p class="muted small">Progress is saved on this iPad only. Add the app to your Home Screen (Share → Add to Home Screen) so Safari keeps your data and it works offline. Export a backup now and then.</p>
      <div class="actions"><button class="btn" data-act="export">Export backup</button><label class="btn">Import backup<input type="file" accept="application/json,.json" hidden data-act="import"></label><button class="btn danger" data-act="reset">Reset everything</button></div>
    </div>
    <p class="muted small center">Fifths · music theory trainer · works offline</p>`;
  view.querySelectorAll('.seg-ctl').forEach((g) => {
    g.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      st[g.dataset.set] = b.dataset.v; save();
      g.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      if (g.dataset.set === 'labels' && kb) kb.updateLabels();
      if (g.dataset.set === 'input' && b.dataset.v === 'mic') {
        unlock();
        mic.start().then(() => { toast('Mic is working. Calibrate for your piano for the best accuracy.'); mic.stop(); })
          .catch(() => { st.input = 'keyboard'; save(); toast('Microphone access was blocked, so you’re on the on-screen keyboard. Allow the mic in Safari settings to use it.', 5000); settingsView(); });
      }
    };
  });
  view.querySelectorAll('[data-num]').forEach((inp) => { inp.onchange = () => { st[inp.dataset.num] = +inp.value; save(); updateHeader(); }; });
  view.querySelectorAll('[data-bool]').forEach((inp) => { inp.onchange = () => { st[inp.dataset.bool] = inp.checked; save(); }; });
  $('[data-act=export]').onclick = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `fifths-backup-${localDate()}.json`; a.click();
  };
  $('[data-act=import]').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { importJSON(await f.text()); toast('Backup restored'); route(); } catch (err) { toast('That file isn’t a valid backup'); }
  };
  $('[data-act=reset]').onclick = () => {
    const b = $('[data-act=reset]');
    if (b.dataset.confirm) { resetAll(); toast('Progress reset'); go('#/'); return; }
    b.dataset.confirm = '1'; b.textContent = 'Tap again to erase all progress';
    setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.textContent = 'Reset everything'; } }, 4000);
  };
}

async function needMic() {
  try { unlock(); await mic.start(); return true; } catch (e) {
    view.innerHTML = `<a class="back" href="#/settings">‹ Settings</a><div class="card"><h2>Microphone unavailable</h2><p>Safari didn't allow microphone access (${e.message || e.name}). To fix it: Settings app → Safari → Microphone → Allow, or tap “aA” in the address bar → Website Settings → Microphone.</p><p>You can keep using the on-screen keyboard meanwhile.</p></div>`;
    S().settings.input = 'keyboard'; save();
    return false;
  }
}

async function micTestView() {
  view.innerHTML = `<a class="back" href="#/settings">‹ Settings</a><h1>Mic test</h1><p class="muted">Play single notes on your piano.</p>
    <div class="tuner"><div class="tn-note">–</div><div class="tn-cents">&nbsp;</div><div class="meter"><i></i></div><div class="tn-hist"></div></div>`;
  if (!(await needMic())) return;
  showKeyboard(true);
  const offF = mic.onFrame((f) => {
    const m = $('.meter i'); if (!m) return;
    m.style.width = `${Math.min(100, (f.rms / (f.gate * 5)) * 100)}%`;
    m.classList.toggle('loud', f.rms > f.gate);
    if (f.key !== null) { $('.tn-note').textContent = T.midiName(f.key); $('.tn-cents').textContent = `${f.cents >= 0 ? '+' : ''}${Math.round(f.cents)} cents from equal temperament`; }
  });
  const offB = (await import('./input.js')).bus.on((midi, src) => {
    if (src !== 'mic') return;
    const h = $('.tn-hist'); if (!h) return;
    h.insertAdjacentHTML('afterbegin', `<span>${T.midiName(midi)}</span>`);
    while (h.children.length > 12) h.lastChild.remove();
    kb.flash(midi, 'hit-good', 500);
  });
  onCleanup(() => { offF(); offB(); mic.stop(); });
}

const CAL_SETS = {
  quick: { name: 'Quick (10 keys)', keys: [36, 43, 48, 55, 60, 64, 67, 72, 79, 84] },
  mid: { name: 'Middle range, every key (C3–C6, 37 keys)', keys: Array.from({ length: 37 }, (_, i) => 48 + i) },
  wide: { name: 'Wide range, every key (C2–C7, 61 keys)', keys: Array.from({ length: 61 }, (_, i) => 36 + i) },
};

function calibrateView() {
  const cal = S().calib;
  view.innerHTML = `<a class="back" href="#/settings">‹ Settings</a><h1>Calibrate your piano</h1>
    <p>An out-of-tune piano can trick pitch detection. Calibration has you play keys one at a time and records how far each one is from standard tuning, so the app always knows which key you meant.</p>
    <p class="muted small">Play each key firmly and let it ring. Keep the room quiet and skip the sustain pedal. Redo it if the piano is tuned or drifts.</p>
    <div class="actions">${Object.entries(CAL_SETS).map(([k, v]) => `<button class="btn ${k === 'quick' ? 'primary' : ''}" data-set="${k}">${v.name}</button>`).join('')}</div>
    ${Object.keys(cal.offsets).length ? `<h3>Current calibration</h3>${calChart(cal.offsets)}<div class="actions"><button class="btn danger small" data-clear>Clear calibration</button></div>` : ''}`;
  view.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => calRun(CAL_SETS[b.dataset.set].keys)));
  const c = $('[data-clear]');
  if (c) c.onclick = () => { cal.offsets = {}; cal.global = 0; save(); calibrateView(); };
}

function calChart(offsets) {
  const keys = Object.keys(offsets).map(Number).sort((a, b) => a - b);
  const worst = keys.slice().sort((a, b) => Math.abs(offsets[b]) - Math.abs(offsets[a])).slice(0, 5);
  return `<div class="calchart">${keys.map((k) => {
    const v = offsets[k]; const h = Math.min(50, Math.abs(v)) ;
    return `<div class="cb" title="${T.midiName(k)}: ${Math.round(v)}¢"><i class="${Math.abs(v) > 25 ? 'bad' : Math.abs(v) > 10 ? 'meh' : ''}" style="height:${h}px;${v < 0 ? 'top:50px' : `top:${50 - h}px`}"></i></div>`;
  }).join('')}</div><p class="small muted">Bars above the line are sharp, below are flat (max ±50 cents shown). Furthest off: ${worst.map((k) => `${T.midiName(k)} (${offsets[k] > 0 ? '+' : ''}${Math.round(offsets[k])}¢)`).join(', ')}</p>`;
}

async function calRun(keys) {
  view.innerHTML = `<div class="tuner cal"><div class="small muted cal-step"></div><div class="tn-note"></div><div class="tn-cents">Starting mic…</div><div class="meter"><i></i></div>
    <div class="actions center"><button class="btn" data-skip>Skip key</button><button class="btn" data-back>Redo previous</button><button class="btn primary" data-done>Finish & save</button></div></div>`;
  if (!(await needMic())) return;
  showKeyboard(true);
  let i = 0; let cancelled = false;
  const measured = {};
  const offF = mic.onFrame((f) => { const m = $('.meter i'); if (m) { m.style.width = `${Math.min(100, (f.rms / (f.gate * 5)) * 100)}%`; m.classList.toggle('loud', f.rms > f.gate); } });
  onCleanup(() => { cancelled = true; offF(); mic.stop(); });
  let skipFlag = false;
  $('[data-skip]').onclick = () => { skipFlag = true; };
  $('[data-back]').onclick = () => { if (i > 0) { i -= 1; delete measured[keys[i]]; skipFlag = 'back'; } };
  $('[data-done]').onclick = () => done();
  function done() {
    cancelled = true;
    if (Object.keys(measured).length) saveCalibration(measured);
    mic.stop(); offF();
    view.innerHTML = `<div class="summary"><div class="big-emoji">🎯</div><h1>Calibration saved</h1><p>${Object.keys(measured).length} keys measured.</p>${Object.keys(S().calib.offsets).length ? calChart(S().calib.offsets) : ''}
      <div class="actions center"><a class="btn primary big" href="#/mictest">Test it</a><a class="btn big" href="#/settings">Settings</a></div></div>`;
  }
  while (!cancelled && i < keys.length) {
    const k = keys[i];
    $('.cal-step').textContent = `Key ${i + 1} of ${keys.length}`;
    $('.tn-note').textContent = T.midiName(k).replace('b', '♭').replace('#', '♯');
    $('.tn-cents').textContent = 'Play this key and let it ring…';
    kb.clear(); kb.mark([k], 'ans');
    skipFlag = false;
    const res = await Promise.race([mic.measure(k, 20000), new Promise((r) => { const iv = setInterval(() => { if (skipFlag || cancelled) { clearInterval(iv); r('skip'); } }, 100); })]);
    if (cancelled) return;
    if (skipFlag === 'back') continue;
    if (res !== 'skip' && res !== null) {
      measured[k] = res;
      $('.tn-cents').textContent = `${res >= 0 ? '+' : ''}${Math.round(res)} cents ✓`;
      await new Promise((r) => setTimeout(r, 700));
      // wait for the note to die down a little before the next key
      await new Promise((r) => setTimeout(r, 300));
    }
    i++;
  }
  if (!cancelled) done();
}

// ---------------- boot ----------------
updateHeader();
route();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // When a new version takes over, reload once so the new code runs right away.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
window.__fifths = { S, makeQuestion, NODES };
