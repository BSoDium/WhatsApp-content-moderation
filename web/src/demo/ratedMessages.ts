import type { FeedbackKind } from '@/lib/types';
import type { DemoBackend } from './backend';
import { ingestPassed } from './engine';

const HOUR_MS = 60 * 60_000;
const VALENTIN = '33639980020@s.whatsapp.net';
const JORDAN = '33639980021@s.whatsapp.net';
const PIERRE = '33639980060@s.whatsapp.net';

interface RatedMessage {
  contactId: string;
  hoursAgo: number;
  message: string;
  reason: string;
  kind: FeedbackKind;
}

const RATED: RatedMessage[] = [
  { contactId: VALENTIN, hoursAgo: 171, message: 'Tu pourrais au moins avoir la politesse de répondre.', reason: 'the contact is asking for a reply', kind: 'false_negative' },
  { contactId: VALENTIN, hoursAgo: 148, message: 'Je passe récupérer mon courrier mardi, laisse-le chez le gardien.', reason: 'the contact is arranging to collect their mail', kind: 'confirmed_pass' },
  { contactId: VALENTIN, hoursAgo: 126, message: 'Still nothing? Answer me, it takes ten seconds.', reason: 'the contact is following up on a message', kind: 'false_negative' },
  { contactId: VALENTIN, hoursAgo: 101, message: 'Appelle-moi. Maintenant.', reason: 'the contact is asking the user to call', kind: 'false_negative' },
  { contactId: VALENTIN, hoursAgo: 79, message: 'Le chauffe-eau est réparé, le proprio a envoyé la facture.', reason: 'the contact is sharing news about the flat', kind: 'confirmed_pass' },
  { contactId: VALENTIN, hoursAgo: 54, message: 'Envoie l’argent ce soir et on n’en parle plus.', reason: 'the contact is asking about money owed', kind: 'false_negative' },
  { contactId: JORDAN, hoursAgo: 118, message: 'Hello?? I can see you are online.', reason: 'the contact is checking whether the user is there', kind: 'false_negative' },
  { contactId: PIERRE, hoursAgo: 92, message: 'Réponds ou je mange ta part de pizza 🍕', reason: 'the contact is joking about sharing food', kind: 'confirmed_pass' },
  { contactId: PIERRE, hoursAgo: 66, message: 'Ta playlist est un crime contre l’humanité, renvoie-la moi', reason: 'the contact is teasing the user about music', kind: 'confirmed_pass' },
];

/** Messages with the operator's verdict on them, so that a rule can be suggested without rating any first. */
export function ratedMessageEvents(backend: DemoBackend, now: number): { at: number; run: () => void }[] {
  return RATED.map(({ contactId, hoursAgo, message, reason, kind }) => {
    const at = now - hoursAgo * HOUR_MS;
    return {
      at,
      run: () => {
        ingestPassed(backend, contactId, { message, reason }, at);
        const [entry] = backend.auditPage(new URLSearchParams({ contactId, search: message, limit: '1' })).entries;
        if (entry) backend.giveFeedback(entry.id, kind, undefined, at);
      },
    };
  });
}
