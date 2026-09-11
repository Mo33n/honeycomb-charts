# Footprint v1.1 — manual QA notes

## §RTL mirror (`layoutDirection: 'mirrorSegments'`)

| # | Check | Expected |
|---|--------|----------|
| 1 | Open minimal example with **`?mirror=1`** (see `examples/README.md`). | Chart loads; no console errors. |
| 2 | Left-segment metrics (`bid`, `ask` in default preset) appear on the **physical right** half of each bar slot; right-segment (`delta`) on the **physical left**. | Visual swap vs default `ltr` run without query. |
| 3 | Hover a cell; crosshair / `objectId` still uses **`L`/`R`** matching config (e.g. bid → segment `L`), not physical screen left/right. | Parsed `objectId` ends with `…\|bid\|L` for left-configured bid. |
| 4 | `metricId` values in data unchanged; only **placement** mirrors. | Same numeric values as `ltr` for the same bar. |
| 5 | Toggle `?mirror=1` off and hard-refresh. | Layout returns to default LTR segment order. |

## Related docs

- [`lod-v1.1.md`](./lod-v1.1.md) — LOD hit-test unchanged when glyphs hidden.
- [`rule-colors-v1.1.md`](./rule-colors-v1.1.md) — rule order vs mirror.
