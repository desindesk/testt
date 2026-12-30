# 09 — Performance & Scalability Benchmarks (50 → 10,000 Elements)

Hardware: **AMD Ryzen 5 5500 (12 cores, 15.9 GB RAM, Windows, Node v26.13.1)** · Script: `scripts/benchmark-boards.ts`

| Elements | Connectors | Rendered in 1440×900 | Cull Ratio | Index Build | Cull / Frame | Connector Cull | Smart Snap / Frame | Undo Diff | Heap |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 9 | 44 | 12.0% | 0.21 ms | 0.034 ms | 0.067 ms | 0.080 ms | 0.27 ms | 13.5 MB |
| 100 | 19 | 49 | 51.0% | 0.09 ms | 0.009 ms | 0.029 ms | 0.068 ms | 0.07 ms | 12.4 MB |
| 500 | 99 | 49 | 90.2% | 0.45 ms | 0.013 ms | 0.026 ms | 0.024 ms | 0.28 ms | 12.0 MB |
| 1,000 | 199 | 49 | 95.1% | 0.56 ms | 0.009 ms | 0.051 ms | 0.023 ms | 0.30 ms | 12.6 MB |
| 5,000 | 999 | 49 | 99.0% | 3.80 ms | 0.007 ms | 0.232 ms | 0.068 ms | 1.65 ms | 18.1 MB |
| **10,000** | **1,999** | **49** | **99.5%** | **7.65 ms** | **0.008 ms** | **0.389 ms** | **0.140 ms** | **3.87 ms** | **20.8 MB** |
