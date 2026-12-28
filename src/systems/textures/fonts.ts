import '@fontsource/pt-sans/cyrillic-400.css'; import '@fontsource/pt-sans/cyrillic-700.css'; import '@fontsource/pt-sans/latin-400.css'; import '@fontsource/pt-sans/latin-700.css';
import '@fontsource/pt-sans-narrow/cyrillic-400.css'; import '@fontsource/pt-sans-narrow/cyrillic-700.css'; import '@fontsource/pt-sans-narrow/latin-400.css'; import '@fontsource/pt-sans-narrow/latin-700.css';
import '@fontsource/pt-serif/cyrillic-400.css'; import '@fontsource/pt-serif/cyrillic-700.css'; import '@fontsource/pt-serif/latin-400.css'; import '@fontsource/pt-serif/latin-700.css';
import '@fontsource/oswald/cyrillic-600.css'; import '@fontsource/oswald/cyrillic-700.css'; import '@fontsource/oswald/latin-600.css'; import '@fontsource/oswald/latin-700.css';
import '@fontsource/lobster/cyrillic-400.css'; import '@fontsource/lobster/latin-400.css'; import '@fontsource/russo-one/cyrillic-400.css'; import '@fontsource/russo-one/latin-400.css';
import '@fontsource/playfair-display/cyrillic-700.css'; import '@fontsource/playfair-display/latin-700.css'; import '@fontsource/caveat/cyrillic-700.css'; import '@fontsource/caveat/latin-700.css';
import '@fontsource/roboto-condensed/cyrillic-500.css'; import '@fontsource/roboto-condensed/cyrillic-700.css'; import '@fontsource/roboto-condensed/latin-500.css'; import '@fontsource/roboto-condensed/latin-700.css';
import { FONT_SPECS } from './signs';

/** Starts at module load, so the files are usually in before the first init() runs. */
export const fontsReady: Promise<void> = Promise.allSettled(FONT_SPECS.map((f) => document.fonts.load(f, 'АбвіїєґЖ № AbR 0123'))).then((r) => {
  const bad = r.filter((x) => x.status === 'rejected' || !(x as any).value?.length).length;
  if (bad) console.warn(`[textures] ${bad} font faces did not load`);
});
