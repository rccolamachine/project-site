# Orbital Atlas Plan

Date: 2026-12-06
Status: phase 0 (engine spike) done, all checks pass after tuning; see [orbital-atlas-spike-results.md](orbital-atlas-spike-results.md). No UI built yet.
Working name: "Orbital Atlas" at `/orbitals` (name and route are open, see section 9)

## 1. Goal

A browser experience where you navigate across a molecule's potential energy surface and watch the nuclei move and the orbital densities reshape as you travel. The surface is the world; the molecule is what you see change. Every point on it is a real geometry with a full set of orbitals you can look at. It should feel like operating an advanced instrument, not reading a textbook figure (section 2.1).

Grabbing atoms and pushing molecules together directly is still there, as the second way to move.

It is a toy, not a research tool. Shapes and trends should be qualitatively right and feel right. Numbers are illustrative.

**Recommendation in one line:** compute everything live in the browser from one cheap quantum model (extended Hückel with a few fixes), so orbitals and energy always come from the same calculation at any geometry, and no precomputed data is needed.

### What "done well" looks like

| Criterion | Target |
|---|---|
| Time for a first-time visitor to see an orbital change | Under 5 seconds: page opens on H₂ already being pulled apart |
| Response to dragging an atom | Orbitals and energy levels update within one frame for small systems, under 50 ms for the largest |
| Geometry freedom | Any geometry is valid. No rails, no fixed reaction path |
| Systems | Up to about 20 atoms of H, C, N, O, F, Cl; later first-row transition metals (d orbitals) and a few lanthanides (f orbitals) |
| Hosting cost | Static files only. No server functions, database or storage (section 6.5) |
| Data shipped per reaction | A few hundred bytes (atoms, start geometry, suggested axes, captions) |
| Honesty | A visible "illustrative model" note; energy axis labelled in relative units |

## 2. The core idea

A molecule with N atoms has 3N−6 internal dimensions. Nobody can draw that surface. The plan handles it with three linked views of the same point:

1. **The molecule is the point.** The 3D molecule view is your position in the full multidimensional space. Dragging any atom moves you through it.
2. **The landscape is a slice.** Pick any two coordinates (a bond length, an angle, a twist, the distance between two fragments). The toy computes the energy on a grid through your current point along those two coordinates and draws it as terrain. Change the other coordinates and the terrain reshapes under you.
3. **The dimension deck is everything else.** Every internal coordinate gets a small strip showing the 1D energy cut through your current point, with a knob. It works like a mixing desk for the molecule. Promote any two strips to become the terrain axes.

Because energy is computed live, none of this is limited to a prepared path. That is what makes "explore any point and see all its orbitals" possible.

### 2.1 Experience: navigating the manifold

Direction set by the owner on 2026-12-06: this is a navigation experience first. Dragging atoms is secondary.

**The probe.** You control a probe that travels over the surface. Above it floats the specimen: the molecule as bright nuclei joined by light filaments, wrapped in its orbital density as a volumetric glow. As the probe moves, nuclei slide and the density flows continuously. Only the probe's own point is computed every frame, so this stays smooth even when the surrounding terrain is still filling in.

**One continuous zoom.** There are no separate screens. Zoomed out, you see the whole mapped region of the manifold. Zoom toward the probe and the terrain falls away until the molecule fills the view. Zoom further and you are inside the density. The three scales are map, flight and specimen.

**Moving.**

| Input | Effect |
|---|---|
| Drag the probe, or WASD / arrow keys / gamepad stick | Travel along the two active coordinates |
| Release | Probe coasts and settles downhill, if "gravity" is on |
| Scroll | The continuous zoom |
| Heading ring | Choose which two coordinates the surface is spread along |
| Depth dial | Move along a third coordinate; the terrain morphs under you |
| Grab an atom in the specimen | Step off the current sheet; the terrain re-slices around the new position |

**Hidden coordinates follow you.** The coordinates you are not steering relax toward their lowest energy as you travel, so the molecule always looks natural (a carbon flattens by itself as you cross the SN2 pass). The terrain is drawn fast with those coordinates frozen, then upgraded to the relaxed surface while you pause.

**Seeing more than two dimensions.**

- **Heading ring.** A compass-like ring listing every coordinate with its current value. Any two can be the active pair; switching rotates the terrain into the new plane instead of cutting to it.
- **Ghost sheets.** Faint copies of the terrain at neighbouring values of the third coordinate, stacked above and below the one you are on.
- **Volume mode (later).** Three coordinates at once: energy drawn as nested translucent shells you fly through. Stable molecules are chambers; a transition state is the narrow neck between two chambers. Costs about 14,000 energy evaluations at 24³, so it suits the smaller systems.

**All orbitals at a point.**

- **Exploded stack.** One control lifts every orbital out of the molecule and spreads them vertically in energy order as separate glowing layers, filled ones bright and empty ones dim. Collapse it and they merge back into the total density.
- Selecting a layer isolates that orbital on the molecule. This replaces the thumbnail gallery as the main "show me everything here" view.

**Look and feel.**

- Dark space, thin luminous lines, contour rings on the terrain, depth fog, soft bloom. Monospace instrument readouts at the screen edges, nothing boxed in panels.
- The terrain's progressive refinement is shown as a sensor sweep moving outward from the probe, so computing looks like scanning.
- Landmarks are beacons. Passes are gates. Your trail is a ribbon of light. Unexplored regions are dark until scanned.
- Motion is always eased; the camera never cuts. A reduced-motion setting turns sweeps and glides into fades.
- Optional sound: a low tone that follows the energy and a soft chime at landmarks.
- This is a deliberate departure from the pixel style used elsewhere on the site. The page header can stay in site style.

## 3. The physics model

### 3.1 Model

Extended Hückel theory (EHT) with three additions:

| Piece | What it does | Why it is needed |
|---|---|---|
| Valence s and p orbitals per atom, as Slater functions fitted with 3 Gaussians each | Basis set. H has 1 function, heavier atoms have 4 | Gaussian overlaps have simple closed-form formulas; the same functions are drawn on screen |
| Standard EHT Hamiltonian (`H_ij = K · S_ij · (H_ii + H_jj) / 2`, K = 1.75) | Gives molecular orbitals and their energies from one small matrix diagonalization | Cheap, and good at exactly the qualitative orbital physics this toy shows |
| Pairwise atom-atom repulsion (the ASED-MO correction) | Stops atoms collapsing into each other; gives bond-length minima | Plain EHT has no sensible bond lengths |
| Charge iteration (on-site energies shift with atomic charge, a few iterations) | Keeps charges sane in ionic systems such as Cl⁻ + CH₃Cl; lets an external field or test charge polarize orbitals | Plain EHT over-polarizes and has no electrostatic response |

Total energy = sum of occupied orbital energies + pair repulsion + an optional small per-scenario tuning term.

EHT is the method Hoffmann used when working out orbital symmetry rules for pericyclic reactions, so it is a natural fit for correlation diagrams and Walsh diagrams.

### 3.2 Why one model instead of two

An earlier idea was EHT for orbitals plus a separate hand-built two-state energy surface per reaction. That gives prettier barriers on the prepared path, but it means nonsense energies off the path, a parameter set to hand-tune for each reaction, and orbitals that can disagree with the energy. One model avoids all three. The two-state surface stays as a fallback for individual scenarios if the spike (section 7, phase 0) shows the single model fails them.

### 3.3 Known limits

- Barrier heights and reaction energies are rough. Per-scenario tuning terms can nudge them toward textbook values.
- No dispersion, so weak van der Waals complexes will not hold together.
- "Excited state" means moving an electron between orbitals of the same calculation. It shows the orbital-symmetry effect correctly but is not a real excited-state calculation (section 3.5).
- Bond breaking has no electron correlation. Orbitals look sensible; energies at long range are the weakest part.
- The model does not know about electron spin. It cannot decide between high-spin and low-spin metal complexes; the visitor places the electrons.

### 3.4 d and f orbitals

Both fit the model. EHT has published parameters for transition metals and was widely used for organometallic orbital pictures.

| Shell | Functions added per atom | What it costs | What it buys |
|---|---|---|---|
| d (Sc–Zn) | 5, for 9 in total | A general overlap-integral routine instead of hand-written s and p formulas; d shapes in the renderer | Ligand-field splitting that changes as you move ligands, back-bonding into CO, Jahn-Teller distortion, sandwich compounds |
| f (a few lanthanides) | 7, for 16 in total | The same general routine covers it; f shapes in the renderer | The shapes, mainly. Real f orbitals sit close to the nucleus and barely take part in bonding, so they will look spectacular but change little as ligands move |

Notes:

- The general overlap routine should be written from the start (phase 0), so adding d and f later is new parameters and new shapes, not a rewrite.
- Metal energetics are rougher than main-group ones. Charge iteration, already in the model, matters most here.
- An "atom zoo" scenario (one atom, pick any s, p, d or f orbital) is nearly free once the renderer handles the shapes.

### 3.5 Electronic excitations

Any electron can be dragged from any filled level to any empty level on the ladder, more than one at a time. The energy is then recomputed with that filling, which gives a second surface.

- **Stacked surfaces.** Ground and excited terrain drawn as two sheets over the same axes. Where they come close is where the molecule can drop back down.
- **Photochemistry marble.** Excite, let the marble roll on the upper sheet, press "drop", and it continues on the lower sheet from wherever it was. Ethylene does a cis-trans flip this way.
- **Colour and brightness.** The energy gap of the chosen jump shown as a colour swatch, and whether the jump is bright or dark (from the overlap of the two orbitals with a light field, a cheap integral in this basis).

Limits: the excitation energy is just the difference of two orbital energies, with no singlet/triplet distinction and no relaxation of the other electrons. Only valence orbitals exist in the model, so jumps go into antibonding orbitals, not into diffuse higher shells (3s on carbon and the like). Adding diffuse functions makes EHT misbehave, so that stays out, except in the single-atom zoo where any shell can be shown.

## 4. What you can do with it

### 4.1 Core interactions

| Action | Result |
|---|---|
| Drag an atom | Geometry changes; orbitals, levels, energy and terrain marker update live |
| Drag a whole molecule (fragment) | Push reagents together from any direction or angle. A wrong approach angle visibly gives poor overlap and a higher energy |
| Let go | With "relax" on, the molecule rolls downhill like a marble on the terrain. A friction slider controls how far it rolls |
| Flick | Give the marble a push and try to get it over a pass |
| Click an energy level | Show that orbital on the molecule |
| Click the terrain | Jump to that geometry |
| Drag a dimension-deck knob | Move along one coordinate with the others held (or relaxed) |

### 4.2 Displays

- **Orbital volume.** The selected orbital as a glowing two-colour cloud (one colour per phase) over the ball-and-stick molecule. Optional total electron density and density difference (density minus the separated atoms' density, which shows where bonds are).
- **Level ladder.** All orbital energies as a vertical ladder with electrons drawn in. Levels slide as you move.
- **Orbital gallery.** A thumbnail of every orbital at the current point, arranged on the ladder. This is the "see all the orbitals here" view.
- **Self-drawing correlation diagram.** The path you have walked becomes the x-axis; each orbital's energy is traced along it. Walk from reactant to product and you have drawn the reaction's correlation diagram yourself, crossings included.
- **Terrain.** The 2D energy slice as a landscape, with your marble, your trail, and markers for minima and saddle points you have found.
- **Readouts.** Bond orders as bond thickness, atomic charges as atom tint, HOMO-LUMO gap as a number.

### 4.3 Toys beyond dragging

- **Test charge.** Drag a + or − point charge near the molecule and watch the orbitals polarize toward or away from it.
- **Electron count.** Add or remove an electron; see which orbital it enters or leaves and how the terrain changes.
- **Promote electrons.** Drag electrons between levels (section 3.5). On the ring-closing scenario, HOMO to LUMO swaps which twisting direction is easy, which is the photochemical Woodward-Hoffmann rule.
- **Shake.** A heat slider adds random jiggle so the marble wanders and occasionally hops a barrier.
- **Vibrations.** At a minimum, show the vibration modes. At a saddle point, show the one unstable mode, which is the direction over the pass, and offer "roll down both sides".
- **Atlas.** Each scenario lists its landmarks (minima, passes) as silhouettes to discover, in the spirit of the Reactor catalogue.

### 4.4 Later ideas

- Localized-orbital view with a per-atom hybridization readout (sp³, sp², sp) that changes as the geometry changes.
- Ride mode: camera follows the marble across the terrain with the molecule floating above.
- Sandbox builder with an atom tray, and "open in Orbital Atlas" from a Reactor molecule.

### 4.5 Feature backlog

Ideas beyond the core, all computable by the same model in the browser. Cost is build effort: S is days, M is about a week, L is more. Starred items are the ones I would pull into the main phases.

**Understanding where orbitals come from**

| Feature | What it does | Cost |
|---|---|---|
| ★ Live interaction diagram | Left: molecule A's levels. Right: molecule B's. Middle: the combined levels, with lines whose thickness shows how much each parent contributes. Redraws as the two approach. This is the textbook frontier-orbital picture, moving | M |
| ★ Ancestry colouring | Tint each orbital cloud by which fragment or atom it is made from | S |
| Overlap lens | Pick two orbitals; the region where they overlap lights up as constructive or destructive, with a number | S |
| Reactivity paint | Paint the molecule's surface by where the HOMO or LUMO is concentrated, or by electrostatic potential: "where would an attacker go?" | S |
| Symmetry labels | Detect the molecule's symmetry, label orbitals (σ, π, and so on), flash when dragging breaks a symmetry | M |
| Slice plane | A draggable 2D cut through the orbital showing contours and nodes | S |

**Changing the rules**

| Feature | What it does | Cost |
|---|---|---|
| ★ Element swap | Click an atom to change its element; everything responds at once. Shows substituent effects | S |
| Alchemy slider | Slide an atom's electron-pulling strength continuously (carbon toward nitrogen toward oxygen) and watch orbitals lean | S |
| Uniform field arrow | Drag an arrow to apply an electric field across the whole molecule | S |
| Physics panel | Sliders for the model's own constants, for seeing what happens when bonding is made stronger or weaker | S |

**Motion and time**

| Feature | What it does | Cost |
|---|---|---|
| ★ Force arrows | Arrows on each atom showing which way it wants to move, and a strain meter | S (needs gradients) |
| ★ Marble swarm | Hundreds of marbles on the terrain at a chosen temperature, with reactant and product population bars. Rates and equilibrium become visible. Runs on the already-computed grid, so it is cheap | M |
| Superposition mixer | Blend two orbitals and watch the electron cloud slosh back and forth at the gap frequency | S |
| Quantum nuclei | On a 1D cut, draw the vibration levels inside the well and let a wave packet tunnel through a barrier (NH₃ inversion) | M |
| Auto path | Pick two landmarks; the toy finds a low path between them and plays it as a film | M |

**Readouts**

| Feature | What it does | Cost |
|---|---|---|
| Live spectra | Toy absorption, vibration and electron-removal spectra that shift as you deform the molecule | M |
| Sound | Vibration modes as a chord, orbital gap as a pitch | S |
| Electron-flow arrows | Curved arrows drawn automatically from where bond strength and charge are moving | M |

**Bigger worlds**

| Feature | What it does | Cost |
|---|---|---|
| ★ Chain builder | Add atoms to a chain one at a time and watch discrete levels crowd into a band; then let the chain pair up and open a gap. Molecule to solid | M |
| Metal cluster surface | A small metal cluster with H₂ or CO landing on it (needs d orbitals) | L |
| VR mode | Grab atoms with your hands in a headset. three.js supports this | L |

**Play and sharing**

| Feature | What it does | Cost |
|---|---|---|
| ★ Share links | The exact geometry, orbital and view encoded in the URL. No server needed | S |
| ★ Challenges | "Find the pass", "cross with the least energy", "make it absorb red", "shrink the gap". Scores kept locally | M |
| Guided tours | Auto-playing narrated walk through each scenario; doubles as the idle attract mode | M |
| Compare mode | Two points or two molecules side by side with linked cameras | S |
| Snapshots and clips | Save an image or short clip of the current view | S |
| Undo, bookmarks, fog of war | Step back, pin favourite points, reveal the terrain only where you have been | S |

Left out on purpose: anything needing a server (multiplayer, shared leaderboards), and solvent effects, which this model cannot do convincingly.

## 5. Scenarios

Each scenario is a small preset: atoms, starting geometry, two suggested terrain axes, landmark list, captions. Listed in the order I would build them.

| # | Scenario | Suggested axes | What it shows |
|---|---|---|---|
| 1 | H₂ | H–H distance (1D) | Bonding and antibonding orbitals; the tutorial |
| 2 | H₂O and NH₃ | Bend angle; umbrella angle | Walsh diagrams; NH₃ double well and inversion |
| 3 | H + H₂ | The two H–H distances | The simplest reaction; a classic saddle |
| 4 | Ethylene twist | Twist angle, C–C distance | π bond breaking; HOMO and LUMO meeting at 90° |
| 5 | Cl⁻ + CH₃Cl (SN2) | Forming and breaking C–Cl distances | Backside attack, flat carbon at the pass, inversion |
| 6 | Butadiene ⇌ cyclobutene | Rotation of each end group | Conrotatory vs disrotatory as two valleys; swaps on electron promotion. The showpiece |
| 7 | Ethylene + ethylene | Approach distance, C–C stretch | A forbidden reaction; becomes allowed on promotion |
| 8 | Butadiene + ethylene (Diels-Alder) | The two forming C–C distances | An allowed cycloaddition; concerted vs stepwise corners |
| 9 | Nucleophile + formaldehyde | Approach distance, approach angle | Why attack comes in at an angle (Bürgi-Dunitz) |
| 10 | Sandbox | User-chosen | Anything up to the atom limit |
| 11 | Atom zoo | None (single atom) | Every s, p, d and f orbital shape |
| 12 | Six-ligand metal complex | Distance of the two axial ligands; a twist | d levels splitting and regrouping from octahedral to square planar; Jahn-Teller |
| 13 | Metal–CO | M–C distance, C–O distance | Back-bonding: metal d electrons flowing into the CO antibonding orbital |
| 14 | Ferrocene | Ring–metal distance, ring rotation | A sandwich compound's orbitals |
| 15 | Lanthanide complex | Ligand distance | f orbitals staying nearly untouched while everything else bonds |

## 6. Architecture

Lessons from the Reactor plan apply: a pure engine with no React, three or DOM imports; small view components; no giant page file; unit tests from the start. Desktop first, mobile deferred.

### 6.1 Engine (`lib/orbitals/`, pure TypeScript, runs in a Web Worker)

| File | Responsibility |
|---|---|
| `elements.ts` | EHT parameters and Gaussian fits for H, C, N, O, F, Cl |
| `integrals.ts` | Overlap matrix and its derivatives |
| `hamiltonian.ts` | EHT matrix, charge iteration, external field and test charge |
| `eigen.ts` | Symmetric generalized eigensolver |
| `energy.ts` | Total energy, repulsion, per-scenario tuning term, gradient |
| `tracking.ts` | Keep each orbital's identity and sign from frame to frame (match by overlap with the previous frame; rotate within degenerate sets) |
| `analysis.ts` | Charges, bond orders, later localization and hybridization |
| `coords.ts` | Internal coordinates and fragment moves |
| `explore.ts` | Slice grids, relax, saddle search, vibration modes, path recording |
| `scenarios/*.ts` | One small file per scenario |
| `worker.ts` | Message protocol; progressive results |

### 6.2 Rendering (`app/orbitals/`, three.js already in the project)

- **Orbital volume.** A GPU pass evaluates the orbital from its coefficients into a 64³ 3D texture whenever geometry changes; a second pass raymarches that texture. Evaluating the basis functions directly per ray step would be too heavy for laptop GPUs, the bake step avoids that.
- **Gallery thumbnails.** Same bake at 24³, refreshed a few per frame.
- **Terrain.** A height mesh filled in progressively: 12×12 first, then 24×24, then 48×48, cancelled and restarted when the off-axis geometry changes.
- **Page.** `page.js` under 100 lines; components for molecule view, orbital volume, terrain, level ladder, gallery, dimension deck, correlation strip, scenario picker and captions.

### 6.3 Layout (desktop)

One full-window 3D scene (manifold, probe, specimen) with instruments overlaid at the edges. No docked panels.

- Left edge: level ladder with electrons; doubles as the control for the exploded stack and for dragging electrons between levels.
- Right edge: heading ring and depth dial.
- Bottom edge: correlation strip tracing orbital energies along your trail; the dimension deck expands from it on demand.
- Top edge: scenario picker, a one-line caption that changes at landmarks, and energy, gap and position readouts.
- Everything except the scene can be hidden with one key for a clean view.

### 6.4 Performance budget (estimates, to be measured in phase 0)

| System | Basis functions | One energy + orbitals | 48×48 terrain |
|---|---|---|---|
| H + H₂ | 3 | well under 0.1 ms | instant |
| Cl⁻ + CH₃Cl | 15 | about 0.2 ms | under 1 s |
| Butadiene + ethylene | 34 | about 1–3 ms | several seconds, progressive |
| Cr(CO)₆ | 57 | about 5–10 ms | coarse grid, progressive |
| 20 heavy atoms (cap) | about 80 | about 10–30 ms | coarse grid only, or WebAssembly later |

### 6.5 Hosting and resource use

All computation happens in the visitor's browser. The server's only job is to hand over the page.

| Resource | Use |
|---|---|
| Vercel functions, KV, Blob, database | None |
| Vercel bandwidth | One page of JavaScript, estimated at a few hundred KB compressed on top of three.js, which the site already ships. No data files |
| Vercel build | A few more source files; no heavy build step |
| Visitor CPU | One background thread busy while dragging or while the terrain refines; idle otherwise |
| Visitor GPU | A handful of small 3D textures (about 0.5 MB each) and one raymarch pass. Fine on a laptop's built-in graphics at reduced cloud resolution |
| Visitor memory | Tens of MB |

Rules to keep it this way: no server API for this page, no precomputed surfaces checked into the repo, and the engine loaded only on this route so other pages do not get heavier.

## 7. Phases

| Phase | Deliverable | Gate |
|---|---|---|
| 0. Spike | Engine only, run from Node scripts. No UI | Validation table below passes, or the failures have an agreed fix |
| 1. First flight | Probe on a terrain with the specimen above it, density glow, continuous zoom, sensor-sweep refinement, level ladder, the dark visual style. Scenarios 1–3 | Flying H + H₂ from one valley over the pass to the other feels smooth and looks finished |
| 2. Full navigation | Heading ring, depth dial, ghost sheets, hidden-coordinate relaxation, exploded orbital stack, gravity, trail, beacons, atom grabbing | Switching the active coordinates never cuts or stalls |
| 3. Reactions | Fragment dragging, scenarios 4–8, correlation strip, captions, electron promotion, test charge | Scenario 6 shows the valley swap |
| 4. Light | Free electron dragging between levels, stacked surfaces, drop button, colour swatch | Ethylene flips cis to trans through excite, roll, drop |
| 5. Metals | d orbitals, atom zoo, scenarios 12–14; then f orbitals and scenario 15 | Octahedral complex shows the three-below-two d splitting |
| 6. Extras | Vibrations, atlas, scenario 9, sandbox, localized view, ride mode | Pick by interest |

### Phase 0 validation table

The model must reproduce these qualitatively before any UI is built:

| Check | Pass condition |
|---|---|
| H₂ | Energy minimum at a bond length within about 20% of 0.74 Å |
| H₂O | Bent, not linear |
| NH₃ | Pyramidal, with a barrier at the planar geometry |
| H + H₂ collinear | A symmetric saddle between two valleys |
| Ethylene | Planar minimum; energy maximum at 90° twist |
| Cl⁻ + CH₃Cl | Symmetric profile with a central barrier and a flat-carbon geometry at the top |
| Butadiene ring closure | Conrotatory path lower than disrotatory; reversed after electron promotion |
| Orbital tracking | No orbital swaps or sign flips along any of the paths above |

If a check fails, options in order: adjust global parameters, add a scenario tuning term, fall back to the two-state surface for that scenario.

## 8. Risks

| Risk | Mitigation |
|---|---|
| The single model gives ugly or wrong surfaces for some reactions | Phase 0 exists to find this out before UI work; fallbacks listed above |
| Orbitals flicker or swap during a drag | Overlap-based tracking is a phase 0 check, not an afterthought |
| Terrain too slow for the larger systems | Progressive grids, analytic gradients, smaller grid cap, WebAssembly if needed |
| Too many panels, same trap as the old Reactor | Molecule view always visible; everything else docks and collapses; open on a moving demo with no reading |
| Visitors read toy numbers as real | Relative energy units and a standing "illustrative model" note |

## 9. Open decisions

1. **Name and route.** "Orbital Atlas" at `/orbitals` is a placeholder.
2. **First build scope.** Phase 0 plus phase 1, or stop after phase 0 and review the validation results first.
3. **Look.** Decided 2026-12-06: dark, luminous instrument style, navigation first (section 2.1). Still open: sound on or off by default.
4. **Reactor tie-in.** Whether "open this molecule in Orbital Atlas" from the Reactor is worth planning for early (it affects how molecules are described).
