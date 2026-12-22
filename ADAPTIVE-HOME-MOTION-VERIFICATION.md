# Adaptive Home — Motion Verification Report

## Motion Configuration (`packages/ui/src/shell/adaptiveHomeMotion.ts`)
| Motion | Configured Duration | Easing | Status |
|---|---|---|---|
| Main opening transformation | 420ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Main closing transformation | 420ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Navigation movement | 420ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Composer movement | 420ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Navigation label movement | 380ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Organisation branding fade | 180ms | `ease-out` | PASS |
| Conversation content reveal | 220ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` | PASS |
| Neutral workspace divider | 200ms | `ease-out` | PASS |
| Navigation hover (max 2px lift) | 150ms | `ease` | PASS |
| Composer focus | 150ms | `ease` | PASS |
| Send button micro-motion (0.96 scale) | 120ms | `cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Search result card hover | 150ms | `ease` | PASS |
| Local theme transition | 200ms | `ease` | PASS |

## Runtime Profiling & Video Recordings
- Automated unit verification of motion constants and FLIP lifecycle: **PASS**
- Live 60fps profiling & slow-motion screen recordings: **NOT RUN** (deferred to manual UX acceptance per `AGENTS.md` Implementation Handover).
