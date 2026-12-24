import { useState } from 'react';
import { Command } from 'cmdk';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { InstalledModel } from '@/lib/useInstalledModels';

interface ModelPickerProps {
  value: string;
  models: InstalledModel[];
  label: string;
  describedBy?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

const ITEM_CLASS = 'flex cursor-default items-center gap-2 rounded-md px-1.5 py-1 select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0';

// Searchable, and takes a name it doesn't list: an API can offer hundreds of models, and accept some it leaves out, such as FreeLLMAPI's "auto:smart".
export function ModelPicker({ value, models, label, describedBy, disabled, onChange }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const typed = search.trim();
  const isUnlisted = typed !== '' && !models.some((model) => model.name === typed);

  function pick(name: string) {
    setOpen(false);
    if (name !== value) onChange(name);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setSearch('');
        setOpen(next);
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        aria-label={value === '' ? label : `${label}: ${value}`}
        aria-describedby={describedBy}
        className="flex h-8 w-48 items-center justify-between gap-1.5 rounded-lg border border-input bg-background pr-2 pl-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-56 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className={value === '' ? 'truncate text-muted-foreground' : 'truncate'}>{value || 'Choose a model'}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-(--radix-popover-content-available-width) p-0">
        <Command label={label}>
          <div className="flex items-center gap-2 border-b px-2.5">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="Search or type a name"
              spellCheck={false}
              autoCapitalize="none"
              className="h-9 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <Command.List className="max-h-64 overflow-y-auto p-1">
            {models.map(({ name }) => (
              <Command.Item key={name} value={name} className={ITEM_CLASS} onSelect={() => pick(name)}>
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                {name === value && <Check />}
              </Command.Item>
            ))}
            {isUnlisted && (
              <Command.Item forceMount value={typed} className={ITEM_CLASS} onSelect={() => pick(typed)}>
                <span className="min-w-0 wrap-anywhere">Use “{typed}”</span>
              </Command.Item>
            )}
            {models.length === 0 && !isUnlisted && <p className="px-1.5 py-1 text-muted-foreground">No models listed. Type the name.</p>}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
