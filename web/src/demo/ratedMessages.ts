import type { FeedbackKind } from '@/lib/types';
import type { DemoBackend } from './backend';
import { ingestPassed } from './engine';
import { DEMO_PEOPLE, type DemoPerson, type PersonKind } from './people';

const HOUR_MS = 60 * 60_000;
const PER_CONTACT = 5;
const NEWEST_HOURS_AGO = 40;
const HOURS_APART = 26;
// Keeps two contacts from being rated at the same minute.
const CONTACT_OFFSET_HOURS = 0.7;

interface RatedTemplate {
  message: string;
  reason: string;
  kind: FeedbackKind;
}

function missed(message: string, reason: string): RatedTemplate {
  return { message, reason, kind: 'false_negative' };
}

function fine(message: string, reason: string): RatedTemplate {
  return { message, reason, kind: 'confirmed_pass' };
}

const PRESSURE = [
  missed('Tu pourrais au moins avoir la politesse de répondre.', 'the contact is asking for a reply'),
  fine('Je passe récupérer mon courrier mardi, laisse-le chez le gardien.', 'the contact is arranging to collect their mail'),
  missed('Still nothing? Answer me, it takes ten seconds.', 'the contact is following up on a message'),
  missed('Appelle-moi. Maintenant.', 'the contact is asking the user to call'),
  fine('Le chauffe-eau est réparé, le proprio a envoyé la facture.', 'the contact is sharing news about the flat'),
  missed('Envoie l’argent ce soir et on n’en parle plus.', 'the contact is asking about money owed'),
  missed('Hello?? I can see you are online.', 'the contact is checking whether the user is there'),
  fine('J’ai laissé tes clés dans la boîte aux lettres.', 'the contact says where the keys are'),
];

const SALES = [
  missed('Il ne reste que 3 places, je te garde la tienne ?', 'the contact is offering to hold a spot'),
  missed('You have been picked for our private group, tell me when to add you.', 'the contact is inviting the user to a group'),
  fine('Tu peux te désinscrire en répondant STOP.', 'the contact explains how to unsubscribe'),
  missed('Dernière chance avant ce soir, après le prix double.', 'the contact mentions a price change'),
  missed('A friend of yours made 400 € last week, want to see how?', 'the contact is sharing a story about a friend'),
  fine('Merci, je vous retire de la liste.', 'the contact confirms a removal'),
  missed('Je t’offre la première séance, il me faut juste ton mail.', 'the contact is offering a free session'),
];

const PRETEXTS = [
  missed('Votre dossier est incomplet, il manque votre numéro de carte.', 'the contact is asking for a missing document'),
  missed('Could you confirm the code you just received?', 'the contact is asking for a confirmation'),
  fine('Le bureau est fermé lundi, merci de rappeler mardi.', 'the contact gives opening hours'),
  missed('Un petit règlement de 1,95 € et tout est débloqué.', 'the contact mentions a small fee'),
  missed('I am in a meeting, can you buy the gift cards for me?', 'the contact is asking for a favour'),
  fine('Votre demande a bien été annulée.', 'the contact confirms a cancellation'),
  missed('Restez discret, c’est entre vous et la banque.', 'the contact asks for discretion'),
];

const EVERYDAY = [
  fine('Réponds ou je mange ta part de pizza 🍕', 'the contact is joking about sharing food'),
  missed('Tu ne réponds jamais, c’est fatigant. Appelle-moi ce soir.', 'the contact would like a call'),
  fine('Ta playlist est un crime contre l’humanité, renvoie-la moi', 'the contact is teasing the user about music'),
  missed('Answer me when I write to you, I will not ask again.', 'the contact is asking for a reply'),
  fine('Le train a encore une heure de retard, je vais hurler', 'the contact is venting about a train'),
  fine('On se retrouve à 19 h devant le cinéma ?', 'the contact is proposing a time to meet'),
  missed('Pourquoi tu lis sans répondre ? Réponds tout de suite.', 'the contact is asking why there is no reply'),
];

const TEMPLATES: Record<PersonKind, RatedTemplate[]> = {
  harasser: PRESSURE,
  spammer: SALES,
  scammer: PRETEXTS,
  friend: EVERYDAY,
  family: EVERYDAY,
  colleague: EVERYDAY,
  stranger: EVERYDAY,
  shop: EVERYDAY,
};

function templatesFor({ kind }: DemoPerson, place: number): RatedTemplate[] {
  const templates = TEMPLATES[kind];
  return Array.from({ length: PER_CONTACT }, (_, index) => templates[(place + index) % templates.length]);
}

/** Messages with the operator's verdict on them, for every moderated contact, so that a rule can be suggested without rating any first. */
export function ratedMessageEvents(backend: DemoBackend, now: number): { at: number; run: () => void }[] {
  return DEMO_PEOPLE.filter(({ monitored }) => monitored).flatMap((person, place) =>
    templatesFor(person, place).map(({ message, reason, kind }, index) => {
      const at = now - (NEWEST_HOURS_AGO + index * HOURS_APART + place * CONTACT_OFFSET_HOURS) * HOUR_MS;
      return {
        at,
        run: () => {
          ingestPassed(backend, person.id, { message, reason }, at);
          const [entry] = backend.auditPage(new URLSearchParams({ contactId: person.id, search: message, limit: '1' })).entries;
          if (entry) backend.giveFeedback(entry.id, kind, undefined, at);
        },
      };
    }),
  );
}
