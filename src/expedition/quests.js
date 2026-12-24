// [Expedition] 经济、途中委托、成就与随机掉落（纯数据逻辑，Node 与浏览器共用）
(function () {
  const ECON = (FHX.ECONOMY = {
    site: { scenic: 30, ruin: 30, challenge: 80 },
    beacon: 100,
    regionComplete: 150,
    vista: 20,
    commission: { tow: 80, delivery: 60 },
    winchPrice: 200,
    winchSalvage: 40,
    checkinDropChance: 0.2,
    prices: { chains: 160, studded: 220, mud: 220, paddle: 240, snorkel: 300, tracks: 600 },
  });
  FHX.rewardForSite = function (site) {
    return ECON.site[FHX.siteKind(site)] || ECON.site.ruin;
  };

  // ---------- 途中委托：每区 2 拖车 + 1 送货（白境冰原 3 区 = 9，秋谷 1 区 = 3） ----------
  FHX.commissionsFor = function (pack) {
    if (!pack) return [];
    if (pack._commissions) return pack._commissions;
    const out = [];
    let seq = 0;
    for (const region of pack.regions || []) {
      const rb = region.bounds;
      const rs = pack.sites.filter((s) => (s.region === region.id) || (rb && s.x >= rb.x0 && s.x <= rb.x1 && s.z >= rb.z0 && s.z <= rb.z1));
      if (rs.length < 2) continue;
      const pick = (i) => rs[((i % rs.length) + rs.length) % rs.length];
      const plans = [
        { kind: 'tow', cn: '拖车回营地', a: 0, b: 1 },
        { kind: 'tow', cn: '拖车回营地', a: Math.floor(rs.length / 2), b: 0 },
        { kind: 'delivery', cn: '物资送达', a: Math.max(0, rs.length - 2), b: rs.length - 1 },
      ];
      for (const p of plans) {
        const from = pick(p.a), to = pick(p.b);
        const angA = seq * 1.37 + 0.4, angB = seq * 1.91 + 2.2;
        const id = `comm-${pack.id}-${seq}`;
        out.push({
          id, packId: pack.id, region: region.id, kind: p.kind,
          cn: `${p.cn} · ${from.cn} → ${to.cn}`, shortCn: p.cn,
          x: from.x + Math.cos(angA) * 14, z: from.z + Math.sin(angA) * 14,
          tx: to.x + Math.cos(angB) * 14, tz: to.z + Math.sin(angB) * 14,
          targetCn: to.cn, reward: ECON.commission[p.kind] || 60, radius: 60, targetRadius: 18,
        });
        seq++;
      }
    }
    pack._commissions = out;
    return out;
  };
  FHX.commissionById = function (pack, id) {
    if (!id) return null;
    return FHX.commissionsFor(pack).find((c) => c.id === id) || null;
  };

  // ---------- 成就 ----------
  FHX.ACHIEVEMENTS = [
    { id: 'first-checkin', cn: '初次记录', desc: '记录第一处点位', coins: 20, cond: (s) => (s.profile.stats.checkIns || 0) >= 1 },
    { id: 'first-beacon', cn: '第一束光', desc: '点亮第一座极光信标', coins: 40, cond: (s) => (s.profile.stats.beacons || 0) >= 1 },
    { id: 'first-vista', cn: '等一场日落', desc: '在观景位收录一次日落', coins: 20, cond: (s) => (s.profile.stats.vistas || 0) >= 1 },
    { id: 'first-photo', cn: '沿途留影', desc: '拍下第一张照片', coins: 10, cond: (s) => (s.profile.stats.photos || 0) >= 1 },
    { id: 'first-rescue', cn: '呼救成功', desc: '使用一次呼救返回信标', coins: 10, cond: (s) => (s.profile.stats.rescues || 0) >= 1 },
    { id: 'first-commission', cn: '路见不平', desc: '完成第一个途中委托', coins: 40, cond: (s) => (s.profile.stats.commissions || 0) >= 1 },
    { id: 'five-commissions', cn: '一路同行', desc: '完成五个途中委托', coins: 80, cond: (s) => (s.profile.stats.commissions || 0) >= 5 },
    { id: 'all-beacons', cn: '极光信标', desc: '点亮一张地图的全部信标', coins: 100, cond: (s) => FHX.listPacks().some((p) => { const sl = s.packs[p.id]; return sl && p.beacons.length > 0 && sl.beacons.length >= p.beacons.length; }) },
    { id: 'all-sites', cn: '无处不到', desc: '记录一张地图的全部点位', coins: 150, cond: (s) => FHX.listPacks().some((p) => { const sl = s.packs[p.id]; return sl && sl.discovered.length >= p.sites.length; }) },
    { id: 'all-vistas', cn: '看过所有的日落', desc: '收录一张地图的全部观景位', coins: 60, cond: (s) => FHX.listPacks().some((p) => { const sl = s.packs[p.id]; const vs = p.sites.filter((x) => x.vista); return sl && vs.length > 0 && vs.every((x) => sl.vistas.includes(x.id)); }) },
  ];
  FHX.checkAchievements = function (save) {
    const got = [];
    if (!save || !save.profile) return got;
    if (!Array.isArray(save.profile.achievements)) save.profile.achievements = [];
    for (const a of FHX.ACHIEVEMENTS) {
      if (save.profile.achievements.includes(a.id)) continue;
      let ok = false;
      try { ok = !!a.cond(save); } catch { ok = false; }
      if (!ok) continue;
      save.profile.achievements.push(a.id);
      if (a.coins) save.profile.coins = (save.profile.coins || 0) + a.coins;
      got.push(a);
    }
    return got;
  };

  // ---------- 绞盘库存、随机掉落 ----------
  FHX.buyWinchPiece = function (save) {
    if (!save || !save.profile) return false;
    if ((save.profile.coins || 0) < ECON.winchPrice) return false;
    const parts = FHX.normalizeParts(save.profile.parts);
    save.profile.coins -= ECON.winchPrice;
    parts.winch[1] += 1;
    parts.winchTier = FHX.getWinchTier(parts);
    return true;
  };
  FHX.mergeWinch = function (save, tier) {
    if (!save || !save.profile) return false;
    const parts = FHX.normalizeParts(save.profile.parts);
    const t = Math.floor(Number(tier) || 0);
    if (t < 1 || t >= 3 || parts.winch[t] < 2) return false;
    parts.winch[t] -= 2;
    parts.winch[t + 1] += 1;
    parts.winchTier = FHX.getWinchTier(parts);
    return true;
  };
  FHX.grantRandomDrop = function (save) {
    if (!save || !save.profile) return null;
    const parts = FHX.normalizeParts(save.profile.parts);
    const catalog = (typeof PARTS !== 'undefined' && Array.isArray(PARTS) ? PARTS : []).filter((p) => p.kind === 'tires' && p.id !== 'at');
    const unowned = catalog.filter((p) => !parts.owned.includes(p.id)).map((p) => ({ id: p.id, cn: p.cn }));
    if (!parts.snorkel && !parts.owned.includes('snorkel')) unowned.push({ id: 'snorkel', cn: '涉水喉' });
    if (unowned.length) {
      const r = FHX.nextRandom(save);
      const pick = unowned[Math.floor(r * unowned.length) % unowned.length];
      if (pick.id === 'snorkel') {
        parts.snorkel = true;
        if (!parts.owned.includes('snorkel')) parts.owned.push('snorkel');
      } else if (!parts.owned.includes(pick.id)) {
        parts.owned.push(pick.id);
      }
      return { type: 'part', id: pick.id, cn: pick.cn };
    }
    if (FHX.getWinchTier(parts) < 3) {
      parts.winch[1] += 1;
      parts.winchTier = FHX.getWinchTier(parts);
      return { type: 'winch', tier: 1, cn: '绞盘零件' };
    }
    save.profile.coins = (save.profile.coins || 0) + ECON.winchSalvage;
    return { type: 'coins', amount: ECON.winchSalvage, cn: `${ECON.winchSalvage} 金币` };
  };
  FHX.describeDrop = function (drop) {
    if (!drop) return '';
    if (drop.type === 'part') return `随机配件 · ${drop.cn}`;
    if (drop.type === 'winch') return `绞盘零件 ×1（车库可合成升阶）`;
    if (drop.type === 'coins') return `重复奖励折算 · +${drop.amount} 金币`;
    return '';
  };
})();
