# Brush selection and footprint reducers (v1.2)

Normative contract for **HC2-A** (PRD FR-21, RFC §5.10). Types are exported from `honeycomb-charts`; hosts own chart wiring (Lightweight Charts public API only — no `lightweight-charts/src/*`).

---

## §Coordinate space

v1.2 ships **one** public interval representation:

| Field | Type | Semantics |
|--------|------|-----------|
| `from` | `UTCTimestamp` | Inclusive start (Unix **seconds**, same nominal type as Lightweight Charts). |
| `to` | `UTCTimestamp` | Inclusive end. |

**Not** used for the normative contract: logical bar indices (`fromBarIndex` / `toBarIndex`). Hosts may use logical indices internally to **derive** UTC endpoints (e.g. via `timeScale.timeToCoordinate` / visible range helpers), but callbacks and reducers in this package use **`FootprintBrushInterval`** only.

**`BusinessDay` charts:** convert both endpoints to `UTCTimestamp` (or convert bar times before comparison) so footprint bars and the brush share one comparable time domain.

**Normalization:** if `from > to`, swap before filtering so `from <= to`.

---

## §Callback signature

Exported types (see `src/brush/footprint-brush-contract.ts`):

| Export | Role |
|--------|------|
| `FootprintBrushInterval` | Inclusive UTC range. |
| `FootprintReducerId` | Closed set: `sum`, `max`, `min`, `deltaSum`, `volumeSum`, `rowCount`, `custom`. |
| `FootprintReducerResult` | `Readonly<Partial<Record<string, number>>>`. |
| `FootprintBrushCompleteEvent` | `interval` + requested `reducerIds` + merged `results`. |
| `FootprintBrushCompleteHandler` | `(event: FootprintBrushCompleteEvent) => void`. |
| `FootprintCustomReducerContext` | Opaque `string` handle for `custom`. |
| `FootprintCustomReducerFn` | `(bars, ctx) => FootprintReducerResult`. |

Reducer input type (HC2-011): `readonly EnrichedCandle<UTCTimestamp>[]` — bars whose **`time`** lies in the normalized inclusive interval, **including whitespace** logical points if the host includes them in the array passed to reducers. **Empty array:** reducers return `{}` and do not throw.

---

## §Normative reducer definitions (HC2-011)

| Reducer id | Definition |
|------------|------------|
| **`sum`** | Sum of **one** `metricId` from **`targetMetricId`** in **`FootprintBrushReducerRunOptions`**; if omitted, **first visible left-segment `number` column** `metricId` via **`resolveDefaultBrushTargetMetricId`**. Only **finite** numeric cells contribute. |
| **`max`** / **`min`** | Same **`targetMetricId`** / default metric rule as **`sum`**. Extrema over all level rows; **`NaN`** if no finite samples. |
| **`deltaSum`** | For every level row, if the sparse map **`hasOwnProperty('delta')`**, that row participates: at least one such row across the brushed set → sum of **finite** `values.delta`; otherwise **`NaN`**. (Rows without the key do not flip the “seen” guard.) |
| **`volumeSum`** | Same as **`deltaSum`** for **`volume`**. |
| **`rowCount`** | Count of **distinct** `(time, price)` pairs across all level rows in the input bars. |
| **`custom`** | Host **`FootprintCustomReducerFn`**: **`runFootprintBrushReducers`** calls it **once** per brush; merge numeric entries into the result map. |

**Package entry points:** `runFootprintBrushReducers`, `normalizeFootprintBrushInterval`, `filterBarsByFootprintBrush`, `resolveDefaultBrushTargetMetricId` (see `src/brush/footprint-brush-reducers.ts`).

---

## §Reducer result keys (built-in)

| `FootprintReducerId` | Default result key | Notes |
|----------------------|-------------------|--------|
| `sum` | `sum` | Single `metricId` from options (`targetMetricId`) or first visible left-segment `number` column. |
| `max` | `max` | Same target metric rule as `sum`. |
| `min` | `min` | Same target metric rule as `sum`. |
| `deltaSum` | `deltaSum` | Sum of `values['delta']`; missing → 0 per bar; if no bar has the key → `NaN` (HC2-011). |
| `volumeSum` | `volumeSum` | Same pattern for `values['volume']`. |
| `rowCount` | `rowCount` | Distinct `(time, price)` level rows across brushed bars. |
| `custom` | host-defined | Return shape is still `FootprintReducerResult`; document keys in the host. |

---

## §Host wiring (Lightweight Charts)

The footprint series **does not** enable brush gestures by itself. Typical flow:

1. Host enables range selection / drag primitive on the chart (per [Lightweight Charts documentation](https://tradingview.github.io/lightweight-charts/)).
2. On commit, read logical or UTC range from the time scale / plugin event.
3. Convert to **`FootprintBrushInterval`** (`UTCTimestamp` inclusive).
4. Query `series.data()` (or your in-memory copy), filter bars by `time` in `[from, to]`.
5. Run selected reducers (HC2-011 helpers) and call `FootprintBrushCompleteHandler` with `{ interval, reducerIds, results }`.

---

## §Brush gesture → time scale (Mermaid)

```mermaid
sequenceDiagram
  participant U as User
  participant H as Host chart code
  participant TS as timeScale / selection API
  participant R as Reducers (HC2-011)

  U->>H: drag brush, release
  H->>TS: read visible / selected time range
  TS-->>H: UTC endpoints (or logical → convert)
  H->>H: build FootprintBrushInterval (normalize)
  H->>H: filter EnrichedCandle by time
  H->>R: run reducerIds on bar array
  R-->>H: FootprintReducerResult
  H->>H: FootprintBrushCompleteHandler(event)
```

---

## §Playhead / subscription order

Brush completion is **synchronous** relative to the host handler: finish reading the time range, then filter data, then run reducers, then invoke **`FootprintBrushCompleteHandler`**. If the host also streams live updates, take a **consistent snapshot** of bar data for the reducer pass (e.g. copy array slice under the same mutex as `setData`) so results are not interleaved mid-calculation.

---

## §Custom reducer

- **No** `eval` / `new Function` (NFR-4).
- **No** network or DOM from inside library-provided helpers; host `FootprintCustomReducerFn` must obey the same purity rule.
- **Iteration budget (HC2-011 policy):** **`runFootprintBrushReducers` invokes `customReducer` exactly once** per call; any loops **inside** the host function should use **≤ `bars.length`** top-level iterations over bars (or an equivalent documented bound). The library does not wrap or instrument host loops.

---

*Cross-link: [TASKS-footprint-honeycomb-v1.2.md](../../TASKS-footprint-honeycomb-v1.2.md) HC2-010–HC2-013.*
