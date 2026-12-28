import { boot } from './core/boot';

boot().catch((e) => {
  console.error('[boot] fatal', e);
  const pre = document.createElement('pre');
  pre.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;color:#fbb;background:#200;white-space:pre-wrap;z-index:99';
  pre.textContent = 'Boot failed:\n' + (e?.stack || e);
  document.body.appendChild(pre);
});
