// [Expedition] 组合根：接管默认启动与主循环，按地图包组装地形、世界、车辆、环境、界面与存档
(function () {
  const UI = FHX.UI;
  const RT = (FHX.rt = { ready: false, quality: 'high', modal: false, saveTimer: 0, saving: false, dirty: false, envVista: false, activeVista: null, nearVista: null, nearBeacon: null, nearBeaconGuide: null, nearLitBeacon: null, lastSurf: '' });
  const BEACON_INTERACT = 46, BEACON_GUIDE = 140;
  FHX.active = false;
  FHX.isLegacy = function () {
    return searchParams.has('skipintro') || searchParams.get('mode') === 'legacy';
  };
  // 存档位（1–3，默认 1）与 toast 队列
  const SLOT = (() => {
    const n = Number(searchParams.get('slot'));
    return [1, 2, 3].includes(n) ? n : 1;
  })();
  const baseShowToast = showToast;
  const toastQueue = [];
  let toastBusyUntil = 0;
  let toastPumpTimer = null;
  function pumpToast() {
    if (!toastQueue.length) return;
    const now = performance.now();
    if (now < toastBusyUntil) {
      clearTimeout(toastPumpTimer);
      toastPumpTimer = setTimeout(pumpToast, Math.max(120, toastBusyUntil - now));
      return;
    }
    const item = toastQueue.shift();
    baseShowToast(item.msg, item.dur);
    toastBusyUntil = now + Math.min(1500, item.dur * 0.55);
    if (toastQueue.length) {
      clearTimeout(toastPumpTimer);
      toastPumpTimer = setTimeout(pumpToast, toastBusyUntil - now);
    }
  }
  showToast = function (msg, dur = 2400) {
    toastQueue.push({ msg, dur });
    while (toastQueue.length > 8) toastQueue.shift();
    pumpToast();
  };
  FHX.slice = function (packId) {
    const id = packId || (FHX.pack && FHX.pack.id) || 'frost';
    return FHX.ensurePackSlice(FHX.rt.save, id);
  };

  // ---------- 存档标题与读写 ----------
  function localKey() {
    return SLOT === 1 ? 'fhx_save_v3' : `fhx_save_v3_slot${SLOT}`;
  }
  function readLocal() {
    try {
      const raw = localStorage.getItem(localKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  function writeLocal(save) {
    try {
      localStorage.setItem(localKey(), JSON.stringify(save));
    } catch {}
  }
  async function loadSave() {
    let raw = null;
    const health = await FHX.saveApi.health();
    RT.online = !!health;
    if (RT.online) raw = await FHX.saveApi.read(SLOT);
    else raw = readLocal();
    const save = FHX.migrateSave(raw, FHX.listPacks(), 'frost');
    for (const p of FHX.listPacks()) FHX.sanitizePackSlice(p, FHX.ensurePackSlice(save, p.id));
    return save;
  }
  async function saveNow(reason = 'auto') {
    if (!RT.save || RT.saving) return false;
    if (!RT.vehicle) return false;
    RT.saving = true;
    try {
      const slice = FHX.slice();
      flushReveal();
      slice.player = { x: RT.vehicle.x, z: RT.vehicle.z, heading: RT.vehicle.heading };
      slice.visitedAt = Date.now();
      RT.save.profile.currentPackId = FHX.pack.id;
      RT.save.profile.settings.lightsOn = !!lightsOn;
      RT.save.profile.settings.muted = !!muted;
      RT.save.profile.worldTime = DIR.worldTime;
      RT.save.playTime = FHX.rt.playTime || 0;
      if (RT.online) await FHX.saveApi.write(RT.save, SLOT);
      else writeLocal(RT.save);
      RT.dirty = false;
      RT.saveTimer = 0;
      if (reason === 'manual') showToast('进度已保存');
      return true;
    } catch (err) {
      if (RT.online) {
        // 本地服务暂时写不进去时退回浏览器存档，避免直接丢进度
        RT.online = false;
        writeLocal(RT.save);
        showToast('本地服务写入失败，进度已暂存在浏览器里');
      }
      return false;
    } finally {
      RT.saving = false;
    }
  }
  FHX.saveNow = saveNow;

  // ---------- 探索闭环：显影位图 / 雷达识别 / 手动目标 / 途中委托 ----------
  const EXPLORE = (RT.explore = { buffer: null, packId: '', version: 0, signals: [], lastScan: 0, lastFootAt: 0, lastFootX: 0, lastFootZ: 0, dirty: false });
  const TASK = (RT.task = { group: null, markers: new Map(), active: null, near: null });
  function initExplore(pack, slice) {
    EXPLORE.packId = pack.id;
    EXPLORE.buffer = FHX.decodeReveal(pack, slice.revealed);
    EXPLORE.signals = [];
    EXPLORE.version++;
    EXPLORE.dirty = false;
    EXPLORE.lastScan = 0;
    EXPLORE.lastFootAt = 0;
    EXPLORE.lastFootX = pack.spawn.x;
    EXPLORE.lastFootZ = pack.spawn.z;
    if (FHX.revealCount(EXPLORE.buffer) === 0) {
      FHX.setRevealCircle(pack, EXPLORE.buffer, pack.spawn.x, pack.spawn.z, 260);
      slice.revealed = FHX.encodeReveal(pack, EXPLORE.buffer);
      EXPLORE.dirty = false;
    }
  }
  function revealAt(x, z, radius) {
    if (!FHX.pack || !EXPLORE.buffer) return;
    if (FHX.setRevealCircle(FHX.pack, EXPLORE.buffer, x, z, radius) > 0) {
      EXPLORE.dirty = true;
      EXPLORE.version++;
    }
  }
  function flushReveal() {
    if (!EXPLORE.dirty || !FHX.pack || !EXPLORE.buffer || !RT.save) return;
    const slice = FHX.slice();
    if (slice) {
      slice.revealed = FHX.encodeReveal(FHX.pack, EXPLORE.buffer);
      EXPLORE.dirty = false;
    }
  }
  function ensureKnownSite(site) {
    if (!site) return;
    const slice = FHX.slice();
    FHX.ensureKnown(slice);
    if (!slice.known.sites.includes(site.id)) slice.known.sites.push(site.id);
  }
  function checkAchievements() {
    if (!FHX.checkAchievements || !RT.save) return [];
    const got = FHX.checkAchievements(RT.save);
    for (const a of got) {
      showToast(`成就解锁 · ${a.cn}　+${a.coins} 金币`, 3600);
      audio?.achievement?.('collect');
    }
    if (got.length) {
      RT.dirty = true;
      if (UI.isOpen()) UI.render();
    }
    return got;
  }
  function maybeHint(key, text, dur = 4200) {
    if (!RT.save || !RT.save.profile) return false;
    const flags = RT.save.profile.flags || (RT.save.profile.flags = {});
    if (flags[key]) return false;
    flags[key] = true;
    RT.dirty = true;
    showToast(text, dur);
    return true;
  }
  function applySettings() {
    const s = (RT.save && RT.save.profile && RT.save.profile.settings) || {};
    if (audio) {
      audio.volume = Math.max(0, Math.min(1, Number(s.volume ?? 0.82)));
      muted = !!s.muted;
      document.body.classList.toggle('muted', muted);
      audio.setMuted(muted);
    }
    if (RT.ready) {
      if (s.quality && s.quality !== 'auto') applyQualityTier(s.quality, { resize: true });
      setDynamicResolution(s.dynamicRes !== false);
    }
    const hud = document.getElementById('hud');
    if (hud) hud.style.display = s.hud === false ? 'none' : '';
  }
  function tickMusic(dt) {
    const m = audio && audio.music;
    if (!m || !audio.started || !audio.ctx) return;
    let state = DIR.night ? 'night' : 'explore';
    if (!DIR.night && FHX.pack && RT.save) {
      const slice = FHX.slice();
      const known = FHX.ensureKnown(slice);
      const near = FHX.pack.sites.some((s) => known.sites.includes(s.id) && !slice.discovered.includes(s.id) && Math.hypot(s.x - vehicle.x, s.z - vehicle.z) < 260);
      if (near) state = 'approach';
    }
    m.setState(state);
    const engine = Math.min(1, Math.abs(vehicle.forwardSpeed) / gameConfig.maxSpeed) * 0.6 + Math.min(1, vehicle.throttle || 0) * 0.4;
    m.setEngineDuck(engine);
    const now = audio.ctx.currentTime;
    if (now - (m._mixAt || 0) < 0.12) return;
    m._mixAt = now;
    const mv = Math.max(0, Math.min(1, RT.save && RT.save.profile.settings ? Number(RT.save.profile.settings.music ?? 0.8) : 0.8));
    const ducked = now < m.duckUntil ? 0.45 : 0;
    const factor = Math.max(ducked, engine * 0.35);
    const base = (typeof GAME_MUSIC !== 'undefined' ? GAME_MUSIC.baseLevel : 0.5) * mv;
    m.masterGain.gain.setTargetAtTime(base * (1 - factor), now, 0.12);
  }
  function tryGrantDrop(chance) {
    if (!FHX.grantRandomDrop || !RT.save) return null;
    if (FHX.nextRandom(RT.save) >= chance) return null;
    const drop = FHX.grantRandomDrop(RT.save);
    if (drop) showToast(FHX.describeDrop(drop), 3200);
    return drop;
  }
  function checkInSite(site, viaPhoto = false) {
    if (!site || !RT.save || !FHX.pack) return false;
    const pack = FHX.pack;
    const slice = FHX.slice();
    if (slice.discovered.includes(site.id)) return false;
    const reward = FHX.rewardForSite ? FHX.rewardForSite(site) : 15;
    if (!FHX.recordDiscovery(RT.save, pack.id, site.id, reward)) return false;
    ensureKnownSite(site);
    const needPhoto = FHX.requiresPhoto(site);
    RT.dirty = true;
    UI.discover(site, 0, `已收入行进日志 · +${reward} 金币`);
    audio?.discovery?.();
    if (UI._lastSurf) UI._lastSurf = '';
    // 区域集齐奖励
    const region = site.region || '';
    let regionDone = false;
    if (region && pack.sites.every((s) => s.region !== region || slice.discovered.includes(s.id))) {
      if (!Array.isArray(slice.regionsComplete)) slice.regionsComplete = [];
      if (!slice.regionsComplete.includes(region)) {
        slice.regionsComplete.push(region);
        const bonus = FHX.ECONOMY ? FHX.ECONOMY.regionComplete : 150;
        RT.save.profile.coins += bonus;
        regionDone = true;
        setTimeout(() => showToast(`${FHX.regionName ? FHX.regionName(pack, region) : region} 全部记录 · 区域奖励 +${bonus} 金币`, 3600), 900);
      }
    }
    if (site.relay && region) {
      const rp = FHX.relayProgress ? FHX.relayProgress(pack, slice, region) : null;
      if (rp) setTimeout(() => showToast(`中继打卡 · ${FHX.regionName(pack, region)} ${rp.done}/${rp.total}`, 2600), 620);
    }
    tryGrantDrop(FHX.ECONOMY ? FHX.ECONOMY.checkinDropChance : 0.2);
    checkAchievements();
    saveNow('discover');
    return true;
  }
  function disposeTaskMarkers() {
    if (TASK.group) {
      scene.remove(TASK.group);
      TASK.group.traverse((o) => {
        if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      });
    }
    TASK.group = null;
    TASK.markers.clear();
    TASK.active = null;
    TASK.near = null;
  }
  function buildTaskMarkers(pack, slice) {
    disposeTaskMarkers();
    if (!FHX.commissionsFor) return;
    const g = new Group();
    g.name = 'commissions';
    scene.add(g);
    TASK.group = g;
    const wood = new MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.86, metalness: 0.05 });
    const steel = new MeshStandardMaterial({ color: 0x6d7882, roughness: 0.5, metalness: 0.5 });
    const cloth = new MeshStandardMaterial({ color: 0xd9772b, roughness: 0.9, side: 2 });
    for (const c of FHX.commissionsFor(pack)) {
      if (slice.tasks.completed.includes(c.id)) continue;
      const mg = new Group();
      mg.name = `comm-${c.id}`;
      const mb = new MeshBuilder();
      if (c.kind === 'tow') {
        mb.box(2.0, 0.85, 3.1, new MeshStandardMaterial({ color: 0x8a4b36, roughness: 0.82, metalness: 0.2 }), 0, 0.78, 0, { r: 0.04 });
        mb.box(1.7, 0.72, 1.4, new MeshStandardMaterial({ color: 0x3a4048, roughness: 0.72, metalness: 0.25 }), 0, 1.55, 0.25, { r: 0.04 });
        for (const [wx, wz] of [[-1, 1.02], [1, 1.02], [-1, -1.02], [1, -1.02]]) mb.cyl(0.4, 0.4, 0.28, new MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.95 }), wx, 0.4, wz, { rot: [0, 0, Math.PI / 2], seg: 10 });
        mb.cyl(0.05, 0.07, 4.0, steel, -1.15, 2.6, 0, { seg: 5 });
      } else {
        for (let i = 0; i < 3; i++) mb.box(1.2, 0.9, 1.0, wood, (i - 1) * 1.25, 0.45, (i % 2) * 0.5, { r: 0.06 });
        mb.cyl(0.05, 0.07, 3.4, steel, 1.85, 2.1, 0, { seg: 5 });
      }
      const flag = new Mesh(new ConeGeometry(0.8, 1.4, 3), cloth);
      flag.rotation.z = Math.PI / 2;
      flag.position.set(c.kind === 'tow' ? -1.15 : 1.85, c.kind === 'tow' ? 4.2 : 3.8, 0);
      flag.scale.set(1.6, 0.32, 1);
      mg.add(flag);
      mb.finalize(mg, { name: `comm-mesh-${c.id}`, castShadow: true, receiveShadow: true });
      const y = RT.terrain ? RT.terrain.heightAt(c.x, c.z) : 0;
      mg.position.set(c.x, y, c.z);
      g.add(mg);
      TASK.markers.set(c.id, mg);
    }
  }
  function rehydrateTasks(pack, slice) {
    TASK.active = null;
    TASK.near = null;
    if (!FHX.commissionById) return;
    if (slice.tasks.active) {
      const c = FHX.commissionById(pack, slice.tasks.active);
      if (c && !slice.tasks.completed.includes(c.id)) TASK.active = c;
      else slice.tasks.active = null;
    }
  }
  function acceptTask(c) {
    if (!c || !RT.save) return;
    const slice = FHX.slice();
    if (slice.tasks.active) {
      showToast('先完成手头的委托');
      return;
    }
    slice.tasks.active = c.id;
    TASK.active = c;
    TASK.near = null;
    RT.dirty = true;
    audio?.click?.();
    showToast(`已接受委托 · ${c.cn}（奖励 ${c.reward} 金币）`, 3200);
    saveNow('task');
  }
  function completeTask(c) {
    if (!c || !RT.save) return;
    const slice = FHX.slice();
    if (!slice.tasks.completed.includes(c.id)) slice.tasks.completed.push(c.id);
    slice.tasks.active = null;
    RT.save.profile.coins += c.reward;
    RT.save.profile.stats.commissions = (RT.save.profile.stats.commissions || 0) + 1;
    TASK.active = null;
    const mg = TASK.markers.get(c.id);
    if (mg) mg.visible = false;
    TASK.markers.delete(c.id);
    audio?.finale?.();
    showToast(`委托完成 · ${c.shortCn}　+${c.reward} 金币`, 3600);
    checkAchievements();
    RT.dirty = true;
    saveNow('commission');
  }

  // ---------- 环境导演：biome × 季节 × 时段 × 天气 × 观景位 × 极夜 ----------
  const envCur = {
    fog: null, sunColor: null, sunDir: null,
    fogDensity: 0.0006, sunIntensity: 2.8, exposure: 0.68, bg: 0.86, env: 0.5,
    bloom: 0.15, bloomThreshold: 0.98, bloomRadius: 0.4,
    warmth: 1, saturation: 1.09, contrast: 1.075, vignette: 0.36, grain: 0.055,
    snow: 1, skyRot: -0.8826,
    skyZenith: null, skyHorizon: null, skyCloud: null, skyCloudShade: null, skyGround: null, skySunColor: null,
    cloudCover: 0.36, stars: 0, sunGlow: 1, wind: 1, nightF: 0,
  };
  const DIR = (FHX.director = {
    weather: 'clear', weatherTimer: 180, night: false, nightFade: null, pendingNight: 0, forceNight: false,
    weatherRisk: 1, weatherGrip: 1, timeGrip: 1,
    worldTime: FHX.ART.timeCycle.startHour, hour: FHX.ART.timeCycle.startHour, day: 0, season: 'autumn',
    phase: { id: 'dusk', cn: '黄昏' }, seasonTokens: null, sunInfo: null, weatherPool: null,
    nightF: 0, auroraLevel: 0, envAcc: 0, regionAcc: 0, timeFrozen: false, regionId: '', biome: '',
  });
  function currentRegionDef() {
    const pack = FHX.pack;
    if (!pack) return null;
    const x = vehicle && Number.isFinite(vehicle.x) ? vehicle.x : pack.spawn.x;
    const z = vehicle && Number.isFinite(vehicle.z) ? vehicle.z : pack.spawn.z;
    if (FHX.regionAt) return FHX.regionAt(pack, x, z);
    return (pack.regions && pack.regions[0]) || null;
  }
  const ENV_NUM = ['fogDensity', 'sunIntensity', 'exposure', 'bg', 'env', 'bloom', 'bloomThreshold', 'bloomRadius', 'warmth', 'saturation', 'contrast', 'vignette', 'grain', 'snow', 'cloudCover', 'stars', 'sunGlow', 'wind', 'nightF'];
  const CLOUD_ADD = { clear: 0, snow: 0.3, blizzard: 0.6, mist: 0.25, dust: 0.2 };
  const WIND_ADD = { clear: 0, snow: 0.3, blizzard: 0.9, mist: 0.15, dust: 0.6 };
  const CLEAR_STAR = { clear: 1, snow: 0.4, blizzard: 0.12, mist: 0.5, dust: 0.35 };
  let envTarget = null;

  function rgbColor(rgb, out) { return (out || new Color()).setRGB(rgb[0], rgb[1], rgb[2], SRGBColorSpace); }
  function ensureEnvCur() {
    if (envCur.fog) return;
    envCur.fog = new Color();
    envCur.sunColor = new Color();
    envCur.sunDir = new Vector3();
    envCur.skyZenith = new Color();
    envCur.skyHorizon = new Color();
    envCur.skyCloud = new Color();
    envCur.skyCloudShade = new Color();
    envCur.skyGround = new Color();
    envCur.skySunColor = new Color();
  }
  function updateDerivedTime() {
    if (!FHX.pack) return false;
    const wt = Number.isFinite(DIR.worldTime) ? DIR.worldTime : FHX.ART.timeCycle.startHour;
    DIR.hour = ((wt % 24) + 24) % 24;
    DIR.day = Math.floor(wt / 24);
    const region = currentRegionDef();
    if (region) { DIR.regionId = region.id; DIR.biome = region.biome; }
    const season = FHX.seasonOf(FHX.pack, wt);
    const changed = season !== DIR.season;
    DIR.season = season;
    DIR.seasonTokens = FHX.seasonTokens(FHX.pack, season, DIR.biome || undefined);
    DIR.sunInfo = FHX.sunAt(FHX.pack, season, DIR.hour);
    DIR.phase = FHX.phaseLabel(DIR.hour, DIR.sunInfo.nightF);
    DIR.nightF = DIR.forceNight ? 1 : DIR.sunInfo.nightF;
    DIR.night = DIR.nightF > 0.5;
    DIR.timeGrip = 1 - DIR.nightF * 0.08;
    FHX.timeGrip = DIR.timeGrip;
    DIR.weatherPool = DIR.seasonTokens.weatherPool || FHX.artFor(FHX.pack, DIR.biome || undefined).weatherPool;
    return changed;
  }
  function envTargetFor(pack, vista) {
    const region = currentRegionDef();
    const biome = region ? region.biome : DIR.biome || undefined;
    const look = FHX.artFor(pack, biome);
    const season = DIR.seasonTokens || FHX.seasonTokens(pack, DIR.season, biome);
    const w = FHX.weatherPreset(DIR.weather);
    const n = FHX.ART.night;
    const base = vista ? (region?.vistaEnv || look.vistaEnv || pack.vistaEnv) : (region?.env || look.env || pack.env);
    const tk = FHX.sampleTimeKeys(vista ? 18.35 : DIR.hour);
    const sunInfo = DIR.sunInfo || FHX.sunAt(pack, DIR.season, DIR.hour);
    const rawDir = vista ? (base.sunDir || look.vistaEnv.sunDir) : sunInfo.dir;
    const v = new Vector3(rawDir[0], rawDir[1], rawDir[2]).normalize();
    const nightF = vista ? 0 : DIR.forceNight ? 1 : sunInfo.nightF;
    const def = FHX.ART.seasonDefs[DIR.season] || FHX.ART.seasonDefs.autumn;
    const sf = season.film || {};
    const df = def.film || {};
    const bf = look.film || {};
    const fWarm = (bf.warmth ?? 1) + (sf.warmth ?? 0) + (df.warmth ?? 0);
    const fSat = (bf.saturation ?? 1.09) + ((sf.saturation ?? 1) - 1) + ((df.saturation ?? 1) - 1);
    const fCon = (bf.contrast ?? 1.075) + ((sf.contrast ?? 1) - 1) + ((df.contrast ?? 1) - 1);
    const fVig = bf.vignette ?? 0.36;

    // 白天/黄昏目标
    const dayFog = new Color(base.fog).lerp(rgbColor(tk.horizon, new Color()), vista ? 0 : tk.fogMix * 0.55);
    const daySun = new Color(base.sunColor).lerp(rgbColor(tk.skySun, new Color()), vista ? 0 : tk.sunMix);
    const target = {
      fog: dayFog, sunColor: daySun, sunDir: v,
      fogDensity: base.fogDensity * w.fog * (vista ? 1 : tk.fogMul * (def.fogMul ?? 1)),
      sunIntensity: base.sunIntensity * w.sun * (vista ? 1 : tk.sunMul * (def.sunMul ?? 1)),
      exposure: base.exposure * w.exposure * (vista ? 1 : tk.expMul),
      bg: base.bg * w.bg, env: base.env * w.env,
      bloom: (vista ? 0.2 : 0.15) * w.bloom, bloomThreshold: 0.98, bloomRadius: 0.4,
      warmth: fWarm + w.warmth + (vista ? 0.14 : 0) + (vista ? 0 : tk.warmAdd),
      saturation: fSat * (vista ? 1 : tk.satMul) + (vista ? 0.04 : 0),
      contrast: fCon + (vista ? -0.01 : 0),
      vignette: fVig + (vista ? 0.04 : 0),
      grain: 0.055,
      snow: w.snow, skyRot: base.skyRot ?? pack.env.skyRot,
    };

    // 夜晚目标（按 nightF 平滑混合）
    if (nightF > 0.001) {
      const nSun = rgbColor(tk.skySun, new Color()).lerp(new Color(n.sunColor), 0.6);
      target.fog = new Color(target.fog).lerp(new Color(n.fog), nightF);
      target.sunColor = target.sunColor.clone().lerp(nSun, nightF);
      target.fogDensity = target.fogDensity * (1 - nightF) + n.fogDensity * Math.min(1.8, w.fog) * (def.fogMul ?? 1) * nightF;
      target.sunIntensity = target.sunIntensity * (1 - nightF) + n.sunIntensity * Math.min(1.5, w.sun) * nightF;
      target.exposure = target.exposure * (1 - nightF) + n.exposure * nightF;
      target.bg = target.bg * (1 - nightF) + n.bg * nightF;
      target.env = target.env * (1 - nightF) + n.env * nightF;
      target.bloom = target.bloom * (1 - nightF) + n.bloom * w.bloom * nightF;
      target.bloomThreshold = target.bloomThreshold * (1 - nightF) + n.bloomThreshold * nightF;
      target.bloomRadius = target.bloomRadius * (1 - nightF) + n.bloomRadius * nightF;
      target.warmth = target.warmth * (1 - nightF) + n.filmWarmth * nightF;
      target.saturation = target.saturation * (1 - nightF) + n.filmSaturation * nightF;
      target.contrast = target.contrast * (1 - nightF) + n.filmContrast * nightF;
      target.vignette = target.vignette * (1 - nightF) + n.vignette * nightF;
      target.grain = target.grain * (1 - nightF) + n.grain * nightF;
      target.snow = target.snow * (1 - nightF) + n.snow * Math.min(2, w.snow) * nightF;
    }

    // 天空穹顶目标
    const skyBiome = season.sky || look.sky || {};
    const nk = FHX.sampleTimeKeys(21.6);
    const mixTo = (arr, hex, k) => FHX.mixRgb(arr, FHX.hexRgb(hex), k);
    let zc = mixTo(tk.zenith, skyBiome.zenith ?? 0x335f8f, 0.22);
    let hc = mixTo(tk.horizon, skyBiome.horizon ?? 0xe8b98a, 0.25);
    let cc = mixTo(tk.cloud, skyBiome.cloud ?? 0xf2d2ae, 0.2);
    let sc = mixTo(tk.cloudShade, skyBiome.cloudShade ?? 0x8a8a98, 0.2);
    if (nightF > 0.001) {
      zc = FHX.mixRgb(zc, nk.zenith, nightF * 0.92);
      hc = FHX.mixRgb(hc, nk.horizon, nightF * 0.88);
      cc = FHX.mixRgb(cc, nk.cloud, nightF * 0.88);
      sc = FHX.mixRgb(sc, nk.cloudShade, nightF * 0.88);
    }
    // 恶劣天气把天空压灰，和地面雾色接近
    const fogK = Math.min(0.72, Math.max(0, (w.fog - 1) * 0.34));
    if (fogK > 0.01) {
      const grey = [0.68, 0.71, 0.76];
      hc = FHX.mixRgb(hc, grey, fogK);
      zc = FHX.mixRgb(zc, grey, fogK * 0.75);
      cc = FHX.mixRgb(cc, grey, fogK * 0.5);
    }
    target.skyZenith = rgbColor(zc);
    target.skyHorizon = rgbColor(hc);
    target.skyCloud = rgbColor(cc);
    target.skyCloudShade = rgbColor(sc);
    target.skyGround = rgbColor(FHX.mixRgb(hc, zc, 0.55));
    const tkBase = base;
    let skySunRgb = FHX.mixRgb(FHX.hexRgb(tkBase.sunColor), tk.skySun, Math.max(0.45, tk.sunMix));
    if (nightF > 0.001) skySunRgb = FHX.mixRgb(skySunRgb, FHX.hexRgb(n.sunColor), nightF);
    target.skySunColor = rgbColor(skySunRgb);
    target.cloudCover = Math.max(0.05, Math.min(0.95, tk.cloudCover + (CLOUD_ADD[DIR.weather] || 0)));
    target.stars = Math.max(tk.stars, nightF) * nightF * (CLEAR_STAR[DIR.weather] ?? 1);
    target.sunGlow = (1 - nightF * 0.78) * (vista ? 1.18 : 1) * Math.max(0.3, Math.min(1.2, w.sun));
    target.wind = 1 + (WIND_ADD[DIR.weather] || 0);
    target.nightF = nightF;
    return target;
  }
  function applyEnvImmediate() {
    if (!envTarget) return;
    ensureEnvCur();
    envCur.fog.copy(envTarget.fog);
    envCur.sunColor.copy(envTarget.sunColor);
    envCur.sunDir.copy(envTarget.sunDir);
    envCur.skyZenith.copy(envTarget.skyZenith);
    envCur.skyHorizon.copy(envTarget.skyHorizon);
    envCur.skyCloud.copy(envTarget.skyCloud);
    envCur.skyCloudShade.copy(envTarget.skyCloudShade);
    envCur.skyGround.copy(envTarget.skyGround);
    envCur.skySunColor.copy(envTarget.skySunColor);
    for (const k of ENV_NUM) envCur[k] = envTarget[k];
    scene.backgroundRotation.set(0, envTarget.skyRot, 0);
    scene.environmentRotation.set(0, envTarget.skyRot, 0);
    applyEnvToScene();
  }
  function applyEnvToScene() {
    if (!envCur.fog) return;
    if (scene.fog) { scene.fog.color.copy(envCur.fog); scene.fog.density = envCur.fogDensity; }
    renderer.toneMappingExposure = envCur.exposure;
    scene.backgroundIntensity = envCur.bg;
    scene.environmentIntensity = envCur.env;
    sunRig.sun.color.copy(envCur.sunColor);
    sunRig.sun.intensity = envCur.sunIntensity;
    sunRig.sunDir.copy(envCur.sunDir);
    if (RT.post) {
      if (RT.post.bloom) {
        RT.post.bloom.strength = envCur.bloom;
        RT.post.bloom.threshold = envCur.bloomThreshold;
        RT.post.bloom.radius = envCur.bloomRadius;
      }
      if (RT.post.film) {
        RT.post.film.uWarmth.value = envCur.warmth;
        RT.post.film.uSaturation.value = envCur.saturation;
        RT.post.film.uContrast.value = envCur.contrast;
        RT.post.film.uVignette.value = envCur.vignette;
        RT.post.film.uGrain.value = envCur.grain;
      }
    }
    const uSnow = snow && snow.ambient && snow.ambient.material && snow.ambient.material.uniforms;
    if (uSnow && uSnow.uOpacity) uSnow.uOpacity.value = envCur.snow;
    const nf = envCur.nightF || 0;
    if (RT.dayEnvironment) {
      const useNight = !!(nightKit && nightKit.ready && nf > 0.55);
      scene.environment = useNight ? nightKit.environment : RT.dayEnvironment;
      scene.environmentRotation.set(0, useNight ? FHX.ART.night.skyRot : envCur.skyRot, 0);
    }
    RT.nightBoost = 1 + ((FHX.ART.night.lightBoost || 1.9) - 1) * nf;
    vehicleModel?.setNight?.(nf > 0.5);
    document.body.classList.toggle('night', nf > 0.5);
    isNight = nf > 0.55;
    if (RT.sky) {
      RT.sky.setLook({
        sunDir: [envCur.sunDir.x, envCur.sunDir.y, envCur.sunDir.z],
        sunColor: envCur.skySunColor || envCur.sunColor,
        zenith: envCur.skyZenith,
        horizon: envCur.skyHorizon,
        ground: envCur.skyGround,
        cloud: envCur.skyCloud,
        cloudShade: envCur.skyCloudShade,
        cloudCover: envCur.cloudCover,
        stars: envCur.stars,
        sunGlow: envCur.sunGlow,
        wind: envCur.wind,
      });
      renderer.setClearColor(envCur.skyHorizon, 1);
    }
  }
  function setEnvTarget(pack, vista, immediate) {
    envTarget = envTargetFor(pack, vista);
    if (!envCur.fog) {
      ensureEnvCur();
      envCur.fog.copy(envTarget.fog);
      envCur.sunColor.copy(envTarget.sunColor);
      envCur.sunDir.copy(envTarget.sunDir);
      envCur.skyZenith.copy(envTarget.skyZenith);
      envCur.skyHorizon.copy(envTarget.skyHorizon);
      envCur.skyCloud.copy(envTarget.skyCloud);
      envCur.skyCloudShade.copy(envTarget.skyCloudShade);
      envCur.skyGround.copy(envTarget.skyGround);
      envCur.skySunColor.copy(envTarget.skySunColor);
      for (const k of ENV_NUM) envCur[k] = envTarget[k];
    }
    if (immediate) applyEnvImmediate();
  }
  function stepEnv(dt) {
    if (!envTarget || !envCur.fog) return;
    const k = 1 - Math.exp(-1.7 * dt);
    envCur.fog.lerp(envTarget.fog, k);
    envCur.sunColor.lerp(envTarget.sunColor, k);
    envCur.sunDir.lerp(envTarget.sunDir, k).normalize();
    envCur.skyZenith.lerp(envTarget.skyZenith, k);
    envCur.skyHorizon.lerp(envTarget.skyHorizon, k);
    envCur.skyCloud.lerp(envTarget.skyCloud, k);
    envCur.skyCloudShade.lerp(envTarget.skyCloudShade, k);
    envCur.skyGround.lerp(envTarget.skyGround, k);
    envCur.skySunColor.lerp(envTarget.skySunColor, k);
    for (const key of ENV_NUM) envCur[key] += (envTarget[key] - envCur[key]) * k;
    applyEnvToScene();
  }

  // ---------- 天气 / 季节 / 极夜极光导演 ----------
  function updateWeatherChip() {
    const p = FHX.weatherPreset(DIR.weather);
    DIR.weatherRisk = p.risk;
    DIR.weatherGrip = p.grip;
    FHX.weatherGrip = p.grip;
    FHX.weatherRisk = p.risk;
    const chip = document.getElementById('chipWeather');
    if (chip) {
      chip.innerHTML = `<i></i>${p.cn}`;
      chip.classList.toggle('active', p.id === 'snow' || p.id === 'blizzard' || p.id === 'dust');
      chip.title = `天气 · ${p.cn} / ${p.en}`;
    }
  }
  let lastTimeChipKey = '';
  function updateTimeChip(force) {
    const chip = document.getElementById('chipTime');
    if (!chip) return;
    const def = (DIR.seasonTokens && DIR.seasonTokens.def) || FHX.ART.seasonDefs[DIR.season] || {};
    const hh = Math.floor(DIR.hour || 0);
    const mm = Math.min(59, Math.floor(((DIR.hour || 0) - hh) * 60 + 1e-4));
    const key = `${DIR.season}|${hh}|${mm}|${DIR.phase?.id || ''}|${DIR.night ? 1 : 0}`;
    if (!force && key === lastTimeChipKey) return;
    lastTimeChipKey = key;
    chip.innerHTML = `<i></i>${def.cn || ''} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${DIR.phase?.cn || ''}`;
    chip.title = `${FHX.regionName ? FHX.regionName(FHX.pack, DIR.regionId) : ''} · ${def.cn || ''} / ${def.en || ''} · ${DIR.phase?.cn || ''} · 第 ${DIR.day + 1} 天`;
    chip.classList.toggle('active', !!DIR.night);
  }
  function ensureWeatherChip() {
    const wrap = document.querySelector('.status-chips');
    if (!wrap) return;
    if (!document.getElementById('chipWeather')) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.id = 'chipWeather';
      chip.innerHTML = '<i></i>晴';
      wrap.appendChild(chip);
    }
    if (!document.getElementById('chipTime')) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.id = 'chipTime';
      chip.innerHTML = '<i></i>秋 · 17:12';
      wrap.appendChild(chip);
    }
    updateWeatherChip();
    updateTimeChip(true);
  }
  function setWeather(id, opts = {}) {
    const p = FHX.weatherPreset(id);
    DIR.weather = p.id;
    DIR.weatherTimer = opts.timer ?? (120 + Math.random() * 140);
    updateWeatherChip();
    if (FHX.pack && RT.ready) setEnvTarget(FHX.pack, !!RT.activeVista, false);
    if (opts.toast) showToast(`天气 · ${p.cn}`);
    return p.id;
  }
  FHX.setWeather = setWeather;

  function applySeason(toast, immediate) {
    if (!FHX.pack) return;
    const region = currentRegionDef();
    const biome = region ? region.biome : DIR.biome || undefined;
    if (region) { DIR.regionId = region.id; DIR.biome = region.biome; }
    const tokens = FHX.seasonTokens(FHX.pack, DIR.season, biome);
    DIR.seasonTokens = tokens;
    DIR.weatherPool = tokens.weatherPool || FHX.artFor(FHX.pack, biome).weatherPool;
    RT.terrain?.setSeason?.(tokens);
    RT.world?.setSeason?.(tokens);
    RT.backdrop?.setSeason?.(tokens);
    if (RT.ambient) { RT.ambient.dispose(); RT.ambient = null; }
    try { RT.ambient = FHX.createAmbient?.(scene, FHX.pack, { tokens }) || null; } catch (err) { console.warn('[expedition] ambient failed', err); }
    if (DIR.weatherPool && !DIR.weatherPool.some(([id]) => id === DIR.weather)) {
      setWeather(FHX.rollWeather(DIR.weatherPool, DIR.weather), { toast: false });
    }
    setEnvTarget(FHX.pack, !!RT.activeVista, !!immediate);
    updateTimeChip(true);
    if (toast) showToast(`季节更替 · ${tokens.def.cn}`, 3200);
  }
  function syncRegion(opts = {}) {
    if (!FHX.pack) return false;
    const region = currentRegionDef();
    if (!region) return false;
    if (DIR.regionId === region.id && DIR.biome === region.biome) return false;
    const prev = DIR.regionId;
    DIR.regionId = region.id;
    DIR.biome = region.biome;
    updateDerivedTime();
    applySeason(false, !!opts.immediate);
    if (opts.toast && prev) showToast(`进入区域 · ${region.cn}${region.en ? ' · ' + region.en : ''}`, 3000);
    if (DIR.weatherPool && !DIR.weatherPool.some(([id]) => id === DIR.weather)) setWeather(FHX.rollWeather(DIR.weatherPool, DIR.weather), { toast: false });
    return true;
  }
  function setClock(hour) {
    const h = ((Number(hour) % 24) + 24) % 24;
    const day = Math.floor((Number.isFinite(DIR.worldTime) ? DIR.worldTime : FHX.ART.timeCycle.startHour) / 24);
    DIR.worldTime = day * 24 + h;
    if (RT.save && RT.save.profile) RT.save.profile.worldTime = DIR.worldTime;
    updateDerivedTime();
    if (FHX.pack) {
      setEnvTarget(FHX.pack, !!RT.activeVista, false);
      updateTimeChip(true);
    }
    return { hour: DIR.hour, season: DIR.season, phase: DIR.phase.id, night: DIR.night };
  }
  function setSeason(name, opts = {}) {
    if (!FHX.ART.seasonDefs[name] || !FHX.pack) return null;
    const h = Number.isFinite(DIR.hour) ? DIR.hour : FHX.ART.timeCycle.startHour;
    DIR.worldTime = FHX.worldTimeForSeason(FHX.pack, name, h, Number.isFinite(DIR.worldTime) ? DIR.worldTime : FHX.ART.timeCycle.startHour);
    if (RT.save && RT.save.profile) RT.save.profile.worldTime = DIR.worldTime;
    updateDerivedTime();
    applySeason(opts.toast !== false, false);
    updateTimeChip(true);
    return DIR.season;
  }
  function applyNightBase() {
    if (!nightKit || !nightKit.ready) return;
    scene.environment = nightKit.environment;
    scene.environmentRotation.set(0, FHX.ART.night.skyRot, 0);
    vehicleModel?.setNight?.(true);
    RT.nightBoost = FHX.ART.night.lightBoost;
    document.body.classList.add('night');
  }
  function restoreDayBase() {
    if (RT.dayEnvironment) scene.environment = RT.dayEnvironment;
    vehicleModel?.setNight?.(false);
    RT.nightBoost = 1;
    document.body.classList.remove('night');
    if (envCur.skyRot != null) scene.environmentRotation.set(0, envCur.skyRot, 0);
  }
  function ensureNightKit() {
    try {
      if (!nightKit) nightKit = createNightKit(scene, renderer);
      if (!nightKit.ready) nightKit.build();
      return true;
    } catch (err) {
      console.warn('[night] build failed', err);
      return false;
    }
  }
  function enterNight(opts = {}) {
    if (DIR.forceNight) return false;
    DIR.forceNight = true;
    DIR.night = true;
    DIR.nightF = 1;
    if (!ensureNightKit()) {
      DIR.forceNight = false;
      updateDerivedTime();
      return false;
    }
    DIR.nightFade = { phase: 'out', t: 0 };
    vehicle?.clearInput?.();
    if (RT.save && RT.save.profile) {
      RT.save.profile.flags.nightUnlocked = true;
      RT.dirty = true;
    }
    if (!opts.silent) {
      showToast('极夜降临 · 抬起头，极光正在头顶', 4600);
      audio?.night?.();
    }
    if (FHX.pack) setEnvTarget(FHX.pack, !!RT.activeVista, false);
    return true;
  }
  function leaveNight() {
    DIR.forceNight = false;
    DIR.nightFade = null;
    DIR.pendingNight = 0;
    DIR.auroraLevel = 0;
    nightKit?.setLevel?.(0);
    restoreDayBase();
    post?.setFade?.(0);
    if (FHX.pack) updateDerivedTime();
  }
  function finishNightFade() {
    if (!DIR.forceNight) return;
    ensureNightKit();
    applyNightBase();
    DIR.nightFade = null;
    DIR.auroraLevel = 1;
    nightKit?.setLevel?.(1);
    post?.setFade?.(0);
  }
  function updateNight(dt) {
    if (DIR.pendingNight > 0 && !DIR.forceNight) {
      DIR.pendingNight -= dt;
      if (DIR.pendingNight <= 0) enterNight();
    }
    const unlocked = !!(RT.save && RT.save.profile && RT.save.profile.flags && RT.save.profile.flags.nightUnlocked);
    const wantAurora = (DIR.forceNight || unlocked) && DIR.nightF > 0.55;
    if (wantAurora && (!nightKit || !nightKit.ready)) ensureNightKit();
    if (nightKit && nightKit.ready) {
      if (DIR.nightFade) {
        DIR.nightFade.t += dt / (DIR.nightFade.phase === 'out' ? 1.15 : 2.1);
        if (DIR.nightFade.t >= 1) {
          if (DIR.nightFade.phase === 'out') {
            applyNightBase();
            DIR.nightFade = { phase: 'in', t: 0 };
          } else {
            DIR.nightFade = null;
            post?.setFade?.(0);
          }
        }
        if (DIR.nightFade) {
          if (DIR.nightFade.phase === 'out') {
            post?.setFade?.(smootherstep(DIR.nightFade.t));
            DIR.auroraLevel = 0;
          } else {
            const n = smootherstep(DIR.nightFade.t);
            post?.setFade?.(1 - n);
            DIR.auroraLevel = Math.min(1, n * 1.35);
          }
        }
        nightKit.setLevel(DIR.auroraLevel);
      } else if (wantAurora) {
        const target = Math.min(1, Math.max(0, (DIR.nightF - 0.55) / 0.35)) * (DIR.weather === 'blizzard' ? 0.55 : 1);
        DIR.auroraLevel += (target - DIR.auroraLevel) * (1 - Math.exp(-0.9 * dt));
        if (DIR.auroraLevel < 0.003 && target === 0) DIR.auroraLevel = 0;
        nightKit.setLevel(DIR.auroraLevel);
      } else {
        DIR.auroraLevel += (0 - DIR.auroraLevel) * (1 - Math.exp(-1.5 * dt));
        nightKit.setLevel(DIR.auroraLevel);
      }
      nightKit.update(elapsedTime, camera.position.x, camera.position.z);
    }
  }

  // ---------- 画质三档与动态分辨率 ----------
  const QUALITY_TIERS = {
    low: { dpr: 1.0, floor: 0.65, shadow: 1024, terrainRadius: 1, label: '低' },
    medium: { dpr: 1.35, floor: 0.72, shadow: 1536, terrainRadius: 1, label: '中' },
    high: { dpr: 1.6, floor: 0.78, shadow: 2048, terrainRadius: 2, label: '高' },
  };
  FHX.QUALITY_TIERS = QUALITY_TIERS;
  function applyRenderSize() {
    if (!post || !camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    const base = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    pixelRatio = base;
    const scaled = base * (RT.renderScale || 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h, scaled);
    snow?.updatePointScale?.(h * scaled, camera.fov);
  }
  function applyQualityTier(tier, opts = {}) {
    const key = QUALITY_TIERS[tier] ? tier : 'high';
    const cfg = QUALITY_TIERS[key];
    RT.quality = key;
    RT.tier = cfg;
    RT.renderScale = 1;
    maxPixelRatio = cfg.dpr;
    if (RT.terrain) RT.terrain.radius = cfg.terrainRadius;
    if (sunRig && sunRig.sun && sunRig.sun.shadow) {
      if (sunRig.sun.shadow.mapSize.x !== cfg.shadow) {
        sunRig.sun.shadow.mapSize.set(cfg.shadow, cfg.shadow);
        if (sunRig.sun.shadow.map) {
          sunRig.sun.shadow.map.dispose();
          sunRig.sun.shadow.map = null;
        }
      }
    }
    if (opts.resize !== false) applyRenderSize();
    return key;
  }
  function setDynamicResolution(on) {
    RT.dynamicRes = !!on;
    RT.frameAcc = 0;
    RT.frameCount = 0;
    RT.highFpsStreak = 0;
    return RT.dynamicRes;
  }
  function stepDynamicResolution(dt, blocked) {
    if (!RT.dynamicRes || blocked || gameState !== 'drive') return;
    RT.frameAcc = (RT.frameAcc || 0) + dt;
    RT.frameCount = (RT.frameCount || 0) + 1;
    if (RT.frameAcc < 1.6) return;
    const avg = RT.frameAcc / RT.frameCount;
    RT.frameAcc = 0;
    RT.frameCount = 0;
    const cfg = RT.tier || QUALITY_TIERS.high;
    if (avg > 1 / 32 && RT.renderScale > cfg.floor) {
      RT.renderScale = Math.max(cfg.floor, RT.renderScale - 0.08);
      RT.highFpsStreak = 0;
      applyRenderSize();
    } else if (avg < 1 / 52) {
      RT.highFpsStreak = (RT.highFpsStreak || 0) + 1;
      if (RT.highFpsStreak >= 4 && RT.renderScale < 1) {
        RT.renderScale = Math.min(1, RT.renderScale + 0.04);
        RT.highFpsStreak = 0;
        applyRenderSize();
      }
    } else RT.highFpsStreak = 0;
  }

  // ---------- 绞盘钢缆 ----------
  let winchCable = null;
  let winchRing = null;
  const winchUp = new Vector3(0, 1, 0), winchDir = new Vector3(), winchMid = new Vector3(), winchQuat = new Quaternion();
  function ensureWinchLine() {
    if (winchCable) return;
    const geo = new CylinderGeometry(0.035, 0.035, 1, 5, 1);
    const mat = new MeshBasicMaterial({ color: 0xd9c7a3, transparent: true, opacity: 0.9 });
    winchCable = new Mesh(geo, mat);
    winchCable.frustumCulled = false;
    winchCable.visible = false;
    scene.add(winchCable);
    const ring = new Mesh(new TorusGeometry(0.95, 0.07, 6, 22), new MeshBasicMaterial({ color: 0xffb26a, transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    ring.frustumCulled = false;
    scene.add(ring);
    winchRing = ring;
  }
  function updateWinchLine() {
    ensureWinchLine();
    const v = vehicle;
    if (!v || !v.winchActive || !v.winchPoint) {
      winchCable.visible = false;
      if (winchRing) winchRing.visible = false;
      return;
    }
    const sh = Math.sin(v.heading), ch = Math.cos(v.heading);
    const ax = v.x + sh * 2.2, ay = v.y + 1.25, az = v.z + ch * 2.2;
    const b = v.winchPoint;
    winchDir.set(b.x - ax, b.y - ay, b.z - az);
    const len = winchDir.length() || 0.01;
    winchDir.multiplyScalar(1 / len);
    winchMid.set((ax + b.x) / 2, (ay + b.y) / 2, (az + b.z) / 2);
    winchCable.position.copy(winchMid);
    winchQuat.setFromUnitVectors(winchUp, winchDir);
    winchCable.quaternion.copy(winchQuat);
    winchCable.scale.set(1, len, 1);
    winchCable.visible = true;
    if (winchRing) {
      winchRing.position.set(b.x, (v.winchAnchor && v.winchAnchor.y != null ? v.winchAnchor.y : v.y) + 0.35, b.z);
      winchRing.visible = true;
    }
  }

  // ---------- 创建 / 切换地图包 ----------
  function bindTerrainConsumers() {
    if (vehicleModel) vehicleModel.terrain = terrain;
    if (cameraRig) cameraRig.terrain = terrain;
    if (snow) snow.terrain = terrain;
    if (ruts) ruts.terrain = terrain;
  }
  function setupPack(packId, { fresh = false } = {}) {
    const pack = FHX.getPack(packId) || FHX.getPack('frost');
    FHX.pack = pack;
    FHX.field = FHX.createField(pack);
    FHX.rt.field = FHX.field;
    RT.terrain = new FHX.Terrain(scene, FHX.field, RT.textures, { quality: RT.quality });
    terrain = RT.terrain;
    terrain.preloadAround(pack.spawn.x, pack.spawn.z, RT.quality === 'low' ? 1 : 1);
    RT.world = FHX.buildExpeditionWorld(scene, terrain, RT.textures, pack, { quality: RT.quality });
    world = RT.world;
    RT.backdrop = FHX.buildBackdrop(scene, pack, { quality: RT.quality });
    FHX.field = terrain.field;
    const slice = FHX.ensurePackSlice(RT.save, pack.id);
    FHX.sanitizePackSlice(pack, slice);
    initExplore(pack, slice);
    const vp = FHX.validatePlayer(pack, slice.player);
    if (vp.reset || !slice.player) {
      slice.player = { x: pack.spawn.x, z: pack.spawn.z, heading: pack.spawn.heading };
    }
    const pl = slice.player;
    bindTerrainConsumers();
    if (vehicle) {
      vehicle.terrain = terrain;
      vehicle.field = FHX.field;
      vehicle.colliderRefs = RT.world.colliders;
      vehicle.setParts(RT.save.profile.parts);
      vehicleModel?.setParts?.(RT.save.profile.parts);
      vehicle.reset(pl.x, pl.z, pl.heading);
      vehicle.y = terrain.heightAt(pl.x, pl.z);
      vehicle.groundY = vehicle.y;
    }
    RT.activeVista = null;
    RT.envVista = false;
    RT.nearVista = null;
    RT.nearBeacon = null;
    RT.lastSurf = '';
    if (DIR.forceNight || DIR.nightFade) leaveNight();
    DIR.worldTime = RT.save && RT.save.profile && Number.isFinite(RT.save.profile.worldTime) ? RT.save.profile.worldTime : FHX.ART.timeCycle.startHour;
    DIR.regionId = '';
    DIR.biome = '';
    setWeather('clear', { timer: 120 + Math.random() * 140 });
    for (const b of pack.beacons) RT.world.setBeaconLit(b.id, slice.beacons.includes(b.id));
    updateDerivedTime();
    applySeason(false, true);
    rehydrateTasks(pack, slice);
    buildTaskMarkers(pack, slice);
    if (vehicleModel) {
      vehicleModel.terrain = terrain;
      vehicleModel.place(pl.x, pl.z, pl.heading);
    }
    if (ruts) {
      ruts.terrain = terrain;
      ruts.break();
      ruts.seed(pl.x, pl.z, pl.heading, 110);
    }
    if (snow) {
      snow.terrain = terrain;
      try { snow._initAmbient(); } catch {}
    }
    if (cameraRig) {
      cameraRig.terrain = terrain;
      cameraRig.orbitYaw = 0;
      cameraRig.orbitPitch = 0;
      cameraRig.zoom = 1;
    }
    terrain.update(pl.x, pl.z, 4);
    FHX.rt.field = FHX.field;
    return pack;
  }

  FHX.switchPack = async function (packId) {
    if (!FHX.rt.ready) return false;
    const next = FHX.getPack(packId);
    if (!next) return false;
    if (next.id === FHX.pack.id) {
      UI.close();
      return false;
    }
    UI.close();
    const oldSlice = FHX.slice();
    oldSlice.player = { x: vehicle.x, z: vehicle.z, heading: vehicle.heading };
    await saveNow('switch');
    RT.terrain.dispose();
    RT.world.dispose();
    RT.backdrop.dispose();
    if (RT.ambient) { RT.ambient.dispose(); RT.ambient = null; }
    // 原版地标挂在 scene 根上的 group 也随 world.dispose 移除（buildWorld 直接把地标加在 scene）
    if (RT.world && RT.world.original) {
      for (const s of RT.world.original.sites || []) if (s.group && s.group.parent) s.group.parent.remove(s.group);
      if (RT.world.original.decor && RT.world.original.decor.parent) RT.world.original.decor.parent.remove(RT.world.original.decor);
    }
    FHX.ensurePackSlice(RT.save, next.id);
    FHX.save.profile.currentPackId = next.id;
    try {
      setupPack(next.id);
    } catch (err) {
      console.error('[expedition] switch pack failed', err);
      showToast('切换地图失败：' + (err?.message || err));
      return false;
    }
    snapCamera();
    await saveNow('switch');
    showToast(`已抵达 · ${next.cn}`);
    audio?.discovery?.();
    UI.render();
    return true;
  };

  // ---------- 拍照 / 发现 / 信标 / 观景 / 恢复 ----------
  FHX.capturePhoto = function () {
    if (gameState !== 'drive') return;
    try {
      audio?.shutter?.();
      document.body.classList.add('capture');
      dom.flash?.classList.remove('play');
      if (dom.flash) { dom.flash.offsetWidth; dom.flash.classList.add('play'); }
      post.render(1e-4, elapsedTime);
      const data = renderer.domElement.toDataURL('image/jpeg', 0.72);
      // 取附近最近的点位名称作为照片标题；若在未打卡的风景点范围内则拍照打卡
      let title = `${FHX.pack.cn} · 途中`;
      let best = Infinity;
      let photoSite = null, bestPhoto = Infinity;
      for (const s of FHX.pack.sites) {
        const d = Math.hypot(s.x - vehicle.x, s.z - vehicle.z);
        if (d < best) { best = d; title = s.cn; }
        if (!FHX.slice().discovered.includes(s.id) && FHX.requiresPhoto(s) && d <= s.radius * 0.86 && d < bestPhoto) {
          bestPhoto = d;
          photoSite = s;
        }
      }
      if (photoSite) title = photoSite.cn;
      FHX.addPhoto(RT.save, { id: FHX.makePhotoId(), pack: FHX.pack.id, cn: title, at: Date.now(), data });
      RT.dirty = true;
      showToast(`照片已收入行进日志 · ${title}（${RT.save.photos.length}/${FHX.MAX_PHOTOS}）`);
      if (photoSite) checkInSite(photoSite, true);
      checkAchievements();
      saveNow('photo');
      setTimeout(() => document.body.classList.remove('capture'), 600);
    } catch (err) {
      console.warn('[expedition] photo failed', err);
      showToast('拍摄失败');
    }
  };
  capturePhoto = FHX.capturePhoto;

  function checkDiscovery() {
    if (gameState !== 'drive') return;
    const slice = FHX.slice();
    const pack = FHX.pack;
    for (const s of pack.sites) {
      if (slice.discovered.includes(s.id)) continue;
      if (FHX.requiresPhoto(s)) continue;
      if (Math.hypot(s.x - vehicle.x, s.z - vehicle.z) < s.radius * 0.86) {
        checkInSite(s, false);
        break;
      }
    }
  }

  function toggleVista() {
    if (DIR.night) {
      showToast('极夜下没有日落可等，抬头看极光');
      return;
    }
    const s = RT.nearVista;
    if (!s) {
      const anyVista = FHX.pack.sites.some((x) => x.vista && Math.hypot(x.x - vehicle.x, x.z - vehicle.z) < x.radius + 30);
      showToast(anyVista ? '把车停稳，靠近观景平台再按 V' : '附近没有观景位');
      return;
    }
    if (RT.activeVista === s.id) {
      RT.activeVista = null;
      setEnvTarget(FHX.pack, false, false);
      showToast('已恢复当前天气');
      return;
    }
    RT.activeVista = s.id;
    setEnvTarget(FHX.pack, true, false);
    ensureKnownSite(s);
    const reward = FHX.ECONOMY ? FHX.ECONOMY.vista : 20;
    const first = FHX.recordVista(RT.save, FHX.pack.id, s.id, reward);
    if (first) {
      RT.dirty = true;
      checkAchievements();
      saveNow('vista');
      showToast(`观景收录 · ${s.cn}　+${reward} 金币`);
    } else {
      showToast(`等一场日落 · ${s.cn}`);
    }
    audio?.shutter?.();
  }

  function recoverToSafety(reason, manual = false) {
    const pack = FHX.pack;
    const slice = FHX.slice();
    let target = null;
    let best = Infinity;
    for (const b of pack.beacons) {
      if (!slice.beacons.includes(b.id)) continue;
      const d = Math.hypot(b.x - vehicle.x, b.z - vehicle.z);
      if (d < best) { best = d; target = b; }
    }
    let x, z, heading, label;
    if (target) {
      x = target.x; z = target.z + 8; heading = 0; label = target.cn;
    } else {
      x = pack.spawn.x; z = pack.spawn.z; heading = pack.spawn.heading; label = '出发点';
    }
    vehicle.teleport(x, z, heading);
    vehicle.needsRecovery = null;
    ruts?.break();
    ruts?.seed(x, z, heading, 60);
    if (vehicleModel) vehicleModel.place(x, z, heading);
    snapCamera();
    showToast(`${manual ? '已返回' : '已自动脱困 · 回到'} ${label}${manual ? '' : `（${reason}）`}`);
    if (manual && RT.save) {
      RT.save.profile.stats.rescues = (RT.save.profile.stats.rescues || 0) + 1;
      checkAchievements();
      RT.dirty = true;
      saveNow('rescue');
    }
  }

  function teleportBeacon(id) {
    if (!FHX.pack || !RT.save) return false;
    const pack = FHX.pack, slice = FHX.slice();
    const b = pack.beacons.find((v) => v.id === id);
    if (!b || !slice.beacons.includes(id)) {
      showToast('只能传送到已点亮的信标');
      return false;
    }
    if (UI.isOpen()) UI.close();
    const x = b.x, z = b.z + 8, heading = 0;
    vehicle.teleport(x, z, heading);
    vehicle.needsRecovery = null;
    ruts?.break();
    ruts?.seed(x, z, heading, 60);
    if (vehicleModel) vehicleModel.place(x, z, heading);
    RT.nearBeacon = null;
    RT.nearVista = null;
    RT.nearPhotoSite = null;
    snapCamera();
    syncRegion({ toast: false, immediate: true });
    showToast(`已传送 · ${b.cn}`, 2600);
    audio?.discovery?.();
    RT.dirty = true;
    saveNow('teleport');
    return true;
  }
  FHX.teleportBeacon = teleportBeacon;

  function interactBeacon() {
    const b = RT.nearBeacon;
    if (!b) {
      const g = RT.nearBeaconGuide;
      if (g) {
        const dm = Math.round(Math.hypot(g.x - vehicle.x, g.z - vehicle.z));
        showToast(`接近 ${g.cn}：再开到信标塔下（约 ${dm} m），停稳后按 E 点亮`, 3600);
      } else {
        showToast('附近没有可交互目标：信标需开到塔下约 40 m 内按 E 点亮；委托需靠近路边物件按 E 接受', 4200);
      }
      return;
    }
    const slice = FHX.slice();
    FHX.ensureKnown(slice);
    if (!slice.known.beacons.includes(b.id)) slice.known.beacons.push(b.id);
    const lock = FHX.beaconLock ? FHX.beaconLock(FHX.pack, slice, b) : { locked: false };
    if (lock.locked) {
      showToast(`信标尚未校准 · 需先${lock.hint}`, 4600);
      audio?.click?.();
      return;
    }
    const reward = FHX.ECONOMY ? FHX.ECONOMY.beacon : 25;
    if (FHX.lightBeacon(RT.save, FHX.pack.id, b.id, reward)) {
      RT.world.setBeaconLit(b.id, true);
      revealAt(b.x, b.z, 1100);
      RT.dirty = true;
      audio?.finale?.();
      showToast(`${b.cn} 已点亮　+${reward} 金币 · 周边地图已显影（Tab 航线图可传送回这里）`, 4200);
      tryGrantDrop(1);
      checkAchievements();
      saveNow('beacon');
      const unlockedNext = FHX.pack.regions.find((r) => r.requires && r.requires.beacon === b.id && FHX.regionLock && !FHX.regionLock(FHX.pack, slice, r.id).locked);
      if (unlockedNext) setTimeout(() => showToast(`新区域解锁 · ${unlockedNext.cn} 的信标现已可点亮`, 3600), 1400);
      if (FHX.slice().beacons.length >= FHX.pack.beacons.length) DIR.pendingNight = 1.6;
    }
    RT.nearBeacon = null;
  }
  function interactAction() {
    if (RT.nearBeacon) return interactBeacon();
    if (TASK.near) return acceptTask(TASK.near);
    if (RT.nearPhotoSite) {
      showToast(`风景点 · ${RT.nearPhotoSite.cn}：停稳后按 P 拍照打卡`, 3200);
      return;
    }
    return interactBeacon();
  }

  function toggleGear() {
    vehicle.gear = vehicle.gear === 'H' ? 'L' : 'H';
    audio?.gear?.();
    showToast(vehicle.gear === 'L' ? '低速档 L · 扭矩更强，适合脱困与陡坡' : '高速档 H');
  }

  function buyPart(id) {
    if (typeof PARTS === 'undefined') return;
    const part = PARTS.find((p) => p.id === id);
    const parts = RT.save.profile.parts;
    if (!part || part.kind !== 'tires') return;
    if (!parts.owned.includes(id)) {
      if (RT.save.profile.coins < part.price) return showToast('金币不够');
      RT.save.profile.coins -= part.price;
      parts.owned.push(id);
      showToast(`已购买 · ${part.cn}`);
    }
    parts.tires = id;
    vehicle.setParts(parts);
    vehicleModel?.setParts?.(parts);
    RT.dirty = true;
    saveNow('garage');
    audio?.click?.();
  }
  function equipPart(id) {
    const parts = RT.save.profile.parts;
    if (!parts.owned.includes(id)) return;
    parts.tires = id;
    vehicle.setParts(parts);
    vehicleModel?.setParts?.(parts);
    RT.dirty = true;
    saveNow('garage');
    showToast(`已换上 · ${id.toUpperCase()}`);
    audio?.click?.();
  }
  function buySpecial(kind) {
    const parts = RT.save.profile.parts;
    if (kind === 'snorkel') {
      if (parts.snorkel) return;
      const price = (FHX.ECONOMY && FHX.ECONOMY.prices.snorkel) || 300;
      if (RT.save.profile.coins < price) return showToast('金币不够');
      RT.save.profile.coins -= price;
      parts.snorkel = true;
      if (!parts.owned.includes('snorkel')) parts.owned.push('snorkel');
      showToast('涉水喉已安装 · 安全涉水深度 1.75 m');
    } else if (kind === 'winch') {
      if ((FHX.getWinchTier ? FHX.getWinchTier(parts) : parts.winchTier || 0) >= 3) return showToast('绞盘已满级');
      if (!FHX.buyWinchPiece(RT.save)) return showToast('金币不够');
      const tier = FHX.getWinchTier(parts);
      showToast(`已购买绞盘零件 Lv1 ×${parts.winch[1]}（当前可用 Lv${tier}，两件同阶可合成升阶）`, 3200);
    }
    vehicle.setParts(parts);
    vehicleModel?.setParts?.(parts);
    RT.dirty = true;
    saveNow('garage');
    audio?.click?.();
  }

  // ---------- 键盘 ----------
  function openPanel(kind) {
    RT.modal = true;
    vehicle?.clearInput();
    UI.open(kind);
  }
  FHX.keyDown = function (e) {
    if (!RT.ready) return;
    const k = e.code;
    const typing = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '');
    if (typing) return;
    if (k === 'Tab') {
      e.preventDefault();
      if (UI.isOpen()) UI.close();
      else openPanel('map');
      return;
    }
    if (k === 'Escape') {
      e.preventDefault();
      if (UI.isOpen()) UI.close();
      else if (helpOpen) toggleHelp(false);
      else openPanel('pause');
      return;
    }
    if (UI.isOpen()) {
      if (k === 'KeyJ' && UI.kind === 'journal') UI.close();
      else if (k === 'KeyK' && UI.kind === 'garage') UI.close();
      else if (k === 'KeyM' && UI.kind === 'map') UI.close();
      return;
    }
    if (helpOpen) {
      if (k === 'Escape' || k === 'KeyH') {
        e.preventDefault();
        toggleHelp(false);
      }
      return;
    }
    if (gameState !== 'drive') return;
    if (e.repeat) {
      if (vehicle.setKey(k, true)) e.preventDefault();
      if (k === 'KeyF') vehicle.input.winch = true;
      return;
    }
    if (k === 'KeyH') { e.preventDefault(); toggleHelp(true); return; }
    if (k === 'KeyJ') { e.preventDefault(); openPanel('journal'); return; }
    if (k === 'KeyK') { e.preventDefault(); openPanel('garage'); return; }
    if (k === 'KeyV') { e.preventDefault(); toggleVista(); return; }
    if (k === 'KeyE') { e.preventDefault(); interactAction(); return; }
    if (k === 'KeyQ') { e.preventDefault(); toggleGear(); return; }
    if (k === 'KeyP') { e.preventDefault(); FHX.capturePhoto(); return; }
    if (k === 'KeyC') { e.preventDefault(); cycleCamera(); return; }
    if (k === 'KeyM') { e.preventDefault(); toggleMute(); RT.save.profile.settings.muted = !!muted; RT.dirty = true; return; }
    if (k === 'KeyL') { e.preventDefault(); toggleLights(); RT.save.profile.settings.lightsOn = !!lightsOn; RT.dirty = true; return; }
    if (k === 'KeyR') { e.preventDefault(); recoverToSafety('主动返回', true); return; }
    if (k === 'KeyG') { e.preventDefault(); vehicle.input.winch = false; showToast('已断缆'); return; }
    if (vehicle.setKey(k, true)) {
      e.preventDefault();
      audio?.start();
    }
  };
  FHX.keyUp = function (e) {
    if (!RT.ready) return;
    if (vehicle && vehicle.setKey(e.code, false)) e.preventDefault();
  };

  // ---------- 调试接口 ----------
  FHX.debug = function () {
    return {
      get state() { return gameState; },
      get mode() { return cameraRig?.mode; },
      get speedKmh() { return Math.abs(vehicle?.forwardSpeed || 0) * 3.6; },
      get pos() { return vehicle ? { x: vehicle.x, z: vehicle.z, y: vehicle.y, heading: vehicle.heading, airborne: vehicle.airborne, surface: vehicle.surface } : null; },
      get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov }; },
      get renderer() { return rendererName; },
      get isSoftware() { return isSoftware; },
      get vehiclePose() { return vehicleModel ? { rootY: vehicleModel.root.position.y, pitch: vehicleModel.visualPitch, bob: vehicleModel.bob } : null; },
      get input() { return vehicle?.input; },
      get driveState() { return vehicle ? { stuck: !!vehicle.stuck, slipping: !!vehicle.slipping, slipTimer: vehicle.slipTimer || 0, sink: vehicle.sink || 0, risk: vehicle.riskLevel || 0, riskInfo: FHX.riskInfo ? FHX.riskInfo(vehicle.riskLevel || 0) : null, winchTier: vehicle.winchTier || 0, winchRange: vehicle.winchRange || 0, winchActive: !!vehicle.winchActive, gear: vehicle.gear } : null; },
      setHold(on) { RT.hold = !!on; return RT.hold; },
      get weather() { return { id: DIR.weather, risk: DIR.weatherRisk, grip: DIR.weatherGrip, timer: DIR.weatherTimer, night: DIR.night, nightFading: !!DIR.nightFade, nightF: DIR.nightF, season: DIR.season, hour: DIR.hour }; },
      setWeather(id) { return setWeather(id, { toast: false }); },
      get time() { return { worldTime: DIR.worldTime, hour: DIR.hour, day: DIR.day, season: DIR.season, seasonCn: DIR.seasonTokens?.def?.cn, phase: DIR.phase, nightF: DIR.nightF, timeGrip: DIR.timeGrip, sunDir: DIR.sunInfo?.dir || null }; },
      setClock(hour) { return setClock(hour); },
      setSeason(name) { return setSeason(name, { toast: false }); },
      setTimeFrozen(on) { DIR.timeFrozen = !!on; return DIR.timeFrozen; },
      get timeFrozen() { return !!DIR.timeFrozen; },
      enterNight() { return enterNight(); },
      finishNightFade() { finishNightFade(); },
      get quality() { return { tier: RT.quality, scale: RT.renderScale || 1, dpr: maxPixelRatio, dynamic: !!RT.dynamicRes, shadow: sunRig?.sun?.shadow?.mapSize?.x || 0 }; },
      setQuality(tier) { return applyQualityTier(tier, { resize: true }); },
      setDynamicResolution(on) { return setDynamicResolution(on); },
      get progress() { return RT.save; },
      get saveInfo() { return { backend: RT.online ? 'server' : 'browser', pending: RT.dirty, lastPlay: RT.playTime, slot: SLOT }; },
      get settings() { return RT.save ? Object.assign({}, RT.save.profile.settings) : null; },
      audioState: () => ({ started: !!audio?.started, music: !!audio?.music, state: audio?.music?.state || null, bar: audio?.music?.bar ?? 0 }),
      updateSetting(key, value) { if (UI.actions && UI.actions.updateSetting) UI.actions.updateSetting(key, value); return RT.save ? RT.save.profile.settings : null; },
      enter() {},
      skipIntro() {},
      teleport(x, z, heading = 0) {
        vehicle.teleport(x, z, heading);
        vehicleModel.place(x, z, heading);
        ruts?.break();
        snapCamera();
      },
      snapCamera,
      setInput(name, val) {
        const i = vehicle.input;
        if (name === 'gas') i.gas = !!val;
        else if (name === 'brake') i.brake = !!val;
        else if (name === 'left') i.left = !!val;
        else if (name === 'right') i.right = !!val;
        else if (name === 'hand') i.hand = !!val;
        else if (name === 'winch') i.winch = !!val;
      },
      key(code, down) { vehicle.setKey(code, down); },
      reset() { recoverToSafety('调试返回', true); },
      setFreeView(pos, target, fov = 50) {
        camera.position.set(pos[0], pos[1], pos[2]);
        camera.lookAt(target[0], target[1], target[2]);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        cameraRig.mode = 'free';
      },
      clearFreeView() { cameraRig.mode = 'drive'; snapCamera(); },
      capturePhoto: FHX.capturePhoto,
      expedition: {
        get packId() { return FHX.pack?.id; },
        get pack() { return FHX.pack; },
        get field() { return FHX.field; },
        get world() { return RT.world; },
        get backdrop() { return RT.backdrop; },
        get ambient() { return RT.ambient; },
        get explore() {
          const s = FHX.slice();
          return { known: FHX.ensureKnown(s), target: s.target, signals: EXPLORE.signals.length, revealed: FHX.revealCount(EXPLORE.buffer), tasks: s.tasks, commissions: FHX.commissionsFor ? FHX.commissionsFor(FHX.pack).length : 0 };
        },
        get task() { return { active: TASK.active ? TASK.active.id : null, near: TASK.near ? TASK.near.id : null, completed: FHX.slice().tasks.completed.slice() }; },
        get achievements() { return RT.save ? RT.save.profile.achievements.slice() : []; },
        get radarSignals() { return EXPLORE.signals.slice(); },
        get commissions() { return FHX.commissionsFor ? FHX.commissionsFor(FHX.pack).map((c) => Object.assign({}, c)) : []; },
        get driveState() { return vehicle ? { stuck: !!vehicle.stuck, slipping: !!vehicle.slipping, slipTimer: vehicle.slipTimer || 0, sink: vehicle.sink || 0, risk: vehicle.riskLevel || 0, riskInfo: FHX.riskInfo ? FHX.riskInfo(vehicle.riskLevel || 0) : null, winchTier: vehicle.winchTier || 0, winchRange: vehicle.winchRange || 0, winchActive: !!vehicle.winchActive, gear: vehicle.gear } : null; },
        forceStuck(on) { if (vehicle) { vehicle.stuck = !!on; vehicle.stuckTime = on ? 3.5 : 0; vehicle.sink = on ? 1 : 0; } return !!on; },
        buyWinchPiece() {
          const ok = !!(FHX.buyWinchPiece && FHX.buyWinchPiece(RT.save));
          if (ok) { const parts = RT.save.profile.parts; vehicle?.setParts(parts); vehicleModel?.setParts?.(parts); }
          return ok;
        },
        mergeWinch(tier) {
          const ok = !!(FHX.mergeWinch && FHX.mergeWinch(RT.save, tier));
          if (ok) { const parts = RT.save.profile.parts; vehicle?.setParts(parts); vehicleModel?.setParts?.(parts); }
          return ok;
        },
        setPartsRaw(parts) { if (RT.save && parts) { RT.save.profile.parts = FHX.normalizeParts(Object.assign(RT.save.profile.parts, parts)); vehicle?.setParts(RT.save.profile.parts); vehicleModel?.setParts?.(RT.save.profile.parts); } return RT.save ? RT.save.profile.parts : null; },
        setTarget(id) { const slice = FHX.slice(); slice.target = id && FHX.resolveTarget(FHX.pack, slice, id) ? id : ''; RT.dirty = true; saveNow('target'); return slice.target; },
        getTarget() { return FHX.slice().target || ''; },
        get terrainStats() { return { chunks: terrain.chunks.size, queue: terrain.queue.length, lastBuildMs: terrain.stats.lastBuildMs, built: terrain.stats.built, radius: terrain.radius }; },
        get surfaceNow() { return FHX.field.surfaceWeights(vehicle.x, vehicle.z); },
        get env() { return { vista: !!RT.activeVista, activeVista: RT.activeVista, weather: DIR.weather, night: DIR.night, nightF: DIR.nightF, season: DIR.season, hour: DIR.hour, phase: DIR.phase?.id, grip: DIR.weatherGrip, timeGrip: DIR.timeGrip, fogDensity: scene.fog.density, sunIntensity: sunRig.sun.intensity, exposure: renderer.toneMappingExposure, region: DIR.regionId, biome: DIR.biome, regionCn: FHX.regionName ? FHX.regionName(FHX.pack, DIR.regionId) : DIR.regionId }; },
        get weather() { return { id: DIR.weather, risk: DIR.weatherRisk, grip: DIR.weatherGrip, timer: DIR.weatherTimer, night: DIR.night, nightFading: !!DIR.nightFade, nightF: DIR.nightF, season: DIR.season, hour: DIR.hour }; },
        setWeather(id) { return setWeather(id, { toast: false }); },
        get time() { return { worldTime: DIR.worldTime, hour: DIR.hour, day: DIR.day, season: DIR.season, seasonCn: DIR.seasonTokens?.def?.cn, phase: DIR.phase, nightF: DIR.nightF, timeGrip: DIR.timeGrip, sunDir: DIR.sunInfo?.dir || null }; },
        setClock(hour) { return setClock(hour); },
        setSeason(name) { return setSeason(name, { toast: false }); },
        setTimeFrozen(on) { DIR.timeFrozen = !!on; return DIR.timeFrozen; },
        get timeFrozen() { return !!DIR.timeFrozen; },
        enterNight() { return enterNight(); },
        get artBudgets() { return FHX.ART.budgets; },
        get quality() { return { tier: RT.quality, scale: RT.renderScale || 1, dpr: maxPixelRatio, dynamic: !!RT.dynamicRes }; },
        setQuality(tier) { return applyQualityTier(tier, { resize: true }); },
        setDynamicResolution(on) { return setDynamicResolution(on); },
        forceRender() {
          if (!RT.ready) return;
          renderer.info.reset();
          post.render(0.016, elapsedTime);
        },
        previewParts(p) {
          if (!p || !RT.save) return null;
          const parts = RT.save.profile.parts;
          if (p.tires) {
            parts.tires = p.tires;
            if (!parts.owned.includes(p.tires)) parts.owned.push(p.tires);
          }
          if (p.winchTier != null) {
            parts.winchTier = p.winchTier;
            const t = Math.max(0, Math.min(3, Math.floor(p.winchTier)));
            parts.winch = { 1: t >= 1 ? (parts.winch?.[1] || 1) : 0, 2: t >= 2 ? 1 : 0, 3: t >= 3 ? 1 : 0 };
            if (t >= 1) parts.winch[1] = Math.max(1, parts.winch[1] || 0);
          }
          if (p.winchStock) parts.winch = Object.assign({ 1: 0, 2: 0, 3: 0 }, p.winchStock);
          if (p.coins != null) RT.save.profile.coins = Math.max(0, Math.floor(p.coins));
          if (p.snorkel != null) {
            parts.snorkel = !!p.snorkel;
            if (parts.snorkel && !parts.owned.includes('snorkel')) parts.owned.push('snorkel');
          }
          vehicle.setParts(parts);
          vehicleModel?.setParts?.(parts);
          return parts;
        },
        get vehicleVisual() {
          return vehicleModel
            ? { tires: vehicleModel._tireKind, winchTier: vehicleModel._winchTier, adhesion: vehicleModel.adhesion, wheelSusp: vehicleModel.wheels?.map((w) => +(w._susp || 0).toFixed(3)) }
            : null;
        },
        get renderInfo() {
          const i = renderer.info;
          return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length || 0 };
        },
        get lights() { return { sources: RT.world.lightSources.length, pool: 5, beacons: RT.world.beaconObjs.size }; },
        packs() { return FHX.listPacks().map((p) => ({ id: p.id, cn: p.cn, en: p.en, bounds: p.bounds, sites: p.sites.length, beacons: p.beacons.length, bridges: p.bridges.length })); },
        validate() { return FHX.validatePack(FHX.pack, FHX.field); },
        switchPack(id) { return FHX.switchPack(id); },
        lightAllBeacons() {
          for (const b of FHX.pack.beacons) {
            if (FHX.lightBeacon(RT.save, FHX.pack.id, b.id)) RT.world.setBeaconLit(b.id, true);
          }
          RT.dirty = true;
          return saveNow('debug');
        },
        discoverAll() {
          for (const s of FHX.pack.sites) FHX.recordDiscovery(RT.save, FHX.pack.id, s.id);
          RT.dirty = true;
          UI.actions && UI.update(0.1, 0);
          return saveNow('debug');
        },
        checkIn(id) { return FHX.recordDiscovery(RT.save, FHX.pack.id, id); },
        bridgeAt(x, z) { return FHX.field.deckAt(x, z); },
        get region() { const r = currentRegionDef(); return r ? { id: r.id, cn: r.cn, biome: r.biome, lock: FHX.regionLock ? FHX.regionLock(FHX.pack, FHX.slice(), r.id) : null } : null; },
        regionLock: (id) => (FHX.regionLock ? FHX.regionLock(FHX.pack, FHX.slice(), id) : { locked: false }),
        regionProgress: () => FHX.pack.regions.map((r) => { const rp = FHX.relayProgress ? FHX.relayProgress(FHX.pack, FHX.slice(), r.id) : { done: 0, total: 0 }; const lk = FHX.regionLock ? FHX.regionLock(FHX.pack, FHX.slice(), r.id) : { locked: false }; return { id: r.id, cn: r.cn, locked: !!lk.locked, hint: lk.hint, relays: rp, gate: r.gateBeacon, beaconLit: FHX.slice().beacons.includes(r.gateBeacon) }; }),
        teleportBeacon: (id) => FHX.teleportBeacon(id),
      },
    };
  };

  // ---------- 启动 ----------
  function loadImageTextures() {
    const loader = new TextureLoader();
    return Promise.all([
      loader.loadAsync(assetUrl.snowDiffuse), loader.loadAsync(assetUrl.snowNormal), loader.loadAsync(assetUrl.snowRough),
      loader.loadAsync(assetUrl.iceDiffuse), loader.loadAsync(assetUrl.iceNormal), loader.loadAsync(assetUrl.iceRough),
    ]).then((list) => {
      const [d, p, u, f, x, g] = list;
      const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      for (const t of list) {
        t.wrapS = t.wrapT = RepeatWrapping;
        t.anisotropy = aniso;
      }
      d.colorSpace = SRGBColorSpace;
      f.colorSpace = SRGBColorSpace;
      p.colorSpace = NoColorSpace;
      u.colorSpace = NoColorSpace;
      x.colorSpace = NoColorSpace;
      g.colorSpace = NoColorSpace;
      setProgress(46, '正在打磨雪粒与蓝冰');
      return { diffuse: d, normal: p, roughness: u, iceDiffuse: f, iceNormal: x, iceRough: g };
    });
  }

  FHX.start = async function () {
    FHX.active = true;
    RT.ready = false;
    FHX.rt.playTime = 0;
    setProgress(4, '正在架设极地相机');
    const texP = loadImageTextures();
    const skyP = loadSky(scene, renderer).then((s) => (setProgress(70, '正在等一场极地黄昏'), s));
    const fontP = (async () => {
      try {
        await Promise.all([
          document.fonts.load('700 152px Manrope'), document.fonts.load('600 20px Manrope'),
          document.fonts.load('500 20px Manrope'), document.fonts.load('300 100px "Noto Serif SC"'), document.fonts.ready,
        ]);
      } catch {}
    })();
    const saveP = loadSave().catch(() => FHX.createSaveV3('frost'));
    const [textures, sky] = await Promise.all([texP, skyP]);
    await fontP;
    sunRig = sky;
    RT.dayBackground = scene.background;
    RT.dayEnvironment = scene.environment;
    scene.background = null;
    RT.sky = FHX.createSkyDome?.(scene) || null;
    RT.textures = textures;
    RT.save = await saveP;
    const save = RT.save;
    FHX.save = save;
    const qParam = searchParams.get('quality');
    RT.quality = qParam && QUALITY_TIERS[qParam] ? qParam : isSoftware ? 'low' : isCoarsePointer ? 'medium' : 'high';
    RT.dynamicRes = true;
    RT.renderScale = 1;
    maxPixelRatio = QUALITY_TIERS[RT.quality].dpr;
    setProgress(80, '正在组装六驱越野车');

    let requested = searchParams.get('pack');
    if (!FHX.getPack(requested)) requested = save.profile.currentPackId;
    if (!FHX.getPack(requested)) requested = FHX.DEFAULT_PACK;

    // 车辆模型 / 物理对象先建好（具体的 terrain 在 setupPack 中绑定）
    const initialPack = FHX.getPack(requested);
    cameraRig = new CameraRig(camera, { heightAt: () => 0 });
    post = new PostPipeline(renderer, scene, camera, { quality: 'high' });
    vehicleModel = new VehicleModel(scene, { heightAt: () => 0 }, { quality: isSoftware ? 'medium' : 'high' });
    FHX.enhanceVehicle?.(vehicleModel);
    vehicle = new FHX.Vehicle({ heightAt: () => 0 }, null, { x: initialPack.spawn.x, z: initialPack.spawn.z, heading: initialPack.spawn.heading, maxSpeed: gameConfig.maxSpeed });
    vehicleModel.place(initialPack.spawn.x, initialPack.spawn.z, initialPack.spawn.heading);
    snow = new SnowSystem(scene, { heightAt: () => 0 });
    ruts = new Ruts(scene, { heightAt: () => 0 });
    audio = new AudioEngine();
    const initSettings = save.profile.settings || {};
    audio.volume = Math.max(0, Math.min(1, Number(initSettings.volume ?? 0.82)));
    muted = !!initSettings.muted;
    document.body.classList.toggle('muted', muted);
    audio.setMuted(muted);
    lightsOn = initSettings.lightsOn !== false;
    vehicleModel.setLights(lightsOn);
    vehicle.setParts(save.profile.parts);
    vehicleModel.setParts?.(save.profile.parts);

    setupPack(requested, { fresh: true });
    applyQualityTier(RT.quality, { resize: false });
    if (save.profile.settings && save.profile.settings.quality && save.profile.settings.quality !== 'auto' && QUALITY_TIERS[save.profile.settings.quality]) {
      applyQualityTier(save.profile.settings.quality, { resize: false });
    }
    vehicleModel.terrain = terrain;
    vehicleModel.place(vehicle.x, vehicle.z, vehicle.heading);
    cameraRig.terrain = terrain;
    initUi();
    ensureWeatherChip();
    updateTimeChip(true);
    onResize();
    applyRenderSize();
    window.addEventListener('resize', () => applyRenderSize());
    window.addEventListener('orientationchange', () => setTimeout(applyRenderSize, 180));
    window.addEventListener('pointerdown', () => audio?.start(), { once: true });
    window.addEventListener('keydown', () => audio?.start(), { once: true });
    // 213 等旧逻辑可能残留 DOM 点击，避免把旧存档写坏：旧存档后端保持 off
    try { if (typeof saveSystem !== 'undefined') saveSystem.backend = 'off'; } catch {}
    setProgress(100, '整装完毕，准备出发');
    UI.actions = {
      packs: () => FHX.listPacks(),
      currentPack: () => FHX.pack,
      save: () => RT.save,
      slice: (id) => FHX.slice(id),
      discoveredCount: (id) => FHX.slice(id).discovered.length,
      beaconCount: (id) => FHX.slice(id).beacons.length,
      vistaCount: (id) => FHX.slice(id).vistas.length,
      objective: () => {
        if (!FHX.pack || !RT.save) return null;
        if (TASK.active) {
          const c = TASK.active;
          return { kind: 'task', id: c.id, cn: c.shortCn, en: 'COMMISSION', x: c.tx, z: c.tz, index: '', vista: false, reward: c.reward, targetCn: c.targetCn };
        }
        return FHX.resolveTarget(FHX.pack, FHX.slice(), FHX.slice().target);
      },
      objectiveId: () => { const o = UI.actions.objective(); return o ? o.id : ''; },
      getTargetId: () => (TASK.active ? TASK.active.id : FHX.save ? FHX.slice().target || '' : ''),
      setTarget: (id) => {
        const slice = FHX.slice();
        slice.target = id && FHX.resolveTarget(FHX.pack, slice, id) ? id : '';
        RT.dirty = true;
        saveNow('target');
        return slice.target;
      },
      knownSites: () => FHX.ensureKnown(FHX.slice()).sites.slice(),
      knownBeacons: () => FHX.ensureKnown(FHX.slice()).beacons.slice(),
      knownCount: () => { const k = FHX.ensureKnown(FHX.slice()); return k.sites.length + k.beacons.length; },
      radarSignals: () => EXPLORE.signals.slice(),
      exploreVersion: () => EXPLORE.version,
      revealBuffer: () => EXPLORE.buffer,
      isRevealed: (x, z) => (FHX.pack && EXPLORE.buffer ? FHX.isRevealed(FHX.pack, EXPLORE.buffer, x, z) : false),
      activeTask: () => TASK.active,
      mergeWinch: (tier) => {
        const ok = FHX.mergeWinch(RT.save, tier);
        if (ok) {
          const parts = RT.save.profile.parts;
          vehicle?.setParts(parts);
          vehicleModel?.setParts?.(parts);
          RT.dirty = true;
          audio?.click?.();
          showToast(`绞盘合成成功 · 当前 Lv${FHX.getWinchTier(parts)}`);
          saveNow('garage');
        }
        return ok;
      },
      currentSlot: () => SLOT,
      updateSetting: (key, value) => {
        if (!RT.save || !RT.save.profile) return;
        const s = (RT.save.profile.settings = RT.save.profile.settings || {});
        s[key] = value;
        if (key === 'lightsOn') lightsOn = !!value;
        if (key === 'muted') {
          muted = !!value;
          document.body.classList.toggle('muted', muted);
          audio?.setMuted?.(muted);
        }
        RT.dirty = true;
        applySettings();
        saveNow('settings');
      },
      slotSummaries: async () => {
        try {
          const res = await fetch('api/saves', { cache: 'no-store' });
          if (!res.ok) return [];
          const j = await res.json();
          return j && Array.isArray(j.slots) ? j.slots : [];
        } catch {
          return [];
        }
      },
      switchSlot: async (n) => {
        await saveNow('manual');
        const url = new URL(location.href);
        url.searchParams.set('slot', String(n));
        location.href = url.toString();
      },
      exportSave: () => {
        const payload = JSON.stringify(RT.save || {}, null, 2);
        const blob = new Blob([payload], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `frozen-horizon-slot${SLOT}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      },
      importSave: async (text) => {
        const raw = JSON.parse(text);
        const save = FHX.migrateSave(raw, FHX.listPacks(), 'frost');
        RT.save = save;
        FHX.save = save;
        FHX.rt.save = save;
        await saveNow('import');
        location.reload();
      },
      resetSettings: () => {
        if (!RT.save || !RT.save.profile) return;
        RT.save.profile.settings = { muted: false, lightsOn: true, volume: 0.82, music: 0.8, quality: 'auto', dynamicRes: true, hud: true, reduceMotion: false };
        RT.dirty = true;
        applySettings();
        saveNow('settings');
      },
      playerPos: () => ({ x: vehicle.x, z: vehicle.z, heading: vehicle.heading }),
      switchPack: (id) => FHX.switchPack(id),
      teleportBeacon: (id) => FHX.teleportBeacon(id),
      regionInfo: () => { const r = currentRegionDef(); const s = FHX.slice(); const lock = r && FHX.regionLock ? FHX.regionLock(FHX.pack, s, r.id) : null; return r ? { id: r.id, cn: r.cn, en: r.en, biome: r.biome, lock } : null; },
      regionLock: (id) => (FHX.regionLock ? FHX.regionLock(FHX.pack, FHX.slice(), id) : { locked: false }),
      onClose: () => {
        RT.modal = false;
        if (gameState === 'drive') vehicle.enabled = true;
        audio?.start?.();
      },
      saveNow: (r) => saveNow(r),
      backendOnline: () => RT.online,
      buyPart: (id) => buyPart(id),
      equipPart: (id) => equipPart(id),
      buySpecial: (k) => buySpecial(k),
    };
    UI.init();
    // 相机进入驾驶视角
    gameState = 'transition';
    document.body.classList.remove('loading', 'leaving', 'hint-hidden');
    document.body.classList.add('ready', 'driving');
    gameState = 'drive';
    vehicle.enabled = true;
    resetClock();
    snapCamera();
    try { cameraRig.mode = 'drive'; cameraRig.transition = null; } catch {}
    renderer.info.autoReset = false;
    terrain.update(vehicle.x, vehicle.z, 4);
    RT.ready = true;
    RT.playTime = save.playTime || 0;
    applySettings();
    setTimeout(() => maybeHint('hint-start', 'W/S 前进 / 刹车倒车 · 空格 手刹驻车 · Q 档位 · 靠近信标塔按 E 点亮 · H 全部键位', 5200), 1200);
    window.addEventListener('pagehide', () => { if (RT.ready) saveNow('leave'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && RT.ready) saveNow('hidden'); });
    requestAnimationFrame(mainLoop);
    window.__icefield = createDebugApi();
    // 残留的旧 WIP 模块可能通过 ?explore 等开启额外逻辑；默认演示无需处理
  };

  FHX.frame = function (now) {
    requestAnimationFrame(mainLoop);
    if (gameState === 'loading' || !RT.ready) return;
    let dt = (now - lastFrameTime) / 1e3;
    lastFrameTime = now;
    dt = clamp(Number.isFinite(dt) ? dt : 0.016, 0.001, 0.05);
    elapsedTime += dt;
    RT.playTime += dt;
    const blocked = UI.isOpen() || helpOpen || !!finaleOpen;
    if (blocked) vehicle.clearInput();
    vehicle.enabled = gameState === 'drive' && !blocked;
    if (gameState === 'drive') {
      if (RT.hold) {
        vehicle.clearInput();
      } else {
        vehicle.update(dt, elapsedTime);
      }
      if (!blocked) {
        checkDiscovery();
        const kmhDelta = Math.hypot(vehicle.vx, vehicle.vz) * dt / 1000;
        FHX.slice().distance += kmhDelta;
        RT.save.profile.stats.distance += kmhDelta;
        RT.saveTimer += dt;
        if (vehicle.odometer > 1 && !vehicle.airborne) ruts.addAt(vehicle.x, vehicle.z, vehicle.heading);
        // 探索：足迹显影 + 雷达扫描（探测 / 识别）
        const moved = Math.hypot(vehicle.x - EXPLORE.lastFootX, vehicle.z - EXPLORE.lastFootZ);
        if (elapsedTime - EXPLORE.lastFootAt > 0.5 || moved > 2.2) {
          EXPLORE.lastFootAt = elapsedTime;
          EXPLORE.lastFootX = vehicle.x;
          EXPLORE.lastFootZ = vehicle.z;
          revealAt(vehicle.x, vehicle.z, 100);
        }
        if (elapsedTime - EXPLORE.lastScan > 0.2) {
          EXPLORE.lastScan = elapsedTime;
          const sliceE = FHX.slice();
          const scan = FHX.radarScan(FHX.pack, sliceE, vehicle.x, vehicle.z);
          if (scan.identify.length) {
            const added = FHX.exploreIdentify(sliceE, scan.identify);
            if (added.length) {
              const f = added[0];
              const def = f.def || (f.kind === 'beacon' ? FHX.pack.beacons.find((b) => b.id === f.id) : FHX.pack.sites.find((s) => s.id === f.id));
              if (f.kind === 'beacon') {
                showToast(`识别到信标 · ${def ? def.cn : ''}：沿路靠近信标塔，停稳后按 E 点亮`, 4000);
              } else {
                const photo = def && FHX.requiresPhoto && FHX.requiresPhoto(def);
                showToast(`识别到点位 · ${def ? def.cn : ''}：继续靠近自动记录${photo ? '；风景点停稳后按 P 拍照打卡' : ''}`, 3600);
              }
              audio?.click?.();
              RT.dirty = true;
              saveNow('identify');
            }
          }
          EXPLORE.signals = scan.signals;
          if (scan.signals.length) maybeHint('hint-radar', '雷达出现模糊信号：靠近 200 m 识别点位，400 m 识别信标', 4200);
        }
        if (EXPLORE.dirty && elapsedTime - (EXPLORE.savedAt || 0) > 5) {
          EXPLORE.savedAt = elapsedTime;
          saveNow('reveal');
        }
        // 途中委托：靠近可接取 / 进行中跟随与完成
        TASK.near = null;
        const sliceT = FHX.slice();
        if (!TASK.active) {
          let bestT = null, bdT = Infinity;
          for (const c of FHX.commissionsFor ? FHX.commissionsFor(FHX.pack) : []) {
            if (sliceT.tasks.completed.includes(c.id)) continue;
            const d = Math.hypot(c.x - vehicle.x, c.z - vehicle.z);
            if (d < c.radius && d < bdT) { bdT = d; bestT = c; }
          }
          TASK.near = bestT;
        } else {
          const c = TASK.active;
          const mg = TASK.markers.get(c.id);
          if (mg) {
            const sh = Math.sin(vehicle.heading), ch = Math.cos(vehicle.heading);
            const tx = vehicle.x - sh * 6.2, tz = vehicle.z - ch * 6.2;
            const k = 1 - Math.exp(-4 * dt);
            mg.position.x += (tx - mg.position.x) * k;
            mg.position.z += (tz - mg.position.z) * k;
            mg.position.y = terrain.heightAt(mg.position.x, mg.position.z);
            mg.rotation.y += (Math.atan2(Math.sin(vehicle.heading - mg.rotation.y), Math.cos(vehicle.heading - mg.rotation.y))) * k;
            const gy = terrain.heightAt(mg.position.x, mg.position.z);
            mg.position.y = gy + Math.max(0, c.kind === 'tow' ? 0 : 0);
          }
          if (Math.hypot(c.tx - vehicle.x, c.tz - vehicle.z) < c.targetRadius && Math.abs(vehicle.forwardSpeed) < 2.5) completeTask(c);
        }
        // 观景位 / 信标 / 拍照点 / 交互提示
        RT.nearVista = null;
        RT.nearBeacon = null;
        RT.nearBeaconGuide = null;
        RT.nearLitBeacon = null;
        RT.nearPhotoSite = null;
        let bestV = Infinity, bestB = Infinity, bestP = Infinity, bestBG = Infinity, bestLB = Infinity;
        const slice = FHX.slice();
        for (const s of FHX.pack.sites) {
          const d = Math.hypot(s.x - vehicle.x, s.z - vehicle.z);
          if (s.vista && d < s.radius + 22 && d < bestV) { bestV = d; RT.nearVista = s; }
          if (!slice.discovered.includes(s.id) && FHX.requiresPhoto(s) && d <= Math.max(36, s.radius * 0.86) && d < bestP) { bestP = d; RT.nearPhotoSite = s; }
        }
        for (const b of FHX.pack.beacons) {
          const d = Math.hypot(b.x - vehicle.x, b.z - vehicle.z);
          if (slice.beacons.includes(b.id)) {
            if (d < 46 && d < bestLB) { bestLB = d; RT.nearLitBeacon = b; }
            continue;
          }
          if (d < BEACON_INTERACT && d < bestB) { bestB = d; RT.nearBeacon = b; }
          else if (d < BEACON_GUIDE && d < bestBG) { bestBG = d; RT.nearBeaconGuide = b; }
        }
        if (vehicle.slipping && !RT._wasSlip) maybeHint('hint-slip', '打滑了：松油门或按 Q 切 L 档可以稳一些');
        RT._wasSlip = vehicle.slipping;
        if (vehicle.stuck && !RT._wasStuck) maybeHint('hint-stuck', '陷车了：Q 切 L 档轻给油 / 换胎 / 按住 F 绞盘 / R 呼救', 4600);
        RT._wasStuck = vehicle.stuck;
        if (vehicle.input.winch && vehicle.winchTier === 0) maybeHint('hint-winch', '还没有绞盘：在车库（K）购买零件，两件同阶可在车库合成升阶');
        if (RT.nearPhotoSite) maybeHint('hint-photo', '在风景点停稳按 P 拍照打卡');
        const beaconReward = FHX.ECONOMY ? FHX.ECONOMY.beacon : 100;
        if (vehicle.stuck) UI.setPrompt({ text: '陷车 · 切 L 档 / 换胎 / 按住 F 绞盘 / R 呼救', alert: true });
        else if (RT.nearBeacon) {
          const lock = FHX.beaconLock ? FHX.beaconLock(FHX.pack, slice, RT.nearBeacon) : { locked: false };
          if (lock.locked) UI.setPrompt({ key: 'E', text: `信标未解锁 · ${RT.nearBeacon.cn}`, sub: `需先${lock.hint}；按 E 查看条件`, alert: true });
          else UI.setPrompt({ key: 'E', text: `点亮信标 · ${RT.nearBeacon.cn}`, sub: `停稳后按 E · +${beaconReward} 金币 · 周边地图显影` });
        }
        else if (RT.nearPhotoSite) UI.setPrompt({ key: 'P', text: `拍照打卡 · ${RT.nearPhotoSite.cn}`, sub: '停稳后按 P · 照片收入行进日志' });
        else if (TASK.near) UI.setPrompt({ key: 'E', text: `接受委托 · ${TASK.near.shortCn}`, sub: `+${TASK.near.reward} 金币 · 靠近路边物件按 E 接受` });
        else if (RT.nearVista) UI.setPrompt({ key: 'V', text: RT.activeVista === RT.nearVista.id ? '恢复当前天气' : `等一场日落 · ${RT.nearVista.cn}`, sub: RT.activeVista === RT.nearVista.id ? '再按 V 退出观景' : '停稳后按 V 进入观景模式' });
        else if (RT.nearBeaconGuide) {
          const dm = Math.round(Math.hypot(RT.nearBeaconGuide.x - vehicle.x, RT.nearBeaconGuide.z - vehicle.z));
          UI.setPrompt({ text: `接近信标 · ${RT.nearBeaconGuide.cn}`, sub: `再开到信标塔下（${dm} m），停稳后按 E 点亮` });
        }
        else if (RT.nearLitBeacon) UI.setPrompt({ text: `信标已点亮 · ${RT.nearLitBeacon.cn}`, sub: '按 Tab 打开航线图，可传送回这里' });
        else if (vehicle.input.winch && vehicle.winchTier === 0) UI.setPrompt({ text: '未装备绞盘 · 可在车库购买' });
        else if (vehicle.input.winch && vehicle.winchActive) UI.setPrompt({ key: 'F', text: `绞盘收缆中${vehicle.winchTier ? ' Lv' + vehicle.winchTier : ''} · 松开停止 / G 断缆` });
        else if (vehicle.input.winch && vehicle.winchTier > 0) UI.setPrompt({ text: `射程 ${vehicle.winchRange} m 内没有可挂的锚点` });
        else UI.setPrompt(null);
        if (RT.dirty && RT.saveTimer > 14) saveNow('auto');
      } else {
        UI.setPrompt(null);
      }
      if (vehicle.needsRecovery) recoverToSafety(vehicle.needsRecovery);
    } else {
      vehicle.update(dt, elapsedTime);
    }
    // 车模跟随真实车高（桥上 / 腾空）
    if (vehicleModel) {
      vehicleModel.place(vehicle.x, vehicle.z, vehicle.heading);
      const groundHere = terrain.heightAt(vehicle.x, vehicle.z);
      vehicleModel.root.position.y += vehicle.y - groundHere;
      vehicleModel.update(dt, {
        time: elapsedTime,
        speed: gameState === 'drive' ? vehicle.forwardSpeed : 0,
        steerAngle: vehicle.steerAngle,
        throttle: gameState === 'drive' ? vehicle.throttle : 0,
        braking: gameState === 'drive' ? vehicle.brake : 0,
        slip: gameState === 'drive' ? vehicle.slip : 0,
      });
      FHX.updateVehicleVisual?.(vehicleModel, dt, { vehicle, drive: gameState === 'drive' && !blocked, time: elapsedTime });
    }
    if (cameraRig && cameraRig.mode !== 'free') cameraRig.update(dt, elapsedTime, vehicle);
    RT.sky?.update?.(elapsedTime, camera);
    terrain.update(vehicle.x, vehicle.z, 1);
    RT.ambient?.update?.(dt, elapsedTime, camera);
    sunRig.updateShadowFocus(vehicle.x, terrain.heightAt(vehicle.x, vehicle.z) + 1.2, vehicle.z);
    if (snow) {
      snow.update(dt, elapsedTime, camera, vehicle, gameState === 'drive' && !blocked);
      snow.updatePointScale(window.innerHeight * pixelRatio * (RT.renderScale || 1), camera.fov);
    }
    if (RT.world) RT.world.update(dt, elapsedTime, vehicle);
    if (vehicle) {
      const bumpNow = vehicle.bump || 0;
      if (bumpNow > 0.3 && bumpNow > (RT.lastBump || 0) + 0.08) audio?.thump?.(Math.min(1, bumpNow));
      RT.lastBump = bumpNow;
      const inWater = (vehicle.waterTime || 0) > 0.12;
      if (inWater && !RT.wasInWater) audio?.splash?.();
      RT.wasInWater = inWater;
    }
    if (gameState === 'drive' && !blocked && FHX.pack) {
      if (!DIR.timeFrozen) DIR.worldTime += dt * (24 / (FHX.ART.timeCycle.dayMinutes * 60));
      if (RT.save && RT.save.profile) RT.save.profile.worldTime = DIR.worldTime;
      DIR.regionAcc = (DIR.regionAcc || 0) + dt;
      if (DIR.regionAcc >= 0.35) {
        DIR.regionAcc = 0;
        const rr = currentRegionDef();
        if (rr && rr.id !== DIR.regionId) syncRegion({ toast: true });
      }
      const seasonChanged = updateDerivedTime();
      if (seasonChanged) applySeason(true, false);
      DIR.weatherTimer -= dt;
      if (DIR.weatherTimer <= 0) {
        const pool = DIR.weatherPool || FHX.artFor(FHX.pack, DIR.biome || undefined).weatherPool;
        const next = FHX.rollWeather(pool, DIR.weather);
        setWeather(next, { toast: true });
      }
    }
    if (FHX.pack && RT.ready) {
      DIR.envAcc = (DIR.envAcc || 0) + dt;
      if (DIR.envAcc >= 0.25) {
        DIR.envAcc = 0;
        setEnvTarget(FHX.pack, !!RT.activeVista, false);
      }
    }
    updateTimeChip();
    stepEnv(dt);
    updateNight(dt);
    stepDynamicResolution(dt, blocked);
    if (audio) audio.update(dt, vehicle, gameState === 'drive' && !blocked);
    tickMusic(dt);
    updateWinchLine();
    updateLensFlare();
    UI.update(dt, elapsedTime);
    renderer.info.reset();
    post.render(dt, elapsedTime);
  };

  // 挂接：默认进入 Expedition；带 ?skipintro / ?mode=legacy 时仍走原版 + 旧 WIP 链（等价校验与旧巡检用）。
  const fhxBaseBoot = boot;
  const fhxBaseMainLoop = mainLoop;
  const fhxBaseKeyDown = onKeyDown;
  const fhxBaseKeyUp = onKeyUp;
  const fhxBaseDebug = createDebugApi;
  boot = async function () {
    if (FHX.isLegacy()) return fhxBaseBoot();
    try {
      return await FHX.start();
    } catch (err) {
      console.error('[expedition] start failed', err);
      try { if (loaderStatus) loaderStatus.textContent = '启动失败：' + (err && err.message ? err.message : err); } catch {}
      throw err;
    }
  };
  mainLoop = function (time) {
    if (FHX.active && !FHX.isLegacy()) return FHX.frame(time);
    return fhxBaseMainLoop(time);
  };
  onKeyDown = function (e) {
    if (FHX.active && !FHX.isLegacy()) return FHX.keyDown(e);
    return fhxBaseKeyDown(e);
  };
  onKeyUp = function (e) {
    if (FHX.active && !FHX.isLegacy()) return FHX.keyUp(e);
    return fhxBaseKeyUp(e);
  };
  createDebugApi = function () {
    return FHX.active && !FHX.isLegacy() ? FHX.debug() : fhxBaseDebug();
  };
})();
