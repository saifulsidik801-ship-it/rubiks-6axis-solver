// Whole-cube transforms: inversion and the two 90-degree rotations that
// put a different axis on U/D, so the same two-phase solver can be run on
// six variants (3 axes x {cube, inverse}) and the shortest kept.
// Rotations derived from 3D geometry and verified by move-conjugation
// (rotate -> move -> un-rotate == mapped move directly, 0/200 mismatches).
import { fromFacelets, toFacelets } from './cube.mjs';

// Cubie inversion: cp_inv[cp[p]]=p, co_inv[cp[p]]=(3-co[p])%3,
//                 ep_inv[ep[p]]=p, eo_inv[ep[p]]=eo[p].
export const invertCubie = (s) => {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let p = 0; p < 8; p++) { cp[s.cp[p]] = p; co[s.cp[p]] = (3 - s.co[p]) % 3; }
  for (let p = 0; p < 12; p++) { ep[s.ep[p]] = p; eo[s.ep[p]] = s.eo[p]; }
  return { cp, co, ep, eo };
};
export const invMove = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));
export const invertMoves = (moves) => moves.map(invMove).reverse();

// RotA: +90 deg about the F axis; R becomes the new U (R/L is the UD axis).
export const ROT_A_PERM = [42, 39, 36, 43, 40, 37, 44, 41, 38, 6, 3, 0, 7, 4, 1, 8, 5, 2, 24, 21, 18, 25, 22, 19, 26, 23, 20, 15, 12, 9, 16, 13, 10, 17, 14, 11, 33, 30, 27, 34, 31, 28, 35, 32, 29, 47, 50, 53, 46, 49, 52, 45, 48, 51];
// RotB: -90 deg about the R axis; F becomes the new U (F/B is the UD axis).
export const ROT_B_PERM = [53, 52, 51, 50, 49, 48, 47, 46, 45, 11, 14, 17, 10, 13, 16, 9, 12, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23, 24, 25, 26, 42, 39, 36, 43, 40, 37, 44, 41, 38, 35, 34, 33, 32, 31, 30, 29, 28, 27];
// Colour relabel old->new after permuting facelets (so centres match again).
export const ROT_A_FM = { U: 'L', R: 'U', F: 'F', D: 'R', L: 'D', B: 'B' };
export const ROT_B_FM = { U: 'B', R: 'R', F: 'U', D: 'F', L: 'L', B: 'D' };
// Move face map new->old (to convert a solution back to original faces).
export const ROT_A_BACK = { U: 'R', R: 'D', D: 'L', L: 'U', F: 'F', B: 'B' };
export const ROT_B_BACK = { U: 'F', F: 'D', D: 'B', B: 'U', R: 'R', L: 'L' };
const FACES = 'URFDLB';

export const rotateState = (s, perm, fm) => {
  const fl = toFacelets(s).split('');
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = fl[i];
  return fromFacelets(out.map((ch) => fm[ch]).join(''));
};
export const mapMoveBack = (m, back) => {
  const face = FACES[(m / 3) | 0];
  return FACES.indexOf(back[face]) * 3 + (m % 3);
};
export const mapMovesBack = (moves, back) => moves.map((m) => mapMoveBack(m, back));
