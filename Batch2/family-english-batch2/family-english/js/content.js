// Lesson content loader. Content is DATA (JSON), never code or HTML.
// Batch 2 ships one bundled starter deck; the import screen for daily packs comes later
// and will add packs to IndexedDB's 'content' store using the same entry format.

export const STARTER_PACKS = ['content/starter/a1-starter-01.json'];

const POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'phrase', 'preposition', 'pronoun', 'conjunction', 'determiner', 'interjection']);
const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const str = (v, max = 300) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const strList = (v) => Array.isArray(v) && v.length <= 20 && v.every((x) => str(x, 120));

/** Validate one vocabulary entry. Returns a clean copy or null. */
export function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  if (!(str(e.id, 64) && ID_RE.test(e.id) && str(e.headword, 80) && POS.has(e.pos) && str(e.sense) && str(e.ar, 120))) return null;
  return {
    id: e.id,
    level: str(e.level, 4) ? e.level : 'A1',
    headword: e.headword.trim(),
    pos: e.pos,
    sense: e.sense.trim(),
    ar: e.ar.trim(),
    arAlt: strList(e.arAlt) ? e.arAlt : [],
    enAlt: strList(e.enAlt) ? e.enAlt : [],
    example: str(e.example) ? e.example : '',
    exampleAr: str(e.exampleAr) ? e.exampleAr : '',
    pron: {
      ipa: e.pron && str(e.pron.ipa, 60) ? e.pron.ipa : '',
      cueAr: e.pron && str(e.pron.cueAr, 60) ? e.pron.cueAr : '',
      tip: e.pron && str(e.pron.tip, 200) ? e.pron.tip : '',
    },
    tags: strList(e.tags) ? e.tags : [],
  };
}

let deckCache = null;

/** All vocabulary available to review, in teaching order, de-duplicated by id. */
export async function loadDeck() {
  if (deckCache) return deckCache;
  const seen = new Set();
  const deck = [];
  for (const url of STARTER_PACKS) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`content ${res.status}`);
    const pack = await res.json();
    if (pack.schema !== 'family-english-vocab' || !Array.isArray(pack.sets)) throw new Error('bad pack');
    for (const set of pack.sets) {
      for (const raw of set.entries || []) {
        const e = cleanEntry(raw);
        if (e && !seen.has(e.id)) { seen.add(e.id); deck.push(e); }
      }
    }
  }
  deckCache = deck;
  return deck;
}
