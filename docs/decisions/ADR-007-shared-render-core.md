---
id: ADR-007
title: Shared render core (BarDerived, LOD, HitIndex)
status: accepted
date: 2026-09-12
personas: [principal-engineer]
supersedes:
superseded_by:
affected_paths:
  - packages/core/src/render/bar-derived.ts
  - packages/core/src/render/lod-tier.ts
  - packages/core/src/render/hit-index.ts
  - packages/core/src/render/text-fit.ts
---

# ADR-007: Shared render core

## Context

Both renderers re-sorted levels, re-scanned metrics, linearly hit-tested, and spilled unclipped text (C-2, C-3, M-3).

## Decision

One shared stack: `BarDerivedCache` (WeakMap), LOD tiers `candle|compact|full`, measured `fitNumberText`, spatial `HitIndex`.

## Alternatives considered

| Option | Why rejected |
|--------|----------------|
| Single CellGridRenderer rewrite | Higher risk mid-remediation; both series kept with shared helpers |
| Keep two ad-hoc caches | Duplicates the C-1 class of bugs |

## Trade-offs

Two series types remain. Further unification is follow-up, not a blocker.
