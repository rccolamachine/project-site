# Orbital Atlas: Phase 0 Spike Results

Date: 2026-12-06
Plan: [orbital-atlas-plan.md](orbital-atlas-plan.md)

## Verdict

The single live model works. After tuning, all eight checks in the plan's validation table pass, so no scenario needs the hand-built fallback surface. The plan's phase 1 can go ahead on this engine.

Read the pass marks with one caveat: the model's parameters were tuned against these same checks. They show the model *can* be made to behave on this set, not that it will predict molecules it has not seen. Each new scenario should get its own check before it ships.

Run it with:

```powershell
node --no-warnings scripts/orbitals_spike.mjs
```

Add `--verbose` for energy profiles, or `--params '{"K":1.75}'` to try other settings.

## Results

| Check | Model | Real | Result |
|---|---|---|---|
| H₂ bond length | 0.69 Å, 4.0 eV deep | 0.74 Å, 4.75 eV | Pass |
| H₂O is bent | 116°, O–H 1.00 Å | 104.5°, 0.96 Å | Pass |
| NH₃ is pyramidal with a barrier | 107° to its axis, N–H 1.03 Å, barrier 0.03 eV | 112°, 1.01 Å, 0.25 eV | Pass, but the barrier is very low |
| H + H₂ symmetric saddle | Saddle at 0.78 Å, 0.73 eV above H + H₂ | 0.93 Å, 0.42 eV | Pass |
| Ethylene planar, resists twist | C=C 1.35 Å, 90° twist costs 2.5 eV | 1.34 Å, about 2.8 eV | Pass |
| Cl⁻ + CH₃Cl central barrier, flat carbon | Barrier 0.26 eV above the complex, carbon exactly flat at the top, C–Cl 2.13 Å both sides | about 0.6 eV, 2.3 Å | Pass, barrier on the low side |
| Ring closure, ground state | Conrotatory peak 1.8 eV, disrotatory 2.5 eV | Conrotatory is the allowed path | Pass |
| Ring closure, one electron promoted | Conrotatory peak 2.7 eV, disrotatory 1.9 eV | Disrotatory becomes allowed | Pass |
| Orbital continuity on 7 paths | Weakest match 0.92 after automatic step halving | 1.0 is perfect | Pass |

Two numerical self-checks also pass: the Gaussian fits overlap their Slater orbitals by at least 0.9997, and the eigensolver residual is 1e-14.

The ring-closure result passed on the very first run with untuned textbook parameters. Orbital-symmetry effects are what this kind of model is naturally good at.

## What had to change from the plan

The plain model in section 3.1 of the plan passed 7 of 11 checks. Four changes got it to 11.

| Problem found | Cause | Fix |
|---|---|---|
| Water came out linear, ammonia flat, bonds 10–15% too long | Standard extended Hückel makes atoms that are *not* bonded to each other repel far too strongly (hydrogens pushing each other apart) | Bonding strength now fades to neutral as two atoms move past about 1.25 bond lengths apart. This one change also produced the H + H₂ saddle |
| Energy jumped by 2–3 eV near twisted ethylene and at forbidden crossings | The charge iteration oscillated instead of settling when two orbitals were nearly level | Replaced simple damping with Anderson mixing. Failures fell from 214 of 3,258 solves to 2 of 2,916, and solves got about 3 times faster |
| Cl⁻ + CH₃Cl had no barrier; the symmetric structure was a stable molecule | The charge term over-rewards spreading the negative charge over both chlorines (the same flaw that makes cheap DFT underestimate this barrier) | Charge interaction strength cut to 40% |
| Chlorine bonds far too long (Cl₂ 2.47 Å vs 1.99 Å) | Textbook chlorine orbitals are too diffuse for this model | Chlorine exponents contracted |

Final settings: K 1.65, fade midpoint 1.25 bond lengths with width 0.2, charge strength 0.4, repulsion scale 1 for hydrogen and 0.85 for other elements.

## Weak spots to know about

- **Energies are rough.** Typical errors: bond lengths within 7%, angles within about 11°, barriers within a factor of two or three. Good enough for a toy; the "illustrative model" label in the plan is needed.
- **Ammonia's inversion barrier is nearly flat** (0.03 eV against 0.25 eV). The double well will be hard to see on a terrain without a tuning term or vertical exaggeration.
- **A small dip (about 0.07 eV) appears where the bonding fade switches on**, around 1.4 Å in H + H₂. It reads as a shallow moat before the pass. Widening the fade should smooth it.
- **Orbitals can change character sharply.** The SN2 path needed its step halved 4 times at one point to keep orbitals continuous. The app must subdivide steps the same way, as the tracker here does.
- **Promoted-electron profiles have a sharp spike at level crossings.** That is where the two filled-and-half-filled orbitals swap. It is expected of the method but will need smoothing for display.
- **Two solves in about 2,900 still fail to settle their charges.** The app needs a fallback for those (reuse the previous point's charges, or skip charge iteration for that frame).
- **Only these molecules are verified.** Oxygen, nitrogen and fluorine in larger molecules, Diels-Alder, and carbonyl addition are untested.

## Speed

Unoptimized, cold start, one full solve in Node on this machine:

| System | Basis functions | Time | Plan's estimate |
|---|---|---|---|
| H + H₂ | 3 | 0.1 ms | under 0.1 ms |
| Cl⁻ + CH₃Cl | 15 | 2.1 ms | 0.2 ms |
| Butadiene | 22 | 3.6 ms | (1–3 ms was estimated for 34 functions) |

This is about 10 times slower than the plan guessed, mainly because each solve runs 7–13 charge iterations and uses the simplest possible eigensolver. Per-frame use at the probe is still fine for these sizes. Terrain grids and the 60–80 function systems will need the obvious optimizations first: start each solve from the previous point's charges, a faster eigensolver, and reusing the overlap work between iterations. The plan's performance table should be treated as unproven for the larger systems until that is done.

## What was built

| File | Contents |
|---|---|
| `lib/orbitals/elements.ts` | Parameters for H, C, N, O, F, Cl and the Gaussian fits |
| `lib/orbitals/basis.ts` | Basis construction and overlap integrals (general recursion, ready for d and f) |
| `lib/orbitals/eigen.ts` | Symmetric eigensolver and matrix helpers |
| `lib/orbitals/model.ts` | The model: `solve(atoms, options)` returns energy, orbitals, occupations and charges. Supports total charge, electron promotion and an external potential |
| `lib/orbitals/track.ts` | Orbital identity and sign tracking, including rotation of equal-energy sets |
| `lib/orbitals/minimize.ts` | Small derivative-free minimizer used by the checks |
| `scripts/orbitals_spike.mjs` | The validation run |

All engine files are pure TypeScript with no React, three or DOM imports. Type-check and lint are clean.

One project setting changed: `allowImportingTsExtensions` was added to `tsconfig.json`, so the engine's files can import each other in a form that both Node and the type-checker accept.

Not built yet, and not tested: energy gradients, relaxation, saddle search, vibration modes, d and f orbitals, the external-potential option (written but unexercised), and anything visual.

## Suggested next steps

1. Speed pass on `solve` (warm starts, faster eigensolver), then re-measure.
2. Analytic gradients, which marble motion, relaxation and force arrows all depend on.
3. Add one check per new scenario as it is introduced, starting with Diels-Alder.
4. Begin phase 1 ("first flight") with H + H₂, whose surface is now confirmed to have the right shape.
