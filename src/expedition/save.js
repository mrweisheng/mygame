// [Expedition] 存档 v3：全局档案 + 按地图包隔离的探索切片 + 旧版迁移 + 坐标校验
// 纯数据函数，Node 可直接测试。
(function () {
  FHX.SAVE_VERSION = 3;
  FHX.MAX_PHOTOS = 12;

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  FHX.createEmptyPackSlice = function () {
    return {
      player: null,
      discovered: [],
      checkIns: [],
      beacons: [],
      vistas: [],
      known: { sites: [], beacons: [] },
      revealed: '',
      target: '',
      tasks: { active: null, completed: [] },
      visitedAt: 0,
      distance: 0,
    };
  };

  FHX.createSaveV3 = function (packId) {
    return {
      version: 3,
      updatedAt: Date.now(),
      playTime: 0,
      profile: {
        coins: 0,
        parts: { owned: ['at'], tires: 'at', winchTier: 0, winch: { 1: 0, 2: 0, 3: 0 }, snorkel: false },
        achievements: [],
        stats: { distance: 0, photos: 0, checkIns: 0, beacons: 0, vistas: 0, rescues: 0, commissions: 0 },
        flags: {},
        settings: { muted: false, lightsOn: true, volume: 0.82, music: 0.8, quality: 'auto', dynamicRes: true, hud: true, reduceMotion: false },
        worldTime: 17.2,
        rng: 20261223,
        currentPackId: packId,
      },
      packs: { [packId]: FHX.createEmptyPackSlice() },
      photos: [],
    };
  };

  function normalizeParts(parts) {
    if (!parts || typeof parts !== 'object') return { owned: ['at'], tires: 'at', winchTier: 0, winch: { 1: 0, 2: 0, 3: 0 }, snorkel: false };
    if (!Array.isArray(parts.owned) || !parts.owned.includes('at')) parts.owned = ['at'];
    if (typeof parts.tires !== 'string') parts.tires = 'at';
    if (!parts.winch || typeof parts.winch !== 'object') parts.winch = { 1: 0, 2: 0, 3: 0 };
    for (const k of [1, 2, 3]) parts.winch[k] = Math.max(0, Math.min(99, Math.floor(Number(parts.winch[k]) || 0)));
    parts.winchTier = Math.max(0, Math.min(3, Math.floor(Number(parts.winchTier) || 0)));
    // 旧存档只有 winchTier：迁移成对应阶的一件库存
    if (parts.winchTier > 0 && parts.winch[1] + parts.winch[2] + parts.winch[3] === 0) parts.winch[parts.winchTier] = 1;
    parts.winchTier = FHX.getWinchTier(parts);
    parts.snorkel = !!parts.snorkel || parts.owned.includes('snorkel');
    return parts;
  }
  FHX.normalizeParts = normalizeParts;
  FHX.getWinchTier = function (parts) {
    if (!parts) return 0;
    const w = parts.winch;
    if (w && typeof w === 'object') {
      for (let t = 3; t >= 1; t--) if ((Number(w[t]) || 0) > 0) return t;
      return 0;
    }
    return Math.max(0, Math.min(3, Math.floor(Number(parts.winchTier) || 0)));
  };
  FHX.nextRandom = function (save) {
    if (!save || !save.profile) return Math.random();
    let s = (save.profile.rng >>> 0) || 1;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    save.profile.rng = s;
    return s / 4294967296;
  };

  FHX.ensurePackSlice = function (save, packId) {
    if (!save.packs[packId]) save.packs[packId] = FHX.createEmptyPackSlice();
    const slice = save.packs[packId];
    for (const k of ['discovered', 'checkIns', 'beacons', 'vistas']) if (!Array.isArray(slice[k])) slice[k] = [];
    if (!slice.known || typeof slice.known !== 'object') slice.known = { sites: [], beacons: [] };
    if (!Array.isArray(slice.known.sites)) slice.known.sites = [];
    if (!Array.isArray(slice.known.beacons)) slice.known.beacons = [];
    if (typeof slice.revealed !== 'string') slice.revealed = '';
    if (typeof slice.target !== 'string') slice.target = '';
    if (!slice.tasks || typeof slice.tasks !== 'object') slice.tasks = { active: null, completed: [] };
    if (!Array.isArray(slice.tasks.completed)) slice.tasks.completed = [];
    if (typeof slice.tasks.active !== 'string') slice.tasks.active = null;
    if (typeof slice.distance !== 'number' || !Number.isFinite(slice.distance)) slice.distance = 0;
    if (typeof slice.visitedAt !== 'number') slice.visitedAt = 0;
    return slice;
  };

  // 地图扩容后，把旧边界下的显影位图按坐标搬到新网格，避免老存档地图全黑。
  const LEGACY_REVEAL = {
    frost: { bounds: { x0: -3072, x1: 1024, z0: -512, z1: 4608 } },
    autumn: { bounds: { x0: -920, x1: 920, z0: -720, z1: 900 } },
  };
  FHX.migrateReveal = function (pack, slice) {
    const legacy = pack && LEGACY_REVEAL[pack.id];
    if (!legacy || !slice || !slice.revealed) return false;
    const CELL = 32;
    const ob = legacy.bounds;
    const oldCols = Math.max(1, Math.ceil((ob.x1 - ob.x0) / CELL));
    const oldRows = Math.max(1, Math.ceil((ob.z1 - ob.z0) / CELL));
    let raw;
    try {
      if (typeof Buffer !== 'undefined') raw = new Uint8Array(Buffer.from(slice.revealed, 'base64'));
      else { const bin = atob(slice.revealed); raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i); }
    } catch { return false; }
    if (raw.length !== oldCols * oldRows) return false;
    const dims = FHX.revealDims(pack);
    const next = new Uint8Array(dims.cols * dims.rows);
    const ox = Math.round((ob.x0 - pack.bounds.x0) / CELL), oz = Math.round((ob.z0 - pack.bounds.z0) / CELL);
    for (let j = 0; j < oldRows; j++) {
      const nj = j + oz;
      if (nj < 0 || nj >= dims.rows) continue;
      for (let i = 0; i < oldCols; i++) {
        if (!raw[j * oldCols + i]) continue;
        const ni = i + ox;
        if (ni >= 0 && ni < dims.cols) next[nj * dims.cols + ni] = 1;
      }
    }
    slice.revealed = FHX.encodeReveal(pack, next);
    return true;
  };

  // 从 v1 / v2 存档迁到 v3：老存档的进度归入白境冰原（第一张地图），全局经济保留。
  FHX.migrateSave = function (raw, packs, defaultPackId = 'frost') {
    const packIds = packs.map ? packs.map((p) => p.id) : packs;
    const fallbackPack = packIds.includes(defaultPackId) ? defaultPackId : packIds[0];
    if (raw && raw.version === 3 && raw.profile && raw.packs) {
      const save = clone(raw);
      save.updatedAt = save.updatedAt || Date.now();
      save.playTime = Number.isFinite(save.playTime) ? save.playTime : 0;
      save.photos = Array.isArray(save.photos) ? save.photos.slice(-FHX.MAX_PHOTOS) : [];
      save.profile = Object.assign(FHX.createSaveV3(fallbackPack).profile, save.profile);
      save.profile.worldTime = Number.isFinite(save.profile.worldTime) && save.profile.worldTime >= 0 ? save.profile.worldTime : 17.2;
      save.profile.parts = normalizeParts(save.profile.parts);
      if (!save.profile.stats || typeof save.profile.stats !== 'object') save.profile.stats = {};
      for (const k of ['rescues', 'commissions', 'distance', 'photos', 'checkIns', 'beacons', 'vistas']) if (!Number.isFinite(save.profile.stats[k])) save.profile.stats[k] = 0;
      if (!save.profile.settings || typeof save.profile.settings !== 'object') save.profile.settings = {};
      save.profile.settings = Object.assign({ muted: false, lightsOn: true, volume: 0.82, music: 0.8, quality: 'auto', dynamicRes: true, hud: true, reduceMotion: false }, save.profile.settings);
      if (!Number.isFinite(save.profile.rng) || save.profile.rng <= 0) save.profile.rng = 20261223;
      if (!Array.isArray(save.profile.achievements)) save.profile.achievements = [];
      if (!packIds.includes(save.profile.currentPackId)) save.profile.currentPackId = fallbackPack;
      save.packs = save.packs && typeof save.packs === 'object' ? save.packs : {};
      for (const id of Object.keys(save.packs)) {
        if (!packIds.includes(id)) delete save.packs[id];
        else { FHX.ensurePackSlice(save, id); const pk = packs.find ? packs.find((p) => p.id === id) : null; if (pk) FHX.migrateReveal(pk, save.packs[id]); }
      }
      FHX.ensurePackSlice(save, save.profile.currentPackId);
      return save;
    }
    const save = FHX.createSaveV3(fallbackPack);
    if (!raw || typeof raw !== 'object') return save;
    const fresh = save.profile;
    fresh.coins = Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : 0;
    const parts = raw.parts || {};
    if (Array.isArray(parts.owned)) fresh.parts.owned = Array.from(new Set(['at', ...parts.owned.filter((x) => typeof x === 'string')]));
    if (typeof parts.tires === 'string') {
      if (!fresh.parts.owned.includes(parts.tires)) fresh.parts.owned.push(parts.tires);
      fresh.parts.tires = parts.tires;
    }
    if (Number.isFinite(parts.winchTier)) fresh.parts.winchTier = Math.max(0, Math.min(3, Math.floor(parts.winchTier)));
    fresh.parts.snorkel = !!parts.snorkel || fresh.parts.owned.includes('snorkel');
    fresh.parts = normalizeParts(fresh.parts);
    if (Array.isArray(raw.achievements)) fresh.achievements = raw.achievements.filter((x) => typeof x === 'string');
    if (raw.settings && typeof raw.settings === 'object') {
      fresh.settings.muted = !!raw.settings.muted;
      fresh.settings.lightsOn = raw.settings.lightsOn !== false;
    }
    fresh.flags.nightUnlocked = !!(raw.nightUnlocked || raw.flags?.nightUnlocked);
    if (Array.isArray(raw.photos)) {
      save.photos = raw.photos
        .filter((p) => p && typeof p === 'object' && typeof p.data === 'string' && p.data.startsWith('data:image/'))
        .slice(-FHX.MAX_PHOTOS)
        .map((p, i) => ({ id: String(p.id || `legacy-${i}`), pack: fallbackPack, cn: String(p.cn || '旧照片'), at: Number(p.at) || 0, data: p.data }));
    }
    save.playTime = Number.isFinite(raw.playTime) ? raw.playTime : 0;
    if (Number.isFinite(raw.updatedAt)) save.updatedAt = raw.updatedAt;
    const slice = save.packs[fallbackPack];
    if (raw.player && Number.isFinite(raw.player.x) && Number.isFinite(raw.player.z)) {
      slice.player = { x: raw.player.x, z: raw.player.z, heading: Number(raw.player.heading) || 0 };
    }
    if (Array.isArray(raw.landmarks)) slice.discovered = raw.landmarks.filter((x) => typeof x === 'string');
    if (Array.isArray(raw.checkIns)) slice.checkIns = raw.checkIns.filter((x) => typeof x === 'string');
    if (Array.isArray(raw.beacons)) slice.beacons = raw.beacons.filter((x) => typeof x === 'string');
    if (raw.stats && typeof raw.stats === 'object') {
      for (const k of Object.keys(fresh.stats)) if (Number.isFinite(raw.stats[k])) fresh.stats[k] = raw.stats[k];
    }
    return save;
  };

  let uidCounter = 0;
  FHX.makePhotoId = function () {
    uidCounter = (uidCounter + 1) % 100000;
    return `p${Date.now().toString(36)}${uidCounter.toString(36)}`;
  };

  FHX.addPhoto = function (save, photo, max = FHX.MAX_PHOTOS) {
    save.photos = Array.isArray(save.photos) ? save.photos : [];
    save.photos.push(photo);
    while (save.photos.length > max) save.photos.shift();
    save.profile.stats.photos = (save.profile.stats.photos || 0) + 1;
    return save.photos.length;
  };

  // 存档里的玩家坐标合法性：有限数、在边界内；否则回到出生点并告知调用方。
  FHX.validatePlayer = function (pack, player) {
    if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return { player: { x: pack.spawn.x, z: pack.spawn.z, heading: pack.spawn.heading }, reset: true, reason: 'missing' };
    const b = pack.bounds, pad = 2;
    if (player.x < b.x0 + pad || player.x > b.x1 - pad || player.z < b.z0 + pad || player.z > b.z1 - pad) {
      return { player: { x: pack.spawn.x, z: pack.spawn.z, heading: pack.spawn.heading }, reset: true, reason: 'out-of-bounds' };
    }
    return { player: { x: player.x, z: player.z, heading: Number.isFinite(player.heading) ? player.heading : pack.spawn.heading }, reset: false, reason: '' };
  };

  // 只保留当前地图里认识的 ID，防止旧存档/改名残留影响逻辑。
  FHX.sanitizePackSlice = function (pack, slice) {
    const ids = new Set(pack.sites.map((s) => s.id));
    const beaconIds = new Set(pack.beacons.map((b) => b.id));
    slice.discovered = [...new Set(slice.discovered.filter((id) => ids.has(id)))];
    slice.checkIns = [...new Set(slice.checkIns.filter((id) => ids.has(id)))];
    slice.beacons = [...new Set(slice.beacons.filter((id) => beaconIds.has(id)))];
    slice.vistas = [...new Set(slice.vistas.filter((id) => ids.has(id)))];
    FHX.ensureKnown(slice);
    slice.known.sites = [...new Set(slice.known.sites.filter((id) => ids.has(id)))];
    slice.known.beacons = [...new Set(slice.known.beacons.filter((id) => beaconIds.has(id)))];
    // 已打卡的点位必然已知
    for (const id of slice.discovered) if (!slice.known.sites.includes(id)) slice.known.sites.push(id);
    for (const id of slice.beacons) if (!slice.known.beacons.includes(id)) slice.known.beacons.push(id);
    if (slice.target && !(slice.known.sites.includes(slice.target) || slice.known.beacons.includes(slice.target))) slice.target = '';
    return slice;
  };

  FHX.recordDiscovery = function (save, packId, siteId, reward = 15) {
    const slice = FHX.ensurePackSlice(save, packId);
    if (slice.discovered.includes(siteId)) return false;
    slice.discovered.push(siteId);
    slice.checkIns.push(siteId);
    save.profile.stats.checkIns = (save.profile.stats.checkIns || 0) + 1;
    save.profile.coins = (save.profile.coins || 0) + reward;
    return true;
  };

  FHX.lightBeacon = function (save, packId, beaconId, reward = 25) {
    const slice = FHX.ensurePackSlice(save, packId);
    if (slice.beacons.includes(beaconId)) return false;
    slice.beacons.push(beaconId);
    save.profile.stats.beacons = (save.profile.stats.beacons || 0) + 1;
    save.profile.coins = (save.profile.coins || 0) + reward;
    return true;
  };

  FHX.recordVista = function (save, packId, siteId, reward = 0) {
    const slice = FHX.ensurePackSlice(save, packId);
    if (slice.vistas.includes(siteId)) return false;
    slice.vistas.push(siteId);
    save.profile.stats.vistas = (save.profile.stats.vistas || 0) + 1;
    if (reward) save.profile.coins = (save.profile.coins || 0) + reward;
    return true;
  };

  FHX.SAVE_SLOT = 1;
  FHX.saveApi = {
    async health() {
      try {
        const res = await fetch("api/health", { cache: "no-store" });
        if (!res.ok) return null;
        const data = await res.json();
        return data && data.ok && data.app === "frozen-horizon" ? data : null;
      } catch {
        return null;
      }
    },
    async read(slot = FHX.SAVE_SLOT) {
      try {
        // 先看存档位列表：空存档位服务端会回 404，直接请求会在浏览器控制台留下一条红色报错。
        const listRes = await fetch("api/saves", { cache: "no-store" });
        if (!listRes.ok) return null;
        const list = await listRes.json();
        const entry = list && Array.isArray(list.slots) ? list.slots.find((s) => s.slot === slot) : null;
        if (!entry || !entry.exists) return null;
        const res = await fetch(`api/saves/${slot}`, { cache: "no-store" });
        if (!res.ok) return null;
        const data = await res.json();
        return data && data.save ? data.save : null;
      } catch {
        return null;
      }
    },
    async write(save, slot = FHX.SAVE_SLOT) {
      save.updatedAt = Date.now();
      const res = await fetch(`api/saves/${slot}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(save),
      });
      if (!res.ok) throw new Error(`save failed: ${res.status}`);
      return true;
    },
  };
})();
