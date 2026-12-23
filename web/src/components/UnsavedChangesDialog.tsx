import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog';
import { PANEL_GLASS } from '@/lib/glassLook';

interface UnsavedChangesDialogProps {
  open: boolean;
  contactName: string;
  saving: boolean;
  onStay: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

const SAVE = 'save';
const DISCARD = 'discard';

export function UnsavedChangesDialog({ open, contactName, saving, onStay, onDiscard, onSave }: UnsavedChangesDialogProps) {
  // Every way out arrives here with the pressed button's value. `open` stays the parent's, so Save keeps the dialog up until the request settles.
  function handleOpenChange(next: boolean, returnValue: string | undefined) {
    // Dismissing mid-save can't cancel the request, and the captured target would still navigate, contradicting "Cancel".
    if (next || saving) return;
    if (returnValue === SAVE) onSave();
    else if (returnValue === DISCARD) onDiscard();
    else onStay();
  }

  return (
    <GlassDialog alert open={open} onOpenChange={(next, details) => handleOpenChange(next, details.returnValue)}>
      <GlassDialogContent {...PANEL_GLASS}>
        <GlassDialogTitle>Save the changes to {contactName}’s context?</GlassDialogTitle>
        <GlassDialogDescription>If you don’t, your edit to the moderation context will be lost.</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose disabled={saving}>Cancel</GlassDialogClose>
          <GlassDialogClose variant="destructive" value={DISCARD} disabled={saving}>
            Don’t Save
          </GlassDialogClose>
          <GlassDialogClose variant="solid" className="bg-primary! text-primary-foreground!" value={SAVE} disabled={saving} aria-busy={saving}>
            {saving ? 'Saving…' : 'Save'}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
