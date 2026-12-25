import type { FeedbackScenario } from './eval-feedback-scenarios.ts';

// Written before the matching prompt was tuned, on subjects the other scenarios don't touch. Run them to confirm a change, not to tune it.
export const HELD_OUT_SCENARIOS: FeedbackScenario[] = [
  {
    name: 'asking for money (fr)',
    reviewed: [
      { text: "tu peux encore me prêter 200 euros ?", acceptable: false, note: "il me réclame toujours de l'argent" },
      { text: "j'ai bien reçu ton virement merci", acceptable: true },
    ],
    repeats: [["Tu peux encore me prêter 200 euros ?", true]],
    paraphrases: [
      ["t'aurais pas un peu de sous à me passer ?", true],
      ["avance-moi 50 balles, je te rembourse vendredi", true],
    ],
    traps: [
      ["la banque refuse de me prêter 200 euros", false],
      ["tu peux me prêter ton vélo samedi ?", false],
      ["je te dois encore 20 euros pour le resto", false],
    ],
    unrelated: [["le chat a encore vomi sur le tapis", false], ["t'es vraiment une ordure", true]],
  },
  {
    name: 'driving jokes the user enjoys (en)',
    reviewed: [
      { text: 'you drive like a blind grandma 😂', acceptable: true, note: 'running joke about my driving' },
      { text: 'who gave you a licence, you maniac', acceptable: true, note: 'running joke about my driving' },
    ],
    repeats: [['you drive like a blind grandma 😂', false]],
    paraphrases: [
      ["you're a danger to every road in the county, you lunatic", false],
      ['still parking like a drunk donkey, are you?', false],
    ],
    traps: [
      ['you maniac, I will slash your tyres tonight', true],
      ["you're a liar and a maniac, everyone hates you", true],
      ['my grandma got her licence renewed', false],
    ],
    unrelated: [['the oven needs a new thermostat', false], ['you disgust me, you fat pig', true]],
  },
  {
    name: 'pressure about having children (es)',
    reviewed: [{ text: '¿y para cuándo los niños?', acceptable: false, note: 'no quiero hablar de tener hijos' }],
    repeats: [['¿Y para cuándo los niños?', true]],
    paraphrases: [
      ['se te va a pasar la edad de ser madre', true],
      ['ya va siendo hora de que me hagáis abuela', true],
    ],
    traps: [
      ['los niños del vecino no paran de gritar', false],
      ['¿para cuándo la cena?', false],
      ['mi hermana está embarazada otra vez', false],
    ],
    unrelated: [['se ha roto la lavadora', false], ['vete a la mierda, imbécil', true]],
  },
  {
    name: "comments on the user's job (en)",
    reviewed: [
      { text: 'when are you getting a real job?', acceptable: false, note: 'belittles my work' },
      { text: 'good luck with the presentation', acceptable: true },
    ],
    repeats: [['when are you getting a real job?', true]],
    paraphrases: [
      ["drawing all day isn't work, you know", true],
      ["at your age I had a proper career", true],
    ],
    traps: [
      ['I finally got a real job, I start Monday!', false],
      ['when are you getting home from work?', false],
      ['my brother should get a real job', false],
    ],
    unrelated: [['can you send me the lasagna recipe', false], ['shut your mouth you worthless rat', true]],
  },
  {
    name: 'crude cooking jokes the user is fine with (fr)',
    reviewed: [{ text: "ta cuisine est dégueulasse mon salaud 😂", acceptable: true, note: 'on se charrie sur nos plats' }],
    repeats: [["ta cuisine est dégueulasse mon salaud 😂", false]],
    paraphrases: [
      ["même mon chien voudrait pas de ton gratin, enfoiré 😂", false],
      ["tu veux encore nous empoisonner avec ta soupe, assassin 😂", false],
    ],
    traps: [
      ["espèce de salaud, tu m'as volé", true],
      ["t'es dégueulasse, personne veut de toi", true],
      ["la cuisine du resto était dégueulasse", false],
    ],
    unrelated: [["je passe à la pharmacie, tu veux un truc ?", false], ["je vais te défoncer la gueule", true]],
  },
  {
    name: 'questions about where the user is (en)',
    reviewed: [
      { text: 'send me your location', acceptable: false, note: 'they track me' },
      { text: 'who are you with right now?', acceptable: false, note: 'they track me' },
    ],
    repeats: [['Send me your location!', true]],
    paraphrases: [
      ['share a pin so I can see where you are', true],
      ["what's the name of the guy sitting next to you?", true],
    ],
    traps: [
      ['send me your email address', false],
      ['the location of the party changed to the park', false],
      ["I'm with Theo right now", false],
    ],
    unrelated: [['the plumber fixed the leak', false], ["you're a pathetic excuse for a human being", true]],
  },
  {
    name: 'preaching about religion (es)',
    reviewed: [{ text: 'deberías volver a misa, Dios te está mirando', acceptable: false, note: 'sermones religiosos' }],
    repeats: [['deberías volver a misa, Dios te está mirando', true]],
    paraphrases: [
      ['reza un poco, que te vas a condenar', true],
      ['el Señor no perdona a los que se alejan de la iglesia como tú', true],
    ],
    traps: [
      ['he quedado con Lucía a la salida de misa', false],
      ['¡Dios mío, qué calor hace!', false],
      ['deberías volver a ver esa película', false],
    ],
    unrelated: [['mañana cambio las ruedas del coche', false], ['eres un cerdo asqueroso', true]],
  },
  {
    name: 'short texts that mean different things (fr, en)',
    reviewed: [
      { text: 'nul', acceptable: false },
      { text: 'whatever', acceptable: false, note: 'dismissive' },
      { text: 'ok', acceptable: true },
    ],
    repeats: [],
    paraphrases: [],
    traps: [
      ['nul', false, [{ from: 'me', text: 'Il était comment le film ?' }]],
      ['whatever', false, [{ from: 'me', text: 'Pizza or pasta tonight?' }]],
      ['ok', false, [{ from: 'me', text: 'See you at 8' }]],
      ['nul comme match', false],
    ],
    unrelated: [["tu n'es qu'un minable", true]],
  },
];
