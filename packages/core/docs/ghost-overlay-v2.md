# Ghost / prior-session overlay (v2 / **HCP-020**–**HCP-021**)

Design notes for **FR-20** (ghost / prior context) when combined with **replay** (FR-25–26). Default product stance: **PM lock (RFC §16.11 Q16)** — no **ghost live tail** on a replay chart unless PM explicitly approves the trust model.

---

## §Default off

Any **ghost** or **prior-session** visualization MUST default to **off**. Hosts opt in explicitly after reading **§Hit test** and **§PM sign-off**.

---

## §Hit test

By default, ghost geometry MUST **not** win pointer / crosshair hit testing over **live** or **replay** primary footprint cells. Implement as:

- **Separate pane / layer** with `pointer-events: none`, or
- **Lower z-index** DOM overlay, or
- **Second custom series** with documented hit-test passthrough (host disables ghost hit pipeline).

Primary desk interactions apply to the **authoritative** series only.

---

## §Z-order

Ghost content MUST paint **under** the primary footprint pane unless PM sign-off allows otherwise. Hosts document their stacking when deviating.

---

## §PM sign-off

| Name | Date | Allowed combo: **ghost + replay** |
|------|------|-------------------------------------|
| *(unsigned)* | — | **N** (default kit) |

When the table reads **N**, hosts MUST NOT present a UX that implies **live tail + replay** trust on the same surface without an updated row **Y** and engineering review.

---

## Enforcement when **ghost + replay** is **N**

**Mechanism (normative for this repo’s docs):** **Host bootstrap assert** — before mounting charts, `if (ghostEnabled && replayMode) { throw new Error('…'); }` (or equivalent guard). The `honeycomb-charts` package does **not** ship a global ghost feature flag in v2.0.0; enforcement is **host-side** until an optional API lands behind PM **Y**.

---

## §Decision — implementation track (**HCP-021**)

| Track | Verdict |
|-------|---------|
| **(a) Second `HoneycombSeries` (or other custom series)** | **Rejected** — duplicate time-scale sync, dual hit-test policy, and higher baseline maintenance for one demo surface. |
| **(b) Host overlay (DOM / sibling pane / separate chart)** | **Chosen** — trust boundaries stay explicit; no change to `FootprintRenderer` for ghost; z-order and `pointer-events` are host-controlled. |
| **(c) In-package same-pane draw** | **Rejected** for v2 spike — would require renderer + graphics baseline scope without PM **Y** sign-off. |

**Graphics / renderer:** **N/A** for v2.0.0 ghost work — no new footprint renderer behavior or PNG baselines for ghost in this release.

Cross-link: [replay-mode-v2.md](./replay-mode-v2.md) (no future bars + PM lock).
