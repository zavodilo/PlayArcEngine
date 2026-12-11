---
name: visual-variants
description: The Master Project workflow — inspect/create/clone/convert/compare/run/validate visual variants of ONE game (2D, 2.5D, isometric, low-poly, full 3D) without copying the project; "create all five variants" requests, run --all, and the editor's Profile tab. Read for any request that mentions variants, editions, or several visual versions of one game.
---

# Visual variants of one Master Project

One repo = one Master Project = one game model (`js/GameSpec.js`) with N variants
(`presentation/variants/*.json`). Never create `Game2D/` + `Game3D/` copies, never branch per
profile, never replace `js/` when switching.

## The canonical AI instruction this skill serves

> Create this game and provide all five visual versions: 2D, 2.5D, Isometric 3D, Low-poly 3D,
> Full 3D. One Master Project, one shared Game Model, five independent variants. Do not copy
> the project. Keep entity ids stable. Keep gameplay, world logic, quests, combat, inventory,
> progression and save schema shared. Use the common asset registry. Generate fallbacks.
> Validate and launch all five.

Answer with:

```
node tools/arc.mjs variant create-all                     # one variant per profile
node tools/arc.mjs variant convert --source <v> --profile 2d --write-placeholders   # art stubs
node tools/arc.mjs validate --all                          # per-variant load/assets/camera/save
node tools/arc.mjs run --all                               # five tabs, one source tree
```

## Operations

| Want | Command / API |
|---|---|
| see what exists | `arc variant list`, `Variant.list()` |
| one variant's truth | `arc variant runtime --variant <id>` |
| a new variant | `arc variant create <id> --profile <p>` or `Variant.createFromProfile(p)` |
| a copy of configuration only | `arc variant clone <id> <newId>` |
| convert (non-destructive) | `arc variant convert --source <v> --profile <p>` |
| diff two variants | `arc variant compare <a> <b>` |
| validate everything | `arc validate --all` |
| run everything | `arc run --all` (or `/?project=…&variant=…` per tab) |

## Variant file shape (presentation/variants/<id>.json)

`{ id, name, profile, enabled, camera{mode,follow,azimuthDeg,elevationDeg,orthoHeightPx,fovDeg,
zoom}, lighting{preset,…}, materials{shading}, environment{ground,flatten,tilePx},
animation{style}, ui{space,scale}, audio{spatial}, effects{…}, performance{…} (tighten only),
visualMappings }` — see `manifest/variant-schema.json`.

Overrides inherit: **profile defaults <- presentation/presets/<name>.json <- variant <- scene
preset**. A variant may only TIGHTEN the profile's performance budget.

## Editor

The Profile tab shows PROJECT / PROFILE / VARIANT separately, previews any variant live in the
view (no source writes), previews/applies a migration, and "Create all variants" persists via
`POST /api/save-variant(s)`, `/api/save-journal`, `/api/regenerate-variants`.

## The proof of architecture (run it before claiming the pipeline works)

```
node tools/arc.mjs proof                 # or: node tools/proof.mjs --json=proof.json
```

Twelve steps, executed on the real semantic code (`tests/architecture-proof.test.mjs` guards
them): create a game; create Pixel (2d), Isometric (isometric3d) and Cinematic (full3d)
editions; run all three as independent runtime instances; add a dash ability ONCE to the
shared source and verify every edition receives it; give only the Cinematic edition an
over-the-shoulder camera and verify the other two are byte-identical; convert the Pixel
edition into a NEW Low-poly edition and verify the 2D one survives; run all four. The report
ends with the invariants: `oneGameModel`, `stableEntityIds`, `oneSaveSchema`,
`gameplayPropagates`, `variantIsolation`, `conversionNonDestructive`, `gameplayFilesChanged: 0`.

## Visual conversion or gameplay transformation? (decide BEFORE acting)

`Migration.classify({ source, profile, changes, intent })` answers it:

| Request | Kind | What to do |
|---|---|---|
| "make it 3D", "isometric camera", "low-poly style" | `visual-conversion` | `Variant.convert` / `arc variant convert` |
| "2D platformer -> 3D platformer" | `visual-conversion` | same game, new presentation |
| "top-down shooter -> flight simulator" | `gameplay-transformation` | edit the Game Model explicitly |
| "add a dash ability / a quest / an enemy type" | `gameplay-transformation` | edit `js/GameSpec.js`, bump `saveState.schemaVersion` if the save shape changes |

`Migration.convert()` THROWS on a gameplay transformation unless the caller passes
`{ allowGameplay: true }`: a profile switch must never smuggle a rules change. A gameplay
change belongs in the one shared source, so every variant receives it (that is step 6-7 of
the proof); a presentation change belongs in one variant file, so only that variant changes.

## Variant-local state (metadata, never gameplay)

```
node tools/arc.mjs variant state <id>                          # read .variant-state/<id>.json
node tools/arc.mjs variant state <id> --set=camera.x=120 --set=selection=player
node tools/arc.mjs variant state <id> --clear
```

`Variant.state(id, patch)` / `exportState()` / `importState(map)` keep camera position,
selection and scroll per variant. It is stripped from `Variant.toSpec()` (the files under
`presentation/variants/`), never enters `GameModel.contractHash()` and never enters a save.
`.variant-state/` is gitignored: it is runtime metadata, not a copy of the game.

## A complete reference game: the `robot` starter

When the user asks for "a game about a robot fighting enemies, collecting weapons and
completing quests, in all five visual versions" (the Definition of Done request), do not
invent a project layout — scaffold the one that already proves it:

```
node tools/create-arcengine.mjs robot-quest --starter robot
cd robot-quest
node tools/arc.mjs validate --all      # five variants: load, entities, assets, camera, save
node tools/arc.mjs proof               # 12 steps, 7 invariants, gameplayFilesChanged 0
node tools/arc.mjs run --all           # five tabs, ONE source tree
```

What it contains: `js/GameSpec.js` (one model: robot + three drones + pistol + door + crate,
a logical map with rooms/door/loot/exit trigger, rules for combat/energy/pickup/quests/xp,
nine systems, four scenes with per-scene presentation presets, the shared asset registry with
a variant per profile, one UI definition, audio cues, input actions, progression with three
quests, the save schema) and `js/Game.js` (the gameplay, semantic layer only). Its 2D art is
generated placeholders — replacing `assets/visual/2d/*.png` changes no gameplay line.

Use it as the pattern for a new game: entities with stable ids and `logic`, roles instead of
file paths in `visual`, systems declared in the spec and implemented in `Game.js`, and
nothing renderer-specific anywhere in gameplay. `tests/robot-starter.test.mjs` plays it
headlessly (pickup, combat, quests, door) and converts 2D -> Full 3D asserting that kills, xp,
quests, inventory, entity ids, the contract hash and the save schema are unchanged.
