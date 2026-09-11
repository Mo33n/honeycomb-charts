# Rule-based column colors (v1.1 / RFC D3)

Footprint columns may attach **`colorRules`**: a JSON-serializable ordered list of `{ when, style }` entries. The interpreter is **pure data** — no `eval`, no `new Function`, no `vm`.

## Predicate AST (`when`)

Top-level JSON must be an **object** with string field **`op`**. Allowed values:

| `op` | Fields | Meaning |
|------|--------|---------|
| `literal` | `value` (boolean) | Constant predicate. |
| `cmp` | `metric` (string), `cmp` (enum), `value` (finite number) | Compares `row.values[metric]` with `value`. Missing / non-finite metric → predicate is **false**. |
| `and` | `a`, `b` (nested predicates) | Logical AND. |
| `or` | `a`, `b` (nested predicates) | Logical OR. |

### `cmp` operators (closed set)

`gt` | `gte` | `lt` | `lte` | `eq` | `neq`

## Limits (integers)

| Constant | Value | Meaning |
|----------|-------|---------|
| `FOOTPRINT_COLOR_RULE_MAX_DEPTH` | **12** | Maximum nesting depth of `and` / `or` (each `literal` / `cmp` leaf counts as depth **1**). |
| `FOOTPRINT_COLOR_RULE_MAX_AST_NODES` | **64** | Maximum total AST nodes **summed across all rules** on one column. |
| `FOOTPRINT_COLOR_RULE_MAX_RULES` | **32** | Maximum `colorRules` array length per column. |

Overflows throw **`FootprintRuleParseError`** with deterministic `code`: `DEPTH`, `TOO_MANY_NODES`, `TOO_MANY_RULES`, `UNKNOWN_OP`, or `INVALID_SHAPE`.

## Rule outcome (`style`)

Same optional keys as static column style: `textColor`, `barPositiveColor`, `barNegativeColor` (strings).

## §Evaluation order

Rules run **in array order**; the **first** rule with a true `when` wins: its `style` is **shallow-merged** over the column’s static `style` (only keys present on the rule overlay; if no rule matches, static `style` alone applies). This paragraph is normative for renderer and `resolveColumnStyleForCell`.

## Preset (version 1)

`FootprintPresetV1` columns may include optional **`colorRules`** using the same JSON shape as `FootprintColumnDef` in TypeScript. **Backward compatible:** presets without `colorRules` parse unchanged.

## Renderer & skip-cache

When `barMetricScope === 'perBar'`, the renderer may skip repainting unchanged bars (HC1-012). A digest of all columns’ `colorRules` is part of the layout signature so changing rules **clears** the skip cache and forces a fresh paint.

## Crosshair

`parseFootprintObjectId` / `buildFootprintCrosshairPayload` are **unchanged**; cell values still come from `EnrichedCandle` data, not from resolved colors.
