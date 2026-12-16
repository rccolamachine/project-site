// The toy quantum model: extended Hückel Hamiltonian, self-consistent atomic charges
// and a pairwise repulsion. One call gives orbitals and total energy for any geometry.
// Pure TypeScript: no React, three or DOM imports.

import { buildBasis, overlapMatrix } from "./basis.ts";
import type { Atom, BasisFn } from "./basis.ts";
import { inverseSqrt, matMul, symEigen } from "./eigen.ts";
import { BOHR, COULOMB, ELEMENTS, HARTREE } from "./elements.ts";

export type { Atom, BasisFn };

export interface ModelParams {
  K: number; // Wolfsberg–Helmholz constant
  weighted: boolean; // weighted formula, reduces unphysical orbital mixing
  // Off-site bonding strength fades from K to 1 (no net interaction) as two atoms move
  // beyond bonding range. Plain extended Hückel keeps K constant, which makes atoms that
  // are not bonded to each other repel far too strongly.
  switchMid: number; // distance, in units of the pair's covalent bond length, where K is halfway
  switchWidth: number; // softness of the fade, same units; 0 disables the fade
  repScale: number; // multiplies the pair repulsion
  scc: boolean; // iterate atomic charges to self-consistency
  // Multiplies the charge-charge interaction. Kept well below 1: at full strength the
  // model over-rewards spreading charge over several atoms, which turns the SN2
  // transition state into a stable molecule.
  sccScale: number;
  mix: number; // charge mixing fraction per iteration
  maxIter: number;
  tol: number; // charge convergence, electrons
  kT: number; // occupation smearing, eV
}

export const DEFAULT_PARAMS: ModelParams = {
  K: 1.65,
  weighted: true,
  switchMid: 1.25,
  switchWidth: 0.2,
  repScale: 1,
  scc: true,
  sccScale: 0.4,
  mix: 0.35,
  maxIter: 200,
  tol: 1e-7,
  kT: 0.02,
};

export interface SolveOptions {
  charge?: number; // total charge of the system
  params?: Partial<ModelParams>;
  promote?: number; // electrons moved from the HOMO to the LUMO
  initialCharges?: ArrayLike<number>; // warm start for the charge iteration
  potential?: (pos: [number, number, number]) => number; // external electrostatic potential, volts
}

export interface Solution {
  energy: number; // eV, relative to separated neutral atoms
  parts: { band: number; charge: number; external: number; repulsion: number; reference: number };
  eps: Float64Array; // orbital energies, ascending, eV
  C: Float64Array; // C[mu * n + i] = coefficient of basis function mu in orbital i
  occ: Float64Array; // electrons in each orbital (0..2)
  charges: Float64Array; // net atomic charges
  S: Float64Array;
  basis: BasisFn[];
  n: number;
  homo: number; // index of the highest orbital holding at least half an electron
  iterations: number;
  converged: boolean;
}

function distance(a: Atom, b: Atom): number {
  return Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
}

// Electrostatic screening of a unit point charge by one electron in a Slater shell,
// at distance R (bohr). Returns hartree. Equals 1/R minus the shell's potential.
function shellScreening(n: number, zeta: number, R: number): number {
  const x = 2 * zeta * R;
  let sum = 0;
  let term = 1;
  for (let k = 0; k < 2 * n; k++) {
    sum += (1 - k / (2 * n)) * term;
    term *= x / (k + 1);
  }
  return (Math.exp(-x) / R) * sum;
}

// Pair repulsion in the spirit of ASED-MO: each atom's core charge feels the other
// neutral atom (core plus its free-atom electron cloud). Averaged over both directions.
export function pairRepulsion(elA: string, elB: string, rAngstrom: number): number {
  const A = ELEMENTS[elA];
  const B = ELEMENTS[elB];
  const R = Math.max(rAngstrom, 0.05) / BOHR;
  let aScreensB = 0;
  for (const s of A.shells) aScreensB += s.occ * shellScreening(s.n, s.zeta, R);
  let bScreensA = 0;
  for (const s of B.shells) bScreensA += s.occ * shellScreening(s.n, s.zeta, R);
  return 0.5 * (B.valence * aScreensB + A.valence * bScreensA) * HARTREE * Math.sqrt(A.rep * B.rep);
}

function occupy(eps: Float64Array, electrons: number, kT: number, promote: number): Float64Array {
  const n = eps.length;
  const occ = new Float64Array(n);
  if (promote > 0 || kT <= 0) {
    let left = electrons;
    for (let i = 0; i < n && left > 0; i++) {
      occ[i] = Math.min(2, left);
      left -= occ[i];
    }
    if (promote > 0) {
      let homo = -1;
      for (let i = 0; i < n; i++) if (occ[i] > 0) homo = i;
      const lumo = homo + 1;
      if (homo >= 0 && lumo < n) {
        const moved = Math.min(promote, occ[homo], 2 - occ[lumo]);
        occ[homo] -= moved;
        occ[lumo] += moved;
      }
    }
    return occ;
  }
  let lo = eps[0] - 10;
  let hi = eps[n - 1] + 10;
  for (let iter = 0; iter < 100; iter++) {
    const mu = 0.5 * (lo + hi);
    let total = 0;
    for (let i = 0; i < n; i++) total += 2 / (1 + Math.exp((eps[i] - mu) / kT));
    if (total > electrons) hi = mu;
    else lo = mu;
  }
  const mu = 0.5 * (lo + hi);
  for (let i = 0; i < n; i++) occ[i] = 2 / (1 + Math.exp((eps[i] - mu) / kT));
  return occ;
}

// Anderson mixing of the atomic charges: plain damping oscillates forever when two
// orbitals are nearly degenerate (twisted double bonds, forbidden crossings).
function mixCharges(q: Float64Array, qOut: Float64Array, history: { q: Float64Array; r: Float64Array }[], mix: number): void {
  const nAtoms = q.length;
  const r = new Float64Array(nAtoms);
  for (let a = 0; a < nAtoms; a++) r[a] = qOut[a] - q[a];
  history.push({ q: Float64Array.from(q), r });
  if (history.length > 6) history.shift();
  const m = history.length - 1;
  const step = new Float64Array(nAtoms);
  for (let a = 0; a < nAtoms; a++) step[a] = mix * r[a];
  if (m > 0) {
    // Least-squares combination of earlier steps that best cancels the current residual.
    const dR: Float64Array[] = [];
    const dQ: Float64Array[] = [];
    for (let j = 0; j < m; j++) {
      dR.push(r.map((v, a) => v - history[j].r[a]));
      dQ.push(q.map((v, a) => v - history[j].q[a]));
    }
    const A = new Float64Array(m * m);
    const b = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        let sum = 0;
        for (let a = 0; a < nAtoms; a++) sum += dR[i][a] * dR[j][a];
        A[i * m + j] = sum;
      }
      A[i * m + i] = A[i * m + i] * (1 + 1e-8) + 1e-14;
      for (let a = 0; a < nAtoms; a++) b[i] += dR[i][a] * r[a];
    }
    for (let col = 0; col < m; col++) {
      let pivot = col;
      for (let row = col + 1; row < m; row++) if (Math.abs(A[row * m + col]) > Math.abs(A[pivot * m + col])) pivot = row;
      if (pivot !== col) {
        for (let k = 0; k < m; k++) [A[col * m + k], A[pivot * m + k]] = [A[pivot * m + k], A[col * m + k]];
        [b[col], b[pivot]] = [b[pivot], b[col]];
      }
      const d = A[col * m + col];
      if (Math.abs(d) < 1e-300) continue;
      for (let row = col + 1; row < m; row++) {
        const factor = A[row * m + col] / d;
        for (let k = col; k < m; k++) A[row * m + k] -= factor * A[col * m + k];
        b[row] -= factor * b[col];
      }
    }
    const theta = new Float64Array(m);
    for (let i = m - 1; i >= 0; i--) {
      let sum = b[i];
      for (let k = i + 1; k < m; k++) sum -= A[i * m + k] * theta[k];
      const d = A[i * m + i];
      theta[i] = Math.abs(d) < 1e-300 ? 0 : sum / d;
    }
    for (let j = 0; j < m; j++) {
      for (let a = 0; a < nAtoms; a++) step[a] -= theta[j] * (dQ[j][a] + mix * dR[j][a]);
    }
  }
  let largest = 0;
  for (let a = 0; a < nAtoms; a++) largest = Math.max(largest, Math.abs(step[a]));
  const limit = largest > 0.3 ? 0.3 / largest : 1;
  for (let a = 0; a < nAtoms; a++) q[a] += limit * step[a];
}

export function solve(atoms: Atom[], options: SolveOptions = {}): Solution {
  const params: ModelParams = { ...DEFAULT_PARAMS, ...options.params };
  const basis = buildBasis(atoms);
  const n = basis.length;
  const nAtoms = atoms.length;
  const S = overlapMatrix(basis);
  const X = inverseSqrt(S, n);

  let electrons = -(options.charge ?? 0);
  let reference = 0;
  for (const atom of atoms) {
    const element = ELEMENTS[atom.el];
    electrons += element.valence;
    for (const s of element.shells) reference += s.occ * s.hii;
  }

  // Charge-independent Hamiltonian.
  const H0 = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    H0[i * n + i] = basis[i].hii;
    for (let j = i + 1; j < n; j++) {
      if (basis[i].atom === basis[j].atom) continue;
      const hi = basis[i].hii;
      const hj = basis[j].hii;
      let k = params.K;
      if (params.weighted) {
        const delta = (hi - hj) / (hi + hj);
        const d2 = delta * delta;
        k = params.K + d2 + d2 * d2 * (1 - params.K);
      }
      if (params.switchWidth > 0) {
        const A = atoms[basis[i].atom];
        const B = atoms[basis[j].atom];
        const x = distance(A, B) / (ELEMENTS[A.el].radius + ELEMENTS[B.el].radius);
        k = 1 + (k - 1) / (1 + Math.exp((x - params.switchMid) / params.switchWidth));
      }
      const h = 0.5 * k * S[i * n + j] * (hi + hj);
      H0[i * n + j] = h;
      H0[j * n + i] = h;
    }
  }

  // Charge-charge interaction (Klopman–Ohno form) and pair repulsion.
  const gamma = new Float64Array(nAtoms * nAtoms);
  let repulsion = 0;
  for (let a = 0; a < nAtoms; a++) {
    const ua = ELEMENTS[atoms[a].el].hubbard;
    gamma[a * nAtoms + a] = ua * params.sccScale;
    for (let b = a + 1; b < nAtoms; b++) {
      const ub = ELEMENTS[atoms[b].el].hubbard;
      const r = distance(atoms[a], atoms[b]);
      const soft = COULOMB * 0.5 * (1 / ua + 1 / ub);
      const g = (COULOMB / Math.sqrt(r * r + soft * soft)) * params.sccScale;
      gamma[a * nAtoms + b] = g;
      gamma[b * nAtoms + a] = g;
      repulsion += params.repScale * pairRepulsion(atoms[a].el, atoms[b].el, r);
    }
  }

  const phi = new Float64Array(nAtoms);
  if (options.potential) for (let a = 0; a < nAtoms; a++) phi[a] = options.potential(atoms[a].pos);

  const q = new Float64Array(nAtoms);
  if (options.initialCharges) for (let a = 0; a < nAtoms; a++) q[a] = options.initialCharges[a] ?? 0;
  const qOut = new Float64Array(nAtoms);
  const shift = new Float64Array(nAtoms);
  const H = new Float64Array(n * n);
  const P = new Float64Array(n * n);
  let eps: Float64Array = new Float64Array(n);
  let C: Float64Array = new Float64Array(n * n);
  let occ: Float64Array = new Float64Array(n);
  let iterations = 0;
  let converged = false;
  const useField = params.scc || Boolean(options.potential);
  const history: { q: Float64Array; r: Float64Array }[] = [];
  const maxIter = params.scc ? params.maxIter : 1;

  for (iterations = 1; iterations <= maxIter; iterations++) {
    // Energy of an electron on atom a: lowered by positive charge nearby.
    for (let a = 0; a < nAtoms; a++) {
      let v = -phi[a];
      if (params.scc) for (let b = 0; b < nAtoms; b++) v -= gamma[a * nAtoms + b] * q[b];
      shift[a] = v;
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        H[i * n + j] = useField
          ? H0[i * n + j] + 0.5 * S[i * n + j] * (shift[basis[i].atom] + shift[basis[j].atom])
          : H0[i * n + j];
      }
    }
    const eig = symEigen(matMul(matMul(X, H, n), X, n), n);
    eps = eig.values;
    C = matMul(X, eig.vectors, n);
    occ = occupy(eps, electrons, params.kT, options.promote ?? 0);

    P.fill(0);
    for (let k = 0; k < n; k++) {
      const nk = occ[k];
      if (nk < 1e-12) continue;
      for (let i = 0; i < n; i++) {
        const cik = C[i * n + k] * nk;
        for (let j = 0; j < n; j++) P[i * n + j] += cik * C[j * n + k];
      }
    }
    for (let a = 0; a < nAtoms; a++) qOut[a] = ELEMENTS[atoms[a].el].valence;
    for (let i = 0; i < n; i++) {
      let pop = 0;
      for (let j = 0; j < n; j++) pop += P[i * n + j] * S[i * n + j];
      qOut[basis[i].atom] -= pop;
    }

    let change = 0;
    for (let a = 0; a < nAtoms; a++) change = Math.max(change, Math.abs(qOut[a] - q[a]));
    if (!params.scc || change < params.tol) {
      converged = true;
      break;
    }
    mixCharges(q, qOut, history, params.mix);
  }
  iterations = Math.min(iterations, maxIter);

  let band = 0;
  for (let i = 0; i < n * n; i++) band += P[i] * H0[i];
  let chargeEnergy = 0;
  let external = 0;
  for (let a = 0; a < nAtoms; a++) {
    external += qOut[a] * phi[a];
    if (params.scc) for (let b = 0; b < nAtoms; b++) chargeEnergy += 0.5 * gamma[a * nAtoms + b] * qOut[a] * qOut[b];
  }

  let homo = 0;
  for (let i = 0; i < n; i++) if (occ[i] >= 0.5) homo = i;

  return {
    energy: band + chargeEnergy + external + repulsion - reference,
    parts: { band, charge: chargeEnergy, external, repulsion, reference },
    eps,
    C,
    occ,
    charges: Float64Array.from(qOut),
    S,
    basis,
    n,
    homo,
    iterations,
    converged,
  };
}
