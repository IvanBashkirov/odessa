// Who are you today: the player's look, chosen here or in the notebook. Stored by the player system (setAvatar).
import type { GameContext } from '@/core/api';
import type { CharactersApi, PlayerLook } from '@/systems/characters/api';
import type { PlayerApi } from '@/systems/player/api';
import { h } from './dom';
import { t } from './i18n';

const looks = (ctx: GameContext): readonly PlayerLook[] => ctx.use<CharactersApi>('characters')?.playerLooks ?? [];
const current = (ctx: GameContext) => { try { const s = localStorage.getItem('odessa.avatar'); return s ? looks(ctx).findIndex((l) => JSON.stringify(l.spec) === s) : 0; } catch { return 0; } };

/** one quiet row of names; empty until the characters system is up, and for good if it never is */
export function lookRow(ctx: GameContext): HTMLElement {
  const row = h('div.t-looks', { role: 'group' });
  const paint = () => {
    const all = looks(ctx); if (!all.length) return;
    const on = current(ctx);
    row.setAttribute('aria-label', t('whoToday'));
    row.replaceChildren(h('span', null, t('whoToday')), ...all.map((l, i) => h(`button${i === on ? '.on' : ''}`, { 'aria-pressed': String(i === on), onclick: () => {
      (ctx.player as PlayerApi).setAvatar?.(l.spec);
      ctx.bus.emit('player:look', { id: l.id, spec: l.spec });
      paint(); (row.children[i + 1] as HTMLElement).focus();
    } }, l.label[ctx.settings.lang])));
  };
  if (ctx.has('characters')) paint(); else void ctx.when('characters').then(paint);
  return row;
}
