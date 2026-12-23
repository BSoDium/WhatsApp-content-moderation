import { Activity, FileText, Settings, type LucideIcon } from 'lucide-react';
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group';
import type { PanelName } from '@/lib/urlState';

interface PanelToolbarProps {
  // Clear glass needs content passing behind it to bend; in the flat desktop header it would read as a grey pill, so it is tinted there.
  floating: boolean;
  onOpenPanel: (panel: PanelName) => void;
}

// The kit's 0.6 lets contact names show through strongly enough to compete with the labels.
const FLOATING_TINT = 0.82;

const PANELS: { name: PanelName; label: string; icon: LucideIcon }[] = [
  { name: 'settings', label: 'Settings', icon: Settings },
  { name: 'policy', label: 'Policy', icon: FileText },
  { name: 'activity', label: 'Activity', icon: Activity },
];

export function PanelToolbar({ floating, onOpenPanel }: PanelToolbarProps) {
  return (
    <GlassButtonGroup
      aria-label="Control panels"
      size={floating ? 'lg' : 'md'}
      material={floating ? 'clear' : 'tinted'}
      tint={FLOATING_TINT}
      className={floating ? '' : 'border border-border bg-card text-card-foreground dark:bg-secondary'}
    >
      {PANELS.map(({ name, label, icon: Icon }) => (
        <GlassButtonGroupItem key={name} className="max-[374px]:px-2.5" onClick={() => onOpenPanel(name)}>
          <Icon aria-hidden="true" />
          {label}
        </GlassButtonGroupItem>
      ))}
    </GlassButtonGroup>
  );
}
