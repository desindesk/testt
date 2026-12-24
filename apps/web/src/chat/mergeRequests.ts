/** Runs once shortly after a burst of calls, never twice at the same time, and again if called while running. */
export function mergeRequests(run: () => Promise<void>, delayMs: number): () => void {
  let timer: number | undefined;
  let running = false;
  let again = false;
  const trigger = () => {
    if (running) { again = true; return; }
    if (timer !== undefined) return;
    timer = window.setTimeout(() => {
      timer = undefined;
      running = true;
      void run().catch(() => undefined).finally(() => {
        running = false;
        if (again) { again = false; trigger(); }
      });
    }, delayMs);
  };
  return trigger;
}
