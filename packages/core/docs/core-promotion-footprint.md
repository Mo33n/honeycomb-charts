# Core promotion review — footprint / honeycomb (**HCP-040**)

| Field | Value |
|--------|--------|
| **Decision date** | 2026-05-03 |
| **Outcome** | **Remain in package** — `HoneycombSeries` and related modules stay in **`packages/honeycomb-charts/`** under Apache-2.0; no upstream merge PR filed in this release cycle. |
| **ADR reference** | [ADR-0001-footprint-honeycomb-charts.md](../../../../ADR-0001-footprint-honeycomb-charts.md) §2.1 |

## Perf summary (upstream consideration)

| Topic | Note |
|-------|------|
| Bundle / API surface | Merging into `lightweight-charts` core would expand semver + review load; defer until API stabilizes (ADR §2.1 alternatives). |
| Renderer cost | Canvas footprint path is opt-in via custom series; hosts not using honeycomb pay **no** cost. |

## Governance

Future promotion attempts MUST update this file in the **same release cycle** as any material footprint core-merge spike (per **HCP-040** DoD).
