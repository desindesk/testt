# Performance

## The page with many files

Measured in Chromium on this Linux computer with the development server, middle of three rounds. The answer of the server was made up with 100, 1,000 and 10,000 files in folders up to twelve deep. The times include the wait of the test tool, and the first line also the first start.

| Files | Shown after | Tiles | Search | Choose one | Choose all | Rows drawn | Memory |
|---|---|---|---|---|---|---|---|
| 100 | 2191 ms | 791 ms | 533 ms | 117 ms | 940 ms | 113 | 148 MB |
| 1,000 | 1219 ms | 137 ms | 344 ms | 323 ms | 406 ms | 36 | 148 MB |
| 10,000 | 1889 ms | 179 ms | 1040 ms | 1008 ms | 399 ms | 36 | 148 MB |

At 10,000 files only 36 rows are in the page. The rest is drawn while scrolling.

## The desktop app with real files

Production files in Electron on Linux, Local Disk.

| Files in one folder | Read from the disk and shown | Folder opened |
|---|---|---|
| 700 | 1.9 s | 187 ms |
| 9,000 | 6.8 s | 204 ms |

Before the fix in this work, 9,000 files took 12.9 s. One run each, so small differences mean nothing.

A network drive is slower than a local disk and was not measured. Long lists of Projects are drawn in full.
