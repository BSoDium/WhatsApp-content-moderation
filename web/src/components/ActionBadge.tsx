import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { actionMeta, RESTORED_META, RESTORING_META } from '@/lib/activity';
import type { AuditAction, FeedbackUndo } from '@/lib/types';

interface ActionBadgeProps {
  action: AuditAction;
  flagged?: boolean | null;
  undo?: FeedbackUndo | null;
}

export function ActionBadge({ action, flagged, undo }: ActionBadgeProps) {
  const meta = undo ? (undo.messageRestored === 'pending' ? RESTORING_META : RESTORED_META) : actionMeta(action, flagged);
  return (
    <Badge variant={meta.badgeVariant} className={cn('max-w-full shrink', meta.className)} title={meta.description ? `${meta.label} — ${meta.description}` : meta.label}>
      <span className="truncate">{meta.label}</span>
    </Badge>
  );
}
