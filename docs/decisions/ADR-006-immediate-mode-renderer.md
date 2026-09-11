---
id: ADR-006
title: Immediate-mode footprint renderer (no skip-draw cache)
status: accepted
date: 2026-09-12
personas: [principal-engineer]
supersedes:
superseded_by:
affected_paths:
  - packages/core/src/render/footprint-renderer.ts
---

# ADR-006: Immediate-mode footprint renderer

## Context

LWC `PaneWidget` clears the pane canvas on every non-cursor paint. A per-bar fingerprint skip (`skipDraw`) left the pane blank after the first paint (review C-1).

## Decision

Redraw every visible bar on every `draw()`. Cache only derived data (sorted levels, metric maxima) by candle object identity.

## Alternatives considered

| Option | Why rejected |
|--------|----------------|
| Skip-draw + dirty-rect | LWC clears the full canvas; skip is incorrect |
| Offscreen layer blit | Premature; profile first (Phase 6) |

## Trade-offs

CPU per paint is higher; correctness wins. LOD tiers keep zoomed-out cost bounded.

## References

`docs/review/2026-09-11-deep-review-and-remediation-plan.md` C-1
