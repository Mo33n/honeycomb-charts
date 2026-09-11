# Footprint presets v1.2 (AC-19 hardening)

## §Unknown keys

**Policy:** **`strip`**. `parseFootprintPresetV1` reads only the **`FootprintPresetV1`** surface (`version`, layout, chrome, font LOD keys, …). Any other JSON keys at the root or inside known objects are **ignored** (not round-tripped, not errors) so older hosts can send forward-compatible payloads.

Column objects still **must** satisfy required fields (`metricId`, `kind`, `visible`); extra column properties are dropped unless added to the typed decoder in a future version.

Canonical JSON for tests is produced by **`canonicalFootprintPresetV1Json`** (see `src/preset/footprint-preset-v1.ts`).
