import { cn } from '@/lib/utils';
import type { SaveButtonState } from '@/lib/useSaveButton';
import { GlassActionPill } from './GlassActionPill';

const LABELS: Record<SaveButtonState, string> = { idle: 'Save', saving: 'Saving…', saved: 'Saved', error: 'Retry' };

interface SaveButtonProps {
  state: SaveButtonState;
  // Whether there is an edit worth sending.
  canSave: boolean;
  onClick: () => void;
}

/** Answers its own press, unlike the settings, which save by themselves and report to the save pill. */
export function SaveButton({ state, canSave, onClick }: SaveButtonProps) {
  const answering = state === 'saving' || (state === 'saved' && !canSave);
  return (
    <>
      <GlassActionPill disabled={answering || !canSave} aria-busy={state === 'saving'} onClick={onClick} className={cn(answering && 'disabled:opacity-100')}>
        {state === 'saved' && canSave ? LABELS.idle : LABELS[state]}
      </GlassActionPill>
      <span role="status" className="sr-only">
        {state === 'saved' ? LABELS.saved : ''}
      </span>
    </>
  );
}
