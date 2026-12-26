import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody } from '@/components/ui/table';
import { outlineSettings } from '@/lib/settingsLayout';
import { cn } from '@/lib/utils';
import { ActivityRowSkeletons } from './ActivityRowSkeletons';

const FILL = 'bg-foreground/10';
const SETTINGS_COLUMNS = outlineSettings();
const RULE_LINE_WIDTHS = ['w-2/5', 'w-3/5', 'w-1/2', 'w-1/4', 'w-3/5', 'w-2/5', 'w-1/2'];

// Most descriptions wrap once at the page's final width.
function SettingGhost({ lines = 2 }: { lines?: 1 | 2 }) {
  return (
    <div className="flex items-start justify-between gap-6 border-t py-3.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <Skeleton className={cn('my-1 h-4 w-2/5', FILL)} />
        <Skeleton className={cn('mt-2.5 h-3 w-4/5', FILL)} />
        {lines === 2 && <Skeleton className={cn('my-2 h-3 w-1/2', FILL)} />}
      </div>
      <Skeleton className={cn('h-6 w-14 shrink-0 rounded-full', FILL)} />
    </div>
  );
}

function SettingsGroupGhost({ rows }: { rows: number }) {
  return (
    <div>
      <Skeleton className={cn('mx-4 mt-1 mb-3 h-4 w-28', FILL)} />
      <div className="rounded-2xl bg-group px-4">
        {Array.from({ length: rows }, (_, i) => (
          <SettingGhost key={i} />
        ))}
      </div>
    </div>
  );
}

/** Its columns go by the window, not by its own width, so that they don't change halfway: only from 1400 px (`WIDE_VIEWPORT_MIN_PX`) does the page end up wide enough for two. */
export function SettingsGhost() {
  return (
    <div className="grid items-start gap-6 min-[1400px]:grid-cols-2 min-[1400px]:gap-3">
      {SETTINGS_COLUMNS.map((groups, column) => (
        <div key={column} className="flex min-w-0 flex-col gap-6">
          {groups.map((rows, i) => (
            <SettingsGroupGhost key={i} rows={rows} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PolicyGhost() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex h-96 min-h-[50vh] flex-col gap-3 rounded-2xl bg-group p-4">
        {RULE_LINE_WIDTHS.map((width, i) => (
          <Skeleton key={i} className={cn('h-3.5', width, FILL)} />
        ))}
      </div>
      <Skeleton className="h-9 w-18 self-end rounded-full bg-group" />
      <div className="rounded-2xl bg-group px-4">
        <SettingGhost lines={1} />
      </div>
    </div>
  );
}

/** The rows choose between a table and stacked lines by their container, so that is as wide as the page ends up, and they don't switch halfway. */
export function MessagesGhost() {
  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-44 bg-group" />
        <Skeleton className="h-8 w-32 bg-group" />
        <Skeleton className="h-8 flex-1 bg-group" />
      </div>
      <div className="[--ghost-width:100cqw]">
        <div className="@container w-[calc(var(--page-width,100cqw+4rem)-4rem)]">
          <div className="w-(--ghost-width) overflow-hidden rounded-2xl bg-group">
            <Table className="table-fixed">
              <TableBody>
                <ActivityRowSkeletons />
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
}
