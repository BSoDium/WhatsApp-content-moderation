import { Switch as GlassControl } from '@/components/liquid-glass/controls/Switch';
import { getGlassEngine } from '@/components/liquid-glass/engine';
import { Switch } from '@/components/ui/switch';
import { CSS_SWITCH_LOOK } from '@/lib/cssSwitchLook';
import { useSolidGlass } from '@/lib/solidGlass';
import { SWITCH_ON_COLOR } from '@/lib/switchShape';
import { useRequestedChecked } from '@/lib/useRequestedChecked';

interface GlassSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void | Promise<unknown>;
}

/**
 * The kit's switch flips itself on press and only follows `checked` when that
 * prop changes, so a rejected save would leave it showing a state the server
 * never accepted. `useRequestedChecked` moves it back.
 */
export function GlassSwitch({ label, checked, disabled, onCheckedChange }: GlassSwitchProps) {
  const solid = useSolidGlass();
  const { shown, saving, request } = useRequestedChecked(checked, onCheckedChange);

  // Callers disable the control while they save. The kit toggles on pointerup and waits for the click that follows; disabling in between swallows that click, and with it the next keyboard press.
  const locked = disabled && !saving;

  return (
    <label className="inline-flex">
      <span className="sr-only">{label}</span>
      {/* Unlike the rest of the kit, its switch has no CSS look: without WebGL2, or with the glass turned off, it would be an invisible control. */}
      {getGlassEngine() && !solid ? (
        <GlassControl label="" size="sm" color={SWITCH_ON_COLOR} checked={shown} disabled={locked} onChange={request} />
      ) : (
        <Switch className={CSS_SWITCH_LOOK} checked={shown} disabled={locked} onCheckedChange={request} />
      )}
    </label>
  );
}
