import type { CreativeWorkDesktopApi, ExecutedFileActionResult } from '@cwos/desktop-contracts';

type Action = Parameters<CreativeWorkDesktopApi['prepareFileAction']>[0];

/**
 * One real change in storage. It resolves only when the desktop app confirmed it, because an action that was skipped,
 * stopped or left half done answers normally, and the screen must never call that done.
 */
export async function runFileAction(bridge: Pick<CreativeWorkDesktopApi, 'prepareFileAction' | 'executeFileAction'>, action: Action): Promise<ExecutedFileActionResult> {
  const prepared = await bridge.prepareFileAction(action);
  const result = await bridge.executeFileAction({ preparedActionId: prepared.preparedActionId, confirmationId: prepared.confirmationId });
  if (result.state === 'confirmed') return result;
  throw new Error(result.state === 'cancelled' ? 'Skipped, because this name is already used there.'
    : result.state === 'partial_requires_review' ? 'The copy was made, but the original is still there too. Check both, then delete the one you do not need.'
      : result.state === 'uncertain' || result.state === 'needs_reconciliation' ? 'It is not certain that this finished. Look in the folder before you try again.'
        : 'Your storage did not allow this. Nothing was changed.');
}
