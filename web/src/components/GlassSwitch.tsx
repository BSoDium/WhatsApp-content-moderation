import { useRef, useState } from 'react';
import { Switch as GlassControl } from '@/components/liquid-glass/controls/Switch';
import { getGlassEngine } from '@/components/liquid-glass/engine';
import { Switch } from '@/components/ui/switch';
import { CSS_SWITCH_LOOK } from '@/lib/cssSwitchLook';
import { useSolidGlass } from '@/lib/solidGlass';

interface GlassSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void | Promise<unknown>;
}

// The kit's switch takes a literal colour, not a CSS variable: this is Tailwind's emerald-500, the app's "active" accent.
const ON_COLOR = '#10b981';

/**
 * The kit's switch flips itself on press and only follows `checked` when that
 * prop changes, so a rejected save would leave it showing a state the server
 * never accepted. The requested value is held here until the save settles,
 * then dropped, which moves the switch back if `checked` never followed.
 *
 * A press during a save is sent once that save settles, so the last one wins.
 */
export function GlassSwitch({ label, checked, disabled, onCheckedChange }: GlassSwitchProps) {
  const solid = useSolidGlass();
  const [requested, setRequested] = useState<boolean | null>(null);
  const latest = useRef(checked);
  const saving = useRef(false);

  async function handleChange(next: boolean): Promise<void> {
    latest.current = next;
    setRequested(next);
    if (saving.current) return;
    saving.current = true;
    try {
      let sent: boolean;
      do {
        sent = latest.current;
        await onCheckedChange(sent);
      } while (latest.current !== sent);
    } finally {
      saving.current = false;
      setRequested(null);
    }
  }

  // Callers disable the control while they save. The kit toggles on pointerup and waits for the click that follows; disabling in between swallows that click, and with it the next keyboard press.
  const locked = disabled && requested === null;

  return (
    <label className="inline-flex">
      <span className="sr-only">{label}</span>
      {/* Unlike the rest of the kit, its switch has no CSS look: without WebGL2, or with the glass turned off, it would be an invisible control. */}
      {getGlassEngine() && !solid ? (
        <GlassControl label="" size="sm" color={ON_COLOR} checked={requested ?? checked} disabled={locked} onChange={handleChange} />
      ) : (
        <Switch className={CSS_SWITCH_LOOK} checked={requested ?? checked} disabled={locked} onCheckedChange={handleChange} />
      )}
    </label>
  );
}
