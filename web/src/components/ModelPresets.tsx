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

/** Ready-made model lists for someone who doesn't know the models. A list made by hand stays one of the choices, so trying a preset never loses it. */
export function ModelPresets({ models, offered, onChange }: ModelPresetsProps) {
  const [remembered, setRemembered] = useState(readOwnChain);
  const presets = presetsFrom(offered);
  if (presets.length === 0) return null;

  const current = presets.find((preset) => isSameChain(preset.models, models));
  const isOwn = current === undefined && models.length > 0;
  const own = isOwn ? models : remembered;
  const hasOwn = own.length > 0 && !presets.some((preset) => isSameChain(preset.models, own));
  const choices = hasOwn ? [...presets, { id: OWN, title: 'Your own', description: 'The list you put together yourself.', models: own }] : presets;

  function choose(id: string): void {
    const choice = choices.find((other) => other.id === id);
    if (!choice) return;
    if (isOwn) {
      setRemembered(models);
      rememberOwnChain(models);
    }
    onChange(choice.models);
  }

  return (
    <ToggleGroup.Root
      type="single"
      value={current?.id ?? (isOwn ? OWN : '')}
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
