// Renders music notation as inline SVG using a SMuFL font subset.
import { parse, diatonic, SHARP_ORDER, FLAT_ORDER } from './theory.js';

const SP = 12;                // staff space in px
const FS = SP * 4;            // SMuFL: 1em = 4 staff spaces
const G = { gClef: '', fClef: '', whole: '', black: '', flat: '', natural: '', sharp: '', dsharp: '', dflat: '' };
const ACC = { 1: G.sharp, 2: G.dsharp, '-1': G.flat, '-2': G.dflat, 0: G.natural };

const BOTTOM = { treble: 30, bass: 18 }; // diatonic index of bottom line (E4, G2)
const SIG_POS = {
  treble: { sharp: ['F5', 'C5', 'G5', 'D5', 'A4', 'E5', 'B4'], flat: ['B4', 'E5', 'A4', 'D5', 'G4', 'C5', 'F4'] },
  bass: { sharp: ['F3', 'C3', 'G3', 'D3', 'A2', 'E3', 'B2'], flat: ['B2', 'E3', 'A2', 'D3', 'G2', 'C3', 'F2'] },
};

function staffY(top, clef, d) { return top + 4 * SP - (d - BOTTOM[clef]) * SP / 2; }

function drawStaffLines(top, x0, x1) {
  let s = '';
  for (let i = 0; i < 5; i++) s += `<line x1="${x0}" x2="${x1}" y1="${top + i * SP}" y2="${top + i * SP}" class="sl"/>`;
  return s;
}

function ledgers(top, clef, d, x) {
  let s = '';
  const b = BOTTOM[clef];
  const t = b + 8;
  for (let p = b - 2; p >= d; p -= 2) s += `<line x1="${x - 7}" x2="${x + 27}" y1="${staffY(top, clef, p)}" y2="${staffY(top, clef, p)}" class="sl ledger"/>`;
  for (let p = t + 2; p <= d; p += 2) s += `<line x1="${x - 7}" x2="${x + 27}" y1="${staffY(top, clef, p)}" y2="${staffY(top, clef, p)}" class="sl ledger"/>`;
  return s;
}

function keySig(top, clef, sig, x) {
  if (!sig) return '';
  const list = sig > 0 ? SIG_POS[clef].sharp : SIG_POS[clef].flat;
  const glyph = sig > 0 ? G.sharp : G.flat;
  let s = '';
  for (let i = 0; i < Math.abs(sig); i++) {
    s += `<text x="${x + i * 11}" y="${staffY(top, clef, diatonic(list[i]))}" class="mus">${glyph}</text>`;
  }
  return s;
}

/**
 * opts: {
 *   clef: 'treble' | 'bass' | 'grand',
 *   groups: [ 'C4' | ['C4','E4','G4'] | {n:'C4', color:'...'} ],   each group is drawn at one x
 *   sig: number (key signature, + sharps / - flats),
 *   hideAcc: bool (don't draw accidentals already in key signature: caller decides)
 *   colors: { 'C4': 'good' }  css class per note
 *   minWidth
 * }
 */
export function renderStaff(opts) {
  const clef = opts.clef || 'treble';
  const groups = (opts.groups || []).map((g) => (Array.isArray(g) ? g : [g]));
  const sig = opts.sig || 0;
  const staves = clef === 'grand' ? ['treble', 'bass'] : [clef];
  const tops = {};
  const pad = 5 * SP;
  tops[staves[0]] = pad;
  if (clef === 'grand') tops.bass = pad + 4 * SP + 6 * SP;
  const lastTop = tops[staves[staves.length - 1]];
  const height = lastTop + 4 * SP + pad;

  const xClef = clef === 'grand' ? 22 : 10;
  const xSig = xClef + 44;
  const xNotes = xSig + Math.abs(sig) * 11 + (sig ? 24 : 12);
  const gap = opts.gap || 56;
  const width = Math.max(opts.minWidth || 0, xNotes + Math.max(groups.length, 1) * gap + 10);

  let s = `<svg class="staff" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
  for (const st of staves) {
    const top = tops[st];
    s += drawStaffLines(top, 4, width - 4);
    s += `<text x="${xClef}" y="${st === 'treble' ? staffY(top, st, 32) : staffY(top, st, 24)}" class="mus">${st === 'treble' ? G.gClef : G.fClef}</text>`;
    s += keySig(top, st, sig, xSig);
  }
  if (clef === 'grand') {
    s += `<line x1="4" x2="4" y1="${tops.treble}" y2="${tops.bass + 4 * SP}" class="sl" style="stroke-width:2"/>`;
    s += `<path d="M14 ${tops.treble} Q4 ${tops.treble + 2 * SP} 12 ${(tops.treble + tops.bass + 4 * SP) / 2} Q4 ${tops.bass + 2 * SP} 14 ${tops.bass + 4 * SP}" class="brace"/>`;
  }
  s += `<line x1="${width - 4}" x2="${width - 4}" y1="${tops[staves[0]]}" y2="${lastTop + 4 * SP}" class="sl"/>`;

  groups.forEach((grp, gi) => {
    const x = xNotes + gi * gap + gap / 2 - 10;
    let accShift = 0;
    grp.forEach((item) => {
      const n = typeof item === 'string' ? item : item.n;
      const cls = (typeof item === 'object' && item.cls) || (opts.colors && opts.colors[n]) || '';
      const p = parse(n);
      const d = diatonic(n);
      const st = clef === 'grand' ? (item.staff || (d >= 28 ? 'treble' : 'bass')) : clef;
      const top = tops[st];
      const y = staffY(top, st, d);
      s += ledgers(top, st, d, x);
      const showAcc = typeof item === 'object' && item.acc !== undefined ? item.acc : (opts.hideAcc ? false : p.acc !== 0);
      if (showAcc) {
        const ax = x - 16 - (grp.length > 1 ? accShift : 0);
        s += `<text x="${ax}" y="${y}" class="mus ${cls}" text-anchor="middle">${ACC[p.acc]}</text>`;
        accShift = accShift ? 0 : 12;
      }
      s += `<text x="${x}" y="${y}" class="mus note ${cls}">${G.whole}</text>`;
    });
  });
  s += '</svg>';
  return s;
}

// Diatonic range helpers for note-reading drills
export const TREBLE_STAFF = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'];
export const BASS_STAFF = ['E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'];
export const TREBLE_LEDGER = ['F3', 'G3', 'A3', 'B3', 'B5', 'C6', 'D6', 'E6'];
export const BASS_LEDGER = ['A1', 'B1', 'C2', 'D2', 'D4', 'E4', 'F4', 'G4'];
