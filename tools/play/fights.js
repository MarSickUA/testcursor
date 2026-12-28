// Каждый враг против каждого оружия у себя дома. ZONE=isle | cave | crypt | ash: четыре части можно пустить разом.
// BOSS=alpha | guardian | queen | necro | wyvern: вместо обычных врагов хозяин локации, WPN=sword | bow | staff чем драться (без WPN: меч, а по летающему лук)
const HOME = {
  isle: { at: [6, 58], day: 3, gear: 2, mobs: 'slime wisp wolf shade deer stag fox minion skelrogue bonegolem' },
  cave: { at: [5, -14], day: 4, gear: 2, mobs: 'cslime spore miner bat' },
  crypt: { at: [0, 8], day: 5, gear: 2, mobs: 'minion skelrogue skelwar skelmage bonegolem mimic bat' },
  ash: { at: [2, 84], day: 8, gear: 3, mobs: 'magma cinder ashling ashrogue ashwar firebat fortlord' },
};
// Где хозяин просыпается от того, что герой подошёл; у Стража этого нет, его будит маяк
const LAIR = { alpha: ['isle', [-40, 47]], guardian: ['isle', [88, -20], 1], queen: ['cave'], necro: ['crypt'], wyvern: ['ash'] };
module.exports = async ({ p, sim, travel }) => {
  const B = process.env.BOSS, z = B ? LAIR[B][0] : process.env.ZONE || 'isle', H = HOME[z], w = process.env.WPN; await require('./lib.js')(p);
  await p.evaluate(H => { const S = D.S; S.pos = [30, 52]; S.day = H.day; S.tod = .3; S.flags.boat = S.flags.ash = S.flags.cryptKey = S.flags.cryptGate = 1; Object.assign(S.gear, { sword: H.gear, bow: H.gear, staff: H.gear, shield: H.gear - 1, armor: H.gear - 1 }); S.spells = { fire: 1, ice: 1, storm: 1, light: 1 }; enter(); }, H); await sim(.3);
  if (z !== 'isle') { await travel(z, z === 'ash' ? 'boat' : undefined); await sim(.5); } else if (!B) await p.evaluate(() => { D.S.tod = .75; });
  if (B) {
    await p.evaluate(async ([k, at, spawn]) => { const o = at || zone().places[{ necro: 'crypt', wyvern: 'dragon' }[k] || k]; G.noSpawn = true; G.god = true; if (spawn) BOT.clear(); G.player.place(o[0], o[1] + 1.2); for (let i = 0; i < 40 && !mobs.some(m => m.k === k); i++) { if (spawn) spawnMob(k, o[0] + 4, o[1]); BOT.run(.5); await new Promise(r => setTimeout(r, 60)); } G.god = false; }, [B, LAIR[B][1], LAIR[B][2]]);
    return console.log(B, w || 'меч и лук', await p.evaluate(w => BOT.boss(200, w), w));
  }
  for (const k of H.mobs.split(' ')) for (const w of ['sword', 'bow', 'staff']) console.log(await p.evaluate(([k, w, at]) => { const L = ['fire', 'ice', 'storm', 'light']; D.S.spell = L[(window._i = (window._i || 0) + 1) % 4]; G.player.place(...at, 0); return BOT.fight(k, w) + (w === 'staff' ? ' ' + D.S.spell : ''); }, [k, w, H.at]).catch(e => k + ' ' + w + ' ' + String(e).slice(0, 160)));
};
