# 08 — Engine Architecture

Shared engines: `board-engine.ts` (spatial index, viewport culling, smart snap, align, distribute, Smart Arrange, normalize), `boardAutosave.ts` (debounced queue + durable flush), `imagePalette.ts` (colour extraction), `VisualBoardStudio.tsx` & `VisualBoardCardRenderer.tsx`.