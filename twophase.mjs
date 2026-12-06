// Two-phase solver: shortest phase-1 IDA* to G1 (h1 = max(co, eo, slPos))
// + optimal phase-2 G1 IDA* (h2 = max(cpG1, ep8G1, slPermG1)).
// Maintains the ep array along the phase-1 path so the G1 end-state's ep8
// is exact.
import { T, P, G1, EDGE_CYCLES, invMove } from './solver.mjs';

const OPP = [3, 4, 5, 0, 1, 2];
const applyCyc = (ep, cycles) => {
  for (const cyc of cycles) {
    const t = ep[cyc[0]];
    for (let i = 0; i < cyc.length - 1; i++) ep[cyc[i]] = ep[cyc[i + 1]];
    ep[cyc[cyc.length - 1]] = t;
  }
};
const ep8Of = (ep) => {
  const vals = [];
  for (let i = 0; i < 12; i++) if (ep[i] < 8) vals.push(ep[i]);
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (vals[j] < vals[i]) c++;
    idx += c * [5040, 720, 120, 24, 6, 2, 1, 1][i];
  }
  return idx;
};

// Phase-1: shortest IDA* to G1. Returns {prefix, cp, ep8, slp, nodes} or null.
export function solvePhase1(c, nodeBudget = 50_000_000) {
  const path = [];
  const ep = c.state.ep.slice();
  let nodes = 0, aborted = false;
  const h1 = (co, eo, sl) => Math.max(P.co[co], P.eo[eo], P.slPos[(sl / 24) | 0]);
  const dfs = (co, eo, cp, sl, depth, bound, lastFace) => {
    if (aborted) return -1;
    nodes++;
    const hh = h1(co, eo, sl);
    if (hh === 0) return depth <= bound ? 1 : depth;
    const f = depth + hh;
    if (f > bound) return f;
    let minNext = Infinity;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === lastFace) continue;
      if (lastFace >= 0 && face === OPP[lastFace] && face < lastFace) continue;
      path.push(m);
      applyCyc(ep, EDGE_CYCLES[m]);
      const r = dfs(T.co[m][co], T.eo[m][eo], T.cp[m][cp], T.sl[m][sl], depth + 1, bound, face);
      applyCyc(ep, EDGE_CYCLES[invMove(m)]);
      if (r === 1) return 1;
      if (r === -1) { path.pop(); return -1; }
      if (r < minNext) minNext = r;
      path.pop();
      if (nodes > nodeBudget) { aborted = true; return -1; }
    }
    return minNext;
  };
  let bound = h1(c.co, c.eo, c.sl);
  while (true) {
    const r = dfs(c.co, c.eo, c.cp, c.sl, 0, bound, -1);
    if (r === 1) {
      let co = c.co, eo = c.eo, cp = c.cp, sl = c.sl;
      const ep2 = c.state.ep.slice();
      for (const m of path) {
        co = T.co[m][co]; eo = T.eo[m][eo]; cp = T.cp[m][cp]; sl = T.sl[m][sl];
        applyCyc(ep2, EDGE_CYCLES[m]);
      }
      return { prefix: path.slice(), cp, ep8: ep8Of(ep2), slp: sl % 24, nodes };
    }
    if (aborted || r === Infinity) return null;
    bound = r;
  }
}

// Phase-2: optimal G1 solve.
export function solveG1(cp0, ep80, slp0, depthLimit, nodeBudget) {
  let nodes = 0, aborted = false;
  const seq = [];
  const h2 = (cp, ep8, slp) => Math.max(P.cpG1[cp], P.ep8G1[ep8], P.slPermG1[slp]);
  const dfs = (cp, ep8, slp, depth, bound, lastFace) => {
    if (aborted) return -1;
    if (++nodes > nodeBudget) { aborted = true; return -1; }
    const hh = h2(cp, ep8, slp);
    if (hh === 0) return depth <= bound ? 1 : depth;
    const f = depth + hh;
    if (f > bound) return f;
    let minNext = Infinity;
    for (let g = 0; g < 10; g++) {
      const m = G1[g], face = (m / 3) | 0;
      if (face === lastFace) continue;
      if (lastFace >= 0 && face === OPP[lastFace] && face < lastFace) continue;
      seq.push(g);
      const r = dfs(T.cpG1[g][cp], T.ep8G1[g][ep8], T.slPermG1[g][slp], depth + 1, bound, face);
      if (r === 1) return 1;
      seq.pop();
      if (r < minNext) minNext = r;
    }
    return minNext;
  };
  let bound = h2(cp0, ep80, slp0);
  while (bound <= depthLimit) {
    const r = dfs(cp0, ep80, slp0, 0, bound, -1);
    if (aborted) return null;
    if (r === 1) return { moves: seq.map((g) => G1[g]), nodes };
    bound = r;
  }
  return null;
}

export function solveTwoPhaseFast(c, opts = {}) {
  const p1 = solvePhase1(c, opts.nodeBudget ?? 50_000_000);
  if (!p1) return null;
  const p2 = solveG1(p1.cp, p1.ep8, p1.slp, opts.depthLimit ?? 18, opts.nodeBudget ?? 50_000_000);
  if (!p2) return null;
  return { moves: p1.prefix.concat(p2.moves), d1: p1.prefix.length, d2: p2.moves.length, nodes: p1.nodes + p2.nodes };
}
