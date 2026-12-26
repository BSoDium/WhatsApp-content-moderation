import { ShieldAlert } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { PillSubtitle } from './PillSubtitle';
import { TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { cn } from '@/lib/utils';

// Stands in for SignedInUser when the app is open to anyone on the network: same footprint, in the warning tone.
export function DirectConnection({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-center', TITLE_BAR_MORPH, compact ? 'gap-2' : 'gap-2.5')}>
      <Avatar size="lg" className={cn('shrink-0', TITLE_BAR_MORPH, compact ? 'data-[size=lg]:size-8' : 'lg:size-9')}>
        <AvatarFallback className="bg-warning/15 text-warning">
          <ShieldAlert className={compact ? 'size-4' : 'size-5'} aria-hidden="true" />
        </AvatarFallback>
      </Avatar>
      <span className={cn('hidden min-w-0 text-left leading-tight lg:block', compact ? 'lg:@max-[35rem]/header:hidden' : 'lg:@max-[29rem]/header:hidden')}>
        <span className="block truncate text-sm font-medium">Direct connection</span>
        <PillSubtitle collapsed={compact} className="text-orange-700 dark:text-warning">Not access-restricted</PillSubtitle>
      </span>
    </span>
  );
}
