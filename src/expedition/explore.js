// [Expedition] 探索纯逻辑：显影位图、雷达探测/识别、点位分类与目标解析（Node 与浏览器共用）
(function () {
  const CELL = 32;
  const RADAR = { detectSite: 600, detectBeacon: 1400, identifySite: 200, identifyBeacon: 400 };
  FHX.EXPLORE = { CELL, RADAR };

  const SCENIC_TYPES = new Set(['ridge', 'col', 'blueice', 'ice-tongue', 'glacier-lake', 'lake', 'mesa', 'bones', 'dunes', 'river', 'riverbed', 'grove', 'lookout', 'waterfall', 'icefall', 'crevasses']);
  const CHALLENGE_TYPES = new Set(['arch', 'col', 'icefall', 'crevasses', 'lookout', 'bridge', 'waterfall']);
  const RUIN_TYPES = new Set(['wreck', 'camp', 'old-camp', 'ancient-camp', 'riverside-camp', 'station', 'tower', 'cable-station', 'sunken-station', 'convoy', 'mine', 'mill', 'gate']);

  FHX.siteKind = function (site) {
    if (!site) return 'ruin';
    if (site.kind) return site.kind;
    if (site.vista) return 'scenic';
    if (CHALLENGE_TYPES.has(site.type)) return 'challenge';
    if (SCENIC_TYPES.has(site.type)) return 'scenic';
    if (RUIN_TYPES.has(site.type)) return 'ruin';
    return 'ruin';
  };
  // 风景点要停稳按 P 拍照打卡；遗迹/挑战靠近自动打卡
  FHX.requiresPhoto = function (site) {
    return !!site && FHX.siteKind(site) === 'scenic';
  };
  FHX.siteReward = function (site) {
    const k = FHX.siteKind(site);
    return k === 'challenge' ? 80 : 30;
  };

  // ---------- 显影位图（32 m 一格） ----------
  FHX.revealDims = function (pack) {
    const b = pack.bounds;
    return { cols: Math.max(1, Math.ceil((b.x1 - b.x0) / CELL)), rows: Math.max(1, Math.ceil((b.z1 - b.z0) / CELL)) };
  };
  FHX.newReveal = function (pack) {
    const d = FHX.revealDims(pack);
    return new Uint8Array(d.cols * d.rows);
  };
  function toBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function fromBase64(str) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  FHX.encodeReveal = function (pack, buf) {
    const d = FHX.revealDims(pack);
    const out = new Uint8Array(d.cols * d.rows);
    if (buf) out.set(buf.subarray(0, Math.min(buf.length, out.length)));
    return toBase64(out);
  };
  FHX.decodeReveal = function (pack, str) {
    const d = FHX.revealDims(pack);
    const need = d.cols * d.rows;
    if (!str || typeof str !== 'string') return new Uint8Array(need);
    try {
      const raw = fromBase64(str);
      if (raw.length !== need) return new Uint8Array(need);
      return raw;
    } catch {
      return new Uint8Array(need);
    }
  };
  FHX.revealCellIndex = function (pack, x, z) {
    const b = pack.bounds;
    const d = FHX.revealDims(pack);
    const ix = Math.floor((x - b.x0) / CELL);
    const iz = Math.floor((z - b.z0) / CELL);
    if (ix < 0 || iz < 0 || ix >= d.cols || iz >= d.rows) return -1;
    return iz * d.cols + ix;
  };
  FHX.setRevealCircle = function (pack, buf, x, z, radius, value = 1) {
    if (!buf) return 0;
    const b = pack.bounds;
    const d = FHX.revealDims(pack);
    const i0 = Math.max(0, Math.floor((x - radius - b.x0) / CELL));
    const i1 = Math.min(d.cols - 1, Math.floor((x + radius - b.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z - radius - b.z0) / CELL));
    const j1 = Math.min(d.rows - 1, Math.floor((z + radius - b.z0) / CELL));
    let changed = 0;
    const r2 = radius * radius;
    for (let j = j0; j <= j1; j++) {
      const cz = b.z0 + (j + 0.5) * CELL;
      for (let i = i0; i <= i1; i++) {
        const cx = b.x0 + (i + 0.5) * CELL;
        const dx = cx - x, dz = cz - z;
        if (dx * dx + dz * dz > r2) continue;
        const idx = j * d.cols + i;
        if (buf[idx] !== value) {
          buf[idx] = value;
          changed++;
        }
      }
    }
    return changed;
  };
  FHX.isRevealed = function (pack, buf, x, z) {
    const idx = FHX.revealCellIndex(pack, x, z);
    return idx >= 0 && !!buf && buf[idx] > 0;
  };
  FHX.revealCount = function (buf) {
    if (!buf) return 0;
    let n = 0;
    for (let i = 0; i < buf.length; i++) if (buf[i]) n++;
    return n;
  };

  // ---------- 已知 / 雷达扫描 ----------
  FHX.ensureKnown = function (slice) {
    if (!slice.known || typeof slice.known !== 'object') slice.known = { sites: [], beacons: [] };
    if (!Array.isArray(slice.known.sites)) slice.known.sites = [];
    if (!Array.isArray(slice.known.beacons)) slice.known.beacons = [];
    return slice.known;
  };
  FHX.isKnown = function (slice, kind, id) {
    if (!slice || !slice.known) return false;
    const arr = kind === 'beacon' ? slice.known.beacons : slice.known.sites;
    return Array.isArray(arr) && arr.includes(id);
  };
  FHX.radarScan = function (pack, slice, x, z) {
    const known = FHX.ensureKnown(slice);
    const identify = [];
    const signals = [];
    for (const kind of ['site', 'beacon']) {
      const list = kind === 'site' ? pack.sites : pack.beacons;
      const knownArr = kind === 'site' ? known.sites : known.beacons;
      const detectR = kind === 'site' ? RADAR.detectSite : RADAR.detectBeacon;
      const identR = kind === 'site' ? RADAR.identifySite : RADAR.identifyBeacon;
      for (const item of list) {
        if (knownArr.includes(item.id)) continue;
        const dx = item.x - x, dz = item.z - z;
        const dist = Math.hypot(dx, dz);
        if (dist <= identR) identify.push({ kind, id: item.id, def: item });
        else if (dist <= detectR) {
          signals.push({
            kind, id: item.id, x: item.x, z: item.z, dist,
            strength: Math.max(0, Math.min(1, 1 - dist / detectR)),
            bearing: Math.atan2(dx, -dz),
          });
        }
      }
    }
    return { identify, signals };
  };
  FHX.exploreIdentify = function (slice, found) {
    const known = FHX.ensureKnown(slice);
    const added = [];
    for (const f of found || []) {
      const arr = f.kind === 'beacon' ? known.beacons : known.sites;
      if (!arr.includes(f.id)) {
        arr.push(f.id);
        added.push(f);
      }
    }
    return added;
  };
  // ---------- 区域门槛与信标解锁（原神式神像推进：前置信标 + 本区中继打卡） ----------
  FHX.relaysFor = function (pack, regionId) {
    return (pack.sites || []).filter((s) => s.region === regionId && s.relay);
  };
  FHX.relayProgress = function (pack, slice, regionId) {
    const list = FHX.relaysFor(pack, regionId);
    const done = list.filter((s) => slice.discovered.includes(s.id)).length;
    return { done, total: list.length, sites: list };
  };
  FHX.regionLock = function (pack, slice, regionId) {
    const region = (pack.regions || []).find((r) => r.id === regionId);
    if (!region) return { locked: false, region: null, hint: '' };
    const req = region.requires;
    if (!req) return { locked: false, region, hint: '' };
    const beacons = slice.beacons || [];
    const needBeacon = req.beacon && !beacons.includes(req.beacon) ? pack.beacons.find((b) => b.id === req.beacon) : null;
    const relayRegion = (pack.regions || []).find((r) => r.id === req.relaysRegion);
    const rp = req.relaysRegion ? FHX.relayProgress(pack, slice, req.relaysRegion) : { done: 0, total: 0 };
    const needRelays = Math.max(0, (req.relays || 0) - rp.done);
    const locked = !!needBeacon || needRelays > 0;
    const parts = [];
    if (needBeacon) parts.push('点亮「' + needBeacon.cn + '」');
    if (needRelays > 0) parts.push((relayRegion ? relayRegion.cn : req.relaysRegion) + ' 中继打卡 ' + rp.done + '/' + (req.relays || 0));
    return { locked, region, needBeacon, relays: { region: req.relaysRegion, regionCn: relayRegion ? relayRegion.cn : req.relaysRegion, done: rp.done, need: req.relays || 0, missing: needRelays }, hint: parts.join(' 且 ') };
  };
  FHX.beaconLock = function (pack, slice, beacon) {
    if (!beacon) return { locked: false, hint: '' };
    const regionId = beacon.region || (pack.regionAt ? pack.regionAt(beacon.x, beacon.z) : '');
    const rl = FHX.regionLock(pack, slice, regionId);
    return { locked: rl.locked, hint: rl.hint, region: rl.region, relays: rl.relays, needBeacon: rl.needBeacon };
  };
  FHX.regionName = function (pack, regionId) {
    const r = (pack.regions || []).find((v) => v.id === regionId);
    return r ? r.cn : regionId || '';
  };

  // 解析当前选中目标（必须是已知点位/信标）
  FHX.resolveTarget = function (pack, slice, id) {
    if (!id) return null;
    if (FHX.isKnown(slice, 'site', id)) {
      const s = pack.sites.find((v) => v.id === id);
      if (s) return { kind: 'site', id: s.id, cn: s.cn, en: s.en, x: s.x, z: s.z, index: s.index, vista: s.vista, radius: s.radius, region: s.region, def: s };
    }
    if (FHX.isKnown(slice, 'beacon', id)) {
      const b = pack.beacons.find((v) => v.id === id);
      if (b) return { kind: 'beacon', id: b.id, cn: b.cn, en: b.cn, x: b.x, z: b.z, index: b.index || '', radius: 30, def: b };
    }
    return null;
  };
  FHX.knownItems = function (pack, slice) {
    const known = FHX.ensureKnown(slice);
    const out = [];
    for (const id of known.sites) {
      const s = pack.sites.find((v) => v.id === id);
      if (s) out.push({ kind: 'site', id, x: s.x, z: s.z, def: s });
    }
    for (const id of known.beacons) {
      const b = pack.beacons.find((v) => v.id === id);
      if (b) out.push({ kind: 'beacon', id, x: b.x, z: b.z, def: b });
    }
    return out;
  };
})();
