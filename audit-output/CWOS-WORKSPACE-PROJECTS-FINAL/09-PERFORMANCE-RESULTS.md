# Performance

## The page with many files

Measured in Chromium on this Linux computer, middle of three rounds, nothing else running. The server's answer was made up with 100, 1,000 and 10,000 files in folders up to twelve deep, some with Tamil names. The times include the wait of the test tool, and the first line also the first start.

| Files | Shown after | Gallery | Search | Choose one | Choose all | Rows drawn | Memory |
|---|---|---|---|---|---|---|---|
| 100 | 1604 ms | 535 ms | 840 ms | 75 ms | 918 ms | 113 | 139 MB |
| 1,000 | 1106 ms | 280 ms | 479 ms | 152 ms | 171 ms | 36 | 139 MB |
| 10,000 | 1737 ms | 547 ms | 957 ms | 1039 ms | 437 ms | 36 | 139 MB |

At 10,000 files only 36 rows are in the page. The Gallery time now includes opening the View menu.

## The desktop app with real files

Production files in Electron on Linux, Local Disk, one run each.

| Files in one folder | Read from the disk and shown | Folder opened |
|---|---|---|
| 700 | 1.8 s | 180 ms |
| 9,000 | 6.2 s | 159 ms |

Not measured: a network drive, a long list of Projects (it is drawn in full), and Windows.
