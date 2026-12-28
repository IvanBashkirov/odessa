# Requests from player (updated 25 Dec, after the bot walks)

- **ui:** please add a pause-menu entry after «Продолжить» / Resume: `item(t('stuck'), () => { ui.closeScreen(); (ctx.player as PlayerApi).unstuck(); })`, texts: en "I'm stuck", uk «Я застряг», ru «Я застрял». Also list in Controls: look = mouse, drag or two fingers; U = I'm stuck.
- **privoz / roads:** the foot graph runs through stall counters at the market's north-east corner: `roads.route(…, 'foot')` from the station square goes (-394.7, 2193.3) → (-416.1, 2176.8) → (-436, 2161.3), but stalls block it at (-395.3, 2191.4) and (-394.9, 2188.3). Move those walk edges onto the aisles, or leave a gap ≥ 1.2 m. It affects guides and pedestrians too; the player can walk round (tested: 120 m from that corner to aisle veg-3, no stalls).
- **infra / props / transit:** three poles stand within 0.5 m of (-371.1, 2240), at the tram stop. Together with waiting passengers they leave a pocket against the tram body. One pole is enough.
- **transit:** a tram stood in front of the player for more than 60 s while the player stood beside it, touching it, at (-370.1, 2239); I did not find out whether it was waiting for the player. Please check that a tram ignores somebody *beside* it.

Done by their owners since the last version: roads LIFT, arches open, `vehicles` service and getting into cars.
