# ENGINE ARCHITECTURE REVIEW

**Keep the current renderer for the next iteration.** Editable inputs, native media controls and accessible focus already live in DOM cards. The existing spatial index and viewport culling remove much off-screen work. The next decision depends on measured input latency and image decode costs in the actual browser.

|Approach|Best use|Cost or decision trigger|
|---|---|---|
|Current DOM + spatial index|Interactive text, tasks, controls and selection|Index rebuild depends on canvas item identity. Inspect drag and text-update traces for rebuilds.|
|Viewport virtualisation|Already implemented for cards, with overscan|Test items entering during pan, retaining a focused editor and selection beyond the viewport. Dense overlap can defeat culling.|
|Thumbnail cache and lazy loading|Reduce decoded pixels and network payload|Cache only authorised previews. Evict at revocation and scope by identity.|
|Hybrid|Retain DOM editors and move passive drawings/connectors to a canvas layer if profiles justify it|Maintain accessible object navigation and a common coordinate transform.|
|Canvas only|Many simple primitives|Text editing, IME, hit testing and assistive technology become separate implementations. Evidence does not justify migration.|
|WebGL|Dense graphics when paint is the measured bottleneck|Texture memory, driver variability and context recovery raise platform cost.|
|Worker|Expensive thumbnail or geometry jobs with measurable main-thread impact|Transfer and cancellation can dominate small jobs. Start with profiling.|

A 5,000-item index query cannot establish a 5,000-image working set. Use a real mixed Board, cold and warm asset caches, and both integrated graphics and a low-memory device before setting supported limits.

