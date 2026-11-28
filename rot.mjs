// Whole-cube rotations, used to diversify the two-phase search: the state is rotated
// physically and each sticker's letter relabeled to its destination face's letter, so the
// facelet string stays valid (centres keep their slots). Solving the rotated state and mapping
// the moves back solves the original. Geometry: x=R, y=U, z=F; each face's picture is read as
// seen from outside along (up_f, right_f) [Kociemba's net]. Powers are unchanged when mapped
// back because a rotation is orientation-preserving.
import { Cube, FACES } from './cube.mjs';

const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const UPS = [[0, 0, -1], [0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
const RIGHTS = [[1, 0, 0], [0, 0, -1], [1, 0, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const matVec = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const signOf = (v) => v.map((x) => Math.sign(x));

// The 24 proper signed permutation matrices.
export function rotations() {
  const out = [];
  for (const perm of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (let s = 0; s < 8; s++) {
      const signs = [(s & 1) ? -1 : 1, (s & 2) ? -1 : 1, (s & 4) ? -1 : 1];
      const M = [0, 1, 2].map((i) => {
        const row = [0, 0, 0];
        row[perm[i]] = signs[i];
        return row;
      });
      const det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
      if (det === 1) out.push(M);
    }
  }
  return out;
}

const faceletIndex = (face, r, c) => face * 9 + r * 3 + c;

function positionOf(face, r, c) {
  const n = NORMALS[face], up = UPS[face], right = RIGHTS[face];
  return [0, 1, 2].map((k) => n[k] + (1 - r) * up[k] + (c - 1) * right[k]);
}

const faceOfNormal = (n) => NORMALS.findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);

export function buildRotation(M) {
  const pi = new Int16Array(54);
  const faceMap = new Int8Array(6);        // f -> g: the face the sticker of f lands on
  const faceMapInverse = new Int8Array(6); // g -> f
  for (let f = 0; f < 6; f++) {
    const g = faceOfNormal(signOf(matVec(M, NORMALS[f])));
    faceMap[f] = g;
    faceMapInverse[g] = f;
  }
  for (let f = 0; f < 6; f++) {
    const g = faceMap[f];
    const up = UPS[g], right = RIGHTS[g];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const pos = matVec(M, positionOf(f, r, c));
      pi[faceletIndex(f, r, c)] = faceletIndex(g, 1 - dot(pos, up), 1 + dot(pos, right));
    }
  }
  return { M, pi, faceMap, faceMapInverse };
}

export function rotateCube(cube, rot) {
  const s = cube.toFacelets();
  const t = new Array(54);
  for (let i = 0; i < 54; i++) t[rot.pi[i]] = FACES[rot.faceMap[FACES.indexOf(s[i])]];
  return Cube.fromFacelets(t.join(''));
}

// Moves in the rotated frame -> moves in the original frame (powers unchanged).
export function movesBack(moves, rot) {
  return moves.map((m) => rot.faceMapInverse[(m / 3) | 0] * 3 + (m % 3));
}
