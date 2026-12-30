# Performance benchmark

{'cpu': 'AMD Ryzen 5 5500                               ', 'cores': 12, 'totalRamGb': 15.9, 'platform': 'win32 10.0.26300', 'nodeVersion': 'v26.13.1'}

Geometry-only run. Mixed item kinds on a regular grid, one connector per five items, 1,440 × 900 viewport plus 320 px overscan. Sixty repeated queries of the same viewport. Each snap measurement uses visible candidates. No image decoding or database work occurs here. Node heap is process-wide.

| Items | Visible candidates | Index build ms | Cull ms/query | Snap ms/query | Undo diff ms | Node heap MB |
|---|---|---|---|---|---|---|
| 50 | 44 | 0.17 | 0.03 | 0.09 | 0.27 | 13.3 |
| 100 | 49 | 0.11 | 0.008 | 0.086 | 0.08 | 12.1 |
| 500 | 49 | 0.54 | 0.008 | 0.025 | 0.19 | 12.2 |
| 1000 | 49 | 1.32 | 0.01 | 0.031 | 0.27 | 12.5 |
| 5000 | 49 | 4.48 | 0.008 | 0.072 | 5.1 | 14.4 |

## Controlled browser rendering

Headless Chromium with a real application route and an intercepted workspace response. Mixed DOM cards, repeated one-pixel image and synthetic group IDs. Single run per size. Reload-to-visible includes navigation, bundling/cache and authentication overhead. Selection includes Playwright actionability waits. The p95 sample is from 44 requestAnimationFrame intervals during a short wheel sequence. The JS heap is approximate and excludes native image surfaces. Null means the contextual selection measurement did not complete in its window.

| Items | Reload ms | Selection ms | Mounted | p95 interval ms | JS heap MB |
|---|---|---|---|---|---|
| 50 | 1352 | 615 | 50 | 116.6 | 86.4 |
| 100 | 1080 | None | 14 | 16.8 | 86.4 |
| 500 | 1306 | None | 49 | 83.3 | 86.4 |
| 1000 | 1380 | None | 56 | 66.7 | 86.4 |
| 5000 | 1482 | None | 56 | 66.6 | 86.4 |

CPU utilisation, decoded photographic image latency, drag FPS, true local commit and remote acceptance latency, DB growth, cross-device sync throughput and packaged cold startup were not established. The controlled response excludes database fetch time. One pass per size is insufficient to set a production limit.