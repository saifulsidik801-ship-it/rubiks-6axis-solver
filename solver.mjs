// Solver core: coordinates, transition tables, pruning BFS.
// Two-phase needs only the small tables (co/eo/cp/sl/slPos + G1 tables).
// No full-corner pattern database: the entry is a six-axis two-phase solver.
import { BASIC, solvedState, turn, fromFacelets } from './cube.mjs';

export const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
export const C = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
};
export const invMove = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));
// Edge cycles per move: f_m(to) = BASIC[face].ep applied (power+1) times to `to`;
// newEp[to] = ep[f_m(to)]. A cycle (a b c d) of f_m rotates the values
// ep[a]<-ep[b]<-ep[c]<-ep[d]<-ep[a]. Used to maintain the full edge
// permutation in phase 1 (the (co,eo,cp,sl) coordinates alone do NOT
// determine the cube — the 8 non-slice edges' permutation is missing).
export const EDGE_CYCLES = (() => {
  const out = [];
  for (let m = 0; m < 18; m++) {
    const face = (m / 3) | 0, power = m % 3;
    const f = new Array(12);
    for (let to = 0; to < 12; to++) {
      let x = to;
      for (let k = 0; k <= power; k++) x = BASIC[face].ep[x];
      f[to] = x;
    }
    const seen = new Array(12).fill(false);
    const cycles = [];
    for (let i = 0; i < 12; i++) {
      if (seen[i] || f[i] === i) { seen[i] = true; continue; }
      const cyc = [];
      let x = i;
      while (!seen[x]) { seen[x] = true; cyc.push(x); x = f[x]; }
      if (cyc.length > 1) cycles.push(cyc);
    }
    out.push(cycles);
  }
  return out;
})();

// ---- coordinate encode / decode ----
// twist: sum co[i]*3^i, i=0..6 (co[7] implied). 0..2186
export const twistEncode = (co) => { let t = 0; for (let i = 6; i >= 0; i--) t = t * 3 + co[i]; return t; };
export const twistDecode = (t) => {
  const co = new Array(8).fill(0); let s = 0;
  for (let i = 0; i < 7; i++) { co[i] = t % 3; s += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (s % 3)) % 3; return co;
};
// flip: sum eo[i]*2^i, i=0..10. 0..2047
export const flipEncode = (eo) => { let f = 0; for (let i = 10; i >= 0; i--) f = f * 2 + eo[i]; return f; };
export const flipDecode = (f) => {
  const eo = new Array(12).fill(0); let s = 0;
  for (let i = 0; i < 11; i++) { eo[i] = f & 1; s += eo[i]; f >>= 1; }
  eo[11] = s % 2; return eo;
};
// corner permutation: Lehmer code. 0..40319
export const cpEncode = (cp) => {
  let idx = 0;
  for (let i = 0; i < 7; i++) {
    let c = 0; for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) c++;
    idx += c * FACT[7 - i];
  }
  return idx;
};
export const cpDecode = (p) => {
  const cp = new Array(8), avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) { const f = FACT[7 - i]; const c = (p / f) | 0; p %= f; cp[i] = avail.splice(c, 1)[0]; }
  return cp;
};
// slice: positions of slice edges (8..11) among 12 slots (colex combo 0..494)
// + their permutation in slot order (Lehmer 0..23). slice = pos*24 + perm. 0..11879
export const slicePosEncode = (ep) => {
  const slots = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) slots.push(i);
  return C(slots[0], 1) + C(slots[1], 2) + C(slots[2], 3) + C(slots[3], 4);
};
export const slicePosDecode = (pos) => {
  const slots = new Array(4);
  for (let k = 3; k >= 0; k--) {
    let x = k;
    while (C(x + 1, k + 1) <= pos) x++;
    slots[k] = x; pos -= C(x, k + 1);
  }
  return slots;
};
const perm4Encode = (vals) => {
  let idx = 0;
  for (let i = 0; i < 3; i++) { let c = 0; for (let j = i + 1; j < 4; j++) if (vals[j] < vals[i]) c++; idx += c * FACT[3 - i]; }
  return idx;
};
const perm4Decode = (p) => {
  const v = new Array(4), avail = [0, 1, 2, 3];
  for (let i = 0; i < 4; i++) { const f = FACT[3 - i]; const c = (p / f) | 0; p %= f; v[i] = avail.splice(c, 1)[0]; }
  return v;
};
export const sliceEncode = (ep) => {
  const slots = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) slots.push(i);
  const vals = slots.map((s) => ep[s] - 8);
  return slicePosEncode(ep) * 24 + perm4Encode(vals);
};
export const sliceDecode = (s) => {
  const perm = perm4Decode(s % 24), slots = slicePosDecode((s / 24) | 0);
  const ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const rest = [0, 1, 2, 3, 4, 5, 6, 7];
  let ri = 0;
  for (let i = 0; i < 12; i++) if (!slots.includes(i)) ep[i] = rest[ri++];
  for (let k = 0; k < 4; k++) ep[slots[k]] = perm[k] + 8;
  return ep;
};
// ep8: permutation of the 8 non-slice edges (0..7) in slot order. 0..40319
export const ep8Encode = (ep) => {
  const vals = [];
  for (let i = 0; i < 12; i++) if (ep[i] < 8) vals.push(ep[i]);
  let idx = 0;
  for (let i = 0; i < 7; i++) { let c = 0; for (let j = i + 1; j < 8; j++) if (vals[j] < vals[i]) c++; idx += c * FACT[7 - i]; }
  return idx;
};
export const ep8Decode = (p) => {
  const vals = new Array(8), avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) { const f = FACT[7 - i]; const c = (p / f) | 0; p %= f; vals[i] = avail.splice(c, 1)[0]; }
  const ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  let vi = 0;
  for (let i = 0; i < 12; i++) if (ep[i] < 8) ep[i] = vals[vi++];
  return ep;
};

// ---- transition tables (built once) ----
function buildTrans(decode, encode, count) {
  const tabs = new Array(18);
  for (let m = 0; m < 18; m++) {
    const arr = new Uint16Array(count);
    for (let v = 0; v < count; v++) { const s = decode(v); turn(s, m); arr[v] = encode(s); }
    tabs[m] = arr;
  }
  return tabs;
}
const decodeTwist = (t) => { const s = solvedState(); s.co = twistDecode(t); return s; };
const decodeFlip = (f) => { const s = solvedState(); s.eo = flipDecode(f); return s; };
const decodeCp = (p) => { const s = solvedState(); s.cp = cpDecode(p); return s; };
const decodeSlice = (x) => { const s = solvedState(); s.ep = sliceDecode(x); return s; };
const decodeSlicePos = (p) => { const s = solvedState(); s.ep = sliceDecode(p * 24); return s; };
const decodeEp8 = (p) => { const s = solvedState(); s.ep = ep8Decode(p); return s; };

export let T = null; // {co, eo, cp, sl, slPos, cpG1, ep8G1, slPermG1}
export let P = null; // {co, eo, cp, sl, slPos, cpG1, ep8G1, slPermG1}
export const G1 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U U2 U' D D2 D' R2 L2 F2 B2

export function buildTables() {
  const co = buildTrans(decodeTwist, (s) => twistEncode(s.co), 2187);
  const eo = buildTrans(decodeFlip, (s) => flipEncode(s.eo), 2048);
  const cp = buildTrans(decodeCp, (s) => cpEncode(s.cp), 40320);
  const sl = buildTrans(decodeSlice, (s) => sliceEncode(s.ep), 11880);
  const slPos = buildTrans(decodeSlicePos, (s) => slicePosEncode(s.ep), 495);
  // G1-restricted transitions (for phase 2). NOTE: ep8 is NOT closed under
  // general moves (it mixes with the slice), so build the G1 versions
  // directly from G1-states (slice edges home in slots 8..11).
  const sub = (tabs, moves) => moves.map((m) => tabs[m]);
  const cpG1 = sub(cp, G1);
  const ep8G1 = G1.map((m) => {
    const arr = new Uint16Array(40320);
    for (let v = 0; v < 40320; v++) { const s = decodeEp8(v); turn(s, m); arr[v] = ep8Encode(s.ep); }
    return arr;
  });
  const slPermG1 = G1.map((m) => { // slice permutation under G1 (24 states)
    const arr = new Uint8Array(24);
    for (let p = 0; p < 24; p++) { const s = decodeSlice(494 * 24 + p); turn(s, m); arr[p] = sliceEncode(s.ep) % 24; }
    return arr;
  });
  T = { co, eo, cp, sl, slPos, cpG1, ep8G1, slPermG1 };
  P = {
    // solved coordinate is 0 for co/eo/cp, but 11856 (slice) / 494 (slicePos):
    // the solved cube has its slice edges in slots 8..11.
    co: bfs(co, 2187, 0), eo: bfs(eo, 2048, 0), cp: bfs(cp, 40320, 0),
    sl: bfs(sl, 11880, 11856), slPos: bfs(slPos, 495, 494),
    cpG1: bfs(cpG1, 40320, 0), ep8G1: bfs(ep8G1, 40320, 0), slPermG1: bfs(slPermG1, 24, 0),
  };
  return { T, P };
}
function bfs(trans, count, start) {
  const prun = new Uint8Array(count).fill(255);
  const q = new Int32Array(count);
  prun[start] = 0; q[0] = start;
  let head = 0, tail = 1;
  while (head < tail) {
    const v = q[head++], d = prun[v] + 1;
    for (let m = 0; m < trans.length; m++) {
      const w = trans[m][v];
      if (prun[w] === 255) { prun[w] = d; q[tail++] = w; }
    }
  }
  return prun;
}

// ---- state -> coordinates ----
export function coordsOf(facelets) {
  const s = fromFacelets(facelets);
  if (!s) return null;
  return { co: twistEncode(s.co), eo: flipEncode(s.eo), cp: cpEncode(s.cp),
           sl: sliceEncode(s.ep), slPos: slicePosEncode(s.ep), ep8: ep8Encode(s.ep), state: s };
}
