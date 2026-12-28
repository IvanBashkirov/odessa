// One small atlas for the fleet: licence-plate glyphs, liveries, and dynamic route / destination cards.
import * as THREE from 'three';
import '@fontsource/roboto-condensed/700.css';
import '@fontsource/oswald/600.css';
import A from './atlas.json';

const CH = A.glyphs.chars;
export const GLYPHS = CH;
/** encode up to 8 characters (space = 31) into two 20-bit floats */
export function encodePlate(p: string): [number, number] {
  const c = p.toUpperCase().replace(/\s/g, '').split('');
  // normal plate: 2 letters, 4 digits, 2 letters. Soviet plate: 1 letter, 4 digits, 2 letters -> first slot blank
  const slots = c.length === 7 ? [' ', ...c] : c.slice(0, 8);
  while (slots.length < 8) slots.push(' ');
  const LAT: Record<string, string> = { A: 'А', B: 'В', E: 'Е', I: 'І', K: 'К', M: 'М', H: 'Н', O: 'О', P: 'Р', C: 'С', T: 'Т', X: 'Х' };
  const v = slots.map((ch) => { const i = CH.indexOf(LAT[ch] ?? ch); return i < 0 ? 31 : i; });
  return [v[0] + v[1] * 32 + v[2] * 1024 + v[3] * 32768, v[4] + v[5] * 32 + v[6] * 1024 + v[7] * 32768];
}

const F = '"Roboto Condensed"', O = 'Oswald';
function fit(g: CanvasRenderingContext2D, t: string, x: number, y: number, w: number, h: number, font: string, color: string, k = 0.86) {
  let s = h * k; g.font = `${font.includes('Osw') ? 600 : 700} ${s}px ${font}, sans-serif`;
  const m = g.measureText(t).width; if (m > w * 0.96) { s *= (w * 0.96) / m; g.font = `${font.includes('Osw') ? 600 : 700} ${s}px ${font}, sans-serif`; }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 2, y + h / 2 + s * 0.05);
}

export class FleetAtlas {
  readonly tex: THREE.CanvasTexture;
  readonly cards: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private cg: CanvasRenderingContext2D;
  private cardIds = new Map<string, number>();
  static readonly CARD_COLS = 4; static readonly CARD_ROWS = 32;
  constructor() {
    const c = document.createElement('canvas'); [c.width, c.height] = A.size;
    this.g = c.getContext('2d')!;
    const c2 = document.createElement('canvas'); c2.width = 1024; c2.height = 1024;
    this.cg = c2.getContext('2d')!;
    const mk = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false; return t; };
    this.tex = mk(c); this.cards = mk(c2);
    this.draw();
    Promise.all([document.fonts.load(`700 40px ${F}`, 'АВ12'), document.fonts.load(`600 40px ${O}`, 'АВ12')]).then(() => { this.draw(); this.redrawCards(); }).catch(() => {});
  }
  private draw() {
    const g = this.g, r = A.rects as Record<string, number[]>;
    g.clearRect(0, 0, A.size[0], A.size[1]);
    for (let i = 0; i < CH.length; i++) {
      g.save(); g.translate(i * A.glyphs.cellW + A.glyphs.cellW / 2, A.glyphs.cellH / 2 + 4); g.scale(1.12, 1.0);
      g.font = `700 100px ${F}, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(CH[i], 0, 4); g.restore();
    }
    const T = (k: string, t: string, col: string, f = F, kk = 0.9) => { const [x, y, w, h] = r[k]; fit(g, t, x, y, w, h, f, col, kk); };
    T('police', 'ПОЛІЦІЯ', '#1a3f8f', F, 1.0); T('police102', '102', '#1a3f8f', F, 1.0);
    { const [x, y, w, h] = r.shield; g.fillStyle = '#d8b13a'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? 0.36 : 0.48; g.lineTo(x + w / 2 + Math.sin(a) * w * q, y + h / 2 - Math.cos(a) * h * q); } g.fill(); g.fillStyle = '#1a3f8f'; g.beginPath(); g.arc(x + w / 2, y + h / 2, w * 0.24, 0, 7); g.fill(); }
    T('amb', 'ЕКСТРЕНА МЕДИЧНА ДОПОМОГА', '#b8231c', F, 0.7); T('amb103', '103', '#b8231c', F, 1);
    { const [x, y, w, h] = r.cross; g.save(); g.translate(x + w / 2, y + h / 2); g.fillStyle = '#1f55a8'; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.fillRect(-w * 0.12, -h * 0.46, w * 0.24, h * 0.92); } g.fillStyle = '#fff'; g.fillRect(-2, -h * 0.3, 4, h * 0.6); g.restore(); }
    T('fire', 'ПОЖЕЖНО-РЯТУВАЛЬНА', '#f3f0e6', F, 0.8); T('fire101', '101', '#f3f0e6', F, 1);
    T('gas', 'АВАРІЙНА ГАЗОВА', '#b3261e', F, 0.85); T('gas104', 'ГАЗ 104', '#b3261e', F, 0.95);
    { const [x, y, w, h] = r.checker; const n = 16, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#17181a' : '#f2c21c'; g.fillRect(x + i * s, y + (j * h) / 2, s + 1, h / 2 + 1); } }
    T('taxi', 'ТАКСІ', '#17181a', F, 1);
    { const [x, y, w, h] = r.tricolor; g.fillStyle = '#1f5fc0'; g.fillRect(x, y, w, h / 2); g.fillStyle = '#f5cf2a'; g.fillRect(x, y + h / 2, w, h / 2); }
    T('bread', 'ХЛІБ', '#8a4a1c', O, 0.9); T('garbage', 'ЧИСТЕ МІСТО · СОЮЗ', '#f0ede2', F, 0.8); T('delivery', 'ДОСТАВКА · ОДЕСА', '#1f4e8c', O, 0.75);
    T('tramnum', '3324', '#ede3c8', O, 0.95); T('price', '8 грн', '#17181a', F, 0.8); T('cargo', 'ВАНТАЖНІ ПЕРЕВЕЗЕННЯ', '#1f3f6c', F, 0.75); T('city', 'ОДЕСМІСЬКЕЛЕКТРОТРАНС', '#1f4e9c', F, 0.7); T('newpost', 'МЕБЛІ · ПЕРЕЇЗДИ', '#7a2a22', F, 0.75);
    this.tex.needsUpdate = true;
  }
  /** slot 0..127 holding a text card; kinds: led (amber on black), card (dark on yellow), plain (black on white) */
  card(text: string, kind: 'led' | 'card' | 'white' = 'white', aspect = 5.3): number {
    const key = kind + aspect + '|' + text;
    let id = this.cardIds.get(key);
    if (id === undefined) {
      id = this.cardIds.size % (FleetAtlas.CARD_COLS * FleetAtlas.CARD_ROWS);
      this.cardIds.set(key, id); this.drawCard(id, text, kind, aspect);
    }
    return id;
  }
  private drawCard(id: number, text: string, kind: string, aspect: number) {
    const w = 1024 / FleetAtlas.CARD_COLS, h = 1024 / FleetAtlas.CARD_ROWS, x = (id % FleetAtlas.CARD_COLS) * w, y = Math.floor(id / FleetAtlas.CARD_COLS) * h, g = this.cg;
    g.fillStyle = kind === 'led' ? '#0b0b0a' : kind === 'card' ? '#f1c62d' : '#f4f2ea'; g.fillRect(x, y, w, h);
    // cells are 8:1; squeeze so the text looks right on a card of the given aspect
    const k = 8 / aspect; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(k, 1);
    fit(g, text, 1, 0, w / k - 2, h, F, kind === 'led' ? '#ffb02e' : '#141414', 1.02); g.restore();
    this.cards.needsUpdate = true;
  }
  private redrawCards() { for (const [k, id] of this.cardIds) { const i = k.indexOf('|'), m = /^([a-z]+)([\d.]+)/.exec(k)!; this.drawCard(id, k.slice(i + 1), m[1], Number(m[2])); } }
}
