// Каждый враг против каждого оружия, потом босс
module.exports = async ({ p, sim }) => {
  await require('./lib.js')(p); await p.evaluate(() => { D.S.pos = [30, 52]; enter(); }); await sim(.3);
  const kinds = await p.evaluate(() => { const S = D.S; Object.assign(S.gear, { sword: 2, bow: 2, staff: 2, shield: 1, armor: 1 }); S.spells = { fire: 1, ice: 1, storm: 1, light: 1 }; S.day = 3; S.tod = .75; G.player.place(6, 58, 0); return Object.keys(MOBS).filter(k => !MOBS[k].boss); });
  for (const k of kinds) for (const w of ['sword', 'bow', 'staff']) console.log(await p.evaluate(([k, w]) => { const L = ['fire', 'ice', 'storm', 'light']; D.S.spell = L[(window._i = (window._i || 0) + 1) % 4]; G.player.place(6, 58, 0); return BOT.fight(k, w) + (w === 'staff' ? ' ' + D.S.spell : ''); }, [k, w]));
  console.log(await p.evaluate(() => { const S = D.S; S.gear.sword = 3; S.gear.armor = 2; S.stage = 3; G.player.place(W.LH.x + 4, W.LH.z + 14); return ['sword', 'bow', 'staff'].map(w => { S.won = false; return BOT.fight('guardian', w, { tmax: 150 }); }).join('\n'); }));
};
