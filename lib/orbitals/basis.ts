// Basis set construction and overlap integrals.
// Each Slater valence orbital is a fixed contraction of three Cartesian Gaussians,
// so overlaps have a closed form for any angular momentum (Obara–Saika recursion).

import { BOHR, ELEMENTS, STO3G } from "./elements.ts";

export interface Atom {
  el: string;
  pos: [number, number, number]; // Å
}

export interface BasisFn {
  atom: number; // index into the atom list
  n: number;
  l: number;
  zeta: number;
  hii: number;
  powers: [number, number, number]; // Cartesian powers (lx, ly, lz)
  center: [number, number, number]; // bohr
  exps: number[];
  coefs: number[]; // contraction coefficients including primitive normalization
}

const CARTESIAN: [number, number, number][][] = [
  [[0, 0, 0]],
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
];

function doubleFactorial(k: number): number {
  let out = 1;
  for (let i = k; i > 1; i -= 2) out *= i;
  return out;
}

function primitiveNorm(alpha: number, [lx, ly, lz]: [number, number, number]): number {
  const L = lx + ly + lz;
  const denom = doubleFactorial(2 * lx - 1) * doubleFactorial(2 * ly - 1) * doubleFactorial(2 * lz - 1);
  return Math.pow((2 * alpha) / Math.PI, 0.75) * Math.pow(4 * alpha, L / 2) / Math.sqrt(denom);
}

// 1D overlap factor between x^i exp(-a (x-A)²) and x^j exp(-b (x-B)²), without the
// shared Gaussian prefactor.
function overlap1D(i: number, j: number, PA: number, PB: number, half: number): number {
  if (i === 0 && j === 0) return 1;
  if (i === 1 && j === 0) return PA;
  if (i === 0 && j === 1) return PB;
  if (i === 1 && j === 1) return PA * PB + half;
  const table: number[][] = [];
  for (let a = 0; a <= i; a++) table.push(new Array<number>(j + 1).fill(0));
  table[0][0] = 1;
  for (let a = 0; a < i; a++) {
    table[a + 1][0] = PA * table[a][0] + (a > 0 ? half * a * table[a - 1][0] : 0);
  }
  for (let b = 0; b < j; b++) {
    for (let a = 0; a <= i; a++) {
      table[a][b + 1] =
        PB * table[a][b] +
        half * ((a > 0 ? a * table[a - 1][b] : 0) + (b > 0 ? b * table[a][b - 1] : 0));
    }
  }
  return table[i][j];
}

export function overlap(f: BasisFn, g: BasisFn): number {
  const dx = f.center[0] - g.center[0];
  const dy = f.center[1] - g.center[1];
  const dz = f.center[2] - g.center[2];
  const r2 = dx * dx + dy * dy + dz * dz;
  let sum = 0;
  for (let a = 0; a < f.exps.length; a++) {
    const ea = f.exps[a];
    for (let b = 0; b < g.exps.length; b++) {
      const eb = g.exps[b];
      const p = ea + eb;
      const expo = (ea * eb * r2) / p;
      if (expo > 60) continue;
      const half = 0.5 / p;
      // P - A = -(eb/p)(A - B), P - B = (ea/p)(A - B)
      const fa = -eb / p;
      const fb = ea / p;
      const sx = overlap1D(f.powers[0], g.powers[0], fa * dx, fb * dx, half);
      const sy = overlap1D(f.powers[1], g.powers[1], fa * dy, fb * dy, half);
      const sz = overlap1D(f.powers[2], g.powers[2], fa * dz, fb * dz, half);
      sum += f.coefs[a] * g.coefs[b] * Math.pow(Math.PI / p, 1.5) * Math.exp(-expo) * sx * sy * sz;
    }
  }
  return sum;
}

export function buildBasis(atoms: Atom[]): BasisFn[] {
  const basis: BasisFn[] = [];
  atoms.forEach((atom, index) => {
    const element = ELEMENTS[atom.el];
    if (!element) throw new Error(`No parameters for element ${atom.el}`);
    const center: [number, number, number] = [atom.pos[0] / BOHR, atom.pos[1] / BOHR, atom.pos[2] / BOHR];
    for (const shell of element.shells) {
      const fit = STO3G[`${shell.n}${"spdf"[shell.l]}`];
      if (!fit) throw new Error(`No Gaussian fit for ${shell.n}${"spdf"[shell.l]}`);
      const exps = fit.exps.map((e) => e * shell.zeta * shell.zeta);
      for (const powers of CARTESIAN[shell.l]) {
        const fn: BasisFn = {
          atom: index,
          n: shell.n,
          l: shell.l,
          zeta: shell.zeta,
          hii: shell.hii,
          powers,
          center,
          exps,
          coefs: fit.coefs.map((c, k) => c * primitiveNorm(exps[k], powers)),
        };
        const norm = 1 / Math.sqrt(overlap(fn, fn));
        fn.coefs = fn.coefs.map((c) => c * norm);
        basis.push(fn);
      }
    }
  });
  return basis;
}

export function overlapMatrix(basis: BasisFn[]): Float64Array {
  const n = basis.length;
  const S = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    S[i * n + i] = 1;
    for (let j = i + 1; j < n; j++) {
      const s = basis[i].atom === basis[j].atom ? 0 : overlap(basis[i], basis[j]);
      S[i * n + j] = s;
      S[j * n + i] = s;
    }
  }
  return S;
}
