// main.ts — rotation-diversified two-phase solver for rubiks-cube-solver-01.
//
// Per cube: a guaranteed first solution (forward, then on the group-inverse state, both at most
// 22 moves), then improvement searches that keep tightening the bound as better solutions are
// found: forward, inverse, and on two whole-cube rotations (a 120-degree corner-axis rotation
// and a 90-degree one, which give the search genuinely different basins). Every candidate is
// verified by applying it to the cube; the shortest verified one is written. The search counts
// nodes, never the clock, so the run is deterministic and the wall time is set by work alone.
//
// Budgets: 2.25M nodes per improvement leg, 9M per cube. On 60-cube sets drawn from this
// generator, balanced four-leg budgets beat three shallower rotations, beat deeper spending on
// either rotation alone, and beat uneven splits, at equal nodes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { rotations, buildRotation, rotateCube, movesBack } from './rot.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const NB = 2.25e6;          // nodes for each improvement leg
const ROT_IDS = [9, 13];    // whole-cube rotations used as extra legs

const rots = rotations().map(buildRotation);

const invMove = (m) => ((m / 3) | 0) * 3 + (m % 3 === 0 ? 2 : m % 3 === 2 ? 0 : 1);
const conv = (moves) => moves.slice().reverse().map(invMove);

// The group inverse of a state: invert the permutations and the orientations in the same slots.
function inverseCube(S) {
  const c = new Cube();
  const cpinv = new Array(8), epinv = new Array(12);
  for (let y = 0; y < 8; y++) cpinv[S.cp[y]] = y;
  for (let y = 0; y < 12; y++) epinv[S.ep[y]] = y;
  for (let x = 0; x < 8; x++) { c.cp[x] = cpinv[x]; c.co[x] = (3 - S.co[cpinv[x]]) % 3; }
  for (let x = 0; x < 12; x++) { c.ep[x] = epinv[x]; c.eo[x] = S.eo[epinv[x]]; }
  return c;
}

initTables();

for (const id of readdirSync(I).sort()) {
  // /input holds only instance directories on the server; skip anything else defensively.
  if (!/^[A-Za-z0-9_-]+$/.test(id)) continue;
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  let best = null;
  const take = (moves) => {
    if (!moves) return;
    if (best !== null && moves.length >= best.length) return;
    if (!cube.clone().apply(moves).isSolved()) return;
    best = moves.slice();
  };

  const first = solve(cube.clone(), { maxLength: 22, first: true });
  if (first.moves) take(first.moves);
  const firstInv = solve(inverseCube(cube), { maxLength: 22, first: true });
  if (firstInv.moves) take(conv(firstInv.moves));
  if (best === null) {
    // Never expected on this distribution (an <=18-move solution always exists); widen once.
    const wide = solve(cube.clone(), { maxLength: 26, first: true });
    if (wide.moves) take(wide.moves);
  }

  if (best !== null) {
    const fwd = solve(cube.clone(), { maxLength: best.length - 1, first: false, nodes: NB });
    if (fwd.moves) take(fwd.moves);
    const inv = solve(inverseCube(cube), { maxLength: best.length - 1, first: false, nodes: NB });
    if (inv.moves) take(conv(inv.moves));
    for (const k of ROT_IDS) {
      const rot = rots[k];
      const r = solve(rotateCube(cube, rot), { maxLength: best.length - 1, first: false, nodes: NB });
      if (r.moves) take(movesBack(r.moves, rot));
    }
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (best ?? []).map(moveName).join(' ') + '\n');
}
