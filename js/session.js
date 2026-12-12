// Builds study queues (learn, review, placement) and computes progress / mastery.
import { NODES, nodeById, makeQuestion, ancestors, ALL_CARDS, cardNode } from './content.js';
import { S, save, recordActivity } from './store.js';
import { review, gradeFor } from './srs.js';
import { speedLimits } from './drill.js';
import { shuffle } from './theory.js';

export const BATCH = 4;

export const cardState = (id) => S().cards[id];
export const introduced = (id) => !!S().cards[id];

export function nodeProgress(id) {
  const n = nodeById[id];
  if (!n.cards.length) return { total: 0, seen: 0, frac: 1, stars: 0 };
  const states = n.cards.map((c) => S().cards[c]).filter(Boolean);
  const seen = states.length;
  const frac = seen / n.cards.length;
  let stars = 0;
  if (frac >= 1) {
    stars = 1;
    const ss = states.map((s) => s.s).sort((a, b) => a - b);
    const med = ss[Math.floor(ss.length / 2)];
    if (med >= 7) stars = 2;
    if (med >= 30) stars = 3;
  }
  return { total: n.cards.length, seen, frac, stars };
}

export const isComplete = (id) => {
  const n = nodeById[id];
  if (n.sandbox) return true;
  return (S().nodes[id] && S().nodes[id].placed) || nodeProgress(id).frac >= 1;
};

export function isOpen(id) {
  const n = nodeById[id];
  if (n.sandbox || !n.prereqs.length) return true;
  if (S().nodes[id] && S().nodes[id].unlocked) return true;
  return n.prereqs.every(isComplete);
}

export function dueCards(nodeId = null, now = Date.now()) {
  const list = nodeId ? nodeById[nodeId].cards.map((c) => ({ card: c, node: nodeId })) : ALL_CARDS;
  return list.filter(({ card }) => { const s = S().cards[card]; return s && s.due <= now; })
    .sort((a, b) => S().cards[a.card].due - S().cards[b.card].due);
}

export const dueCount = (nodeId) => dueCards(nodeId).length;

// Spread topics so neighbours differ (interleaving)
function interleave(items) {
  const byNode = {};
  for (const it of shuffle(items)) (byNode[it.node] = byNode[it.node] || []).push(it);
  const out = [];
  let groups = Object.values(byNode);
  let last = null;
  while (groups.some((g) => g.length)) {
    groups.sort((a, b) => b.length - a.length);
    const g = groups.find((x) => x.length && x[0].node !== last) || groups.find((x) => x.length);
    const it = g.shift();
    out.push(it); last = it.node;
  }
  return out;
}

export function reviewQueue(nodeId = null, limit = 25) {
  let items = dueCards(nodeId).slice(0, limit);
  let ahead = false;
  if (!items.length) {
    // nothing due: practise the cards due soonest
    const list = (nodeId ? nodeById[nodeId].cards.map((c) => ({ card: c, node: nodeId })) : ALL_CARDS).filter(({ card }) => S().cards[card]);
    items = list.sort((a, b) => S().cards[a.card].due - S().cards[b.card].due).slice(0, Math.min(limit, 12));
    ahead = true;
  }
  return { items: interleave(items).map((it) => ({ ...it, mode: 'quiz' })), ahead };
}

export function newCards(nodeId, n = BATCH) {
  return nodeById[nodeId].cards.filter((c) => !S().cards[c]).slice(0, n);
}

// Learn: teach a small batch, quiz it, then mix in a few due reviews from this topic
export function learnQueue(nodeId) {
  const fresh = newCards(nodeId);
  const steps = [];
  fresh.forEach((c) => steps.push({ card: c, node: nodeId, mode: 'teach' }));
  shuffle(fresh).forEach((c) => steps.push({ card: c, node: nodeId, mode: 'quiz', fresh: true }));
  const due = dueCards(nodeId).filter((d) => !fresh.includes(d.card)).slice(0, 6);
  due.forEach((d) => steps.push({ ...d, mode: 'quiz' }));
  return interleaveTail(steps, fresh.length * 1);
}
function interleaveTail(steps, keep) {
  const head = steps.slice(0, keep);
  return head.concat(shuffle(steps.slice(keep)));
}

// Context for ear-training choices: which items are already known
export function ctxFor(nodeId) {
  const n = nodeById[nodeId];
  const known = n.cards.filter((c) => S().cards[c]).map((c) => c.split(':').pop());
  return { known };
}

export function questionFor(step) {
  const ctx = ctxFor(step.node);
  if (step.mode === 'teach' || step.fresh) {
    const k = step.card.split(':').pop();
    if (!ctx.known.includes(k)) ctx.known.push(k);
  }
  return makeQuestion(step.card, step.node, ctx);
}

// Apply a quiz result to the scheduler. Returns xp gained.
export function applyResult(step, res) {
  const [fast, slow] = speedLimits(res.q);
  const g = gradeFor(res.correct, res.ms, res.mistakes, fast, slow);
  S().cards[step.card] = review(S().cards[step.card], g);
  const xp = res.correct ? (step.fresh ? 10 : 6) : 1;
  recordActivity(1, xp);
  save();
  return { grade: g, xp };
}

export function markTaught(step) {
  if (!S().nodes[step.node]) S().nodes[step.node] = {};
}

// ----- Placement checks
export function placementQueue(nodeId, count = 8) {
  const anc = [...ancestors(nodeId)].filter((id) => !isComplete(id) && nodeById[id].cards.length);
  anc.sort((a, b) => nodeById[b].tier - nodeById[a].tier);
  if (!anc.length) return [];
  const pools = anc.map((id) => shuffle(nodeById[id].cards).map((c) => ({ card: c, node: id, mode: 'quiz' })));
  const out = [];
  let i = 0;
  while (out.length < count && pools.some((p) => p.length)) {
    const p = pools[i % pools.length];
    if (p.length) out.push(p.shift());
    i++;
  }
  return shuffle(out);
}

export function finishPlacement(nodeId, results) {
  const correct = results.filter((r) => r.correct).length;
  const passed = correct / results.length >= 0.75;
  // seed the scheduler with what we learned either way
  for (const r of results) {
    if (!S().cards[r.card]) S().cards[r.card] = review(undefined, r.correct ? 3 : 1);
  }
  const missedNodes = {};
  results.filter((r) => !r.correct).forEach((r) => { (missedNodes[r.node] = missedNodes[r.node] || []).push(r.card); });
  if (passed) {
    S().nodes[nodeId] = { ...(S().nodes[nodeId] || {}), unlocked: true };
    for (const id of ancestors(nodeId)) {
      if (!missedNodes[id]) S().nodes[id] = { ...(S().nodes[id] || {}), placed: true };
    }
  }
  save();
  return { passed, correct, total: results.length, missedNodes };
}

export function totalStars() {
  return NODES.reduce((a, n) => a + nodeProgress(n.id).stars, 0);
}

const placedRank = (n) => (S().nodes[n.id] && S().nodes[n.id].placed ? 1 : 0);
export function nextSuggestion() {
  // first open node with unseen cards, lowest tier
  const open = NODES.filter((n) => !n.sandbox && isOpen(n.id) && newCards(n.id, 1).length).sort((a, b) => (placedRank(a) - placedRank(b)) || (a.tier - b.tier));
  return open[0] || null;
}

export { cardNode };
