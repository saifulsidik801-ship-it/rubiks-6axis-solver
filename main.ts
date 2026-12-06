// Six-axis two-phase Rubik's Cube solver.
// Solves each cube with a two-phase solver (shortest phase-1 to G1 + optimal
// phase-2) run on six variants — 3 whole-cube axes x {cube, inverse} —
// keeping the shortest solution. Node-counted budgets only, so two runs
// write identical bytes. Per-cube budget 30,000,000 nodes (~3 s/cube).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildTables, coordsOf } from './solver.mjs';
import { solveTwoPhaseFast } from './twophase.mjs';
import { solveMulti } from './multivariant.mjs';
import { moveName } from './cube.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODE_BUDGET = 30_000_000;

buildTables();

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  mkdirSync(join(O, id), { recursive: true });
  let sol = '';
  const c = coordsOf(facelets);
  if (c) {
    let r = solveMulti(c, NODE_BUDGET);
    if (!r) {
      const f = solveTwoPhaseFast(c, { nodeBudget: 50_000_000 });
      if (f) r = { moves: f.moves };
    }
    if (r) sol = r.moves.map(moveName).join(' ');
  }
  writeFileSync(join(O, id, 'solution.txt'), sol + '\n');
}
