import { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { PillButton } from '@/components/PillButton';
import { Badge } from '@/components/ui/badge';

const REPOSITORY_URL = 'https://github.com/BSoDium/WhatsApp-curtain';
const HIDE_PARAM = 'hideBanner';

export function DemoBanner() {
  const [dismissed, setDismissed] = useState(() => new URLSearchParams(window.location.search).has(HIDE_PARAM));
  if (dismissed) return null;

  return (
    <div role="note" className="pointer-events-none fixed inset-x-0 bottom-(--floating-bottom) z-50 flex justify-center px-4">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-border bg-popover py-1.5 pr-1.5 pl-3 text-sm text-popover-foreground shadow-lg">
        <Badge variant="secondary">Live demo</Badge>
        <span className="min-w-0 truncate">Every name, message and number here is fake, and it resets on reload.</span>
        <PillButton asChild>
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
            Source
            <ArrowUpRight aria-hidden="true" />
          </a>
        </PillButton>
        <PillButton size="icon-sm" className="px-0" aria-label="Dismiss" onClick={() => setDismissed(true)}>
          <X />
        </PillButton>
      </div>
    </div>
  );
}
