# Performance

Two production builds against the same server, with 300 files in one Project. Four measured rounds in turn, middle value. Measured in Chromium on this Linux container, so compare the two columns and not the numbers with other computers.

| Measured | Before (`fac2d0d`) | After | |
|---|---|---|---|
| Start to Home | 547 ms | 515 ms | |
| Open a Project with 300 files | 839 ms | 822 ms | |
| Open the Stage list | 379 ms | 370 ms | |
| Add a Stage | 340 ms | 396 ms | 56 ms slower |
| Open the account menu | 199 ms | 182 ms | |
| Resize the window | 545 ms | 576 ms | |
| Work while Home is idle, 8 s | 92 ms | 68 ms | |
| Memory | 61.5 MB | 51.3 MB | |
| Script, compressed | 609 KB | 639 KB | 5 % larger |
| Styles | 48 KB | 66 KB | |

The scroll number of the tool cannot be compared: the file list now scrolls inside its own area, so that its heading stays in view.

No page became clearly slower. The final build has small style changes made after this measurement.
