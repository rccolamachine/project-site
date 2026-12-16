// Phase 0 spike for the Orbital Atlas plan (docs/orbital-atlas-plan.md).
// Runs the toy quantum model on the validation table and prints pass/fail.
//
//   node scripts/orbitals_spike.mjs
//   node scripts/orbitals_spike.mjs --params '{"K":2.0,"repScale":1.2}'
//   node scripts/orbitals_spike.mjs --verbose

import { STO3G } from "../lib/orbitals/elements.ts";
import { symEigen } from "../lib/orbitals/eigen.ts";
import { minimize } from "../lib/orbitals/minimize.ts";
import { DEFAULT_PARAMS, solve } from "../lib/orbitals/model.ts";
import { trackOrbitals } from "../lib/orbitals/track.ts";

const args = process.argv.slice(2);
const VERBOSE = args.includes("--verbose");
const paramArg = args.indexOf("--params");
const PARAMS = paramArg >= 0 ? JSON.parse(args[paramArg + 1]) : {};

const DEG = Math.PI / 180;
const results = [];
let solves = 0;
let unconverged = 0;

function run(atoms, options = {}) {
  const solution = solve(atoms, { ...options, params: { ...PARAMS, ...options.params } });
  solves++;
  if (!solution.converged) unconverged++;
  return solution;
}
const energy = (atoms, options) => run(atoms, options).energy;

function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}\n      ${detail}`);
}
const f = (x, digits = 3) => Number(x).toFixed(digits);
const log = (...items) => VERBOSE && console.log(...items);

// ---------- vector helpers ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a) => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t));

// ---------- molecule builders (Å, degrees) ----------
const h2 = (r) => [
  { el: "H", pos: [0, 0, -r / 2] },
  { el: "H", pos: [0, 0, r / 2] },
];

const water = (r, theta) => [
  { el: "O", pos: [0, 0, 0] },
  { el: "H", pos: [r * Math.sin((theta / 2) * DEG), 0, r * Math.cos((theta / 2) * DEG)] },
  { el: "H", pos: [-r * Math.sin((theta / 2) * DEG), 0, r * Math.cos((theta / 2) * DEG)] },
];

// beta = angle between each N–H bond and the threefold axis; 90 is planar.
const ammonia = (r, beta) => [
  { el: "N", pos: [0, 0, 0] },
  ...[0, 120, 240].map((phi) => ({
    el: "H",
    pos: [
      r * Math.sin(beta * DEG) * Math.cos(phi * DEG),
      r * Math.sin(beta * DEG) * Math.sin(phi * DEG),
      r * Math.cos(beta * DEG),
    ],
  })),
];

const h3 = (r1, r2) => [
  { el: "H", pos: [0, 0, -r1] },
  { el: "H", pos: [0, 0, 0] },
  { el: "H", pos: [0, 0, r2] },
];

function ethylene(rcc, rch, hcc, twist) {
  const s = rch * Math.sin(hcc * DEG);
  const c = rch * Math.cos(hcc * DEG);
  const ct = Math.cos(twist * DEG);
  const st = Math.sin(twist * DEG);
  return [
    { el: "C", pos: [0, 0, -rcc / 2] },
    { el: "C", pos: [0, 0, rcc / 2] },
    { el: "H", pos: [s, 0, -rcc / 2 + c] },
    { el: "H", pos: [-s, 0, -rcc / 2 + c] },
    { el: "H", pos: [s * ct, s * st, rcc / 2 - c] },
    { el: "H", pos: [-s * ct, -s * st, rcc / 2 - c] },
  ];
}

// Cl(nucleophile) ... CH3 ... Cl(leaving group) with threefold symmetry.
// beta = angle between each C–H bond and the C→leaving-group axis.
const sn2 = (r1, r2, rch, beta) => [
  { el: "C", pos: [0, 0, 0] },
  { el: "Cl", pos: [0, 0, -r1] },
  { el: "Cl", pos: [0, 0, r2] },
  ...[0, 120, 240].map((phi) => ({
    el: "H",
    pos: [
      rch * Math.sin(beta * DEG) * Math.cos(phi * DEG),
      rch * Math.sin(beta * DEG) * Math.sin(phi * DEG),
      rch * Math.cos(beta * DEG),
    ],
  })),
];

// Butadiene (t = 0) to cyclobutene (t = 1) by straight-line interpolation of the carbon
// frame while the two end CH2 groups turn through 90°. mode: "con" or "dis".
function ringClosure(t, mode) {
  const a = 0.735 + (0.67 - 0.735) * t;
  const b = 1.504 + (0.785 - 1.504) * t;
  const h = 1.098 + (1.516 - 1.098) * t;
  const C1 = [-b, -h, 0];
  const C2 = [-a, 0, 0];
  const C3 = [a, 0, 0];
  const C4 = [b, -h, 0];
  const H2 = add(C2, scale(unit(scale(add(unit(sub(C1, C2)), unit(sub(C3, C2))), -1)), 1.09));
  const outwardOpen = unit(sub(C1, C2));
  const outwardRing = unit(scale(add(unit(sub(C2, C1)), unit(sub(C4, C1))), -1));
  const u = unit(mix(outwardOpen, outwardRing, t));
  const inPlane = unit(cross([0, 0, 1], u));
  const phi = 90 * t * DEG;
  const w = add(scale(inPlane, Math.cos(phi)), [0, 0, Math.sin(phi)]);
  const half = ((117 + (109 - 117) * t) / 2) * DEG;
  const Ha = add(C1, scale(add(scale(u, Math.cos(half)), scale(w, Math.sin(half))), 1.09));
  const Hb = add(C1, scale(add(scale(u, Math.cos(half)), scale(w, -Math.sin(half))), 1.09));
  const image = mode === "dis" ? (p) => [-p[0], p[1], p[2]] : (p) => [-p[0], p[1], -p[2]];
  return [
    { el: "C", pos: C1 },
    { el: "C", pos: C2 },
    { el: "C", pos: C3 },
    { el: "C", pos: C4 },
    { el: "H", pos: H2 },
    { el: "H", pos: [-H2[0], H2[1], H2[2]] },
    { el: "H", pos: Ha },
    { el: "H", pos: Hb },
    { el: "H", pos: image(Ha) },
    { el: "H", pos: image(Hb) },
  ];
}

// Orbital continuity along a path. Where consecutive points match poorly the step is
// halved, as the app will do, up to 6 times. Returns the weakest match that remains and
// the deepest halving needed. A real discontinuity stays weak however small the step.
function continuity(geometries, options) {
  let weakest = 1;
  let deepest = 0;
  const midpoint = (a, b) => a.map((atom, i) => ({ el: atom.el, pos: mix(atom.pos, b[i].pos, 0.5) }));
  const advance = (fromAtoms, from, toAtoms, depth) => {
    const to = run(toAtoms, { ...options, initialCharges: from.charges });
    const tracked = trackOrbitals(from, to);
    if (tracked.minOverlap < 0.9 && depth < 6) {
      const middle = midpoint(fromAtoms, toAtoms);
      return advance(middle, advance(fromAtoms, from, middle, depth + 1), toAtoms, depth + 1);
    }
    weakest = Math.min(weakest, tracked.minOverlap);
    deepest = Math.max(deepest, depth);
    return { ...to, C: tracked.C };
  };
  let previous = run(geometries[0], options);
  for (let i = 1; i < geometries.length; i++) previous = advance(geometries[i - 1], previous, geometries[i], 0);
  return { weakest, deepest };
}
const range = (from, to, count) => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));

// ---------- 0. numerical sanity ----------
console.log("Model parameters:", JSON.stringify({ ...DEFAULT_PARAMS, ...PARAMS }), "\n");
{
  // Each Gaussian fit should overlap its Slater orbital almost perfectly.
  let worst = 1;
  for (const [key, fit] of Object.entries(STO3G)) {
    const n = Number(key[0]);
    const l = "sp".indexOf(key[1]);
    let ss = 0;
    let gg = 0;
    let sg = 0;
    for (let i = 1; i <= 40000; i++) {
      const r = i * 0.001;
      const slater = Math.pow(r, n - 1) * Math.exp(-r);
      let gauss = 0;
      for (let k = 0; k < 3; k++) {
        gauss += fit.coefs[k] * Math.pow(fit.exps[k], 0.75 + l / 2) * Math.exp(-fit.exps[k] * r * r);
      }
      gauss *= Math.pow(r, l);
      ss += slater * slater * r * r;
      gg += gauss * gauss * r * r;
      sg += slater * gauss * r * r;
    }
    const match = sg / Math.sqrt(ss * gg);
    log(`  fit ${key}: overlap with Slater orbital ${f(match, 5)}`);
    worst = Math.min(worst, Math.abs(match));
  }
  record("Gaussian fits match Slater orbitals", worst > 0.99, `worst overlap ${f(worst, 5)} (need > 0.99)`);

  const n = 12;
  const M = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) M[i * n + j] = M[j * n + i] = Math.sin(i * 7 + j * 3) + (i === j ? i : 0);
  const { values, vectors } = symEigen(M, n);
  let residual = 0;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += M[i * n + j] * vectors[j * n + k];
      residual = Math.max(residual, Math.abs(sum - values[k] * vectors[i * n + k]));
    }
  }
  record("Eigen-solver residual", residual < 1e-9, `max |Av - λv| = ${residual.toExponential(2)}`);
}

// ---------- 1. H2 ----------
{
  const best = minimize(([r]) => energy(h2(r)), [0.9], [0.1]);
  const r = best.x[0];
  if (VERBOSE) for (const x of range(0.4, 2.4, 11)) log(`  H2 r=${f(x, 2)}  E=${f(energy(h2(x)))}`);
  record("H2 bond length", r > 0.59 && r < 0.89, `minimum at ${f(r)} Å (real 0.74), depth ${f(-best.value, 2)} eV (real 4.75)`);
}

// ---------- 2. H2O ----------
{
  const bent = minimize(([r, theta]) => energy(water(r, theta)), [1.0, 110], [0.1, 10]);
  const linear = minimize(([r]) => energy(water(r, 180)), [1.0], [0.1]);
  const gain = linear.value - bent.value;
  const charges = run(water(bent.x[0], bent.x[1])).charges;
  record(
    "H2O is bent",
    bent.x[1] < 170 && gain > 0.05,
    `angle ${f(bent.x[1], 1)}° (real 104.5), O–H ${f(bent.x[0])} Å (real 0.96), linear is ${f(gain, 2)} eV higher, O charge ${f(charges[0], 2)}`,
  );
}

// ---------- 3. NH3 ----------
{
  const pyramid = minimize(([r, beta]) => energy(ammonia(r, beta)), [1.02, 110], [0.1, 8]);
  const planar = minimize(([r]) => energy(ammonia(r, 90)), [1.0], [0.1]);
  const barrier = planar.value - pyramid.value;
  const beta = pyramid.x[1];
  record(
    "NH3 is pyramidal with an inversion barrier",
    Math.abs(beta - 90) > 5 && barrier > 0.01,
    `axis angle ${f(beta, 1)}° (real 112, planar 90), N–H ${f(pyramid.x[0])} Å (real 1.01), barrier ${f(barrier, 2)} eV (real 0.25)`,
  );
}

// ---------- 4. H + H2 ----------
{
  const far = minimize(([r]) => energy(h3(6, r)), [0.8], [0.1]);
  const sym = minimize(([r]) => energy(h3(r, r)), [0.95], [0.1]);
  const r = sym.x[0];
  const d = 0.05;
  const curveAnti = energy(h3(r + d, r - d)) - sym.value;
  const curveSym = energy(h3(r + d, r + d)) - sym.value;
  const barrier = sym.value - far.value;
  if (VERBOSE) {
    for (const r1 of range(0.6, 2.0, 8)) {
      log("  " + range(0.6, 2.0, 8).map((r2) => f(energy(h3(r1, r2)) - far.value, 2).padStart(6)).join(" "));
    }
  }
  record(
    "H + H2 has a symmetric saddle",
    curveAnti < 0 && curveSym > 0 && barrier > 0,
    `symmetric point at ${f(r)} Å (real 0.93): ${f(barrier, 2)} eV above H + H2 (real +0.42), ` +
      `sideways step ${f(curveAnti, 4)} eV (need < 0), stretch step ${f(curveSym, 4)} eV (need > 0)`,
  );
}

// ---------- 5. Ethylene ----------
{
  const flat = minimize(([rcc, rch, hcc]) => energy(ethylene(rcc, rch, hcc, 0)), [1.34, 1.09, 121], [0.1, 0.1, 5]);
  const [rcc, rch, hcc] = flat.x;
  const profile = range(0, 90, 10).map((twist) => energy(ethylene(rcc, rch, hcc, twist)) - flat.value);
  const rising = profile.every((e, i) => i === 0 || e >= profile[i - 1] - 1e-6);
  log("  twist profile (eV):", profile.map((e) => f(e, 2)).join(" "));
  record(
    "Ethylene is planar and resists twisting",
    rising && profile[9] > 0.5,
    `C=C ${f(rcc)} Å (real 1.34), C–H ${f(rch)} Å (real 1.09), 90° twist costs ${f(profile[9], 2)} eV (real about 2.8)`,
  );
}

// ---------- 6. Cl- + CH3Cl ----------
let sn2Path = null;
{
  const opts = { charge: -1 };
  const relaxed = (r1, r2) =>
    minimize(([rch, beta]) => energy(sn2(r1, r2, rch, beta), opts), [1.09, 90 + 6 * Math.sign(r1 - r2)], [0.05, 5], { tol: 1e-6 });
  const complex = minimize(([r1, r2, rch, beta]) => energy(sn2(r1, r2, rch, beta), opts), [3.2, 1.8, 1.09, 108], [0.3, 0.1, 0.05, 5]);
  const far = minimize(([r2, rch, beta]) => energy(sn2(9, r2, rch, beta), opts), [1.8, 1.09, 108], [0.1, 0.05, 5]);
  const top = minimize(([r, rch, beta]) => energy(sn2(r, r, rch, beta), opts), [2.3, 1.08, 92], [0.2, 0.05, 5]);
  const [rTop, , betaTop] = top.x;
  const sideways = relaxed(rTop + 0.08, rTop - 0.08).value - top.value;
  const barrier = top.value - complex.value;
  const topCharges = run(sn2(rTop, rTop, top.x[1], betaTop), opts).charges;
  log("  complex:", complex.x.map((v) => f(v, 2)).join(", "), " separated:", far.x.map((v) => f(v, 2)).join(", "));
  record(
    "Cl- + CH3Cl has a central barrier with a flat carbon",
    barrier > 0.02 && sideways < 0 && Math.abs(betaTop - 90) < 2,
    `top: C–Cl ${f(rTop)} Å both sides (real 2.3), H angle ${f(betaTop, 1)}° (flat = 90), Cl charges ${f(topCharges[1], 2)}; ` +
      `${f(barrier, 2)} eV above the complex (real about 0.6), ${f(top.value - far.value, 2)} eV vs separated (real about +0.1); ` +
      `complex at C···Cl ${f(complex.x[0], 2)} Å, C–Cl ${f(complex.x[1], 2)} Å (real 1.78), ${f(far.value - complex.value, 2)} eV deep (real 0.45); ` +
      `sideways step ${f(sideways, 4)} eV (need < 0)`,
  );
  sn2Path = range(-1, 1, 41).map((s) => {
    const r1 = rTop - 0.6 * s;
    const r2 = rTop + 0.6 * s;
    const [rch, beta] = relaxed(r1, r2).x;
    return sn2(r1, r2, rch, beta);
  });
}

// ---------- 7. Butadiene ring closure ----------
{
  const ts = range(0, 1, 21);
  const profile = (mode, promote) => {
    const energies = ts.map((t) => energy(ringClosure(t, mode), { promote }));
    return energies.map((e) => e - energies[0]);
  };
  const ground = { con: profile("con", 0), dis: profile("dis", 0) };
  const excited = { con: profile("con", 1), dis: profile("dis", 1) };
  const top = (p) => Math.max(...p);
  log("  ground con:", ground.con.map((e) => f(e, 2)).join(" "));
  log("  ground dis:", ground.dis.map((e) => f(e, 2)).join(" "));
  log("  excited con:", excited.con.map((e) => f(e, 2)).join(" "));
  log("  excited dis:", excited.dis.map((e) => f(e, 2)).join(" "));
  record(
    "Ring closure: conrotatory is the easy way in the ground state",
    top(ground.con) < top(ground.dis) - 0.1,
    `highest point con ${f(top(ground.con), 2)} eV, dis ${f(top(ground.dis), 2)} eV; end point ${f(ground.con[20], 2)} eV (real about +0.5)`,
  );
  record(
    "Ring closure: disrotatory becomes the easy way after promoting an electron",
    top(excited.dis) < top(excited.con) - 0.1,
    `highest point con ${f(top(excited.con), 2)} eV, dis ${f(top(excited.dis), 2)} eV`,
  );
}

// ---------- 8. Orbital tracking ----------
{
  const paths = {
    "H2 stretch": [range(0.5, 3, 51).map(h2), {}],
    "H2O bend": [range(90, 180, 46).map((theta) => water(0.96, theta)), {}],
    "NH3 inversion": [range(112, 68, 45).map((beta) => ammonia(1.01, beta)), {}],
    "ethylene twist": [range(0, 180, 91).map((twist) => ethylene(1.34, 1.09, 121.5, twist)), {}],
    "SN2 path": [sn2Path, { charge: -1 }],
    "ring closure con": [range(0, 1, 51).map((t) => ringClosure(t, "con")), {}],
    "ring closure dis": [range(0, 1, 51).map((t) => ringClosure(t, "dis")), {}],
  };
  const outcomes = Object.entries(paths).map(([name, [geometries, options]]) => [name, continuity(geometries, options)]);
  const worst = Math.min(...outcomes.map(([, o]) => o.weakest));
  record(
    "Orbitals stay continuous along every path",
    worst >= 0.9,
    outcomes.map(([name, o]) => `${name} ${f(o.weakest, 2)}${o.deepest ? ` (step halved ${o.deepest}×)` : ""}`).join(", ") +
      " (weakest match per path after step halving, need ≥ 0.9)",
  );
}

// ---------- timing ----------
{
  const time = (atoms, options) => {
    const start = performance.now();
    let iterations = 0;
    for (let i = 0; i < 20; i++) iterations += run(atoms, options).iterations;
    return `${f((performance.now() - start) / 20, 2)} ms, ${Math.round(iterations / 20)} charge iterations`;
  };
  console.log("\nTiming per full solve (unoptimized, cold start):");
  console.log(`  H + H2 (3 functions): ${time(h3(0.9, 1.1))}`);
  console.log(`  Cl- + CH3Cl (15 functions): ${time(sn2(2.4, 2.2, 1.08, 92), { charge: -1 })}`);
  console.log(`  butadiene (22 functions): ${time(ringClosure(0.3, "con"))}`);
}

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed} of ${results.length} checks passed. ${solves} solves, ${unconverged} did not converge.`);
