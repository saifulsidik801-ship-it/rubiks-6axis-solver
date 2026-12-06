// Multi-variant two-phase: 3 axes x {normal, inverse} = 6 variants, shared
// node budget per cube, keep the best total. Axis 0 = standard (UD), axis 1
// = RotA (R/L is the UD axis), axis 2 = RotB (F/B is the UD axis).
// The inverse variant solves the inverted cube and inverts the solution.
import { coordsOf } from './solver.mjs';
import { toFacelets } from './cube.mjs';
import { solveTwoPhaseFast } from './twophase.mjs';
import { invertCubie, invertMoves, rotateState, mapMovesBack,
         ROT_A_PERM, ROT_B_PERM, ROT_A_FM, ROT_B_FM, ROT_A_BACK, ROT_B_BACK } from './transform.mjs';

const VARIANTS = [
  { name: 'ax0',      rot: null, back: null, inv: false },
  { name: 'ax0-inv',  rot: null, back: null, inv: true },
  { name: 'ax1',      rot: [ROT_A_PERM, ROT_A_FM], back: ROT_A_BACK, inv: false },
  { name: 'ax1-inv',  rot: [ROT_A_PERM, ROT_A_FM], back: ROT_A_BACK, inv: true },
  { name: 'ax2',      rot: [ROT_B_PERM, ROT_B_FM], back: ROT_B_BACK, inv: false },
  { name: 'ax2-inv',  rot: [ROT_B_PERM, ROT_B_FM], back: ROT_B_BACK, inv: true },
];

export function solveMulti(c, nodeBudget) {
  let remaining = nodeBudget;
  let best = null;
  let used = 0;
  const tried = [];
  for (const v of VARIANTS) {
    if (remaining <= 0) break;
    let state = c.state;
    if (v.rot) state = rotateState(state, v.rot[0], v.rot[1]);
    if (v.inv) state = invertCubie(state);
    const cv = coordsOf(toFacelets(state));
    if (!cv) continue;
    const r = solveTwoPhaseFast(cv, { nodeBudget: remaining });
    if (!r) continue;
    used += r.nodes;
    remaining -= r.nodes;
    let moves = r.moves;
    if (v.back) moves = mapMovesBack(moves, v.back);
    if (v.inv) moves = invertMoves(moves);
    tried.push(v.name + ':' + moves.length);
    if (!best || moves.length < best.moves.length) best = { moves, variant: v.name };
    if (best.moves.length <= 15) break;
  }
  return best ? { ...best, nodes: used, tried } : null;
}
