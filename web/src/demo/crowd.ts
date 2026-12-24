import type { DemoPerson } from './people';

const FIRST_NAMES = ['Adèle', 'Amine', 'Anaïs', 'Baptiste', 'Camila', 'Chloé', 'Diego', 'Elsa', 'Farid', 'Gabriel', 'Hana', 'Ibrahim', 'Iris', 'Jonas', 'Kenza', 'Léo', 'Lucie', 'Mateo', 'Mina', 'Nils', 'Noémie', 'Oscar', 'Paula', 'Rafael', 'Salomé', 'Tariq', 'Uma', 'Victor', 'Wanda', 'Yanis'];
const LAST_NAMES = ['Aubert', 'Bakker', 'Carvalho', 'Dubois', 'Eriksen', 'Ferrari', 'Garnier', 'Hansen', 'Ivanov', 'Jansen', 'Keller', 'Lambert', 'Moreau', 'Nowak', 'Olsen', 'Perrin', 'Quentin', 'Ricci', 'Silva', 'Tanaka', 'Unger', 'Vasseur', 'Weber', 'Yilmaz', 'Zeller'];
const FIRST_SUFFIX = 1000;
// Past this the numbers would leave the range reserved for fiction (see people.ts).
const MAX_CROWD = 9000;

/** Extra contacts nobody moderates, to try the app with a long list. */
export function crowd(count: number): DemoPerson[] {
  return Array.from({ length: Math.min(Math.max(count, 0), MAX_CROWD) }, (_, i) => {
    const name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length]}`;
    const round = Math.floor(i / (FIRST_NAMES.length * LAST_NAMES.length));
    return {
      id: `3363998${FIRST_SUFFIX + i}@s.whatsapp.net`,
      name: round === 0 ? name : `${name} ${round + 1}`,
      kind: 'stranger',
      monitored: false,
      portraitUrl: null,
    };
  });
}

/** `?contacts=5000` in the demo's address asks for that many contacts on top of the usual ones. */
export function crowdSizeFromUrl(search: string): number {
  const size = Number(new URLSearchParams(search).get('contacts'));
  return Number.isInteger(size) ? size : 0;
}
