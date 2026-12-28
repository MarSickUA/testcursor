// Помощники бота. Подключение в сценарии: await require('./lib.js')(p)
module.exports = p => p.evaluate(() => {
  const $ = s => document.querySelector(s); window.BOT = {
    // Нажать главную кнопку в открытом окне. true, если окно было
    modal() { const m = $('#modal'); if (m.hidden) return false; (m.querySelector('.perk') || m.querySelector('.go:not([disabled])') || m.querySelector('button')).click(); return true; },
    run(s, f, fps = 30) { for (let i = 0; i < s * fps; i++) { BOT.modal(); f?.(i / fps); G.step(1 / fps); } },
    clear() { while (mobs.length) { const m = mobs.pop(); m.R ? m.R.dispose() : G.scene.remove(m.g); } },
    // Добыть n штук предмета, перелетая от одного ресурса к другому
    seek(kind, n, tmax = 40) { const GIVE = { wood: ['oak', 'pine', 'palm'], stone: ['rock'], fiber: ['fiber'], ore: ['ore'], crystal: ['crystal'], berry: ['bush'] }[kind] || [kind], p = G.player, S = D.S, h = () => S.inv[kind] || 0, g = h(); let t = 0; while (h() < g + n && t < tmax) { S.hp = D.maxHp(); S.food = 80; let b = null, bd = 1e9; for (const q of zone().field.list) if (q.alive && GIVE.includes(q.kind)) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = q; } } if (!b) break; p.place(b.x + 1.5, b.z); p.rot = -1.57; BOT.run(.5, () => p.attack()); t += .5; } return `${kind} +${h() - g} за ${t}с`; },
    // Бой с одним врагом выбранным оружием. Возвращает строку с итогом
    fight(k, w, { tmax = 40, dist, skill = true, god = true, o } = {}) {
      const p = G.player, S = D.S; BOT.clear(); G.noSpawn = true; S.weapon = w; p.equip(); const m = spawnMob(k, p.x + 4, p.z, o); if (!m) return k + ' не появился'; m.aggro = 99; let t = 0, dmg = 0, hits = 0, st = new Set; const want = dist ?? (w === 'sword' ? 2 : 8);
      while (m.hp > 0 && t < tmax) { BOT.modal(); st.add(m.st); if (god) S.hp = Math.max(S.hp, 60); S.st = Math.max(S.st, 40); S.mp = Math.max(S.mp, 45); S.inv.arrow = Math.max(S.inv.arrow || 0, 20); const d = Math.hypot(m.x - p.x, m.z - p.z) || 1, a = Math.atan2(m.x - p.x, m.z - p.z); G.move.a = d > want ? a : a + Math.PI; const h = S.hp; if (d > want + 1.2) { p.x += Math.sin(a) * 5 / 30; p.z += Math.cos(a) * 5 / 30; } p.attack(); if (skill && Math.random() < .02) p.skill(); G.step(1 / 30); if (S.hp < h - 1) { dmg += h - S.hp; hits++; } t += 1 / 30; }
      return `${k.padEnd(11)} ${w.padEnd(6)} ${m.hp <= 0 ? 'убит за ' + t.toFixed(1) + 'с' : 'ЖИВ ' + Math.round(m.hp) + '/' + Math.round(m.max)}  урон по герою ${Math.round(dmg)} (${hits})  ${[...st].join(',')}`; },
    use() { const it = G.player.interact(); it?.f(); return it?.t; },
    say() { const L = []; for (let i = 0; i < 60 && !$('#modal').hidden; i++) { const t = $('#modal p')?.textContent; if (t !== L.at(-1)) L.push(t); const b = $('#modal [data-n]') || $('#modal [data-x]') || $('#modal .go') || $('#modal button'); b.click(); } return L; },
  };
});
