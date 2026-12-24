// [Expedition] 地形逻辑场：数据驱动区域地貌 + 路网/点位整平 + 河流/湖泊 + 桥面层 + 六通道地表权重
// 纯数据，不依赖 Three.js / DOM，浏览器与 Node 校验共用。
(function () {
  const C = FHX.clamp, L = FHX.lerp, S = FHX.smoothstep;

  FHX.createField = function (pack) {
    const seed = pack.seed || 1;
    const regions = pack.regions || [];
    const roads = [];
    const ROAD_GRID = 160, SITE_GRID = 160;
    const roadCells = new Map();
    const siteCells = new Map();
    const allSites = pack.sites.concat(pack.beacons);
    const siteHeights = new Map();
    let roadStamp = 0, siteStamp = 0;
    const cellKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);

    function regionAt(x, z) {
      if (typeof pack.regionAt === 'function') {
        const id = pack.regionAt(x, z);
        const r = regions.find((v) => v.id === id);
        if (r) return r;
      }
      for (const r of regions) {
        const b = r.bounds;
        if (b && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return r;
      }
      return regions[0] || { id: 'tundra', biome: 'tundra', bounds: { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 } };
    }

    // 区域权重：在边界两侧 420 m 内平滑过渡，保证跨区地形不出现断崖
    const BW = 420;
    function regionWeights(x, z) {
      const hard = regionAt(x, z), hb = hard.bounds;
      if (hb && x >= hb.x0 + BW && x <= hb.x1 - BW && z >= hb.z0 + BW && z <= hb.z1 - BW) return [{ r: hard, w: 1 }];
      const out = [];
      let sum = 0;
      for (const r of regions) {
        const b = r.bounds;
        const w = S(b.x0 - BW, b.x0 + BW, x) * (1 - S(b.x1 - BW, b.x1 + BW, x)) * S(b.z0 - BW, b.z0 + BW, z) * (1 - S(b.z1 - BW, b.z1 + BW, z));
        if (w > 0.0005) { out.push({ r, w }); sum += w; }
      }
      if (!out.length) {
        let best = regions[0], bd = Infinity;
        for (const r of regions) {
          const b = r.bounds;
          const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1);
          const dd = dx * dx + dz * dz;
          if (dd < bd) { bd = dd; best = r; }
        }
        out.push({ r: best, w: 1 });
        return out;
      }
      for (const e of out) e.w /= sum;
      return out;
    }
    function regionCenter(r) {
      const b = r.bounds;
      return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
    }
    function regionBase(r, x, z) {
      const f = r.field || {};
      if (r.biome === 'autumn') {
        const amp = f.rollAmp ?? pack.terrain?.rollAmp ?? 16;
        return (FHX.fbm(x * 0.0036, z * 0.0036, seed + 5, 3) - 0.5) * amp + 3.2;
      }
      const baseAmp = { tundra: 5.4, plains: 5.8, geothermal: 6.2, glacier: 7.2, lake: 6.0, fjord: 5.6 }[r.biome] || 5.4;
      const amp = f.baseAmp ?? baseAmp;
      const roll = (FHX.fbm(x * 0.0031, z * 0.0031, seed + 5, 3) - 0.5) * 2 * amp;
      const detail = (FHX.fbm(x * 0.014, z * 0.014, seed + 9, 2) - 0.5) * amp * 0.22;
      const c = regionCenter(r);
      let tilt = 0;
      if (r.biome === 'glacier') tilt = 0.0026 * (z - c.z);
      else if (r.biome === 'fjord') tilt = 0.0018 * (z - c.z) - 0.0012 * (x - c.x);
      else if (r.biome === 'plains') tilt = 0.0012 * (z - c.z);
      return roll + detail + tilt + 1.5;
    }
    function regionMountain(r, x, z) {
      const f = r.field || {};
      const mul = f.mountainAmp ?? FHX.artFor(pack, r.biome).terrain?.mountainAmp ?? 1;
      let m;
      switch (r.biome) {
        case 'autumn': m = FHX.ridged(x * 0.0019, z * 0.0019, seed + 31, 4) * 104 + (FHX.fbm(x * 0.0052, z * 0.0052, seed + 37, 3) - 0.4) * 24; break;
        case 'tundra': m = FHX.ridged(x * 0.0021, z * 0.0021, seed + 47, 3) * 26 + (FHX.fbm(x * 0.007, z * 0.007, seed + 49, 2) - 0.42) * 12; break;
        case 'plains': m = Math.pow(FHX.ridged(x * 0.00135, z * 0.00135, seed + 41, 3), 1.35) * 82 + (FHX.fbm(x * 0.0055, z * 0.0055, seed + 43, 3) - 0.45) * 26; break;
        case 'glacier': m = FHX.ridged(x * 0.00155, z * 0.00155, seed + 31, 4) * 118 + (FHX.fbm(x * 0.0048, z * 0.0048, seed + 33, 3) - 0.42) * 34; break;
        case 'lake': m = FHX.ridged(x * 0.00125, z * 0.00125, seed + 53, 4) * 64 + (FHX.fbm(x * 0.0046, z * 0.0046, seed + 59, 3) - 0.4) * 22; break;
        case 'geothermal': m = FHX.ridged(x * 0.0013, z * 0.0013, seed + 61, 3) * 72 + (FHX.fbm(x * 0.005, z * 0.005, seed + 67, 3) - 0.42) * 26; break;
        case 'fjord': m = FHX.ridged(x * 0.0015, z * 0.0015, seed + 71, 4) * 92 + (FHX.fbm(x * 0.0048, z * 0.0048, seed + 73, 3) - 0.4) * 28; break;
        default: m = 0;
      }
      return m * mul;
    }
    function baseLow(x, z) {
      const ws = regionWeights(x, z);
      let h = 0;
      for (let i = 0; i < ws.length; i++) h += ws[i].w * regionBase(ws[i].r, x, z);
      return h;
    }

    for (const pond of pack.ponds || []) if (!Number.isFinite(pond.y)) pond.y = baseLow(pond.x, pond.z) - 0.3;

    for (const s of pack.sites) siteHeights.set(s.id, baseLow(s.x, s.z));
    for (const b of pack.beacons) siteHeights.set(b.id, baseLow(b.x, b.z));

    for (const r of pack.roads) {
      const ax = r.a[0], az = r.a[1], bx = r.b[0], bz = r.b[1];
      const rd = {
        ax, az, bx, bz,
        dx: bx - ax, dz: bz - az,
        len2: (bx - ax) * (bx - ax) + (bz - az) * (bz - az) || 1e-6,
        ha: baseLow(ax, az), hb: baseLow(bx, bz),
        minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz),
        _stamp: 0,
      };
      roads.push(rd);
      const i0 = Math.floor(rd.minX / ROAD_GRID), i1 = Math.floor(rd.maxX / ROAD_GRID);
      const j0 = Math.floor(rd.minZ / ROAD_GRID), j1 = Math.floor(rd.maxZ / ROAD_GRID);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const key = cellKey(i, j);
        let arr = roadCells.get(key);
        if (!arr) roadCells.set(key, (arr = []));
        arr.push(rd);
      }
    }
    for (const site of allSites) {
      site.baseY = baseLow(site.x, site.z);
      site.y = site.baseY;
      const key = cellKey(Math.floor(site.x / SITE_GRID), Math.floor(site.z / SITE_GRID));
      let arr = siteCells.get(key);
      if (!arr) siteCells.set(key, (arr = []));
      arr.push(site);
    }

    function nearestRoad(x, z, maxR = 280) {
      const cx = Math.floor(x / ROAD_GRID), cz = Math.floor(z / ROAD_GRID);
      const r = Math.ceil(maxR / ROAD_GRID);
      const stamp = ++roadStamp;
      let d = Infinity, best = null;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const arr = roadCells.get(cellKey(cx + dx, cz + dz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const rd = arr[i];
            if (rd._stamp === stamp) continue;
            rd._stamp = stamp;
            let t = ((x - rd.ax) * rd.dx + (z - rd.az) * rd.dz) / rd.len2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const qx = rd.ax + rd.dx * t, qz = rd.az + rd.dz * t;
            const dd = Math.hypot(x - qx, z - qz);
            if (dd < d) {
              d = dd;
              best = { d: dd, seg: rd, t, h: L(rd.ha, rd.hb, t), x: qx, z: qz };
            }
          }
        }
      }
      return best || { d: Infinity, seg: null, t: 0, h: 0, x, z };
    }
    function nearestSite(x, z, maxR = 200) {
      const cx = Math.floor(x / SITE_GRID), cz = Math.floor(z / SITE_GRID);
      const r = Math.ceil(maxR / SITE_GRID);
      const stamp = ++siteStamp;
      let d = Infinity, best = null;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const arr = siteCells.get(cellKey(cx + dx, cz + dz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const s = arr[i];
            if (s._stamp === stamp) continue;
            s._stamp = stamp;
            const dd = Math.hypot(x - s.x, z - s.z);
            if (dd < d) { d = dd; best = s; }
          }
        }
      }
      return { d, site: best };
    }

    // 桥：端点接地高度取 baseLow，桥面略拱；桥下地形被切出峡谷。
    const bridges = (pack.bridges || []).map((b) => {
      const ax = b.a[0], az = b.a[1], bx = b.b[0], bz = b.b[1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      const yA = baseLow(ax, az), yB = baseLow(bx, bz);
      const depth = b.depth || (b.style === 'iron' ? 15 : 17);
      return Object.assign({}, b, {
        ax, az, bx, bz, ux, uz, len,
        nx: -uz, nz: ux,
        yA, yB, depth,
        arch: b.arch ?? 1.1,
        halfW: (b.width || 9) * 0.5,
        canyonHalf: (b.width || 9) * 0.5 + (b.canyonHalf || 26),
      });
    });

    function deckAt(x, z) {
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        const px = x - b.ax, pz = z - b.az;
        const along = px * b.ux + pz * b.uz;
        if (along < 0 || along > b.len) continue;
        const lateral = px * b.nx + pz * b.nz;
        if (Math.abs(lateral) > b.halfW) continue;
        const t = along / b.len;
        return { bridge: b, along, lateral, t, y: L(b.yA, b.yB, t) + Math.sin(Math.PI * t) * b.arch, surface: b.surface || 'packed' };
      }
      return null;
    }

    function bridgeCarve(x, z) {
      let cut = 0;
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        const px = x - b.ax, pz = z - b.az;
        const along = px * b.ux + pz * b.uz;
        const lateral = px * b.nx + pz * b.nz;
        const span = S(-16, 0, along) * (1 - S(b.len, b.len + 16, along));
        if (span <= 0) continue;
        const latMask = 1 - S(b.halfW * 0.5, b.canyonHalf, Math.abs(lateral));
        cut = Math.max(cut, span * latMask * b.depth);
      }
      return cut;
    }

    function inBridgeFootprint(x, z) {
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        const px = x - b.ax, pz = z - b.az;
        const along = px * b.ux + pz * b.uz;
        if (along < -0.5 || along > b.len + 0.5) continue;
        const lateral = px * b.nx + pz * b.nz;
        if (Math.abs(lateral) <= b.halfW + 0.5) return b;
      }
      return null;
    }

    // 河流 / 湖泊：返回水面信息；不冻结的河道切开河床。
    function waterAt(x, z) {
      let out = null;
      for (const pond of pack.ponds || []) {
        const ex = (x - pond.x) / pond.rx, ez = (z - pond.z) / pond.rz;
        const r2 = ex * ex + ez * ez;
        if (r2 < 1.25) {
          const shore = 1 - S(0.72, 1.05, Math.sqrt(r2));
          out = { y: pond.y, depth: (pond.depth || 3.2) * shore, kind: 'pond', level: pond.y, shore: S(0.72, 1.05, Math.sqrt(r2)) };
        }
      }
      for (const river of pack.rivers || []) {
        const pts = river.points;
        let best = null;
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = FHX.pointSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
          if (!best || p.d < best.d) best = p;
        }
        if (best && best.d < river.width * 0.8) {
          const shore = 1 - S(river.width * 0.42, river.width * 0.78, best.d);
          const level = (river.level || baseLow(best.x, best.z)) - (river.surfaceDrop ?? 0.2);
          out = { y: level, depth: (river.depth || 2.4) * shore, kind: 'river', level, shore };
        }
      }
      return out;
    }

    function groundHeight(x, z) {
      const ws = regionWeights(x, z);
      let h = 0;
      for (let i = 0; i < ws.length; i++) h += ws[i].w * regionBase(ws[i].r, x, z);
      // 1) 山体只长在路网和点位之外，路面与停靠区保持可驾驶
      const nr = nearestRoad(x, z);
      const ns = nearestSite(x, z);
      const siteEdge = Math.max(0, ns.d - (ns.site ? (ns.site.radius || 34) * 0.7 + 18 : 16));
      const dNet = Math.min(nr.d, siteEdge);
      const wild = S(16, 235, dNet);
      if (wild > 0.001) {
        let m = 0;
        for (let i = 0; i < ws.length; i++) m += ws[i].w * regionMountain(ws[i].r, x, z);
        h += wild * m;
      }
      // 2) 河流与湖泊下切
      const water = waterAt(x, z);
      if (water) {
        h -= water.depth * 0.92;
        h = Math.min(h, water.level - 0.25 * water.shore - 0.05);
      }
      // 3) 桥下峡谷
      const cut = bridgeCarve(x, z);
      if (cut > 0) h -= cut;
      const foot = inBridgeFootprint(x, z);
      // 4) 路廊整平（桥面范围内跳过，让峡谷保持敞开）
      if (!foot) {
        const near = nr.seg && nr.h !== undefined ? nr : null;
        if (near && near.d < 30) {
          const f = 1 - S(6.2, 27, near.d);
          h = L(h, near.h, f);
        }
        if (ns.site && ns.d < 34) {
          const rad = Math.min(16, (ns.site.radius || 34) * 0.55);
          const f = 1 - S(rad, rad + 22, ns.d);
          h = L(h, ns.site.baseY ?? ns.site.y, f);
        }
      }
      return h;
    }

    function heightAt(x, z) {
      const deck = deckAt(x, z);
      if (deck) return deck.y;
      return groundHeight(x, z);
    }

    function normalAt(x, z, out) {
      const e = 1.6;
      const gx = groundHeight(x + e, z) - groundHeight(x - e, z);
      const gz = groundHeight(x, z + e) - groundHeight(x, z - e);
      const len = Math.hypot(gx, 2 * e, gz) || 1;
      if (out && out.set) return out.set(-gx / len, (2 * e) / len, -gz / len);
      return { x: -gx / len, y: (2 * e) / len, z: -gz / len };
    }

    function slopeAt(x, z) {
      const e = 1.6;
      const gx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e);
      const gz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e);
      return Math.hypot(gx, gz);
    }

    function ellipseAmt(x, z, cx, cz, rx, rz) {
      const dx = (x - cx) / rx, dz = (z - cz) / rz;
      return Math.hypot(dx, dz);
    }
    function nearestWaterDist(x, z) {
      let d = Infinity;
      for (const pond of pack.ponds || []) {
        const ex = (x - pond.x) / pond.rx, ez = (z - pond.z) / pond.rz;
        const r = Math.hypot(ex, ez);
        d = Math.min(d, Math.max(0, (r - 1) * Math.min(pond.rx, pond.rz)));
      }
      for (const river of pack.rivers || []) {
        const pts = river.points;
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = FHX.pointSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
          d = Math.min(d, Math.max(0, p.d - river.width * 0.42));
        }
      }
      return d;
    }

    // 单区地表特征；由 regionWeights 混合
    function regionSurface(r, x, z, n1, n2, slope, water) {
      const o = { ice: 0, deep: 0, mud: 0, gravel: 0, rock: 0, packed: 0 };
      const c = regionCenter(r);
      const biome = r.biome;
      if (biome === 'autumn') {
        if (water && water.shore > 0.01) o.mud = Math.max(o.mud, 0.55 + water.shore * 0.45);
        o.mud = Math.max(o.mud, (1 - S(14, 42, nearestWaterDist(x, z))) * 0.75);
        o.deep = Math.max(o.deep, S(0.56, 0.75, n1) * 0.55);
        o.gravel = Math.max(o.gravel, S(0.6, 0.8, n2) * 0.4);
        o.packed = Math.max(o.packed, 0.55 - o.deep * 0.3);
        if (water) { o.mud = 1; o.deep = 0; o.packed = 0; }
        o.rock = S(0.42, 0.75, slope);
        o.mud *= 1 - o.rock;
        return o;
      }
      if (biome === 'tundra') {
        const channel = c.x + 120 * Math.sin((z - c.z) * 0.004 + 0.3) + 55 * Math.sin((z - c.z) * 0.011);
        const channelW = 14 + 4 * Math.sin((z - c.z) * 0.009 + 1);
        o.ice = Math.max(o.ice, 1 - S(channelW - 2, channelW + 3.5, Math.abs(x - channel)));
        o.ice = Math.max(o.ice, S(0.7, 0.82, n2) * 0.35);
        o.deep = Math.max(o.deep, S(0.55, 0.72, n1) * 0.72);
      } else if (biome === 'plains') {
        const braid = ellipseAmt(x, z, c.x + 430, c.z + 1240, 210, 90);
        o.ice = Math.max(o.ice, (1 - S(0.55, 1.0, braid)) * 0.85);
        const gully = ellipseAmt(x, z, c.x - 100, c.z + 380, 180, 95);
        o.mud = Math.max(o.mud, (1 - S(0.45, 1.0, gully)) * 0.75);
        o.gravel = Math.max(o.gravel, 0.62 + (n1 - 0.5) * 0.45);
        o.deep = Math.max(o.deep, S(0.64, 0.78, n1) * 0.4);
      } else if (biome === 'glacier') {
        const lakeD = ellipseAmt(x, z, c.x - 360, c.z - 360, 135, 82);
        o.ice = Math.max(o.ice, 1 - S(0.72, 1.05, lakeD));
        const crevD = ellipseAmt(x, z, c.x - 700, c.z - 30, 190, 130);
        o.ice = Math.max(o.ice, (1 - S(0.55, 1.02, crevD)) * (0.45 + 0.55 * S(0.4, 0.62, n2)));
        o.ice = Math.max(o.ice, S(0.63, 0.78, n1) * 0.75);
        o.deep = Math.max(o.deep, S(0.5, 0.66, 1 - n1) * 0.8);
      } else if (biome === 'lake') {
        const e1 = ellipseAmt(x, z, c.x - 500, c.z + 420, 230, 140);
        const e2 = ellipseAmt(x, z, c.x + 350, c.z + 180, 190, 120);
        const e3 = ellipseAmt(x, z, c.x - 250, c.z - 800, 240, 150);
        const e4 = ellipseAmt(x, z, c.x + 450, c.z - 1150, 180, 120);
        const lakeMin = Math.min(e1, e2, e3, e4);
        o.ice = Math.max(o.ice, (1 - S(0.66, 1.06, lakeMin)) * 0.95);
        o.ice = Math.max(o.ice, S(0.48, 0.72, n1) * 0.62);
        o.ice = Math.max(o.ice, S(0.68, 0.82, n2) * 0.48);
        o.deep = Math.max(o.deep, S(0.55, 0.72, n1) * 0.35);
        o.gravel = Math.max(o.gravel, S(0.72, 0.85, n2) * 0.35);
      } else if (biome === 'geothermal') {
        const pondA = ellipseAmt(x, z, c.x + 300, c.z - 300, 170, 125);
        const pondB = ellipseAmt(x, z, c.x + 1200, c.z + 1300, 190, 150);
        o.mud = Math.max(o.mud, (1 - S(0.44, 1.08, Math.min(pondA, pondB))) * 0.9);
        if (water && water.shore > 0.01) o.mud = Math.max(o.mud, 0.6 + water.shore * 0.4);
        o.mud = Math.max(o.mud, (1 - S(10, 36, nearestWaterDist(x, z))) * 0.7);
        o.mud = Math.max(o.mud, S(0.42, 0.66, n1) * 0.66);
        o.mud = Math.max(o.mud, S(0.66, 0.82, n2) * 0.45);
        o.gravel = Math.max(o.gravel, 0.36 + (n1 - 0.5) * 0.3);
        o.ice = Math.max(o.ice, S(0.74, 0.86, n2) * 0.22);
        o.deep = Math.max(o.deep, S(0.7, 0.84, n2) * 0.18);
      } else if (biome === 'fjord') {
        const b1 = ellipseAmt(x, z, c.x - 450, c.z + 150, 280, 190);
        const b2 = ellipseAmt(x, z, c.x + 300, c.z + 900, 260, 170);
        const b3 = ellipseAmt(x, z, c.x - 600, c.z + 1500, 200, 140);
        const bayMin = Math.min(b1, b2, b3);
        o.ice = Math.max(o.ice, (1 - S(0.62, 1.04, bayMin)) * 0.92);
        o.ice = Math.max(o.ice, S(0.5, 0.74, n1) * 0.58);
        o.deep = Math.max(o.deep, S(0.62, 0.78, 1 - n1) * 0.5);
        o.gravel = Math.max(o.gravel, 0.32 + (n1 - 0.5) * 0.3);
        o.mud = Math.max(o.mud, (1 - S(8, 32, nearestWaterDist(x, z))) * 0.4);
      }
      return o;
    }

    // 六个地表的权重（和为 1）。物理、音效、扬雪、地图着色、地形顶点色全读这一份。
    function surfaceWeights(x, z, slopeOverride) {
      const w = { packed: 0, deep: 0, ice: 0, mud: 0, gravel: 0, rock: 0 };
      const deck = deckAt(x, z);
      if (deck) {
        w[deck.surface] = 1;
        return w;
      }
      const slope = slopeOverride != null ? slopeOverride : slopeAt(x, z);
      const water = waterAt(x, z);
      const nr = nearestRoad(x, z);
      const n1 = FHX.fbm(x * 0.012, z * 0.012, seed + 71, 3);
      const n2 = FHX.fbm(x * 0.031, z * 0.031, seed + 73, 2);
      const roadMask = 1 - S(5.5, 15, nr.d);
      const ws = regionWeights(x, z);
      let ice = 0, deep = 0, mud = 0, gravel = 0, rock = 0, packed = 0;
      for (let i = 0; i < ws.length; i++) {
        const o = regionSurface(ws[i].r, x, z, n1, n2, slope, water);
        const k = ws[i].w;
        ice += o.ice * k; deep += o.deep * k; mud += o.mud * k;
        gravel += o.gravel * k; rock += o.rock * k; packed += o.packed * k;
      }
      const hr = regionAt(x, z);
      const roadSurf = hr.field?.road || (hr.biome === 'plains' || hr.biome === 'geothermal' || hr.biome === 'fjord' ? 'gravel' : 'packed');
      if (roadMask > 0.01 && !bridgeCarve(x, z)) {
        if (hr.biome === 'autumn') {
          gravel = Math.max(gravel, roadMask * 0.95);
        } else {
          const att = 1 - roadMask * 0.85;
          ice *= att; deep *= att; mud *= att;
          if (roadSurf === 'gravel') gravel = Math.max(gravel, roadMask);
          else packed = Math.max(packed, roadMask);
        }
      }
      if (hr.biome !== 'autumn') {
        rock = Math.max(rock, S(0.4, 0.72, slope) * (0.75 + 0.25 * S(0.4, 0.6, n2)));
        if (rock > 0.02) {
          ice *= 1 - rock;
          deep *= 1 - rock;
          gravel *= 1 - rock;
          mud *= 1 - rock;
        }
      }
      w.ice = Math.max(0, ice);
      w.deep = Math.max(0, deep);
      w.mud = Math.max(0, mud);
      w.gravel = Math.max(0, gravel);
      w.rock = Math.max(0, rock);
      w.packed = Math.max(0.04, (1 - (w.ice + w.deep + w.mud + w.gravel + w.rock)) * 0.85 + packed * 0.3);
      let sum = 0;
      for (const k of FHX.SURFACE_IDS) sum += w[k];
      if (sum > 0) for (const k of FHX.SURFACE_IDS) w[k] /= sum;
      return w;
    }

    function surfaceAt(x, z) {
      const deck = deckAt(x, z);
      if (deck) return deck.surface;
      const w = surfaceWeights(x, z);
      let best = FHX.SURFACE_IDS[0], val = -1;
      for (const k of FHX.SURFACE_IDS) if (w[k] > val) ((val = w[k]), (best = k));
      return best;
    }

    // 坡度检查：沿路采样，估算最大纵坡；给内容校验与工具用。
    function maxRoadGrade() {
      let max = 0, worst = null;
      for (const r of roads) {
        const n = Math.max(2, Math.ceil(Math.hypot(r.dx, r.dz) / 14));
        let prev = null;
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const x = r.ax + r.dx * t, z = r.az + r.dz * t;
          const h = heightAt(x, z);
          if (prev !== null) {
            const g = Math.abs(h - prev) / (Math.hypot(r.dx, r.dz) / n);
            if (g > max) {
              max = g;
              worst = { x, z };
            }
          }
          prev = h;
        }
      }
      return { max, worst };
    }

    return {
      pack, seed, roads, bridges, regions, regionAt, regionWeights, regionCenter, baseLow, nearestRoad, nearestSite, groundHeight, heightAt, deckAt, bridgeCarve, inBridgeFootprint,
      waterAt, normalAt, slopeAt, surfaceWeights, surfaceAt, nearestWaterDist, maxRoadGrade,
    };
  };
})();
