// Irregular verbs: loading, answer checking (pure) and drill rounds.
const S = (v, max = 80) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

let cache = null;
export async function loadVerbs() {
  if (cache) return cache;
  const res = await fetch('content/grammar/irregular-verbs.json');
  if (!res.ok) throw new Error(`verbs ${res.status}`);
  const raw = await res.json();
  if (raw.schema !== 'family-english-verbs') throw new Error('bad verbs');
  const groups = (raw.groups || []).filter((g) => g && S(g.id, 30) && g.title && g.tip);
  const gid = new Set(groups.map((g) => g.id));
  const verbs = (raw.verbs || []).filter((v) => v && S(v.id) && S(v.base) && S(v.past) && S(v.pp) && S(v.ar) && gid.has(v.group));
  cache = { intro: raw.intro, usage: raw.usage, groups, verbs };
  return cache;
}

/** All acceptable spellings for a form like "got (US: gotten)" or "burnt / burned". */
export function acceptedForms(expected) {
  return String(expected)
    .replace(/\b(US|UK):/g, '')
    .split(/[\/(),]/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}

/** "was / were" also accepts "was/were" or "were". Comparison ignores case and spaces. */
export function checkForm(input, expected) {
  const a = String(input || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!a) return false;
  const ok = acceptedForms(expected);
  if (ok.includes(a)) return true;
  const parts = a.split(/\s*[\/,]\s*|\s+or\s+/).filter(Boolean);
  return parts.length > 1 && parts.every((p) => ok.includes(p));
}

export function drillRound(verbs, size = 10, rand = Math.random) {
  const a = [...verbs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.min(size, a.length));
}
