---
id: ADR-008
title: priceStep / tickSize geometry and ingest issues channel
status: accepted
date: 2026-09-12
personas: [principal-engineer, algo-trader]
supersedes:
superseded_by:
affected_paths:
  - packages/core/src/schema/types.ts
  - packages/core/src/schema/sanitize.ts
  - packages/core/src/layout/row-geometry.ts
---

# ADR-008: priceStep and ingest issues

## Context

Midpoint row bands stretched sparse prices across neighbours (C-4). Missing metrics rendered as `0`. Overflow dropped rows nearest mid.

## Decision

- Optional `priceStep` on the bar and `tickSize` on series options: row = `[price ± step/2]`.
- Missing metric stays missing; placeholder is explicit.
- Overflow merges to a coarser step; issues are structured (`FootprintDataIssue`), not `console.warn` only.

## Alternatives considered

| Option | Why rejected |
|--------|----------------|
| Always infer step from neighbours | FX/BTC sparse prints look like a filled ladder |
| Drop overflow rows | Loses volume at the wings |

## Trade-offs

Hosts must pass `tickSize` for correct gaps. Without it, legacy midpoint geometry remains.
