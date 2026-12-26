import { useState } from 'react';
import { Check } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { isSameChain, presetsFrom, RECOMMENDED_PRESET } from '@/lib/modelPresets';
import { readOwnChain, rememberOwnChain } from '@/lib/ownModelChain';
import { cn } from '@/lib/utils';

const OWN = 'own';

interface ModelPresetsProps {
  models: string[];
  // Everything the service lists.
  offered: string[];
  onChange: (models: string[]) => void;
}

/** Ready-made model lists for someone who doesn't know the models. The person's own list is always one of the choices: trying a preset never loses it, and no card appears above the rows while they are being edited. */
export function ModelPresets({ models, offered, onChange }: ModelPresetsProps) {
  // Chosen before anything was changed, when the list still matches a preset.
  const [makingOwn, setMakingOwn] = useState(false);
  const [remembered, setRemembered] = useState(readOwnChain);
  const presets = presetsFrom(offered);
  if (presets.length === 0) return null;

  const isPreset = (list: string[]) => presets.some((preset) => isSameChain(preset.models, list));
  const current = presets.find((preset) => isSameChain(preset.models, models));
  const isOwn = makingOwn || (current === undefined && models.length > 0);
  const choices = [...presets, { id: OWN, title: 'Your own', description: 'Pick the models and their order yourself.' }];

  function choose(id: string): void {
    if (id === OWN) {
      setMakingOwn(true);
      if (remembered.length > 0 && !isPreset(remembered)) onChange(remembered);
      return;
    }
    const preset = presets.find((other) => other.id === id);
    if (!preset) return;
    if (models.length > 0 && !isPreset(models)) {
      setRemembered(models);
      rememberOwnChain(models);
    }
    setMakingOwn(false);
    if (preset !== current) onChange(preset.models);
  }

  return (
    <ToggleGroup.Root
      type="single"
      value={isOwn ? OWN : (current?.id ?? '')}
      aria-label="Ready-made lists"
      // Pressing the current choice again would clear it.
      onValueChange={(id) => id !== '' && choose(id)}
      className="-mx-2 mt-3 grid gap-2 sm:grid-cols-2"
    >
      {choices.map(({ id, title, description }) => (
        <ToggleGroup.Item
          key={id}
          value={id}
          className="group/preset flex cursor-pointer sm:last:odd:col-span-2 items-start gap-3 rounded-2xl border border-foreground/10 px-3.5 py-3 text-left outline-none select-none hover:bg-foreground/3 focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=on]:border-foreground/70 data-[state=on]:bg-background"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 font-medium leading-6">
              {title}
              {id === RECOMMENDED_PRESET && <span className="rounded-full bg-foreground/8 px-2 text-xs leading-5 font-medium text-foreground/80">Recommended</span>}
            </span>
            <span className="mt-0.5 block text-sm text-foreground/70">{description}</span>
          </span>
          <span
            aria-hidden="true"
            className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-foreground/20', 'group-data-[state=on]/preset:border-foreground group-data-[state=on]/preset:bg-foreground group-data-[state=on]/preset:text-background')}
          >
            <Check className="hidden size-3 stroke-[3.4] group-data-[state=on]/preset:block" />
          </span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
