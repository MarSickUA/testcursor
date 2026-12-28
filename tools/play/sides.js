// Все поручения жителей: взять, выполнить, сдать. ONLY=fox,letters пройдёт только эти. Печатает, какое не закрылось
module.exports = async ({ p, sim, travel }) => {
  await require('./lib.js')(p); const ev = (f, a) => p.evaluate(f, a), t0 = Date.now(); let bad = 0;
  await ev(() => { const S = D.S; S.pos = [20, 50]; S.day = 3; S.tod = .3; Object.assign(S.gear, { sword: 3, bow: 2, axe: 1, pick: 2, shield: 1, armor: 1 }); Object.assign(S.flags, { camp: 1, crypt: 1, necro: 1, cryptKey: 1, cryptGate: 1, cave: 1, queen: 1, boat: 1, ash: 1 }); S.stage = 3; S.won = true; S.quest = 20; enter(); });
  await sim(.1); await p.waitForFunction('!G.title'); await sim(.5);
  await ev(async () => {
    const M = await import('./src/side.js'), q = s => [...document.querySelectorAll(s)], P = () => G.player, wait = ms => new Promise(r => setTimeout(r, ms)); G.noSpawn = true; BOT.clear();
    Object.assign(BOT, {
      M, st: id => M.sideState(M.SIDE.find(q => q.id === id)),
      // Подойти к жителю, говорить, пока не появится кнопка re, и нажать её
      async meet(n, re) { for (let i = 0; i < 40 && !M.folk[n]; i++) { BOT.run(.1); await wait(120); } const f = M.folk[n]; if (!f) return 'нет ' + n; let t = ''; for (let i = 0; i < 24; i++) { const a = i * .9, r = 1.1 + i * .05; P().place(f.x + Math.cos(a) * r, f.z + Math.sin(a) * r); BOT.clear(); G.step(1 / 30); const it = P().interact(); t = it?.t || ''; if (t.includes(n.split(' ')[1])) { it.f(); break; } } return t.includes(n.split(' ')[1]) ? BOT.press1(re) : 'не заговорил: ' + t; },
      press1(re) { for (let i = 0; i < 40; i++) { const L = q('#modal button').filter(b => b.offsetParent), b = L.find(b => re.test(b.textContent)); if (b) { b.click(); BOT.say(); return 'ок'; } if (document.querySelector('#modal').hidden) return 'нет кнопки'; (document.querySelector('#modal [data-n]') || L[0])?.click(); } return 'кнопка не нашлась'; },
      go(x, z, re) { for (let i = 0; i < 30; i++) { const a = i * .9, r = .7 + i * .06; P().place(x + Math.cos(a) * r, z + Math.sin(a) * r); BOT.clear(); G.step(1 / 30); const it = P().interact(); if (re.test(it?.t || '')) { it.f(); BOT.run(.4); BOT.say(); return it.t; } } return 'нет действия у ' + [x, z].map(v => v.toFixed(0)); },
      kill(k, n) { let t = ''; for (let i = 0; i < n; i++) t = BOT.fight(k, 'sword', { tmax: 30 }); BOT.run(.3); return t; },
    });
  });
  const L = await ev(() => BOT.M.SIDE.map(q => ({ id: q.id, n: q.n, t: q.t, k: q.k, kill: q.kill, cost: q.cost, count: q.count, zone: q.zone }))), only = process.env.ONLY?.split(',');
  if (only) await ev(L => { for (const id of L) D.S.side[id] = { done: 1 }; }, L.map(q => q.id).filter(id => !only.includes(id))); // житель предлагает дела по очереди
  const DO = {
    fox: () => ev(async () => { D.S.inv.meat = 9; const r = []; for (let i = 0; i < 6 && BOT.st('fox') === 'on'; i++) { const f = BOT.M.folk.fox; if (!f) return 'лисы нет'; r.push(BOT.go(f.x, f.z, /лис/i)); BOT.run(3); } return r.join(', '); }),
    letters: () => ev(() => { const r = []; for (let i = 0; i < 5; i++) { const s = BOT.M.SIDE.find(q => q.id === 'letters').spots(); if (!s.length) break; r.push(BOT.go(...s[0], /бутыл/)); } return r.length + ' бутылок, последняя: ' + r.at(-1); }),
    candle: () => ev(() => { const r = []; for (let i = 0; i < 5; i++) { const s = BOT.M.SIDE.find(q => q.id === 'candle').spots(); if (!s.length) break; r.push(BOT.go(...s[0], /свеч/)); } return r.length + ' свечей, последняя: ' + r.at(-1); }),
    guard: async () => { const a = await ev(() => BOT.meet('Стражник Орм', /темноты|дозор/)); await p.waitForTimeout(1500); await sim(1); const b = await ev(() => D.S.tod < .6 ? 'светло' : BOT.meet('Стражник Орм', /дозор/)); return `${a}, ${b}, ` + await ev(() => { const P = G.player, S = D.S, C = zone().places.camp; let t = 0; P.place(C[0], C[1] + 2); while (BOT.M.watch && t < 150) { BOT.modal(); S.hp = D.maxHp(); S.st = 90; const m = mobs.filter(m => m.hp > 0 && m.aggro > 0).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (m) { const d = Math.hypot(m.x - P.x, m.z - P.z); if (d > 3) P.place(m.x + 1.6, m.z, -1.57); P.attack(); } G.step(1 / 30); t += 1 / 30; } return `дозор ${t.toFixed(0)}с`; }); },
    // место каски игра не показывает, её ищут сами, поэтому и бот обходит весь грот
    helmet: async () => { await travel('cave'); await sim(.5); const r = await ev(() => { for (let x = -56; x < 56; x += 1.5) for (let z = -56; z < 56; z += 1.5) { G.player.place(x, z); const it = G.player.interact(); if (/каск/i.test(it?.t || '')) { it.f(); BOT.run(.4); return `${it.t} у ${x},${z}`; } } return 'каски нет'; }); await travel('isle', 'cave'); await sim(.5); return r; },
  };
  for (const q of L.filter(q => !only || only.includes(q.id))) {
    const r = []; try {
      const s0 = await ev(id => BOT.st(id), q.id); if (s0 !== 'new') r.push('состояние ' + s0); r.push('взял ' + await ev(q => BOT.meet(q.n, /Берусь/), q));
      if (DO[q.id]) r.push(await DO[q.id]()); else if (q.kill) { if (q.zone) { await travel(q.zone); await sim(.5); } r.push(await ev(q => { G.player.place(...({ crypt: [0, 8], cave: [5, -14] }[q.zone] || [6, 58])); return BOT.kill(q.kill[0], q.k).trim(); }, q)); if (q.zone) { await travel('isle', q.zone); await sim(.5); } }
      else if (q.cost) await ev(c => { for (const k in c) D.S.inv[k] = (D.S.inv[k] || 0) + c[k]; }, q.cost); else if (q.count) await ev(q => { for (let i = 0; i < q.k; i++) G.onGain(q.count, 1); }, q);
      await ev(() => BOT.run(.6)); r.push('сдал ' + await ev(q => BOT.meet(q.n, /Отдать|Забрать/), q)); await ev(() => { G.cutCine?.(); BOT.run(1); BOT.say(); });
    } catch (e) { r.push('СБОЙ ' + String(e).slice(0, 220)); }
    const done = await ev(id => BOT.st(id), q.id); if (done !== 'done') bad++; console.log(`${done === 'done' ? 'да ' : 'НЕТ'} ${q.id.padEnd(8)} ${q.t}: ${r.join('; ')}${done === 'done' ? '' : ' [' + done + ']'}`);
  }
  console.log(bad ? `не закрылось: ${bad}` : 'все поручения выполнены', `за ${((Date.now() - t0) / 1000).toFixed(0)}с, монет ${await ev(() => D.S.inv.coin)}`);
};
