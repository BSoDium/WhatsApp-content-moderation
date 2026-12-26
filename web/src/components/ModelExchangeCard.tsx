import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { answerFields, exchangeSummary, splitRequest } from '@/lib/modelExchange';
import type { ClassifierExchange } from '@/lib/types';
import { useDisclosure } from '@/lib/useDisclosure';
import { cn } from '@/lib/utils';
import { FieldNote } from './FieldNote';
import { Rows } from './RowGroup';

const PURPOSE_TITLES: Record<ClassifierExchange['purpose'], string> = {
  verdict: 'Verdict',
  contact_rule: 'Check against the contact’s rules',
  feedback: 'Comparison with your feedback',
};
const FAILED_TITLE = 'Failed attempt';

// Until `useDisclosure` takes over, in the same frame. Constant, so a re-render doesn't put it back.
const INITIAL_STYLE = { height: 0 };

function Part({ title, initiallyOpen, children }: { title: string; initiallyOpen?: boolean; children: ReactNode }) {
  const { open, rendered, contentRef, toggle } = useDisclosure(initiallyOpen);
  const contentId = useId();

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={rendered ? contentId : undefined}
        onClick={toggle}
        className="group/part flex w-full items-center justify-between gap-4 rounded-lg py-2.5 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {title}
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground/8 transition-colors group-hover/part:bg-foreground/12">
          <ChevronDown className={cn('size-4 transition-transform duration-450 motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
        </span>
      </button>
      {rendered && (
        <div ref={contentRef} id={contentId} inert={!open} style={INITIAL_STYLE}>
          <div className="pt-0.5 pb-4">{children}</div>
        </div>
      )}
    </div>
  );
}

/** Text of a prompt, word for word. Its headings stand out, so that a long one can be skimmed. */
function PromptText({ children }: { children: string }) {
  return (
    <p className="leading-5 wrap-anywhere whitespace-pre-wrap text-foreground/80">
      {children.split('\n').map((line, i) => (
        <span key={i} className={line.startsWith('#') ? 'font-medium text-foreground' : undefined}>
          {i > 0 && '\n'}
          {line}
        </span>
      ))}
    </p>
  );
}

function Answer({ reply }: { reply: string }) {
  const fields = answerFields(reply);
  if (!fields) return <PromptText>{reply}</PromptText>;
  return (
    <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 leading-5">
      {fields.map(({ name, value }) => (
        <div key={name} className="col-span-2 grid grid-cols-subgrid">
          <dt className="text-group-muted-foreground">{name}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One request to the model: its answer first, then everything it was sent. */
export function ModelExchangeCard({ exchange }: { exchange: ClassifierExchange }) {
  const { purpose, request, reply, reasoning, error } = exchange;
  const { instructions, conversation, settings } = splitRequest(request);
  const title = error ? FAILED_TITLE : PURPOSE_TITLES[purpose];

  return (
    <section aria-label={title}>
      <div className="px-4 pb-2">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-xs wrap-anywhere text-muted-foreground">{exchangeSummary(exchange)}</p>
      </div>
      <div className="rounded-2xl bg-group px-4">
        <Rows>
          {error && (
            <div className="py-3">
              <FieldNote tone="error">{error}</FieldNote>
            </div>
          )}
          {reply !== null && (
            <Part title="Answer" initiallyOpen>
              <Answer reply={reply} />
            </Part>
          )}
          {reasoning && (
            <Part title="Reasoning">
              <PromptText>{reasoning}</PromptText>
            </Part>
          )}
          <Part title="Conversation sent" initiallyOpen>
            <PromptText>{conversation}</PromptText>
          </Part>
          {instructions && (
            <Part title="Instructions sent, with your policy">
              <PromptText>{instructions}</PromptText>
            </Part>
          )}
          <Part title="Answer format and options">
            <pre className="font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap text-foreground/80">{JSON.stringify(settings, null, 2)}</pre>
          </Part>
        </Rows>
      </div>
    </section>
  );
}
