import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { exchangeSummary, readableReply, splitRequest } from '@/lib/modelExchange';
import type { ClassifierExchange } from '@/lib/types';
import { FieldNote } from './FieldNote';

const PURPOSE_TITLES: Record<ClassifierExchange['purpose'], string> = {
  verdict: 'Verdict',
  contact_rule: 'Check against the contact’s rules',
  feedback: 'Comparison with your feedback',
};

function Part({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/part">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-sm font-medium outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-2.5 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 text-group-muted-foreground transition-transform group-open/part:rotate-90" aria-hidden="true" />
        {title}
      </summary>
      <pre className="mt-1 mb-2 rounded-lg bg-background p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap">{children}</pre>
    </details>
  );
}

/** One request to the model: its answer first, then everything it was sent. */
export function ModelExchangeCard({ exchange }: { exchange: ClassifierExchange }) {
  const { purpose, request, reply, reasoning, error } = exchange;
  const { instructions, conversation, settings } = splitRequest(request);

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-group p-4">
      <div>
        <h3 className="font-semibold">{PURPOSE_TITLES[purpose]}</h3>
        <p className="text-xs break-words text-group-muted-foreground">{exchangeSummary(exchange)}</p>
      </div>
      {error && <FieldNote tone="error">{error}</FieldNote>}
      <div>
        {reply !== null && (
          <Part title="Answer" open>
            {readableReply(reply)}
          </Part>
        )}
        {reasoning && <Part title="Reasoning">{reasoning}</Part>}
        <Part title="Conversation sent" open>
          {conversation}
        </Part>
        {instructions && <Part title="Instructions sent, with your policy">{instructions}</Part>}
        <Part title="Answer format and options">{JSON.stringify(settings, null, 2)}</Part>
      </div>
    </section>
  );
}
