import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { ACTIVITY_ROW, MESSAGE_CELL, NARROW_ONLY, WIDE_CELL } from '@/lib/activityLayout';
import { cn } from '@/lib/utils';

const ROW_COUNT = 6;
const FILL = 'bg-foreground/10';

function ActivityRowSkeleton() {
  return (
    <TableRow className={ACTIVITY_ROW} aria-hidden="true">
      <TableCell className={WIDE_CELL}>
        <Skeleton className={cn('my-1 h-3 w-24', FILL)} />
      </TableCell>
      <TableCell className={WIDE_CELL}>
        <Skeleton className={cn('my-0.5 h-4 w-20', FILL)} />
      </TableCell>
      <TableCell className={WIDE_CELL}>
        <Skeleton className={cn('h-5 w-16 rounded-full', FILL)} />
      </TableCell>
      <TableCell className={WIDE_CELL}>
        <Skeleton className={cn('my-1 h-3 w-20', FILL)} />
      </TableCell>
      <TableCell className={MESSAGE_CELL}>
        <Skeleton className={cn('mt-0.5 mb-1.5 h-4 w-32', FILL, NARROW_ONLY)} />
        <Skeleton className={cn('my-0.5 h-4 w-3/4', FILL)} />
        <Skeleton className={cn('mt-1 h-3 w-1/2', FILL)} />
        <Skeleton className={cn('mt-2.5 h-5 w-16 rounded-full', FILL, NARROW_ONLY)} />
      </TableCell>
    </TableRow>
  );
}

export function ActivityRowSkeletons() {
  return Array.from({ length: ROW_COUNT }, (_, i) => <ActivityRowSkeleton key={i} />);
}
