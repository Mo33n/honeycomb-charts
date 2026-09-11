# Footprint + ARIA live regions (host wiring)

Cell-level hits expose a stable `objectId` (see `parseFootprintObjectId` / `buildFootprintCrosshairPayload`). Use `subscribeCrosshairMove` on the chart, read the hovered custom `objectId`, parse it, and push a short string into an off-screen `aria-live="polite"` element.

Example (pseudo-code):

```javascript
chart.subscribeCrosshairMove(param => {
  const id = param.hoveredObject?.objectId;
  const payload = buildFootprintCrosshairPayload(id, { value: hostLookupValue(id) });
  if (!payload) return;
  live.textContent = `Bar ${payload.logicalBarIndex}, ${payload.metricId} at ${payload.price}, value ${payload.value ?? 'n/a'}`;
});
```

Keep updates **throttled** (e.g. rAF) under high-rate streams (PM Q20).
