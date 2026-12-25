import type { SaveFeedbackState } from '@/lib/saveFeedback';

interface SaveStatusProps {
  state: SaveFeedbackState;
  updateAvailable: boolean;
}

/** Reads out what `SaveToast` shows. Always mounted, and emptied while a save runs, so that a repeated "Saved" is read out again. */
export function SaveStatus({ state, updateAvailable }: SaveStatusProps) {
  return (
    <>
      <span role="status" className="sr-only">
        {state.phase === 'saved' && state.pending === 0 ? 'Saved' : ''}
      </span>
      {/* Apart from the pill, which comes back after each save and would be read out again. */}
      <span role="status" className="sr-only">
        {updateAvailable ? 'Update available' : ''}
      </span>
    </>
  );
}
