import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PillSubtitle } from './PillSubtitle';
import { colorFor, initialsFor } from '@/lib/contact';
import { TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { cn } from '@/lib/utils';
import type { SignedInUser as SignedInUserData } from '@/lib/types';

interface SignedInUserProps {
  user: SignedInUserData;
  // One line and a smaller picture, for an installed app's title bar. The window buttons take some of the row, so the name goes sooner.
  compact?: boolean;
}

export function SignedInUser({ user, compact = false }: SignedInUserProps) {
  const subtitle = user.tailnet ?? (user.name !== user.login ? user.login : null);

  return (
    <span className={cn('flex min-w-0 items-center', TITLE_BAR_MORPH, compact ? 'gap-2' : 'gap-2.5')}>
      <Avatar size="lg" className={cn('shrink-0', TITLE_BAR_MORPH, compact ? 'data-[size=lg]:size-8' : 'lg:size-9')}>
        {user.pictureUrl && <AvatarImage src={user.pictureUrl} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback style={{ backgroundColor: colorFor(user.login), color: '#fff' }}>{initialsFor(user.name)}</AvatarFallback>
      </Avatar>
      <span className={cn('hidden min-w-0 text-left leading-tight lg:block', compact ? 'lg:@max-[35rem]/header:hidden' : 'lg:@max-[29rem]/header:hidden')}>
        <span className="block truncate text-sm font-medium">{user.name}</span>
        {subtitle && <PillSubtitle collapsed={compact} className="text-muted-foreground">{subtitle}</PillSubtitle>}
      </span>
    </span>
  );
}

export function SignedInUserSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) return <Skeleton className="h-10 w-40 rounded-full" />;
  return (
    <span className="flex min-w-0 items-center gap-2.5 p-1.5 lg:-ml-1.5 lg:pr-3" aria-hidden="true">
      <Skeleton className="size-10 shrink-0 rounded-full lg:size-9" />
      <span className="hidden space-y-1.5 lg:block">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-3 w-40" />
      </span>
    </span>
  );
}
