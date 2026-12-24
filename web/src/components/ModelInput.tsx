import { useId } from 'react';
import { Input } from '@/components/ui/input';
import type { InstalledModel } from '@/lib/useInstalledModels';

interface ModelInputProps {
  value: string;
  models: InstalledModel[];
  label: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onCommit: () => void;
}

// Free text with suggestions rather than a closed picker: an API can list hundreds of models, and accept names it doesn't list, such as FreeLLMAPI's "auto:smart".
export function ModelInput({ value, models, label, placeholder, disabled, onChange, onCommit }: ModelInputProps) {
  const listId = useId();

  return (
    <>
      <Input
        value={value}
        list={listId}
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="none"
        className="w-56 bg-background"
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
      />
      <datalist id={listId}>
        {models.map((model) => (
          <option key={model.name} value={model.name} />
        ))}
      </datalist>
    </>
  );
}
