import { useRef, useState, type ComponentProps } from 'react';
import { Plus } from 'lucide-react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { FLOATING_SURFACE } from '@/lib/floatingCard';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { cn } from '@/lib/utils';
import { ModelChoices } from './ModelChoices';
import { PillButton } from './PillButton';

const PHONE_QUERY = '(max-width: 639px)';

type Box = Record<'top' | 'left' | 'width' | 'height', number>;

/** The button that adds models to the chain, and what it opens: a sheet on a phone, a popover elsewhere. It stays open, so several can be added in one go. */
export function ModelPicker(props: ComponentProps<typeof ModelChoices>) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Box>();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const title = props.chosen.length === 0 ? 'Add a model' : 'Add models';

  function openPicker(): void {
    const button = buttonRef.current;
    if (button) setAnchor({ top: button.offsetTop, left: button.offsetLeft, width: button.offsetWidth, height: button.offsetHeight });
    setOpen(true);
  }

  const button = (
    <PillButton ref={buttonRef} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? setOpen(false) : openPicker())}>
      <Plus aria-hidden="true" />
      {title}
    </PillButton>
  );

  if (isPhone) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        {button}
        {/* One height for every search, or it would shrink and grow while in use. */}
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 rounded-t-3xl data-[side=bottom]:h-[85dvh]" onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={() => buttonRef.current?.focus()}>
          <div className="flex items-center justify-between gap-4 pt-4 pr-3 pl-6">
            <SheetTitle className="text-lg font-semibold">Add models</SheetTitle>
            <SheetClose asChild>
              <PillButton className="h-9 px-4">Done</PillButton>
            </SheetClose>
          </div>
          <SheetDescription className="px-6">Tap them in the order they should be asked.</SheetDescription>
          <ModelChoices {...props} />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {button}
      {/* Where the button was when it was pressed: each added model pushes the button down, and would take the popover along. */}
      <PopoverAnchor className="pointer-events-none absolute" style={anchor} />
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label="Add models"
        className={cn('h-96 max-h-(--radix-popover-content-available-height) w-90 gap-0 overflow-hidden rounded-3xl p-0', FLOATING_SURFACE)}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          buttonRef.current?.focus();
        }}
        // The button closes it by itself. Closing here as well would let its click open it again.
        onInteractOutside={(event) => buttonRef.current?.contains(event.target as Node) && event.preventDefault()}
      >
        <ModelChoices {...props} />
      </PopoverContent>
    </Popover>
  );
}
