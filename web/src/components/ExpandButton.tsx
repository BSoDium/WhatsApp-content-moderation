import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ExpandButtonProps {
  expanded: boolean;
  onToggle: () => void;
  className?: string;
}

export function ExpandButton({ expanded, onToggle, className }: ExpandButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className={cn('relative shrink-0 rounded-full text-muted-foreground after:absolute after:-inset-x-0.5 after:-inset-y-2 pointer-coarse:after:-inset-[9px]', className)}
      aria-expanded={expanded}
      aria-label={expanded ? 'Show less' : 'Show full message'}
      onClick={onToggle}
    >
      <ChevronDown className={cn('transition-transform duration-350', expanded && 'rotate-180')} aria-hidden="true" />
    </Button>
  );
}
