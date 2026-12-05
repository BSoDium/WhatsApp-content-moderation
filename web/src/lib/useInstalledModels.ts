import { useEffect, useState } from 'react';
import { apiFetch } from './api';

export interface InstalledModel {
  name: string;
  // null for a provider that doesn't report model sizes.
  sizeBytes: number | null;
}

// null means the provider could not be asked, so the model fields fall back to free text instead of an empty picker.
// providerKey changes whenever the provider settings do, so the list follows the provider being edited.
export function useInstalledModels({ open, providerKey = '' }: { open: boolean; providerKey?: string }): InstalledModel[] | null {
  const [models, setModels] = useState<InstalledModel[] | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    apiFetch<{ models: InstalledModel[] }>('/api/ollama/models')
      .then((result) => !cancelled && setModels(result.models))
      .catch(() => !cancelled && setModels(null));
    return () => {
      cancelled = true;
    };
  }, [open, providerKey]);

  return models;
}
