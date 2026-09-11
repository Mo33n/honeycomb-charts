# Manual QA — `honeycomb-charts` v1.2

Use after automated **`npm run verify:all`** and graphics baselines.

## §Brush + reducers (HC2-A)

- [ ] Run **`npm run examples:dev:brush`**, click each brush button; JSON **`results`** match expectations for the static three-bar fixture.
- [ ] Cross-check reducer semantics with [`brush-reducers-v1.2.md`](./brush-reducers-v1.2.md) (UTC interval, empty brush → `{}`).

## §Correction flash (HC2-B)

- [ ] With **`correctionFlash: 'subtle'`**, bump **`revision`** on one bar (e.g. `series.update`) and confirm a brief warm tint over **footprint columns only** (≤300ms).
- [ ] With **`correctionFlash: 'off'`**, same revision bump produces **no** tint.
- [ ] Enable OS **reduce motion** (or devtools emulation): **`subtle`** produces **no** flash; **`onRevision`** still fires if wired.

## §Session bands example (HC2-C)

- [ ] Run **`npm run examples:dev:session`**; confirm vertical band tracks session window without changing footprint bar width.

## §Presets (HC2-D)

- [ ] Load a preset JSON with extra unknown root keys through **`parseFootprintPresetV1`**; confirm host receives only typed fields (unknown keys **stripped** — see [`presets-v1.2.md`](./presets-v1.2.md)).
