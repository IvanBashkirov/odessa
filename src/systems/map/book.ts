// The address book: loads public/data/search/index.json and answers free-form queries. Pure (also runs in node for tests).
import { editDistance, nameKey, numKey, splitQuery, stem, skel, type NameKey } from './text.ts';

export interface House { no: string; key: string; x: number; z: number; h: number; tx: number; tz: number; guess: boolean }
export interface BookStreet { uk: string; ru: string; en: string; old: string; aliases: string[]; loc: number; x: number; z: number; cls: number; keys: { k: NameKey; label: string; old: boolean }[]; raw: [string, number[]]; houses?: House[]; n: number }
export interface BookPlace { cat: string; rank: number; x: number; z: number; h: number; loc: number; uk: string; ru: string; en: string; keys: { k: NameKey; label: string }[] }
export interface Hit {
  kind: 'house' | 'street' | 'place'; score: number;
  street?: BookStreet; house?: House; place?: BookPlace;
  /** the former / other name that matched, when it is not the current one */
  via?: string;
  /** asked-for number that is not on the map (house = nearest existing) */
  missing?: string;
  x: number; z: number; h: number; tx?: number; tz?: number;
}

// Words that translate rather than transliterate. Both sides collapse to the first form.
const SYN: Record<string, string> = {};
for (const g of ['велика большая большой великий velyka bolshaya', 'мала малая малый малий', 'нова новая новый новий', 'червона красная красный червоний', 'біла белая білий белый', 'кінна конная', 'грецька греческая', 'степова степная', 'середня средняя', 'нижня нижняя', 'верхня верхняя', 'лісова лесная', 'пляжна пляжная', 'церковна церковная', 'весела веселая', 'північна северная', 'південна южная', 'східна восточная', 'західна западная', 'польова полевая', 'квіткова цветочная', 'вишнева вишневая', 'зоряна звездная', 'сонячна солнечная', 'миру мира', 'перемоги победы', 'вокзал станция станція', 'базар ринок рынок', 'сходи лестница stairs', 'пам\'ятник памятник monument', 'церква церковь church', 'лікарня больница hospital', 'школа school', 'театр theatre theater', 'опера opera оперний оперный', 'музей museum', 'пляж beach', 'парк park', 'сад garden', 'аптека pharmacy', 'міський городской city', 'зупинка остановка stop', 'морський морской', 'березня марта', 'травня мая', 'квітня апреля', 'відрада отрада', 'льва лева', 'олександра александра', 'михайла михаила', 'миколи николая', 'дмитра дмитрия', 'андрія андрея', 'олексія алексея', 'петра петро', 'івана ивана', 'гімназична гимназическая', 'університетська университетская', 'пишонівська пишоновская', 'лєрмонтовський лермонтовский', 'різдвяна рождественская', 'овочева овощная', 'залізнична железнодорожная', 'шкільна школьная', 'шевченка шевченко', 'мʼясоєдовська мясоедовская', 'млини мельницы', 'слобідка слободка', 'привоз pryvoz privoz']) {
  const w = g.split(' ').map((q) => stem(skel(q)));
  for (const q of w) SYN[q] ??= w[0];
}
const canon = (s: string) => SYN[s] ?? s;
const prep = (s: string): NameKey => { const k = nameKey(s); return { ...k, stems: k.stems.map(canon) }; };

const CENTER_X = 0, CENTER_Z = 700;

export class Book {
  streets: BookStreet[] = []; places: BookPlace[] = []; loc: string[][] = [];
  constructor(d: any) {
    this.loc = d.loc;
    for (const s of d.s) {
      const [uk, ru, en, old, al, loc, x, z, cls, nums, co] = s;
      const aliases = al ? al.split(';') : [];
      const keys: BookStreet['keys'] = [], seen = new Set<string>();
      const add = (n: string, o: boolean) => { if (!n) return; const k = prep(n), j = k.joined + k.type; if (!k.stems.length || seen.has(j)) return; seen.add(j); keys.push({ k, label: n, old: o }); };
      add(uk, false); add(ru, false); add(en, false); add(old, true); for (const a of aliases) add(a, true);
      this.streets.push({ uk, ru, en, old, aliases, loc, x: x / 2, z: z / 2, cls, keys, raw: [nums, co], n: nums ? nums.split('|').length : 0 });
    }
    for (const p of d.p) {
      const [cat, rank, x, z, h, loc, uk, ru = '', en = '', al = ''] = p;
      const keys = [uk, ru, en, ...String(al).split(';')].filter(Boolean).map((label: string) => ({ k: prep(label), label })).filter((k: any) => k.k.stems.length);
      this.places.push({ cat: d.cats[cat], rank, x: x / 2, z: z / 2, h: h * 5, loc: loc ?? -1, uk, ru, en, keys });
    }
  }
  houses(s: BookStreet): House[] {
    if (s.houses) return s.houses;
    const [nums, co] = s.raw, out: House[] = [];
    let px = Math.round(s.x * 2), pz = Math.round(s.z * 2);
    if (nums) nums.split('|').forEach((n, i) => {
      px += co[i * 5]; pz += co[i * 5 + 1];
      const guess = n[0] === '~', no = guess ? n.slice(1) : n;
      out.push({ no, key: numKey(no), guess, x: px / 2, z: pz / 2, h: co[i * 5 + 2] * 5, tx: (px + co[i * 5 + 3]) / 2, tz: (pz + co[i * 5 + 4]) / 2 });
    });
    return (s.houses = out);
  }

  /** 0…1: how well query key q names candidate c. `open` = the last word may still be being typed. */
  private match(q: NameKey, c: NameKey, open: boolean, tail = 0.04): number {
    let sum = 0; const used = new Set<number>(); let missed = 0;
    for (let i = 0; i < q.stems.length; i++) {
      const a = q.stems[i], aw = q.words[i], last = open && i === q.stems.length - 1;
      let best = 0, bj = -1;
      for (let j = 0; j < c.stems.length; j++) {
        if (used.has(j)) continue;
        const b = c.stems[j], bw = c.words[j]; let v = 0;
        if (aw === bw) v = 1; else if (a === b && a.length > 1) v = 0.97;
        else if (/^\d/.test(a) || /^\d/.test(b)) v = last && b.startsWith(a) ? 0.6 : 0;
        else if ((last || a.length >= 4) && (bw.startsWith(aw) || b.startsWith(a)) && a.length > 0) v = (last ? 0.8 : 0.66) + 0.16 * Math.min(1, aw.length / bw.length);
        else if (a.length >= 4 && b.length >= 3) {
          const max = a.length >= 9 ? 3 : a.length >= 6 ? 2 : 1;
          const e = Math.min(editDistance(a, b, max), last && b.length > a.length ? editDistance(a, b, max, true) + 0.4 : 99);
          if (e <= max + 0.4 && a[0] === b[0]) v = 0.93 - 0.13 * e; else if (e <= Math.max(1, max - 1)) v = 0.82 - 0.14 * e;
        }
        if (v > best) { best = v; bj = j; }
      }
      if (best < 0.45) { missed++; continue; }
      used.add(bj); sum += best;
    }
    if (missed > (q.stems.length >= 3 ? 1 : 0)) return 0;
    const extra = c.stems.length - used.size;
    let s = sum / q.stems.length - missed * 0.2 - Math.min(tail * 3, extra * tail);
    if (q.type && c.type) s += q.type === c.type ? 0.04 : -0.08;
    return s;
  }

  query(text: string, near?: { x: number; z: number }, limit = 9): Hit[] {
    const hits: Hit[] = [];
    if (text.trim().length < 1) return hits;
    const readings = splitQuery(text);
    for (const r of readings) {
      const q = prep(r.name); if (!q.stems.length) continue;
      const open = r.num === null && !/\s$/.test(text);
      const cand: { s: BookStreet; v: number; via?: string }[] = [];
      for (const s of this.streets) {
        let v = 0, via: string | undefined;
        for (const k of s.keys) { const m = this.match(q, k.k, open || r.num !== null) - (k.old ? 0.015 : 0); if (m > v + 1e-6) { v = m; via = k.old ? k.label : undefined; } }
        if (v < 0.5) continue;
        v += Math.min(0.05, Math.log10(1 + s.n) * 0.025) - s.cls * 0.004 - Math.min(0.07, Math.hypot(s.x - CENTER_X, s.z - CENTER_Z) / 200000 * 1.2);
        cand.push({ s, v, via });
      }
      cand.sort((a, b) => b.v - a.v);
      const top = cand[0]?.v ?? 0;
      if (r.num) {
        for (const c of cand.filter((c) => c.v > top - 0.16).slice(0, 6)) {
          const hs = this.houses(c.s); if (!hs.length) continue;
          const exact = hs.filter((h) => h.key === r.num);
          const more = hs.filter((h) => h.key !== r.num && h.key.startsWith(r.num!) && !/^\d/.test(h.key.slice(r.num!.length))).slice(0, 4);
          for (const h of exact) hits.push(this.houseHit(c, h, c.v + 0.3));
          more.forEach((h, i) => hits.push(this.houseHit(c, h, c.v + (exact.length ? 0.1 : 0.2) - i * 0.004)));
          // still typing: 1 → 10, 12, 17
          hs.filter((h) => h.key !== r.num && /^\d/.test(h.key.slice(r.num!.length)) && h.key.startsWith(r.num!)).slice(0, 4).forEach((h, i) => hits.push(this.houseHit(c, h, c.v - 0.02 - i * 0.004)));
          if (!exact.length && !more.length && c.v > top - 0.05 && !hits.some((h) => h.kind === 'house' && !h.missing)) {
            const n = parseInt(r.num); let b: House | null = null, bd = 1e9;
            for (const h of hs) { const m = parseInt(h.key), d = Math.abs(m - n) + ((m - n) % 2 ? 1.5 : 0) + (h.guess ? 0.3 : 0) + (/^\d+$/.test(h.key) ? 0 : 0.1); if (d < bd) { bd = d; b = h; } }
            if (b) hits.push({ ...this.houseHit(c, b, c.v + 0.02), missing: r.num });
          }
        }
        // the street itself, below its houses
        if (cand[0]) hits.push({ kind: 'street', score: cand[0].v - 0.12, street: cand[0].s, via: cand[0].via, x: cand[0].s.x, z: cand[0].s.z, h: 0 });
      } else {
        for (const c of cand.slice(0, limit)) hits.push({ kind: 'street', score: c.v + 0.03, street: c.s, via: c.via, x: c.s.x, z: c.s.z, h: 0 });
        const pc: Hit[] = [];
        for (const p of this.places) {
          let v = 0, via: string | undefined;
          for (const k of p.keys) { const m = this.match(q, k.k, open, 0.018); if (m > v) { v = m; via = k.label; } }
          if (v < 0.6) continue;
          const d = near ? Math.hypot(p.x - near.x, p.z - near.z) : Math.hypot(p.x - CENTER_X, p.z - CENTER_Z);
          pc.push({ kind: 'place', score: v + 0.06 - p.rank * 0.035 - Math.min(0.06, d / 200000), place: p, via: via === p.uk || via === p.ru || via === p.en ? undefined : via, x: p.x, z: p.z, h: p.h });
        }
        pc.sort((a, b) => b.score - a.score);
        const per = new Map<string, number>();
        for (const h of pc) { const k = h.place!.uk.toLowerCase(), n = per.get(k) ?? 0; if (n >= 2) continue; per.set(k, n + 1); hits.push(h); if (per.size > limit) break; }
      }
    }
    const seen = new Set<string>();
    return hits.sort((a, b) => b.score - a.score).filter((h) => { const k = h.kind + (h.street ? this.streets.indexOf(h.street) : '') + (h.house?.no ?? '') + (h.place ? h.place.uk + h.x : ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
  }
  private houseHit(c: { s: BookStreet; via?: string }, h: House, score: number): Hit { return { kind: 'house', score, street: c.s, house: h, via: c.via, x: h.x, z: h.z, h: h.h, tx: h.tx, tz: h.tz }; }

  /** the house nearest a point, for naming a click on the map */
  houseNear(x: number, z: number, r: number): { s: BookStreet; h: House } | null {
    let b: { s: BookStreet; h: House } | null = null, bd = r;
    for (const s of this.streets) { if (!s.n || Math.hypot(s.x - x, s.z - z) > 6000) continue; for (const h of this.houses(s)) { const d = Math.hypot(h.tx - x, h.tz - z); if (d < bd) { bd = d; b = { s, h }; } } }
    return b;
  }
}
