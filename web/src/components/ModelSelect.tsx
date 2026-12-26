import type { InstalledModel } from '@/lib/useInstalledModels';
import { GlassSelect } from './GlassSelect';

// Empty stands for "nothing chosen" in a select, so "inherit the classifier model" travels as this sentinel.
const INHERIT = '__inherit__';
const BYTES_PER_GB = 1024 ** 3;

interface ModelSelectProps {
  label: string;
  value: string;
  models: InstalledModel[];
  inheritsClassifier: boolean;
  disabled?: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
}

function formatSize(bytes: number): string {
  return `${(bytes / BYTES_PER_GB).toFixed(1)} GB`;
}

export function ModelSelect({ label, value, models, inheritsClassifier, disabled, describedBy, onChange }: ModelSelectProps) {
  const isMissing = value !== '' && !models.some((model) => model.name === value);
  const options = [
    ...(inheritsClassifier ? [{ value: INHERIT, label: 'Same as for checking' }] : []),
    ...(isMissing ? [{ value, label: value, detail: 'Not installed' }] : []),
    ...models.map(({ name, sizeBytes }) => ({ value: name, label: name, detail: sizeBytes === null ? undefined : formatSize(sizeBytes) })),
  ];

  return (
    <GlassSelect
      label={label}
      value={value === '' && inheritsClassifier ? INHERIT : value}
      options={options}
      disabled={disabled}
      describedBy={describedBy}
      className="max-w-48 sm:max-w-56"
      onValueChange={(next) => onChange(next === INHERIT ? '' : next)}
    />
  );
}
