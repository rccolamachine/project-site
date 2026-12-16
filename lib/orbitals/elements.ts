// Element parameters for the toy tight-binding model (extended Hückel style).
// Pure data, no imports. Energies in eV, Slater exponents in 1/bohr.

export const BOHR = 0.529177210903; // Å per bohr
export const HARTREE = 27.211386245988; // eV per hartree
export const COULOMB = 14.3996454784; // e²/(4πε0) in eV·Å

export interface Shell {
  n: number; // principal quantum number
  l: number; // 0 = s, 1 = p
  zeta: number; // Slater exponent
  hii: number; // on-site energy (valence state ionization energy, negative)
  occ: number; // electrons in the free neutral atom
}

export interface Element {
  symbol: string;
  valence: number; // valence electrons = core charge
  hubbard: number; // on-site charging energy, eV per electron²
  radius: number; // covalent radius, Å
  rep: number; // scale on this element's share of the pair repulsion (tuned)
  shells: Shell[];
}

function el(symbol: string, hubbard: number, radius: number, shells: Shell[]): Element {
  const valence = shells.reduce((sum, s) => sum + s.occ, 0);
  return { symbol, valence, hubbard, radius, rep: symbol === "H" ? 1 : 0.85, shells };
}

// Standard Hoffmann extended Hückel parameters, except chlorine's exponents, which are
// contracted (3s 2.183 → 2.5, 3p 1.733 → 2.0) to bring its bond lengths into range.
// The repulsion scales (1 for H, 0.85 otherwise) were fitted in the phase 0 spike.
export const ELEMENTS: Record<string, Element> = {
  H: el("H", 11.4, 0.37, [{ n: 1, l: 0, zeta: 1.3, hii: -13.6, occ: 1 }]),
  C: el("C", 9.9, 0.76, [
    { n: 2, l: 0, zeta: 1.625, hii: -21.4, occ: 2 },
    { n: 2, l: 1, zeta: 1.625, hii: -11.4, occ: 2 },
  ]),
  N: el("N", 11.7, 0.71, [
    { n: 2, l: 0, zeta: 1.95, hii: -26.0, occ: 2 },
    { n: 2, l: 1, zeta: 1.95, hii: -13.4, occ: 3 },
  ]),
  O: el("O", 13.5, 0.66, [
    { n: 2, l: 0, zeta: 2.275, hii: -32.3, occ: 2 },
    { n: 2, l: 1, zeta: 2.275, hii: -14.8, occ: 4 },
  ]),
  F: el("F", 14.5, 0.57, [
    { n: 2, l: 0, zeta: 2.425, hii: -40.0, occ: 2 },
    { n: 2, l: 1, zeta: 2.425, hii: -18.1, occ: 5 },
  ]),
  Cl: el("Cl", 10.0, 1.02, [
    { n: 3, l: 0, zeta: 2.5, hii: -26.3, occ: 2 },
    { n: 3, l: 1, zeta: 2.0, hii: -14.2, occ: 5 },
  ]),
};

// STO-3G fits of Slater orbitals with exponent 1 (Hehre, Stewart, Pople).
// For exponent zeta, multiply the Gaussian exponents by zeta².
// Key is `${n}${"sp"[l]}`.
export const STO3G: Record<string, { exps: number[]; coefs: number[] }> = {
  "1s": {
    exps: [2.227660584, 0.4057711562, 0.1098175104],
    coefs: [0.1543289673, 0.5353281423, 0.4446345422],
  },
  "2s": {
    exps: [0.9942027296, 0.2310313333, 0.0751386016],
    coefs: [-0.09996722919, 0.3995128261, 0.7001154689],
  },
  "2p": {
    exps: [0.9942027296, 0.2310313333, 0.0751386016],
    coefs: [0.155916275, 0.6076837186, 0.3919573931],
  },
  "3s": {
    exps: [0.4828540806, 0.1347150629, 0.0527190524],
    coefs: [-0.219620369, 0.2255954336, 0.900398426],
  },
  "3p": {
    exps: [0.4828540806, 0.1347150629, 0.0527190524],
    coefs: [0.01058760429, 0.5951670053, 0.462001012],
  },
};
