import { ShieldAlert } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

// Stands in for SignedInUser when the app is open to anyone on the network: same footprint, in the warning tone.
export function DirectConnection({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-center', compact ? 'gap-2' : 'gap-2.5')}>
      <Avatar size={compact ? 'sm' : 'lg'} className={compact ? undefined : 'lg:size-9'}>
        <AvatarFallback className="bg-warning/15 text-warning">
          <ShieldAlert className={compact ? 'size-3.5' : 'size-5'} aria-hidden="true" />
        </AvatarFallback>
      </Avatar>
      <span className="hidden min-w-0 text-left leading-tight lg:block lg:@max-[29rem]/header:hidden">
        <span className={cn('block truncate font-medium', compact ? 'text-[13px]' : 'text-sm')}>Direct connection</span>
        {!compact && <span className="block truncate text-xs font-normal text-orange-700 dark:text-warning">Not access-restricted</span>}
      </span>
    </span>
  );
}
