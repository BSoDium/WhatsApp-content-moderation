import { ShieldQuestionMark } from 'lucide-react';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { CopyPill } from './CopyPill';

const ALLOW_SELF_SETTING = 'TEST_ALLOW_SELF: "1"';

export function SelfModerationNotice() {
  return (
    <Empty className="gap-10">
      <EmptyHeader>
        <EmptyMedia className="mb-4 size-20 rounded-[1.375rem] bg-group text-muted-foreground">
          <ShieldQuestionMark className="size-9" aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="text-2xl font-semibold">You don't want to moderate yourself, do you?</EmptyTitle>
        <EmptyDescription className="text-base">I'm just software. If you want better self-control, you'll need therapy, not a WhatsApp service.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="gap-3">
        <CopyPill text={ALLOW_SELF_SETTING} label="Copy setting" />
        <p className="max-w-72 text-xs/relaxed text-muted-foreground">
          To test on your own messages, add this under <code className="font-mono">environment</code> in <code className="font-mono">compose.yml</code>.
        </p>
      </EmptyContent>
    </Empty>
  );
}
