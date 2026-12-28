// Spelling-proof keys for street names: Ukrainian, Russian and any Latin transliteration collapse to one phonetic skeleton.
// Shared by the search pipeline (linking addr:street to streets) and the runtime search.
const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'e', э: 'e', ё: 'o', ж: 'j', з: 'z', и: 'i', і: 'i', ї: 'i', ы: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'c', ч: 'q', ш: 'w', щ: 'w', ъ: '', ь: '', ю: 'iu', я: 'ia',
};
const LAT: [RegExp, string][] = [
  [/shch|sch/g, 'w'], [/zh/g, 'j'], [/kh/g, 'x'], [/tch|ch/g, 'q'], [/sh/g, 'w'], [/tz|ts/g, 'c'], [/ph/g, 'f'], [/ck/g, 'k'], [/yo|jo/g, 'o'],
  [/ye|je|ie/g, 'e'], [/yi|ji/g, 'i'], [/yu|ju/g, 'iu'], [/ya|ja/g, 'ia'], [/w(?=[aeiou])/g, 'v'], [/h/g, 'g'], [/y/g, 'i'],
];
/** one word → skeleton */
export function skel(word: string): string {
  let s = word.toLowerCase().normalize('NFC').replace(/[’'ʼ`"«»“”]/g, '');
  if (/[a-z]/.test(s)) {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // keep digraph results from being re-read by later rules
    const mark: string[] = [];
    for (const [re, to] of LAT) s = s.replace(re, () => { mark.push(to); return String.fromCharCode(0xe000 + mark.length - 1); });
    s = s.replace(/[\ue000-\uf8ff]/g, (c) => mark[c.charCodeAt(0) - 0xe000]);
  }
  s = s.replace(/ьо/g, 'о').replace(/йо/g, 'о').replace(/[а-яёіїєґ]/g, (c) => CYR[c] ?? c);
  return s.replace(/i+e/g, 'e').replace(/(.)\1+/g, '$1');
}
/** drop the grammatical tail so -ська / -ская / -skaya / -ska and Мала / Малая agree */
export function stem(s: string): string {
  if (/^\d/.test(s)) return s.replace(/[^\d].*$/, '');
  let r = s.replace(/(o|e|i)vsk/, 'vsk').replace(/insk/, 'nsk');
  if (r.length > 7) r = r.replace(/(ov|ev|iv)$/, '');
  if (r.length > 5) r = r.replace(/(sk|ck|zk)(a|aia|oi|oe|e|o|i|ii|ogo|oui|u|uiu)?$/, '$1');
  if (r.length > 4) r = r.replace(/(ogo|ego|oi|ei|aia|oe|ii|ia|iu|[aeiou])$/, '');
  return r;
}

export type StreetType = 'street' | 'avenue' | 'lane' | 'boulevard' | 'square' | 'highway' | 'road' | 'descent' | 'alley' | 'line';
const TYPES: [StreetType, string][] = [
  ['street', 'вул вулиця вулиці ул улица улицы улиця str street st strasse vul vulytsia vulitsa vulytsya ulitsa ulica ul ulitza'],
  ['avenue', 'просп проспект пр прт пркт avenue ave av prospekt prospect prosp pr'],
  ['lane', 'пров провулок переулок пер lane ln provulok pereulok per prov'],
  ['boulevard', 'бульвар бул бр блв boulevard blvd bulvar bul'],
  ['square', 'площа пл площадь square sq ploshcha ploshchad ploscha pl'],
  ['highway', 'шосе шоссе highway hwy shose shosse'],
  ['road', 'дорога road rd doroha doroga'],
  ['descent', 'узвіз спуск descent uzviz spusk'],
  ['alley', 'алея аллея alley aleia alleya'],
  ['line', 'лінія линия line liniia liniya'],
];
const TYPE_OF = new Map<string, StreetType>();
for (const [t, ws] of TYPES) for (const w of ws.split(' ')) TYPE_OF.set(w, t);
const FILLER = new Set(['дом', 'буд', 'будинок', 'д', 'house', 'no', 'номер', 'одеса', 'одесса', 'odesa', 'odessa', 'м', 'г', 'місто', 'город', 'імені', 'имени', 'ім', 'им', 'the', 'of', 'кв', 'корпус', 'корп', 'к']);

export function tokens(s: string): string[] {
  return s.toLowerCase().normalize('NFC').replace(/[’'ʼ`]/g, '').replace(/([а-яёіїєґa-z])-(т|р|кт)(?=[\s.,]|$)/g, '$1$2')
    .replace(/[«»"“”()№#:;!?]/g, ' ').replace(/[.,]/g, ' ').split(/[\s\-–—]+/).filter(Boolean);
}
export interface NameKey { words: string[]; stems: string[]; joined: string; type: StreetType | null }
/** Key of a street or place name (or of a query without its house number). */
export function nameKey(s: string): NameKey {
  let type: StreetType | null = null;
  const words: string[] = [];
  const tk = tokens(s);
  for (const w of tk) {
    const ty = TYPE_OF.get(w);
    // a type word is only a type when something else carries the name ("Дорога" alone stays a word)
    if (ty && (tk.length > 1)) { type ??= ty; continue; }
    if (FILLER.has(w) && tk.length > 1) continue;
    // ordinal endings: 8-го, 1-а, 11-та
    if (/^(го|й|я|а|та|ша|га|тя|ма|ої|ой|ї|та|th|st|nd|rd|ya|y|а)$/.test(w) && /^\d+$/.test(words[words.length - 1] ?? '')) continue;
    words.push(skel(w));
  }
  const ws = words.filter(Boolean);
  const stems = ws.map(stem);
  return { words: ws, stems, joined: stems.join(' '), type };
}

const NUM_LAT: Record<string, string> = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', k: 'к', h: 'х', c: 'с', i: 'і', o: 'о', p: 'п', t: 'т', m: 'м', x: 'х' };
/** canonical house number: "12 А" → "12а", "12-14" kept, "12 корп. 2" → "12к2" */
export function numKey(s: string): string {
  return s.toLowerCase().replace(/корпус|корп\.?|кор\.?/g, 'к').replace(/строение|стр\.?/g, 'с').replace(/[\s."'«»]/g, '').replace(/\\/g, '/')
    .replace(/(\d)-([а-яіa-z])/g, '$1$2').replace(/[a-z]/g, (c) => NUM_LAT[c] ?? c);
}
/** Split a query into street text and an optional house number. Returns the plausible readings, best first. */
export function splitQuery(q: string): { name: string; num: string | null }[] {
  const s = q.trim().replace(/\s+/g, ' ');
  const out: { name: string; num: string | null }[] = [];
  // …, 12а / 12/14 / 12 а / 12 корп 2 at the end
  const tail = /^(.*?[^\d\s,])[\s,]+(?:№|#|д\.?|буд\.?|дом|будинок|no\.?)?\s*(\d+\s?(?:[а-яёіїєґa-z](?![а-яёіїєґa-z]))?(?:\s?[\/\\-]\s?\d*\s?[а-яёіїєґa-z]?(?![а-яёіїєґa-z]))?(?:\s?(?:корпус|корп\.?|к\.?)\s?\d+)?)$/iu.exec(s);
  if (tail) out.push({ name: tail[1], num: numKey(tail[2]) });
  // 12 Deribasovskaya
  const head = /^(\d+[а-яіa-z]?(?:\/\d+)?)[\s,]+(\D.{2,})$/iu.exec(s);
  if (head && !tail && !/^\d+\s*[-–]?\s*(го|й|я|а|та|ша|га|тя|ма|ої|ой|st|nd|rd|th)?[\s-]+(берез|март|трав|мая|апре|квіт|ліні|лини|line|стан|stan|stat|ст\b|суво|пров|пер)/iu.test(s)) out.push({ name: head[2], num: numKey(head[1]) });
  out.push({ name: s, num: null });
  return out;
}

/** Damerau–Levenshtein with an upper bound; `prefix` lets b continue after a ends. */
export function editDistance(a: string, b: string, max: number, prefix = false): number {
  const n = a.length, m = prefix ? Math.min(b.length, a.length + max) : b.length;
  if (!prefix && Math.abs(n - m) > max) return max + 1;
  let p0: number[] = [], p1 = Array.from({ length: m + 1 }, (_, j) => j), cur: number[] = [];
  for (let i = 1; i <= n; i++) {
    cur = [i]; let best = i;
    for (let j = 1; j <= m; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p0[j - 2] + 1);
      cur[j] = v; if (v < best) best = v;
    }
    if (best > max) return max + 1;
    p0 = p1; p1 = cur;
  }
  return prefix ? Math.min(...p1) : p1[m];
}
