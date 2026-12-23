import { Eye } from 'lucide-react';
import { Notice } from './Notice';

interface ShadowModeBannerProps {
  onOpenSettings: () => void;
}

// Persistent and not dismissible: shadow mode silently disables every action. It leads to the switch rather than flipping it, because turning it off starts deleting and blocking at once.
export function ShadowModeBanner({ onOpenSettings }: ShadowModeBannerProps) {
  return (
    <Notice tone="caution" icon={Eye} title="Shadow mode is on" link={{ destination: 'open Settings', onOpen: onOpenSettings }}>
      Nothing is deleted, warned about or blocked. Turn it off in Settings once the activity log looks right.
    </Notice>
  );
}
