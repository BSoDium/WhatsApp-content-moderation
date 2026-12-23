import { ExternalLink } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { chatUrl, relativeTime } from '@/lib/contact';
import { ContactAvatar } from './ContactAvatar';
import type { Contact } from '@/lib/types';

/** Who the page is about. The whole block opens their conversation in WhatsApp, when their number is known. */
export function ContactChatLink({ contact }: { contact: Contact }) {
  const url = chatUrl(contact.id);
  const profile = (
    <>
      <ContactAvatar contact={contact} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold">{contact.name}</span>
        <span className="block truncate text-sm text-muted-foreground">{relativeTime(contact.lastMessageAt)}</span>
      </span>
    </>
  );

  if (!url) return <div className="flex min-w-0 flex-1 items-center gap-3">{profile}</div>;

  return (
    <a href={url} target="_blank" rel="noreferrer" className="group/chat @container flex min-w-0 flex-1 rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="flex min-w-0 flex-1 items-center gap-3">
        {profile}
        <span className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'rounded-full group-hover/chat:bg-foreground/10 @max-sm:size-9 @max-sm:p-0')}>
          <ExternalLink data-icon="inline-start" className="text-muted-foreground @max-sm:m-0" aria-hidden="true" />
          <span className="@max-sm:sr-only">Open in WhatsApp</span>
        </span>
      </span>
    </a>
  );
}
