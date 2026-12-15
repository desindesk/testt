# Performance before and after

Medians of 6 alternating rounds in headless Chromium on this PC, with 150 files. "Before" is the web build from the 13:21 package, made before the adaptive work. Raw samples: `performance-samples.json`. Measured before the final Escape fix, which does not affect these paths.

| Measure | Before | After |
|---|---|---|
| Startup to Home | 242 ms | 237 ms |
| Open Profile menu | 56 ms | 57 ms |
| Switch Theme | not available | 57 ms |
| Open Project | 248 ms | 304 ms |
| Open Stage picker | 108 ms | 103 ms |
| Create a Stage | not available | 84 ms |
| Six window resizes, main-thread work | 260 ms | 230 ms |
| Scroll 60 frames, main-thread work | 455 ms | 575 ms |
| Idle Home for 8 s, with suggestions rotating | 21 ms | 22 ms |
| Memory after cleanup | 18.6 MB | 19.2 MB |

**Two measures are slower.** Scrolling uses about 2 ms more per frame, about 9.6 ms in total, which still fits a 60 Hz frame. Part of it was already in the inherited work and part is the one-line clipping of long Stage names. Opening a Project varied from 13 to 56 ms slower between runs. Neither was optimised further.

Process-level CPU and memory for the Windows app: NOT RUN.
