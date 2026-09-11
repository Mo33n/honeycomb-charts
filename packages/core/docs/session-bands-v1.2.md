# Session vertical bands (v1.2)

Session bands are **host-owned**; not exported from `honeycomb-charts`.

Use **public** Lightweight Charts APIs (`createChart`, `timeScale().timeToCoordinate`, pane primitives, or a DOM overlay) to shade clock sessions, auctions, or RTH windows. Keep footprint **slot width** policy unchanged: do not mutate `columnMinPx` / `columnMaxPx` / bar spacing from session logic.

Runnable reference: **`npm run examples:dev:session`** (see [`examples/README.md`](../examples/README.md)).
