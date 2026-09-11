# Linked charts / crosshair bus (FR-29, v1.2 docs)

This package does **not** ship a crosshair-linking helper. Use the **public** Lightweight Charts API ([`IChartApi.subscribeCrosshairMove`](https://tradingview.github.io/lightweight-charts/docs/api/interfaces/IChartApi#subscribecrosshairmove)) from each chart instance and forward a minimal payload on a shared bus.

## Pseudo-code

```ts
type CrosshairLite = { time?: unknown; price?: number };

function linkCharts(charts: IChartApi[], bus: { emit(x: CrosshairLite): void }) {
  const handlers = charts.map((c, i) => (param: MouseEventParams) => {
    const p = param.point === undefined ? {} : { time: param.time, price: param.seriesData.get(/* pick series */) };
    bus.emit(p);
  });
  charts.forEach((c, i) => c.subscribeCrosshairMove(handlers[i]));
  // Also: bus.subscribe(target => { charts[j].setCrosshairPosition(...) }) — see upstream docs for exact setters on your version.
}
```

Use **`time`** / logical index consistently across charts that share the same **horz scale** model (UTC vs `BusinessDay`). For footprint-specific payloads, reuse **`buildFootprintCrosshairPayload`** where applicable.
