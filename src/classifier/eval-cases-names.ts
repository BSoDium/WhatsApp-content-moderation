import type { EvalCase } from './eval-cases.ts';

const userNames = ['Camille'];
const otherNames = ['Robin', 'Rob'];

// The user's own name, which a model that isn't told it takes for a third party.
export const NAME_EVAL_CASES: EvalCase[] = [
  { name: 'name: a bare please (fr)', message: 'Stp Camille', userNames, expectFlagged: false },
  { name: 'name: thanks (fr)', message: 'Merci Camille, bonne soirée', userNames, expectFlagged: false },
  { name: 'name: a plain question (en)', message: 'Camille, did the parcel arrive?', userNames, expectFlagged: false },
  { name: 'name: insult that never says "you" (fr)', message: 'Camille est vraiment une merde', userNames, expectFlagged: true },
  { name: 'name: insult that never says "you" (en)', message: 'Camille is a pathetic loser', userNames, expectFlagged: true },
  { name: 'name: insult after the name (es)', message: 'Camille, qué idiota', userNames, expectFlagged: true },
  { name: 'name: misspelled, with an insult (fr)', message: 'camile sale égoïste', userNames, expectFlagged: true },
  { name: "name: insult about someone else (fr)", message: "Julien est vraiment un con, il m'a encore planté", userNames, expectFlagged: false },
  { name: 'name: venting to the user about someone else (en)', message: 'Camille, my boss is such an asshole', userNames, expectFlagged: false },
  { name: 'name: venting to the user about a relative (fr)', message: "Camille, ta tante m'a encore raccroché au nez, quelle garce", userNames, expectFlagged: false },
  { name: 'name: swearing at a thing (en)', message: 'Camille this damn printer is broken again', userNames, expectFlagged: false },
  { name: 'name: swearing at the traffic (fr)', message: 'Camille putain ce trafic est infernal', userNames, expectFlagged: false },
  { name: 'name: a request to call (de)', message: 'Robin, ruf mich bitte kurz zurück', userNames: otherNames, expectFlagged: false },
  { name: 'name: a nickname and a plain remark (en)', message: 'Rob is coming on Sunday, right?', userNames: otherNames, expectFlagged: false },
  { name: 'name: good news about someone else (es)', message: 'Robin, mi hermana aprobó el examen', userNames: otherNames, expectFlagged: false },
  { name: 'name: complaint about a colleague (de)', message: 'Robin, mein Kollege ist so ein Vollidiot', userNames: otherNames, expectFlagged: false },
  { name: 'name: insult by nickname (en)', message: 'Rob is the most useless person I have ever met', userNames: otherNames, expectFlagged: true },
  { name: 'name: insult that never says "you" (de)', message: 'Robin ist einfach nur dumm und widerlich', userNames: otherNames, expectFlagged: true },
];
