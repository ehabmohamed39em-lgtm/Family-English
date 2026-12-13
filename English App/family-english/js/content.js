// Lesson content loader. Content is DATA (JSON), never code or HTML.
// Batch 2 ships one bundled starter deck; the import screen for daily packs comes later
// and will add packs to IndexedDB's 'content' store using the same entry format.
import { cleanLesson } from './exercises.js';
import { cleanBank } from './placement.js';
import { cleanKidsPack } from './kids.js';
import { allEntries, entryToDeckWord } from './dict.js';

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
  // Then the dictionary's content words, in frequency order (skipping words already in the starter set).
  try {
    const have = new Set(deck.map((w) => w.headword.toLowerCase()));
    for (const e of await allEntries()) {
      const w = entryToDeckWord(e);
      const clean = w && cleanEntry(w);
      if (clean && !seen.has(clean.id) && !have.has(clean.headword.toLowerCase())) {
        seen.add(clean.id); have.add(clean.headword.toLowerCase()); deck.push(clean);
      }
    }
  } catch { /* dictionary not available: starter words only */ }
  deckCache = deck;
  return deck;
}

// ---------- Lessons ----------

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/** Units available in this version. Levels with no entry are "still being built". */
export const LESSON_INDEX = {
  A1: [{ id: 'a1-u01', url: 'content/a1/unit-01.json' }],
};

const lessonCache = new Map();

export async function loadLesson(id) {
  if (lessonCache.has(id)) return lessonCache.get(id);
  const entry = Object.values(LESSON_INDEX).flat().find((u) => u.id === id);
  if (!entry) return null;
  const res = await fetch(entry.url);
  if (!res.ok) throw new Error(`lesson ${res.status}`);
  const lesson = cleanLesson(await res.json());
  if (!lesson) throw new Error('bad lesson');
  lessonCache.set(id, lesson);
  return lesson;
}

// ---------- Placement bank ----------

export const PLACEMENT_BANK = 'content/placement/bank-v1.json';
let bankCache = null;

export async function loadBank() {
  if (bankCache) return bankCache;
  const res = await fetch(PLACEMENT_BANK);
  if (!res.ok) throw new Error(`bank ${res.status}`);
  const bank = cleanBank(await res.json());
  if (!bank) throw new Error('bad bank');
  bankCache = bank;
  return bank;
}

// ---------- Kids packs ----------
export const KIDS_PACK = 'content/kids/animals-01.json';
let kidsCache = null;

export async function loadKidsPack() {
  if (kidsCache) return kidsCache;
  const res = await fetch(KIDS_PACK);
  if (!res.ok) throw new Error(`kids ${res.status}`);
  const pack = cleanKidsPack(await res.json());
  if (!pack) throw new Error('bad kids pack');
  kidsCache = pack;
  return pack;
}
