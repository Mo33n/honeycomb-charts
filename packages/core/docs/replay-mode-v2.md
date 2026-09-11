# Replay mode — host contract (v2 / **HCP-010**)

Normative contract for **live** vs **replay** when driving **`HoneycombSeries`** (and any co-mounted LWC series). Aligns with PRD FR-25–FR-26, RFC §5.7 / D5, and [TASKS-footprint-honeycomb-v2.md](../../../../TASKS-footprint-honeycomb-v2.md) **Task quality** (no future bars).

**Library scope:** `honeycomb-charts` does **not** toggle a global “replay mode” flag inside Lightweight Charts. **Hosts** own mode state, playhead clock, and **which** bar array is passed to **`setData`** / **`update`**.

---

## State diagram (live / replay)

```mermaid
stateDiagram-v2
	[*] --> Live
	Live --> Replay: host sets mode=replay\nand initializes playhead
	Replay --> Live: host sets mode=live\nand restores streaming contract
	Replay --> Replay: playhead scrub / step
	Live --> Live: streaming updates\n(full history or rolling window per host)
```

| Mode | User intent | Typical data feed |
|------|-------------|-------------------|
| **Live** | Real-time or near-real-time desk | Append / amend bars; may use **`revision`** for corrections (see correction-flash doc). |
| **Replay** | Historical playback / drill-down | **Sliced** bar snapshot per §Data rule — **no** bars with **`time` > playhead** in the array passed to the chart API. |

---

## §Data rule (single allowed pattern — **HCP-010**)

**Chosen pattern:** **Served series data** — the `CustomData[]` (or incremental updates) you pass to **`HoneycombSeries.setData`** / **`update`** in **replay** mode must already satisfy **§No future bars** for the current playhead.

- You may keep a **private full-history buffer** off-chart; what you **mount** on the series is only the **filtered** slice **`{ bar | bar.time ≤ playhead }`** (inclusive playhead), in ascending time order as required by LWC.
- **Not** chosen for the normative v2 kit: a parallel “view-model object” that differs from `setData` input while the series still holds future bars — that would violate **§No future bars** if those bars remain in LWC’s series store.

**`BusinessDay` charts:** convert bar times and playhead to a **single comparable** domain (e.g. both as `UTCTimestamp` seconds) **before** filtering. Package helpers in **`filterEnrichedCandlesAtOrBeforePlayhead`** assume **numeric** `time` (typically `UTCTimestamp`).

## §Finite times (fail-fast)

Replay helpers in **`footprint-replay-data`** require **`Number.isFinite`** for every **`EnrichedCandle.time`** they scan and for **playhead** arguments. **`NaN`**, **`±Infinity`**, or using raw **`BusinessDay`** objects without converting to a comparable numeric time causes a **thrown `Error`** — by design, so bad host data fails loudly instead of producing silent empty charts or `NaN` domains.

**Whitespace / gaps:** If you use **`filteredBarTimeAxis: 'retainGap'`**, replay slices must still omit any bar whose logical time maps to **`> playhead`**; whitespace points that represent “future clock” relative to playhead are **out of scope** for this doc — prefer **`compress`** for replay demos unless you explicitly model gaps without future OHLC.

---

## §Playhead — update order (recommended)

On playhead change **`T`** (after clamping to your session domain):

1. **Clamp** **`T`** to **[firstBarTime, lastBarTime]** of the **full** dataset you are replaying (see **`clampFootprintReplayPlayhead`** + **`deriveFootprintReplayDomain`**).
2. **Filter** full enriched candles to **`time ≤ T`** (see **`filterEnrichedCandlesAtOrBeforePlayhead`**).
3. Optionally **`assertFootprintReplayHasNoFutureBars`** in dev builds.
4. **`series.setData(filtered)`** (or a minimal **`update`** strategy if your host diffs — end state must match the same invariant).
5. Adjust **visible range** if needed: **`chart.timeScale().setVisibleRange`** / **`scrollToPosition`** so the playhead is discoverable (host UX).

Do **not** call **`setData` with the full timeline** and rely on hiding future bars by other means; LWC still holds those points.

---

## §No future bars (definition)

For playhead **`T`** (inclusive, same units as **`EnrichedCandle.time`** after normalization):

> **No future bars** means: there is **no** `EnrichedCandle` with **`time > T`** in the **series data** passed to Lightweight Charts for the footprint series in **replay** mode.

Equivalently: the **served series data** pattern in **§Data rule** is satisfied.

---

## Live vs replay — streaming note

**PM lock (RFC §16.11 Q16):** Default kit assumes **either** live **or** replay on a given chart instance — **no “ghost live tail”** over replay unless **HCP-020** PM sign-off is recorded. See [ghost-overlay-v2.md](./ghost-overlay-v2.md).

---

## Reference implementation

Runnable example: **`examples/replay/`** (`npm run examples:dev:replay`). Automated check: **`npm run test:e2e:replay`** (Puppeteer on the built static bundle).

Pure helpers (tree-shakeable): **`filterEnrichedCandlesAtOrBeforePlayhead`**, **`deriveFootprintReplayDomain`**, **`clampFootprintReplayPlayhead`**, **`assertFootprintReplayHasNoFutureBars`** (see package `src/replay/` + [CHANGELOG](../CHANGELOG.md)).

---

## Traceability

| Artifact | Role |
|----------|------|
| [ADR-0001](../../../../ADR-0001-footprint-honeycomb-charts.md) §2.6 v2+ | Phasing; **§7** dated addendum links here as normative host replay contract. |
| [TASKS-footprint-honeycomb-v2.md](../../../../TASKS-footprint-honeycomb-v2.md) HCP-010 – HCP-012 | DoD. |
