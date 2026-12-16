// Keep each orbital's identity and sign continuous from one geometry to the next,
// so clouds morph instead of popping when levels cross or the solver flips a sign.

import { inverseSqrt, symEigen } from "./eigen.ts";
import type { Solution } from "./model.ts";

export interface Tracked {
  C: Float64Array; // next.C with degenerate sets rotated to line up with the previous orbitals
  order: Int32Array; // order[k] = index in the new solution that continues old orbital k
  sign: Int8Array; // +1 or -1 to apply to that new orbital
  minOverlap: number; // weakest match, 1 = perfect continuity
}

// Overlaps are measured in the new geometry's metric: O[k][i] = <old k | new i>.
export function trackOrbitals(prev: Solution, next: Solution, degeneracyTol = 1e-3): Tracked {
  const n = next.n;
  if (prev.n !== n) throw new Error("Cannot track orbitals between different basis sizes");
  const C = Float64Array.from(next.C);

  // W = C_prev^T * S_next, so O = W * C.
  const W = new Float64Array(n * n);
  for (let k = 0; k < n; k++) {
    for (let mu = 0; mu < n; mu++) {
      const c = prev.C[mu * n + k];
      if (c === 0) continue;
      for (let nu = 0; nu < n; nu++) W[k * n + nu] += c * next.S[mu * n + nu];
    }
  }
  const overlaps = () => {
    const O = new Float64Array(n * n);
    for (let k = 0; k < n; k++) {
      for (let nu = 0; nu < n; nu++) {
        const w = W[k * n + nu];
        if (w === 0) continue;
        for (let i = 0; i < n; i++) O[k * n + i] += w * C[nu * n + i];
      }
    }
    return O;
  };
  let O = overlaps();

  // Within a set of equal-energy orbitals any rotation is an equally valid answer, and the
  // solver picks one arbitrarily. Rotate each set to match the previous orbitals.
  let rotated = false;
  for (let start = 0; start < n; ) {
    let end = start + 1;
    while (end < n && next.eps[end] - next.eps[end - 1] < degeneracyTol) end++;
    const m = end - start;
    if (m > 1) {
      const weight = Array.from({ length: n }, (_, k) => {
        let sum = 0;
        for (let i = start; i < end; i++) sum += O[k * n + i] * O[k * n + i];
        return { k, sum };
      });
      const chosen = weight.sort((a, b) => b.sum - a.sum).slice(0, m).map((w) => w.k).sort((a, b) => a - b);
      const M = new Float64Array(m * m);
      for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) M[a * m + b] = O[chosen[a] * n + start + b];
      const MMt = new Float64Array(m * m);
      for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) for (let c = 0; c < m; c++) MMt[a * m + b] += M[a * m + c] * M[b * m + c];
      if (symEigen(MMt, m).values[0] > 1e-6) {
        // Orthogonal part of M (polar decomposition): R = M^T (M M^T)^(-1/2).
        const P = inverseSqrt(MMt, m);
        const R = new Float64Array(m * m);
        for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) for (let c = 0; c < m; c++) R[a * m + b] += M[c * m + a] * P[c * m + b];
        const row = new Float64Array(m);
        for (let mu = 0; mu < n; mu++) {
          for (let b = 0; b < m; b++) {
            let sum = 0;
            for (let a = 0; a < m; a++) sum += C[mu * n + start + a] * R[a * m + b];
            row[b] = sum;
          }
          for (let b = 0; b < m; b++) C[mu * n + start + b] = row[b];
        }
        rotated = true;
      }
    }
    start = end;
  }
  if (rotated) O = overlaps();

  const pairs: { k: number; i: number; w: number }[] = [];
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) pairs.push({ k, i, w: Math.abs(O[k * n + i]) });
  pairs.sort((a, b) => b.w - a.w);

  const order = new Int32Array(n).fill(-1);
  const sign = new Int8Array(n).fill(1);
  const taken = new Uint8Array(n);
  let minOverlap = 1;
  let assigned = 0;
  for (const { k, i, w } of pairs) {
    if (order[k] !== -1 || taken[i]) continue;
    order[k] = i;
    taken[i] = 1;
    sign[k] = O[k * n + i] < 0 ? -1 : 1;
    minOverlap = Math.min(minOverlap, w);
    if (++assigned === n) break;
  }
  return { C, order, sign, minOverlap };
}
