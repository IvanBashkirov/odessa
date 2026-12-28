type Kid = Node | string | number | null | undefined | false;
/** h('div.plate.big', {onclick}, kids…) */
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Record<string, any> | null, ...kids: (Kid | Kid[])[]): T {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div') as T;
  if (cls.length) el.className = cls.join(' ');
  if (props) for (const k in props) {
    const v = props[k];
    if (v === undefined || v === null) continue;
    if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) (el as any)[k] = v;
    else if (k in el && k !== 'list') (el as any)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export function setText(el: HTMLElement, s: string) { if (el.textContent !== s) el.textContent = s; }
export function icon(name: keyof typeof PATHS, size = 20): HTMLElement {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
  return s;
}
export const PATHS = {
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  house: '<path d="M4 20V9.5L12 4l8 5.5V20z"/><path d="M10 20v-6h4v6"/>',
  street: '<path d="M7 21L10 3M17 21L14 3M12 5v2M12 11v2M12 17v3"/>',
  place: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.400"/>',
  tram: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M6 12.500h12M9 21l1.500-3M15 21l-1.500-3M9 3h6M12 3v3"/>',
  food: '<path d="M6 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM17 10.500h1.500a2 2 0 0 1 0 4H17M9 3v3M13 3v3"/>',
  shop: '<path d="M5 9l1-5h12l1 5M5 9v11h14V9M5 9h14M9 20v-6h6v6"/>',
  culture: '<path d="M3 9l9-5 9 5zM5 9v9M9.700 9v9M14.300 9v9M19 9v9M3 20h18"/>',
  park: '<path d="M12 21v-6M12 15c-4 0-6-2.500-6-5.500S9 3 12 3s6 3.500 6 6.500S16 15 12 15z"/>',
  beach: '<path d="M3 19c2 0 2-1.500 4.500-1.500S10 19 12 19s2-1.500 4.500-1.500S19 19 21 19M12 15L9 5M4 9c1-4 8-6 12-1z"/>',
  school: '<path d="M2.500 9L12 5l9.500 4L12 13zM6 11v5c3 2.500 9 2.500 12 0v-5"/>',
  health: '<path d="M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z"/>',
  monument: '<path d="M8 21h8M9 21l1-14h4l1 14M12 7V3"/>',
  pin: '<path d="M6 21V4h11l-2.500 4L17 12H6"/>',
  walk: '<circle cx="13" cy="4" r="1.700"/><path d="M9 21l3-6-2-3 1-5 4 3 3 1M10 8l-3 2v3M12 15l3 2 1 4"/>',
} as const;
export type IconName = keyof typeof PATHS;
