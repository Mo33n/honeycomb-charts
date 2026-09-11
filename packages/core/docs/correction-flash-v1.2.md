# Correction flash (v1.2)

**Trace:** PRD FR-27, RFC §5.5 `revision`, PRD FR-18 / `prefers-reduced-motion`.

## Behavior

- **`correctionFlash: 'off'`** (default): no extra draw pass.
- **`correctionFlash: 'subtle'`**: when **`revision`** on a bar **strictly increases** compared to the last value seen for that bar’s **`time`**, the renderer starts a **≤300ms** fade (linear in time) over the **footprint column footprint only** (union of L+R column slots × all price-row bands for that bar). Candle body/wick chrome is unchanged.
- **`prefers-reduced-motion: reduce`**: flash is **skipped** entirely (not a single-frame substitute); same net effect as **`'off'`** for this visual.

## Host / a11y

The library draws **only on canvas**. If you need spoken confirmation of corrections, wire **`onRevision`** in the host and update your own **`aria-live`** region or announcer — **`honeycomb-charts` does not create DOM nodes** for flash or revision.

## Tests

Deterministic decay uses **`setFootprintCorrectionFlashClockForTests(ms | null)`** (exported for unit tests only).
