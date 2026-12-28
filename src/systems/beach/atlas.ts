// The seaside sign atlas. LAYOUT is pure data (workers use the rects); draw() paints it once on the main thread.
export const ATLAS = 2048;
export interface Rect { u0: number; v0: number; u1: number; v1: number; ar: number }
type Kind = 'name' | 'board' | 'menu' | 'chalk' | 'rules' | 'cut' | 'km' | 'mural' | 'decal' | 'white' | 'notice';
interface Def { k: string; kind: Kind; w: number; h: number; t?: string[]; fg?: string; bg?: string; font?: string }

const N = (k: string, t: string): Def => ({ k: 'name:' + k, kind: 'name', w: 340, h: 64, t: [t] });
const M = (k: string, t: string, bg: string, fg = '#FFF6DC'): Def => ({ k: 'menu:' + k, kind: 'menu', w: 300, h: 64, t: [t], bg, fg });
const C = (k: string, t: string, w = 512, h = 96, font = 'Russo One', fg = '#ffffff'): Def => ({ k: 'cut:' + k, kind: 'cut', w, h, t: [t], font, fg });
const DEFS: Def[] = [
  { k: 'white', kind: 'white', w: 64, h: 64 },
  C('arkadia', 'АРКАДІЯ', 640, 120), C('nemo', 'НЕМО', 400, 120, 'Lobster'), C('delf', 'ДЕЛЬФІНАРІЙ', 512, 72), C('hvylya', 'ХВИЛЯ', 400, 110, 'Lobster'),
  C('meduza', 'медуза', 420, 110, 'Lobster'), C('bryz', 'БРИЗ', 320, 110), C('mayak', 'МАЯК', 340, 100), C('hotel', 'ГОТЕЛЬ', 300, 64), C('akva', 'АКВАПАРК', 420, 80),
  C('lanz', 'ЛАНЖЕРОН', 640, 110, 'Playfair Display'),
  N('lanz', 'Пляж «Ланжерон»'), N('otrada', 'Пляж «Відрада»'), N('delfin', 'Пляж «Дельфін»'), N('ark', 'Пляж «Аркадія»'), N('chaika', 'Пляж «Чайка»'), N('chkal', 'Пляж «Чкаловський»'),
  N('kurort', 'Пляж «Курортний»'), N('dog', 'Собачий пляж'), N('zoloto', 'Золотий берег'), N('luz', 'Пляж «Лузанівка»'), N('chorno', 'Пляж «Чорноморка»'), N('monast', 'Монастирський пляж'), N('nud', 'Одеський дикий пляж'),
  ...[10, 11, 12, 13, 14, 15, 16].map((n) => N('st' + n, `${n}-та ст. Великого Фонтану`)), N('any', 'Міський пляж'), N('shpora', 'Пляж «Шпора»'), N('yahta', 'Пляж «Яхта»'),
  M('cheb', 'ЧЕБУРЕКИ', '#A8432F'), M('corn', 'КУКУРУДЗА', '#D7A02C', '#4a2c10'), M('raki', 'РАКИ • РАЧКИ', '#9B3326'), M('beer', 'ПИВО РОЗЛИВНЕ', '#2F5A46'), M('ice', 'МОРОЗИВО', '#3D86B5'),
  M('kvas', 'КВАС ХОЛОДНИЙ', '#8A5A2B'), M('coffee', 'КАВА З ПІСКУ', '#4A3428'), M('fish', 'РИБНЕ МІСЦЕ', '#2B5E7D'), M('rent', 'ПРОКАТ ТОПЧАНІВ', '#EFE4C8', '#1F4E8C'), M('boat', 'КАТАМАРАНИ', '#EFE4C8', '#A8432F'),
  M('resc', 'РЯТУВАЛЬНИК', '#C23B2C', '#ffffff'), M('station', 'РЯТУВАЛЬНА СТАНЦІЯ', '#F3EEE2', '#B8322A'), M('cable', 'КАНАТНА ДОРОГА', '#1F4E8C', '#ffffff'), M('kasa', 'КАСА', '#F3EEE2', '#1F4E8C'), M('wc', 'WC • ДУШ', '#1F4E8C', '#ffffff'),
  M('trasa', "ТРАСА ЗДОРОВ'Я", '#2F7D8C', '#ffffff'), M('matros', 'НЕВІДОМОМУ МАТРОСУ', '#5a2a26', '#E3C98A'), M('oyster', 'МІДІЇ • УСТРИЦІ', '#2E6E7A'), M('lemon', 'ЛИМОНАД', '#DDB63A', '#3a3a1c'), M('med', 'МЕДПУНКТ', '#ffffff', '#B8322A'),
  M('kafe1', 'КАФЕ «ФОНТАН»', '#D9A08B', '#4a1f1a'), M('kafe2', 'ШАШЛИЧНА', '#6B2E22'), M('kafe3', 'ПІЦА', '#B8432F'), M('kafe4', 'ЛЬВІВСЬКІ ПОНЧИКИ', '#E6CF8E', '#5a3416'), M('kafe5', 'СУВЕНІРИ', '#2E86A0'), M('kafe6', 'РЕСТОРАН «ШАЛАНДА»', '#1F3E55', '#F2D9A0'), M('kafe7', 'СОЛОДКА ВАТА', '#C98F86', '#ffffff'), M('kafe8', 'ТИР', '#4a5d3a'),
  { k: 'chalk:1', kind: 'chalk', w: 200, h: 270, t: ['Рачки', 'Кукурудза', 'Пахлава', '', 'все свіже!'] },
  { k: 'chalk:2', kind: 'chalk', w: 200, h: 270, t: ['Бички', 'Тюлька', 'Мідії', 'Пиво — холодне', 'як слово дали'] },
  { k: 'chalk:3', kind: 'chalk', w: 200, h: 270, t: ['Топчан', 'Парасоля', 'Лежак', '', 'питати у Жори'] },
  { k: 'chalk:4', kind: 'chalk', w: 200, h: 270, t: ['КАВА', 'гаряча', 'ЛИМОНАД', 'холодний', 'МОРЕ — безкошт.'] },
  { k: 'rules', kind: 'rules', w: 256, h: 340, t: ['ПРАВИЛА ПЛЯЖУ', '• Купатися у буйках', '• Не пірнати з пірсів', '• Діти — з дорослими', '• Прибирай за собою', 'Вода  +24°', 'Повітря  +28°', 'Рятувальники: 101'] },
  { k: 'notice:dive', kind: 'notice', w: 256, h: 128, t: ['НЕ ПІРНАТИ!', 'МІЛКО'], fg: '#B8322A', bg: '#F3EEE2' },
  { k: 'notice:buoy', kind: 'notice', w: 256, h: 128, t: ['ЗА БУЙКИ', 'НЕ ЗАПЛИВАТИ'], fg: '#1F4E8C', bg: '#F3EEE2' },
  { k: 'notice:hop', kind: 'notice', w: 256, h: 128, t: ['ПОСАДКА НА ХОДУ', 'ТРИМАЙТЕСЯ!'], fg: '#1F4E8C', bg: '#F2DFA0' },
  { k: 'notice:cats', kind: 'notice', w: 256, h: 128, t: ['КОТІВ НЕ ГОДУВАТИ', '(вони брешуть)'], fg: '#4a3a2a', bg: '#E8DCC0' },
  ...Array.from({ length: 12 }, (_, i): Def => ({ k: 'km:' + (i + 1), kind: 'km', w: 100, h: 80, t: [((i + 1) / 2).toFixed(1).replace('.0', '').replace('.', ',')] })),
  { k: 'mural:sea', kind: 'mural', w: 640, h: 150, t: ['sea'] }, { k: 'mural:mama', kind: 'mural', w: 640, h: 150, t: ['mama'] }, { k: 'mural:fish', kind: 'mural', w: 640, h: 150, t: ['fish'] },
  ...['sun', 'fish', 'boat', 'cat', 'crab', 'gull', 'daisy', 'anchor'].map((d): Def => ({ k: 'decal:' + d, kind: 'decal', w: 96, h: 96, t: [d] })),
];

const rects: Record<string, Rect> = {}; const px: Record<string, [number, number]> = {};
{ // shelf pack, deterministic
  const order = DEFS.map((d, i) => ({ d, i })).sort((a, b) => (a.d.kind === 'white' ? -1 : b.d.kind === 'white' ? 1 : b.d.h - a.d.h || a.i - b.i));
  let x = 0, y = 0, sh = 0; const pad = 4;
  for (const { d } of order) {
    if (x + d.w + pad > ATLAS) { x = 0; y += sh; sh = 0; }
    px[d.k] = [x, y]; sh = Math.max(sh, d.h + pad);
    rects[d.k] = { u0: (x + 1) / ATLAS, v0: 1 - (y + d.h - 1) / ATLAS, u1: (x + d.w - 1) / ATLAS, v1: 1 - (y + 1) / ATLAS, ar: d.w / d.h };
    x += d.w + pad;
  }
  if (y + sh > ATLAS) throw new Error('sign atlas overflow ' + (y + sh));
}
export const keys: readonly string[] = Object.keys(rects);
/** uv of a plain white texel */
export const WHITE: [number, number] = [32 / ATLAS, 1 - 32 / ATLAS];
export const rect = (k: string): Rect => rects[k] ?? rects.white;
export const uvOf = (k: string): number[] => { const r = rect(k); return [r.u0, r.v0, r.u1, r.v1]; };

export function drawAtlas(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, ATLAS, ATLAS);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t: string, font: string, size: number, maxW: number) => { g.font = `${size}px ${font}`; const w = g.measureText(t).width; if (w > maxW) g.font = `${size * maxW / w}px ${font}`; };
  const wear = (w: number, h: number, seed: number, k = 0.1) => { // restrained stains, deterministic
    let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < w * h / 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '60,40,20' : '255,250,235'},${r() * k})`; g.beginPath(); g.ellipse(r() * w, r() * h, r() * 14 + 1, r() * 5 + 1, r() * 3, 0, 7); g.fill(); }
  };
  DEFS.forEach((d, i) => {
    const [x, y] = px[d.k], { w, h } = d, t = d.t ?? [];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    const bg = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
    switch (d.kind) {
      case 'white': bg('#fff'); break;
      case 'name': bg('#1F4E8C'); g.strokeStyle = '#F3EEE2'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#F7F3E8'; fit(t[0], '"PT Sans Narrow"', 38, w - 30); g.fillText(t[0], w / 2, h / 2 + 2); wear(w, h, 77 + i); break;
      case 'menu': bg(d.bg!); g.fillStyle = d.fg!; fit(t[0], '"Russo One"', 34, w - 26); g.fillText(t[0], w / 2, h / 2 + 2); g.strokeStyle = d.fg!; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8); g.globalAlpha = 1; wear(w, h, 177 + i); break;
      case 'cut': g.fillStyle = d.fg!; fit(t[0], `"${d.font}"`, h * 0.86, w - 14); g.fillText(t[0], w / 2, h / 2 + h * 0.04); break;
      case 'km': bg('#2F7D8C'); g.fillStyle = '#fff'; g.font = '46px "Russo One"'; g.fillText(t[0], w / 2, 32); g.font = '22px "PT Sans"'; g.fillText('км', w / 2, 64); break;
      case 'notice': bg(d.bg!); g.strokeStyle = d.fg!; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = d.fg!; fit(t[0], '"Russo One"', 32, w - 30); g.fillText(t[0], w / 2, h * 0.36); fit(t[1], '"PT Sans"', 28, w - 30); g.fillText(t[1], w / 2, h * 0.7); wear(w, h, 5 + i); break;
      case 'chalk': bg('#2C332F'); wear(w, h, 9 + i, 0.06); t.forEach((s, j) => { g.fillStyle = ['#F4F1E6', '#F2D77E', '#E9A7A0', '#BFE0D8', '#F4F1E6'][j % 5]; fit(s, 'Caveat', 46, w - 20); g.save(); g.translate(w / 2, 34 + j * 50); g.rotate((j % 2 ? 1 : -1) * 0.03); g.fillText(s, 0, 0); g.restore(); }); break;
      case 'rules': bg('#F3EEE2'); g.fillStyle = '#1F4E8C'; g.fillRect(0, 0, w, 48); g.fillStyle = '#fff'; fit(t[0], '"Russo One"', 26, w - 20); g.fillText(t[0], w / 2, 25);
        g.textAlign = 'left'; g.fillStyle = '#23303a'; for (let j = 1; j < 5; j++) { fit(t[j], '"PT Sans"', 24, w - 24); g.fillText(t[j], 12, 48 + j * 34); }
        g.textAlign = 'center'; g.fillStyle = '#2E86A0'; for (let j = 5; j < 7; j++) { fit(t[j], '"Russo One"', 27, w - 30); g.fillText(t[j], w / 2, 60 + j * 36); } g.fillStyle = '#B8322A'; fit(t[7], '"PT Sans"', 22, w - 30); g.fillText(t[7], w / 2, 318); wear(w, h, 400); break;
      case 'mural': {
        const wave = (yy: number, a: number, c: string, f: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let q = 0; q <= w; q += 4) g.lineTo(q, yy + Math.sin(q * f + a) * 9 + Math.sin(q * f * 2.3 + a) * 4); g.lineTo(w, h); g.fill(); };
        bg(t[0] === 'mama' ? '#E6B566' : t[0] === 'fish' ? '#8FC7C4' : '#F0CB9A');
        if (t[0] === 'sea') { g.fillStyle = '#E8825A'; g.beginPath(); g.arc(470, 84, 46, 0, 7); g.fill(); wave(92, 1, '#5FAFB5', 0.02); wave(108, 2, '#2E86A0', 0.028); wave(126, 4, '#1F5E7A', 0.022); g.fillStyle = '#F6F0E0'; g.beginPath(); g.moveTo(200, 30); g.lineTo(200, 100); g.lineTo(150, 100); g.fill(); g.beginPath(); g.moveTo(206, 44); g.lineTo(206, 100); g.lineTo(240, 100); g.fill(); g.fillStyle = '#8E4B3A'; g.fillRect(150, 103, 92, 9); }
        else if (t[0] === 'mama') { wave(118, 1, '#2E86A0', 0.03); g.lineJoin = 'round'; g.font = '92px "Lobster"'; g.strokeStyle = '#1F3E55'; g.lineWidth = 16; g.strokeText('Одеса-мама', w / 2, 70); g.fillStyle = '#F7F0DC'; g.fillText('Одеса-мама', w / 2, 70); }
        else for (let j = 0; j < 9; j++) { const q = 40 + j * 70, yy = 44 + (j * 53) % 70, c = ['#E8825A', '#1F5E7A', '#F2D77E', '#C98F86'][j % 4]; g.fillStyle = c; g.beginPath(); g.ellipse(q, yy, 28, 14, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(q - 24, yy); g.lineTo(q - 44, yy - 13); g.lineTo(q - 44, yy + 13); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(q + 16, yy - 3, 4, 0, 7); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(q + 17, yy - 3, 2, 0, 7); g.fill(); }
        wear(w, h, 900 + i, 0.16); break;
      }
      case 'decal': {
        const s = t[0]; bg('#F3EEE2'); g.translate(48, 48); g.lineWidth = 6; g.lineCap = 'round';
        if (s === 'sun') { g.strokeStyle = '#E2A02B'; for (let a = 0; a < 10; a++) { const q = a * 0.628; g.beginPath(); g.moveTo(Math.cos(q) * 28, Math.sin(q) * 28); g.lineTo(Math.cos(q) * 38, Math.sin(q) * 38); g.stroke(); } g.fillStyle = '#F2C04A'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill(); g.fillStyle = '#5a3a1a'; g.beginPath(); g.arc(-8, -4, 3, 0, 7); g.arc(8, -4, 3, 0, 7); g.fill(); g.strokeStyle = '#5a3a1a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 2, 10, 0.3, 2.8); g.stroke(); }
        else if (s === 'fish') { g.fillStyle = '#E8825A'; g.beginPath(); g.ellipse(4, 0, 28, 17, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-20, 0); g.lineTo(-40, -16); g.lineTo(-40, 16); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(18, -4, 4, 0, 7); g.fill(); }
        else if (s === 'boat') { g.fillStyle = '#B8322A'; g.beginPath(); g.moveTo(-34, 14); g.lineTo(34, 14); g.lineTo(22, 32); g.lineTo(-22, 32); g.fill(); g.fillStyle = '#5FA6C4'; g.beginPath(); g.moveTo(-2, 8); g.lineTo(-2, -36); g.lineTo(-28, 8); g.fill(); g.beginPath(); g.moveTo(4, 8); g.lineTo(4, -26); g.lineTo(26, 8); g.fill(); }
        else if (s === 'cat') { g.fillStyle = '#4a4a52'; g.beginPath(); g.arc(0, 6, 26, 0, 7); g.fill(); g.beginPath(); g.moveTo(-24, -4); g.lineTo(-24, -32); g.lineTo(-4, -16); g.fill(); g.beginPath(); g.moveTo(24, -4); g.lineTo(24, -32); g.lineTo(4, -16); g.fill(); g.fillStyle = '#E6D04A'; g.beginPath(); g.ellipse(-10, 2, 6, 7, 0, 0, 7); g.ellipse(10, 2, 6, 7, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(-11, -3, 3, 10); g.fillRect(9, -3, 3, 10); }
        else if (s === 'crab') { g.fillStyle = '#C8452F'; g.strokeStyle = '#C8452F'; g.beginPath(); g.ellipse(0, 8, 24, 16, 0, 0, 7); g.fill(); for (const q of [-1, 1]) { g.beginPath(); g.arc(q * 30, -14, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(q * 20, 2); g.lineTo(q * 30, -10); g.stroke(); for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(q * 18, 12 + a * 4); g.lineTo(q * 36, 14 + a * 9); g.stroke(); } } g.fillStyle = '#fff'; g.beginPath(); g.arc(-7, 0, 5, 0, 7); g.arc(7, 0, 5, 0, 7); g.fill(); }
        else if (s === 'gull') { g.strokeStyle = '#3F7FCB'; g.lineWidth = 9; g.beginPath(); g.moveTo(-38, -8); g.quadraticCurveTo(-18, -26, 0, 4); g.quadraticCurveTo(18, -26, 38, -8); g.stroke(); }
        else if (s === 'daisy') { g.fillStyle = '#fff'; g.strokeStyle = '#8aa'; g.lineWidth = 1; for (let a = 0; a < 8; a++) { g.save(); g.rotate(a * 0.785); g.beginPath(); g.ellipse(0, -24, 9, 15, 0, 0, 7); g.fill(); g.stroke(); g.restore(); } g.fillStyle = '#E2A02B'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); }
        else { g.strokeStyle = '#1F4E8C'; g.beginPath(); g.arc(0, -28, 7, 0, 7); g.moveTo(0, -20); g.lineTo(0, 30); g.moveTo(-14, -8); g.lineTo(14, -8); g.moveTo(-28, 10); g.quadraticCurveTo(-20, 32, 0, 32); g.quadraticCurveTo(20, 32, 28, 10); g.stroke(); }
        break;
      }
    }
    g.restore();
  });
}
