# Reactor Redesign Plan

Date: 2026-12-06
Status: proposal, nothing implemented

## 1. Goal

Make the Reactor a sandbox toy that anyone can pick up and play with on desktop, with no reading required. Mobile is out of scope for now, but the design below should make it cheap later.

**Recommendation in one line:** rebuild the page alongside the old one on top of the existing physics engine, catalogue data and sync API, then swap routes. Do not refactor the 6,331-line `app/reactor/page.js` in place.

### Success criteria

| Criterion | Today | Target |
|---|---|---|
| Time for a first-time visitor to see a molecule form | Read a 4-step tutorial, click "Get Started" | Under 5 seconds, zero clicks |
| Clicks to choose a different atom | 3 (Show mode, Place tab, dropdown) | 1 |
| Things to learn before rotating the view | Switch to "View" mode | None: drag empty space |
| Reactor covered by panels | Up to 100% with three panels open | Never covered; panels dock beside it |
| Temperature/volume controls | Unlabelled arrow icons, no values | Two labelled sliders with values |
| Largest source file | 6,331 lines | No file over about 400 lines; `page.js` under 100 |
| Automated tests | None | Unit tests for engine, matching, automation, storage |

## 2. Findings

### 2.1 What a new visitor experiences (walkthrough at 1280×800)

- A text tutorial covers an empty reactor. Nothing moves until you read and click.
- The atom picker is three steps deep and defaults to carbon, which makes nothing on its own.
- Four modes (Place, Delete, View, Save) each change what the mouse does. Camera controls only work in View. "Save" is not a mouse mode. "Clear all atoms" is hidden inside Delete.
- Temperature and volume are rows of unlabelled arrow icons, a sideways "OFF", and two small dots that are hold-to-pulse buttons. No number, no hot/cold cue.
- "Run automation / Edit", the most advanced feature, has the top-left spot.
- Three floating panels overlap each other and the reactor. With all open the reactor is fully hidden, the Mode panel is squeezed to about 110px, and the automation panel covers "Shake".
- Readouts are jargon (S, H, E, T, P and an unlabelled plot at 20% opacity).
- "0/1000 catalogued (0%)" is daunting and gives no hint what to try. The catalogue is a spreadsheet.
- The collapsed mode hint text is clipped on its left edge.

### 2.2 Why in-place refactoring is the wrong tool

- **The UX changes touch everything.** Removing modes rewrites the pointer handler; sliders replace both bath effects; docked layout replaces all 1,420 lines of JSX. Little of the view layer survives.
- **State is entangled.** `ReactorPage` has 65 `useState`, 43 `useRef` and 35 `useEffect`. Automation writes temperature state; a React effect rescales atom positions when the box changes; `scanCollectionProgress` (365 lines) mixes thermo, counts, matching, persistence and network queueing.
- **The whole page re-renders constantly.** Timers at 66 ms (count glow, callout positions), 90 ms (automation), 120 ms (baths) and about 7.5 Hz (scan) all set state on the one component.
- **The render loop captures first-render callbacks.** `useReactorSimulationLoop` mounts once with `[]` deps and 20 parameters; correctness depends on those callbacks being referentially stable.
- **There are no tests**, so a long in-place refactor has no safety net.

### 2.3 What is solid and should be reused unchanged

| Asset | Why keep it |
|---|---|
| `lib/sim/physics3d.ts` (2,210 lines) | Pure TypeScript, no React/three/DOM imports. Clean API (`createSim3D`, `stepSim3D`, `addAtom3D`, …). |
| `lib/reactor/moleculeTools.mjs` | Pure molecule detection and fingerprinting. |
| `data/reactor_molecules.json` | 1,000 PubChem molecules with topology. |
| `app/reactor/reactorPreviews.js` | 2D and rotating SVG molecule previews, no three dependency. |
| `/api/reactor/catalogue` + `lib/reactorCatalogueStore.js` | World first/last-made stats (Vercel KV in production, SQLite in dev). |
| localStorage key `reactor-molecule-catalogue-v1` | Existing players keep their progress. |
| `scripts/reactor_recipe_search.mjs` | Offline recipe finder; imports the physics file by path, so that path must not move. |

### 2.4 Defects to fix during the rebuild

- **Atom placement ignores the camera.** New atoms land on the world plane z=0, so after rotating, clicks place atoms in unexpected spots.
- **Selection fires on pointer-down**, so dragging an atom in a known molecule also toggles its highlight.
- **`createdCount` and world events inflate.** They fire on any live-count increase between scans, so a flickering bond counts as many creations.
- **Three fingerprint collisions** in the catalogue (`mol-0277`/`mol-0360`, `mol-0544`/`mol-0582`, `mol-0733`/`mol-0807`): one of each pair can never be collected.
- **H₂ is not in the catalogue**, although it is the most natural first molecule and the physics supports it.
- **The world GET returns full entries** (roughly the whole 1.3 MB dataset) every 20 s while the catalogue is open; the client keeps three fields.
- **The 1.3 MB catalogue JSON is in the page's client bundle.**
- **KV updates are a non-atomic read-modify-write**, so concurrent increments can be lost.
- **Automation ignores pause** and restarts its timeline if "repeat" is toggled mid-run.
- **`Box3Helper` and two invisible grids are rebuilt on every box-size tick** without disposal.
- **Possible atom-id-0 bugs** from falsy checks (`if (!atomId)`); needs verifying against where ids start.
- **Dead code**: `thenActions` handling, unused automation feeds, legacy migrations for data that is never persisted, unused refs.

## 3. Target experience

### 3.1 Principles

1. **The reactor is the page.** It is always fully visible and already doing something.
2. **Direct manipulation, no modes.** Every basic action is one gesture on the thing itself.
3. **Plain words.** "Heat", "Box size", "Shake". Science vocabulary is opt-in.
4. **Discovery is the reward.** Finding a molecule is celebrated and suggests the next thing to try.
5. **Depth is one level down.** Automation, thermodynamics and save files exist but never compete with the toy.

### 3.2 Layout

```
┌──────────────────────────────────────────────────────────────┬───────────────┐
│ Reactor   Drop atoms in. Heat, squeeze, shake.    ★ 12 found │               │
├────┬─────────────────────────────────────────────────────────┤   Drawer      │
│ H  │                                                         │  (one at a    │
│ C  │                                                         │   time,       │
│ N  │                    3D reactor                           │   pushes the  │
│ O  │                                                         │   stage       │
│ P  │                                                         │   narrower)   │
│ S  │                                                         │               │
│ ⌫  │                                                         │  Collection   │
│    │  In the box:  H₂O ×2   HO   H₂                          │  Goals        │
├────┴─────────────────────────────────────────────────────────┤  Autopilot    │
│ ❄ Heat ━━━━●━━━━ 🔥 520 K   ▫ Box size ━━━●━━━ ▢            │  Science      │
│ [Shake] [Pause] [Clear] [Reset]        [Goals] [Autopilot] ⚙ │               │
└──────────────────────────────────────────────────────────────┴───────────────┘
```

- **Atom tray (left):** six element chips in the atom colours with the element name on hover. One click selects. An eraser chip toggles delete-on-click for trackpad users. Default element is hydrogen.
- **Stage (centre):** the 3D reactor, nothing floating over it except short-lived discovery toasts and the "In the box" strip along its bottom edge.
- **Control dock (bottom):** two sliders and four action buttons. Drawer openers on the right.
- **Drawer (right):** a single slot showing Collection, Goals, Autopilot or Science. Opening one replaces the other. The stage resizes; it is never covered.

### 3.3 Gestures

| Gesture | Result |
|---|---|
| Click empty space | Drop one atom of the selected element, on a camera-facing plane through the box centre |
| Shift-click empty space | Drop five |
| Drag an atom | Move it |
| Drag empty space | Rotate the view |
| Scroll | Zoom |
| Right-drag | Pan |
| Right-click an atom, or click with the eraser on | Delete it |
| Click an atom in a known molecule (no drag) | Highlight that molecule |
| Hover a known molecule | Show its name |
| Keys `1`–`6` | Select element; `Space` pause; `S` shake |

Click and drag are told apart by a movement threshold (about 4px). OrbitControls stays enabled at all times and is suspended only while an atom is being dragged.

### 3.4 Controls

- **Heat slider** (0–1800 K): drag to set a target; the temperature ramps to it at the current "fast" rate so the change is visible. Track coloured cold-to-hot. Shows the live value.
- **Box size slider** (half-size 2.0–14): same behaviour.
- **Shake, Pause, Clear, Reset.** "Reset" restores heat, box size and view together (today these are two buttons plus a hidden one).
- The hold-to-pulse buttons are dropped; dragging a slider covers the same need.

Physics note: today the Langevin thermostat is only on while a bath mode or automation is running. With a target slider the thermostat is always on. This is the one change that can alter how the simulation feels and must be tuned by playing (see risks).

### 3.5 First run

- The box loads with 4 oxygen and 8 hydrogen already moving, so water forms within seconds.
- No tutorial card. Three one-time hints anchor to the tray ("Pick an atom, click in the box"), the heat slider and the first discovery toast.
- The lede shrinks to one sentence.

### 3.6 Discovery and goals

- **Discovery toast:** large, with the molecule picture and name, lasting about 5 s, clickable to open its Collection card.
- **Goals drawer:** three suggested targets at a time, each showing the picture, the ingredient list ("2 H + 1 O") and a "Load ingredients" button that clears the box and drops exactly those atoms.
  - Tier 1 (single bonds only, most reliable): Water, Ammonia, Methane, Hydrogen sulfide, Hydrogen peroxide, Phosphine, and Hydrogen if added.
  - Tier 2 (need double or triple bonds): Oxygen, Carbon dioxide, Nitrogen, Carbon monoxide, Formaldehyde.
  - Tier 3: suggested from the smallest undiscovered molecules whose elements the player has already used. The catalogue has 21 molecules with 3 atoms or fewer and 181 with 5 or fewer, so there is plenty of reachable material.
- **Collection drawer:** a grid of picture cards. Found molecules in colour; the rest as grey silhouettes with "?". Search and a Found / Not yet filter. A "Details" toggle switches to the existing sortable table with timestamps and the world-first medal.
- **Progress wording:** "12 found" plus tier progress ("Starter set 4/7"), not "12/1000 (1%)".
- Export, import and reset save move into the Collection drawer's menu.

### 3.7 Advanced features

- **Autopilot** (today's automation builder): same capability, in the drawer, with two or three named presets ("Heat and squeeze cycle") ahead of the step editor. It runs on simulation time, so Pause pauses it.
- **Science:** full-label readouts ("Temperature 652 K", "Pressure", "Energy") and the plot at normal opacity, plus view options (box edges, bonds, periodic repeats). Off by default.

## 4. Target architecture

### 4.1 Layers

```
lib/sim/physics3d.ts            (unchanged)
lib/reactor/moleculeTools.mjs   (unchanged)
lib/reactor/
  engine.js          ReactorEngine: owns sim + params, fixed-step loop, heat/box targets,
                     spawn/remove/clear/shake, box rescale. No React, no three.
  scanner.js         Species detection, catalogue matching, debounced "made" events.
  autopilot.js       Pure timeline builder + stepper driven by engine time.
  catalogueIndex.js  Slim index (id, name, formula, fingerprint, atomCount) + lazy structures.
  goals.js           Tier lists and next-goal selection.
app/reactor/
  page.js            Thin shell.
  ReactorApp.js      Composes store, engine, scene and UI.
  store/             External store with selectors (controls, live, collection, autopilot, ui).
  scene/
    ReactorScene.js  three.js renderer, sprites, bonds, glow, camera.
    gestures.js      Pointer state machine from section 3.3.
  hooks/             useEngine, useCollection (localStorage + world sync), useAutopilot, useGoals.
  components/        AtomTray, ControlDock, SpeciesStrip, Drawer, CollectionPanel, MoleculeCard,
                     GoalsPanel, AutopilotPanel, SciencePanel, DiscoveryToast, MoleculeModal,
                     FirstRunHints.
  reactor.module.css Feature tokens + component styles (replaces reactor.css and inline styles).
```

### 4.2 Key design decisions

- **Engine as a plain object with events.** `ReactorEngine` emits `species`, `counts`, `thermo` and `made` events at the scan cadence. React never mutates the sim directly; the box-rescale logic moves from a React effect into the engine.
- **Store with selectors, not page-level `useState`.** Components subscribe to the slice they show (`useSyncExternalStore`), so a thermo tick re-renders only the Science panel. No new dependency is required; a small store module is enough. Zustand is an acceptable alternative.
- **Per-frame visuals stay out of React.** Toast positions, glow pulses and count animations are CSS animations or direct scene updates, removing the 66 ms and 90 ms whole-page re-renders.
- **Scene owns three.js completely.** It reads engine state each frame and reports intents (`placeAt`, `grab`, `release`, `deleteAtom`, `selectMolecule`, `hover`). This replaces the shared `threeRef` bag and the 20-parameter hook.
- **Catalogue loading splits in two.** A slim index ships with the page; structures load when the Collection drawer or a toast needs them. The world-stats GET returns stats only.
- **"Made" events are debounced.** A molecule must persist for a few consecutive scans before it counts, fixing the inflated `createdCount`.
- **Saved data is forward-compatible.** Same localStorage key and shape; UI preferences and the autopilot program get their own new keys.
- **Language:** keep JavaScript for components to match the rest of the app. New `lib/reactor` modules may be TypeScript like the physics file; this is optional.
- **Tests:** add Vitest. Cover fingerprint matching against the catalogue (including the three collisions), the autopilot timeline, the scanner debounce, the collection reducer and storage round-trips, and an engine smoke test (seeded run of the starter box produces water).

## 5. Delivery plan

Build at `/reactor/next`, sharing saved progress with the live page. Each milestone leaves both pages working.

| # | Milestone | Contents | Done when | Size |
|---|---|---|---|---|
| 0 | Guardrails | Vitest; golden tests for `moleculeTools` and catalogue fingerprints; baseline screenshots of the current page | Tests run in CI/lint flow | S |
| 1 | Engine | `engine.js`, `scanner.js`; port spawn, clear, shake, box rescale, heat/box targets; unit tests | Headless test makes water from the starter box | M |
| 2 | Scene and gestures | `ReactorScene`, gesture state machine, camera-relative placement, right-click delete | `/reactor/next` shows a playable box with no UI | M |
| 3 | Core toy UI | Atom tray, control dock with sliders, species strip, pre-filled first run, keyboard shortcuts, CSS module with tokens | A new visitor can make water with no instructions | M |
| 4 | Collection | Store slice, localStorage + world sync, discovery toast, card grid, details table, molecule modal, export/import, slim index, stats-only API response | Existing saves load; discoveries persist and sync | L |
| 5 | Goals | Tier lists, "Load ingredients", first-run hints, progress wording | Tier 1 can be completed by following the drawer | M |
| 6 | Autopilot and Science | Timeline on engine time, presets, step editor rebuilt without dead branches, readouts and view options | Default cycle runs, pauses and repeats correctly | M |
| 7 | Cutover | `/reactor` serves the new app; delete old `page.js`, `reactor.css`, old hooks; update todo list and housekeeping audit | Old code removed, lint and build clean | S |
| 8 | Mobile (later) | Tray becomes a bottom strip, drawer becomes a bottom sheet | Separate decision | M |

Milestone 3 is the first point where the new page is better than the old one for a new visitor. Milestones 4–6 restore parity for returning players.

## 6. Risks

| Risk | Mitigation |
|---|---|
| Always-on thermostat changes how reactions feel, or makes known recipes fail | Tune in milestone 1 against the starter box and the tier-1 goals; fall back to "thermostat on only while the slider is moving or recently moved" if needed |
| Click-versus-drag ambiguity makes placing atoms feel unreliable | Movement threshold plus a brief ghost atom under the cursor; test on a trackpad |
| Tier-2 goals (O₂, CO₂, N₂) depend on bond orders settling | Verify each goal with a seeded headless run before listing it; drop any that are not reliably reachable |
| Returning players lose muscle memory for modes | Short "What's new" note on first visit after cutover; the Science drawer keeps every old option |
| Parity gaps discovered late | Checklist of every current capability (section 2.1 and the automation model) ticked off before cutover |
| Recipe search script breaks | Leave `lib/sim/physics3d.ts` and `lib/reactor/moleculeTools.mjs` at their paths |

## 7. Decisions needed

1. **Rebuild alongside (recommended) or refactor in place.** Rebuild is less total work given how much of the view layer changes, and keeps the live page safe until cutover.
2. **Add non-PubChem basics such as H₂ to the catalogue.** Recommended for the first-goal experience. It changes the total from 1,000 and needs a server reseed for the new id.
3. **How to frame the 1,000.** Recommended: lead with "found" count and tiers, keep the full total visible only in the Collection drawer.
4. **Fingerprint collisions.** Either merge each colliding pair into one entry or extend the fingerprint; merging is simpler.
5. **Keep the export "encryption".** The passphrase ships in the bundle, so it only deters casual editing. Recommended: keep the format for backward compatibility and stop calling it encrypted in the UI.
6. **Drop hold-to-pulse.** Recommended, in favour of sliders; say so if the tactile pulse matters to you.
