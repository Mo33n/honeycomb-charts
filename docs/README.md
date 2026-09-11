# Honeycomb documentation index

## Product

| Doc | Purpose |
|-----|---------|
| [PRD](product/PRD-footprint-custom-series.md) | Goals, FR/NFR, phases, G2 checklist |
| [**Roadmap**](product/roadmap.md) | MVP → P1 → P2 (+ optional P3) with backlog links |
| [Risk register](product/risks.md) | Engineering / product risks |

## Engineering — backlogs

| Phase | Epics (themes) | Granular coding (CT-*) |
|-------|----------------|-------------------------|
| **MVP** | [TASKS-mvp](engineering/TASKS-mvp-prd-footprint.md) | [CODING-TASKS-mvp](engineering/CODING-TASKS-mvp.md) |
| **P1** | [TASKS-p1](engineering/TASKS-p1-prd-footprint.md) | [CODING-TASKS-p1](engineering/CODING-TASKS-p1.md) |
| **P2** | [TASKS-p2](engineering/TASKS-p2-prd-footprint.md) | [CODING-TASKS-p2](engineering/CODING-TASKS-p2.md) |

## Authoring & security

| Doc | Purpose |
|-----|---------|
| [Authoring guide L1→L3](authoring.md) | Catalog → compile → runtime + mutations |
| [Layout matrix](layout-matrix.md) | Primitive × engine × MVP/P1 |
| [Plan loader threat model](security/plan-loader.md) | SSRF, size, timeout, CSP notes |
| [Memo G0.3 — LWC `update` vs `setData`](engineering/memo-lwc-partial-bar-update.md) | Nested `levels` refresh strategy |
| [LICENSE / NOTICE checklist](engineering/LICENSE-NOTICE-checklist.md) | Release compliance (CT-S03) |

## Session

| Doc | Purpose |
|-----|---------|
| [CURRENT_STATE](context/CURRENT_STATE.md) | 1-page snapshot |
| [2026-09-11 review](review/2026-09-11-deep-review-and-remediation-plan.md) | Findings + remediation plan |

## Architecture

| Doc | Purpose |
|-----|---------|
| [ADR-006](decisions/ADR-006-immediate-mode-renderer.md) | No skip-draw cache |
| [ADR-007](decisions/ADR-007-shared-render-core.md) | BarDerived / LOD / HitIndex |
| [ADR-008](decisions/ADR-008-price-step-and-issues.md) | tickSize + ingest issues |
| [ADR-0001](architecture/ADR-0001-honeycomb-config-pipeline-and-runtime-contract.md) | Catalog → compiler → artifacts |
| [ADR-0002](architecture/ADR-0002-segment-topology-and-column-registry.md) | `segmentPlan`, primitives, adapter |
| [ADR-0003](architecture/ADR-0003-candle-identity-mutation-and-cache-invalidation.md) | `candleId`, paths, revision |
| [ADR-0004](architecture/ADR-0004-heatmapcell-primitive.md) | `heatmapCell` data + color scales (P1) |
| [RFC-0001](architecture/RFC-0001-honeycomb-template-facade-and-compiler.md) | Module boundaries, contracts, tests |
| [RFC-0002](architecture/RFC-0002-partial-updates-path-grammar-and-revision.md) | Mutation API + path grammar |

## Local commands

```bash
cd honeycomb && npm run compile:layouts
cd honeycomb && npm test
cd honeycomb && npm run demo:dev   # browser demo — see [demo/README.md](../demo/README.md)
cd honeycomb && npm run loadtest:mutations   # optional stress (CT-P1-10)
```

**CI:** GitHub Actions runs AJV catalog validation on `config.json` when catalog/schema/validator paths change (see repo `.github/workflows/honeycomb-ci.yml`). Full `npm test` still needs a local **`@honeycomb/charts`** `dist` build.

## Upstream

`honeycomb/packages/core/`

## Archive

Historical documents migrated from `lightweight-charts` live here:

- `archive/lightweight-charts/ADR-0001-footprint-honeycomb-charts.md`
- `archive/lightweight-charts/RFC-footprint-charts-implementation.md`
- `archive/lightweight-charts/PRD-footprint-charts.md`
- `archive/lightweight-charts/TASKS-footprint-honeycomb-charts.md`
- `archive/lightweight-charts/TASKS-footprint-honeycomb-v1.1.md`
- `archive/lightweight-charts/TASKS-footprint-honeycomb-v1.2.md`
- `archive/lightweight-charts/TASKS-footprint-honeycomb-v2.md`
