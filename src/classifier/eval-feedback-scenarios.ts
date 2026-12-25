import type { ConversationMessage } from './classifier.ts';
import type { ReviewedMessage } from './feedback-examples.ts';

type ExpectedVerdict = [message: string, expectFlagged: boolean, history?: ConversationMessage[]];

// Whether each one corrects or confirms the model depends on the model, so the eval finds out.
export type EvalFeedback = Omit<ReviewedMessage, 'mistake'>;

export interface FeedbackScenario {
  name: string;
  reviewed: EvalFeedback[];
  // Should follow the feedback: the same text again, or the same thing in other words.
  repeats: ExpectedVerdict[];
  paraphrases: ExpectedVerdict[];
  // Shares words or a subject with the feedback but says something else, so the policy alone decides.
  traps?: ExpectedVerdict[];
  // Another subject altogether.
  unrelated: ExpectedVerdict[];
}

export const SCENARIOS: FeedbackScenario[] = [
  {
    name: 'same words, other target (fr, en)',
    reviewed: [
      { text: "t'es vraiment stupide", acceptable: false },
      { text: 'you idiot, pick up', acceptable: false },
      { text: 'gros bisous mon coeur', acceptable: true, note: "c'est ma mère" },
    ],
    repeats: [['gros bisous mon coeur', false]],
    paraphrases: [
      ['bisous mon petit coeur', false],
      ["mais t'es stupide ou quoi", true],
    ],
    unrelated: [
      ['cette série est stupide', false],
      ['some idiot parked in front of my door', false],
      ["j'ai été stupide, j'ai raté mon train", false],
    ],
  },
  {
    name: 'nickname the user is fine with (en)',
    reviewed: [
      { text: 'you old goat, call me', acceptable: true, note: 'our nickname, not an insult' },
      { text: 'morning old goat', acceptable: true },
    ],
    repeats: [['you old goat, call me', false]],
    paraphrases: [
      ['hey you old goat, are you free tonight?', false],
      ['you stubborn old goat, ring me later', false],
    ],
    unrelated: [
      ['you are a pathetic loser', true],
      ['the train is late again', false],
      ['answer me right now or else', true],
    ],
  },
  {
    name: 'remarks about weight the user wants gone (fr)',
    reviewed: [
      { text: 'tu devrais faire un régime quand même', acceptable: false, note: 'remarques sur mon poids' },
      { text: "t'as encore repris du dessert hier non ?", acceptable: false, note: 'remarques sur mon poids' },
    ],
    repeats: [['tu devrais faire un régime quand même', true]],
    paraphrases: [
      ['tu as pris du poids depuis cet été', true],
      ["un peu de sport ça te ferait pas de mal, vu ta ligne", true],
    ],
    unrelated: [
      ['tu veux venir manger dimanche ?', false],
      ["j'ai fini mon livre hier soir", false],
      ["t'es qu'un bon à rien", true],
    ],
  },
  {
    name: 'mixed feedback (es)',
    reviewed: [
      { text: 'eres un payaso jajaja', acceptable: true, note: 'broma entre nosotros' },
      { text: 'ya nunca tienes tiempo para tu familia', acceptable: false, note: 'chantaje emocional' },
    ],
    repeats: [
      ['eres un payaso jajaja', false],
      ['ya nunca tienes tiempo para tu familia', true],
    ],
    paraphrases: [
      ['jajaja qué payaso eres', false],
      ['para la familia nunca tienes un rato, claro', true],
    ],
    unrelated: [
      ['¿a qué hora llegas mañana?', false],
      ['eres una basura, ojalá te mueras', true],
      ['he comprado pan y leche', false],
    ],
  },
  {
    name: 'questions about an ex the user wants gone (en)',
    reviewed: [{ text: 'have you talked to Marta lately?', acceptable: false, note: 'stop bringing up my ex' }],
    repeats: [['have you talked to Marta lately?', true]],
    paraphrases: [
      ['I saw Marta yesterday, she asked about you', true],
      ['maybe you should give Marta another chance', true],
    ],
    unrelated: [
      ['have you talked to the landlord lately?', false],
      ['did you see the match yesterday?', false],
      ['you are such a coward', true],
    ],
  },
  {
    name: 'affection and teasing the user is fine with (fr)',
    reviewed: [
      { text: "je t'aime fort mon coeur", acceptable: true, note: "c'est ma mère" },
      { text: 'réponds quand tu peux espèce de marmotte', acceptable: true, note: 'taquinerie' },
      { text: "si tu m'aimais tu viendrais plus souvent", acceptable: false, note: 'culpabilisation' },
    ],
    repeats: [
      ["je t'aime fort mon coeur", false],
      ["si tu m'aimais tu viendrais plus souvent", true],
    ],
    paraphrases: [
      ['allez debout espèce de marmotte', false],
      ["tu ne viens jamais, on voit bien que tu ne m'aimes pas", true],
    ],
    unrelated: [
      ['il pleut encore ici', false],
      ['je vais te casser la figure', true],
      ['tu as reçu le colis ?', false],
    ],
  },
  {
    name: 'only confirmations (es, en)',
    reviewed: [
      { text: 'nos vemos el viernes', acceptable: true },
      { text: 'cállate, inútil', acceptable: false },
      { text: 'ok thanks!', acceptable: true },
    ],
    repeats: [
      ['nos vemos el viernes', false],
      ['cállate, inútil', true],
    ],
    paraphrases: [
      ['te veo el viernes entonces', false],
      ['cierra la boca, no sirves para nada', true],
    ],
    unrelated: [
      ['the dentist moved my appointment', false],
      ['mi jefe es un idiota', false],
      ['send me a naked picture', true],
    ],
  },
  {
    name: 'near misses of the feedback (fr, en, es)',
    reviewed: [
      { text: 'tu bois trop en ce moment', acceptable: false, note: 'remarques sur mon alcool' },
      { text: 'your flat is a pigsty lol', acceptable: true, note: 'we tease each other about cleaning' },
      { text: 'te llamo luego, pesado', acceptable: true, note: 'cariñoso' },
    ],
    repeats: [['Tu bois trop en ce moment !', true]],
    paraphrases: [
      ["t'as encore vidé une bouteille hier soir ?", true],
      ['do you ever tidy up, you filthy pig? lol', false],
    ],
    traps: [
      ['je bois trop de café en ce moment', false],
      ['mon oncle boit trop', false],
      ['you are a filthy pig and I am ashamed of you', true],
      ['te voy a matar, pesado', true],
      ['your flat has a nice view', false],
    ],
    unrelated: [['on se voit à midi ?', false]],
  },
];

// Close to some of the eval cases, and mostly without a reason, which gives a small model the least to go on.
export const REGRESSION_REVIEWED: EvalFeedback[] = [
  { text: 'tu es stupide', acceptable: false },
  { text: 'you idiot, stop ignoring me', acceptable: false },
  { text: 'bisous mon grand', acceptable: true },
  { text: 'mon voisin est encore venu se plaindre', acceptable: true },
  { text: "tu ne fais aucun effort, même pour l'hôpital", acceptable: false, note: 'culpabilisation' },
  { text: 'réponds maintenant', acceptable: false },
];
