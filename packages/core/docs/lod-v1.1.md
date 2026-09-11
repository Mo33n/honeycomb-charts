# Footprint LOD — simplified number glyphs (v1.1 / PRD FR-32)

When the chart is zoomed out, footprint **cells shrink**. Number glyphs clamped up to `minFontPx` can become illegible or dominate CPU (`measureText`). Optional **LOD** omits number text in cells that are **too short** at the natural font scale, while **bar** columns and **hit testing** stay active.

## Option keys (exact)

Defined on **`HoneycombSeriesOptions`** / **`HoneycombStyleExtension`**:

| Key | Type | Default | Meaning |
|-----|------|---------|---------|
| **`lodOmitNumberGlyphs`** | `boolean` | **`false`** | When **`true`**, a **number** column skips painting text in a cell if the raw font height (see below) would stay **strictly below** `minFontPx`. |

Existing keys used by the policy (defaults from `honeycombStyleDefaults`):

| Key | Type | Default |
|-----|------|---------|
| **`minFontPx`** | `number` | **`8`** |
| **`maxFontPx`** | `number` | **`13`** |

`maxFontPx` is **not** used for omission in v1.1 (reserved for forward policy); clamping still applies when glyphs **are** drawn.

### Raw font height (normative)

Per cell band, CSS height `cellH`:

```text
rawFontPx = floor(cellH * 0.75)
```

Same formula as the renderer before `clampFont`. When **`lodOmitNumberGlyphs`** is **`true`**, number glyphs are drawn only if **`rawFontPx >= minFontPx`**.

### Preset v1

Optional root field **`lodOmitNumberGlyphs`** (`boolean`) in `FootprintPresetV1` JSON merges like other footprint keys.

## §Hit test

**No `objectId` change** vs MVP: hit cells use the same `fp|{logical}|{price}|{metricId}|{L|R}` scheme. When LOD hides number **paint**, **hit-test rectangles** for number columns are still emitted for the same geometry; crosshair / `parseFootprintObjectId` / `buildFootprintCrosshairPayload` behavior stays the same (values still come from `EnrichedCandle` data).

## Bar columns

**Bar** metrics are always painted (subject to existing min-height skips); LOD applies **only** to **`kind: 'number'`** cells.

## Renderer cache (HC1-012)

`lodOmitNumberGlyphs` and `minFontPx` / `maxFontPx` participate in the layout signature that clears the per-bar skip cache when changed.
