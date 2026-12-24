import { useSyncExternalStore } from 'react';
import { saveFeedback, type SaveFailure, type SaveFeedbackState } from './saveFeedback';

export function useSaveFeedback(): SaveFeedbackState {
  return useSyncExternalStore(saveFeedback.subscribe, saveFeedback.getState);
}

export function useSaveFailure(key: string): SaveFailure | undefined {
  return useSyncExternalStore(saveFeedback.subscribe, () => saveFeedback.getState().failures.find((failure) => failure.key === key));
}
