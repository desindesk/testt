# 05 — Performance & Scalability Benchmark Report

## Reference Hardware (Measured Live)
- **CPU:** AMD Ryzen 5 5500 (12 logical cores)
- **RAM:** 15.9 GB
- **OS:** Windows (`win32 10.0.26300`)
- **Runtime:** Node.js `v26.13.1`
- **Benchmark Script:** `scripts/benchmark-boards.ts` (`npx.cmd tsx scripts/benchmark-boards.ts`)

## Measured Results (Mixed 13-Kind Elements + Connectors)

| Total Elements | Connectors | Rendered in 1440×900 Viewport | Cull Ratio | Spatial Index Build | Viewport Cull / Frame | Connector Cull | Smart Snap / Frame | Undo Snapshot Diff | Process Heap |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **100** | 19 | 49 | 51.0% | 0.21 ms | 0.019 ms | 0.063 ms | 0.101 ms | 0.29 ms | 14.9 MB |
| **500** | 99 | 49 | 90.2% | 0.50 ms | 0.030 ms | 0.137 ms | 0.103 ms | 0.40 ms | 14.5 MB |
| **1,000** | 199 | 49 | 95.1% | 1.09 ms | 0.008 ms | 0.084 ms | 0.025 ms | 0.47 ms | 15.1 MB |
| **5,000** | 999 | 49 | 99.0% | 3.91 ms | 0.028 ms | 0.261 ms | 0.075 ms | 2.59 ms | 16.6 MB |

## Analysis & Limitations
- **60 FPS Frame Budget (16.67 ms):** Even at **5,000 elements + 999 connectors**, combined viewport culling (`0.028 ms`) + connector culling (`0.261 ms`) + smart snap (`0.075 ms`) takes **0.364 ms/frame** (< 2.2% of a 60 FPS frame), and DOM node count stays bounded at ~49 visible cards instead of 5,000.
- **Memory Growth:** Heap remained flat between 14.5 MB and 16.6 MB across 100 → 5,000 elements.
- **Limitation:** When zooming out to fit all 5,000 elements simultaneously inside the viewport (`zoom = 0.25`), culling ratio drops because more items intersect the visible rect; level-of-detail (LOD) proxy rendering at extreme zoom-out is recommended for future extreme-scale boards.
