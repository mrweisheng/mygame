// [Expedition] 世界内容：可驾驶桥、风景构件、信标、植被实例化、水面瀑布、固定灯光池
(function () {
  const C = FHX.clamp, L = FHX.lerp;
  const matCache = new Map();
  function M(color, o = {}) {
    const key = `${color}|${o.rough ?? 0.82}|${o.metal ?? 0.04}|${o.ei ?? 0}|${o.emissive ?? 0}|${o.transparent ? 1 : 0}|${o.opacity ?? 1}|${o.flat ? 1 : 0}|${o.side ?? 0}|${o.env ?? 1}`;
    let m = matCache.get(key);
    if (!m) {
      m = new MeshStandardMaterial({
        color,
        roughness: o.rough ?? 0.82,
        metalness: o.metal ?? 0.04,
        emissive: o.emissive ?? 0x000000,
        emissiveIntensity: o.ei ?? 0,
        transparent: !!o.transparent,
        opacity: o.opacity ?? 1,
        flatShading: !!o.flat,
        side: o.side ?? 0,
        envMapIntensity: o.env ?? 1,
      });
      matCache.set(key, m);
    }
    return m;
  }
  const COL = {
    snow: 0xe9eff7, snowBlue: 0xbcd6ea, ice: 0x8fc6ea, iceDeep: 0x4c9bd0, iceGlass: 0xa9dcf7,
    rock: 0x55514c, rockDark: 0x363a40, rockWarm: 0x8b5c3d, ochre: 0xb3764a, sand: 0xc9a77a,
    steel: 0x6d7882, steelDark: 0x3a424b, steelRust: 0x8a4b30, ironRed: 0x9c3f2a, concrete: 0x9a9993,
    wood: 0x76543a, woodDark: 0x4b3524, canvas: 0xd9c9a3, orange: 0xe1622b, yellow: 0xe7b53c,
    white: 0xf2f4f5, rope: 0x2f2d2a, bark: 0xe6e0d4, barkDark: 0x4a3d31, bone: 0xd9cfb6,
    flame: 0xff9a3d, lamp: 0xffc87a, teal: 0x2a6f78,
  };
  const ORIGINAL_KIT_IDS = new Set(['ridge', 'blueice', 'wreck', 'camp', 'station', 'arch']);

  FHX.buildExpeditionWorld = function (scene, terrain, textures, pack, opts = {}) {
    const field = terrain.field;
    const quality = opts.quality || 'high';
    const root = new Group();
    root.name = 'expedition-world';
    scene.add(root);
    const mb = new MeshBuilder();
    const colliders = [];
    const updaters = [];
    const lightSources = [];
    const flags = [];
    const flames = [];
    const beaconObjs = new Map();
    const look = FHX.artFor(pack);
    const WL = look.world;
    const isAutumn = look.field === 'valley';
    let waterBaseRef = null;
    const foliageMats = { tree: [], conifer: [], grass: [], trunk: null };
    const makeFoliageMat = (hex, opts = {}) => new MeshStandardMaterial({ color: hex, roughness: opts.rough ?? 0.9, metalness: 0, flatShading: !!opts.flat, envMapIntensity: 0.85 });
    const baseGround = (x, z) => field.groundHeight(x, z);

    // ---------- 通用小构件 ----------
    function addCollider(x, z, r, y, h = 5) {
      colliders.push({ x, z, r, y, h, fixed: true });
    }
    const sharedFlagGeo = new ConeGeometry(0.9, 1.8, 3, 1, false);
    sharedFlagGeo.rotateZ(Math.PI / 2);
    function flag(x, y, z, color = COL.orange, scale = 1, yaw = 0) {
      const m = new Mesh(sharedFlagGeo, M(color, { rough: 0.9, side: DoubleSide }));
      m.position.set(x, y, z);
      m.scale.set(1.8, 0.35, 1);
      m.rotation.y = yaw;
      m.userData = { baseY: yaw, phase: x * 0.31 + z * 0.17 };
      root.add(m);
      flags.push(m);
      return m;
    }
    function pole(x, z, h, mat = COL.steel, y0) {
      const y = y0 ?? baseGround(x, z);
      mb.cyl(0.08, 0.13, h, M(mat, { metal: 0.5, rough: 0.5 }), x, y + h / 2, z, { seg: 7 });
      return y + h;
    }
    function campfire(x, z, y, scale = 1) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        mb.sphere(0.24 * scale, M(COL.rockDark, { flat: true }), x + Math.cos(a) * 0.75 * scale, y + 0.12, z + Math.sin(a) * 0.75 * scale, { wSeg: 6, hSeg: 4, scale: [1, 0.7, 1] });
      }
      mb.cyl(0.1, 0.12, 1.3 * scale, M(COL.woodDark), x, y + 0.18, z, { rot: [0, 0.5, Math.PI / 2], seg: 6 });
      mb.cyl(0.1, 0.12, 1.2 * scale, M(COL.woodDark), x, y + 0.3, z, { rot: [0.2, -0.6, Math.PI / 2.2], seg: 6 });
      const fm = M(0xffb04a, { emissive: 0xff7a22, ei: 2.6, rough: 0.4, transparent: true, opacity: 0.92 });
      const cone = new Mesh(new ConeGeometry(0.42 * scale, 1.15 * scale, 7), fm);
      cone.position.set(x, y + 0.75 * scale, z);
      root.add(cone);
      const inner = new Mesh(new ConeGeometry(0.22 * scale, 0.8 * scale, 6), M(0xfff0c0, { emissive: 0xffd070, ei: 3.2, rough: 0.3, transparent: true, opacity: 0.95 }));
      inner.position.set(x, y + 0.6 * scale, z);
      root.add(inner);
      const fs = { cone, inner, phase: x * 0.41 + z * 0.23, scale };
      flames.push(fs);
      updaters.push((dt, t) => {
        const f = 0.86 + Math.sin(t * 11 + fs.phase) * 0.1 + Math.sin(t * 23.7 + fs.phase * 2) * 0.06;
        cone.scale.set(f, 0.86 + Math.sin(t * 13 + fs.phase) * 0.18, f);
        inner.scale.set(1.05 - f * 0.15, 0.9 + Math.sin(t * 17 + fs.phase * 1.3) * 0.16, 1.05 - f * 0.15);
        cone.rotation.y = t * 1.3 + fs.phase;
      });
      lightSources.push({ x, y: y + 1.5 * scale, z, color: 0xff8a3d, intensity: 26 * scale, distance: 46, phase: fs.phase, kind: 'fire', lit: true });
    }
    function tent(x, z, y, yaw, color = COL.canvas, s = 1) {
      const m = M(color, { rough: 0.92, side: DoubleSide });
      const geo = new ConeGeometry(2.3 * s, 2.4 * s, 4);
      geo.rotateY(Math.PI / 4);
      mb.add(geo, m, { pos: [x, y + 1.15 * s, z], rot: [0, yaw, 0], scale: [1, 1, 1.25] });
      mb.cyl(0.05 * s, 0.06 * s, 2.7 * s, M(COL.woodDark), x, y + 2.5 * s, z, { seg: 5 });
      addCollider(x, z, 2.2 * s, y, 3);
    }
    function crate(x, z, y, size = 1, color = COL.wood, yaw = 0) {
      mb.box(size, size * 0.85, size, M(color, { rough: 0.9 }), x, y + size * 0.42, z, { rot: [0, yaw, 0] });
    }
    function rockPile(x, z, y, seedN, count, radius, size, matColor = COL.rock, flat = false) {
      const rng = FHX.rng(seedN);
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2, d = rng() * radius;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const pxS = (size || 2) * (0.5 + rng() * 0.9);
        const gy = flat ? y : baseGround(px, pz);
        const geo = new IcosahedronGeometry(pxS, 0);
        geo.scale(1, 0.65 + rng() * 0.5, 0.8 + rng() * 0.4);
        mb.add(geo, M(matColor, { flat: true, rough: 0.95 }), { pos: [px, gy + pxS * 0.35, pz], rot: [rng() * 0.5, rng() * 6.28, rng() * 0.4] });
        if (pxS > 1.1) addCollider(px, pz, pxS * 0.85, gy, pxS * 1.6);
      }
    }
    function iceSpire(x, z, y, h, r, seedN, color = COL.ice) {
      const rng = FHX.rng(seedN);
      for (let i = 0; i < 3; i++) {
        const off = i * 0.42;
        const geo = new ConeGeometry(r * (1 - off * 0.28), h * (1 - off * 0.25), 5 + ((seedN + i) % 3));
        geo.rotateY(rng() * 3);
        mb.add(geo, M(i === 0 ? color : i === 1 ? COL.iceDeep : COL.iceGlass, { rough: 0.16, metal: 0.08, env: 1.9, flat: true }), {
          pos: [x + (rng() - 0.5) * r * 2.2, y + h * (1 - off * 0.25) / 2, z + (rng() - 0.5) * r * 2.2],
          rot: [(rng() - 0.5) * 0.22, rng() * 3, (rng() - 0.5) * 0.22],
        });
      }
      addCollider(x, z, r * 0.9, y, h);
    }
    function latticeTower(x, z, y, h, w, matColor = COL.steelRust) {
      const m = M(matColor, { metal: 0.35, rough: 0.7 });
      const half = w / 2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.tube([x + sx * half, y, z + sz * half], [x + sx * half * 0.45, y + h, z + sz * half * 0.45], 0.12, m, 6);
      const levels = Math.max(3, Math.floor(h / 3.2));
      for (let i = 1; i <= levels; i++) {
        const f = i / levels, ww = half * L(1, 0.45, f), yy = y + h * f;
        for (const s of [-1, 1]) {
          mb.tube([x - ww, yy, z + s * ww], [x + ww, yy, z + s * ww], 0.06, m, 5);
          mb.tube([x + s * ww, yy, z - ww], [x + s * ww, yy, z + ww], 0.06, m, 5);
        }
        if (i % 2 === 0) {
          const f0 = (i - 1) / levels, w0 = half * L(1, 0.45, f0), y0 = y + h * f0;
          mb.tube([x - w0, y0, z - w0], [x + ww, yy, z + ww], 0.035, m, 4);
          mb.tube([x + w0, y0, z - w0], [x - ww, yy, z + ww], 0.035, m, 4);
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const geo = new CylinderGeometry(0.3, 0.3, 1.4, 6);
        mb.add(geo, M(COL.concrete, { rough: 0.95 }), { pos: [x + sx * half, y + 0.35, z + sz * half], scale: [1, 1, 1] });
      }
      addCollider(x, z, w * 0.72, y, h);
      return y + h;
    }
    function signpost(x, z, y, cn, yaw = 0) {
      mb.box(0.12, 2.1, 0.12, M(COL.woodDark), x, y + 1.05, z, { rot: [0, yaw, 0] });
      mb.box(2.6, 0.75, 0.12, M(COL.wood, { rough: 0.9 }), x + Math.sin(yaw) * 0.9, y + 1.75, z + Math.cos(yaw) * 0.9, { rot: [0, yaw, 0] });
    }
    function halo(x, y, z, size, color = 0xffc98a, opacity = 0.55) {
      const tex = glowTex();
      const sp = glowSprite(tex, color, size, opacity);
      sp.position.set(x, y, z);
      root.add(sp);
      return sp;
    }
    let _glowTex = null;
    function glowTex() {
      if (!_glowTex) _glowTex = radialGradientTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [0.6, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']], 128);
      return _glowTex;
    }

    // ---------- 桥（可驾驶，带世界坐标与桥面高度） ----------
    const bridgeObjs = new Map();
    for (const b of field.bridges) {
      const mbB = new MeshBuilder();
      const theta = Math.atan2(b.ux, b.uz);
      const midX = (b.ax + b.bx) / 2, midZ = (b.az + b.bz) / 2;
      const g = new Group();
      g.name = `bridge-${b.id}`;
      g.position.set(midX, 0, midZ);
      g.rotation.y = theta;
      root.add(g);
      const W = b.width;
      const nSeg = Math.max(6, Math.ceil(b.len / 6));
      const pitch = Math.atan2(b.yB - b.yA, b.len);
      const deckMat = b.style === 'iron' ? M(COL.steelDark, { rough: 0.75, metal: 0.35 }) : M(0x70777c, { rough: 0.82, metal: 0.2 });
      const trussMat = b.style === 'iron' ? M(COL.ironRed, { rough: 0.62, metal: 0.45 }) : M(COL.steel, { rough: 0.6, metal: 0.55 });
      const railMat = M(COL.steelRust, { rough: 0.68, metal: 0.45 });
      for (let i = 0; i < nSeg; i++) {
        const t0 = i / nSeg, t1 = (i + 1) / nSeg, tm = (t0 + t1) / 2;
        const zc = (tm - 0.5) * b.len;
        const yc = L(b.yA, b.yB, tm) + Math.sin(Math.PI * tm) * b.arch;
        const slope = (L(b.yA, b.yB, t1) - L(b.yA, b.yB, t0)) / (b.len / nSeg) + (Math.cos(Math.PI * tm) * Math.PI * b.arch) / b.len;
        const ang = -Math.atan(slope);
        const segLen = b.len / nSeg + 0.22;
        // 桥面板 + 两侧钢梁
        mbB.box(W, 0.4, segLen, deckMat, 0, yc - 0.22, zc, { rot: [ang, 0, 0] });
        mbB.box(W + 0.7, 1.05, segLen, trussMat, 0, yc - 0.92, zc, { rot: [ang, 0, 0] });
        // 栏杆立柱与横杆
        for (const sx of [-1, 1]) {
          const rx = sx * (b.halfW - 0.28);
          mbB.box(0.2, 1.35, 0.2, railMat, rx, yc + 0.62, zc - segLen * 0.5, {});
          mbB.box(0.14, 0.14, segLen, railMat, rx, yc + 1.24, zc, { rot: [ang, 0, 0] });
          mbB.box(0.1, 0.1, segLen, railMat, rx, yc + 0.72, zc, { rot: [ang, 0, 0] });
          // 主桁架上弦 / 斜撑
          const chordY = yc + (b.style === 'iron' ? 4.0 + Math.sin(Math.PI * tm) * 1.9 : 2.9);
          mbB.box(0.3, 0.36, segLen + 0.3, trussMat, sx * (b.halfW - 0.18), chordY, zc, { rot: [ang, 0, 0] });
          mbB.tube([sx * (b.halfW - 0.18), yc - 0.4, zc - segLen * 0.5], [sx * (b.halfW - 0.18), chordY, zc - segLen * 0.4], 0.12, trussMat, 5);
          mbB.tube([sx * (b.halfW - 0.18), yc - 0.4, zc + segLen * 0.5], [sx * (b.halfW - 0.18), chordY, zc + segLen * 0.4], 0.12, trussMat, 5);
          mbB.tube([sx * (b.halfW - 0.18), yc + 0.4, zc - segLen * 0.5], [sx * (b.halfW - 0.18), chordY, zc + segLen * 0.5], 0.075, trussMat, 4);
          if (i % 2 === 0) mbB.tube([sx * (b.halfW - 0.18), chordY, zc], [sx * (b.halfW - 0.18), yc + 0.6, zc + segLen * 0.45], 0.08, trussMat, 4);
        }
        // 桥面中线与车道边线（视觉提示）
        if (b.style === 'iron') {
          mbB.box(0.12, 0.03, segLen, M(0xd9c27a, { rough: 0.8 }), 0, yc + 0.01, zc, { rot: [ang, 0, 0] });
        }
      }
      // 两端桥台 + 桥墩
      for (const [t, y] of [[-0.02, b.yA], [1.02, b.yB]]) {
        mbB.box(W + 3.6, 4.2, 3.2, M(COL.concrete, { rough: 0.94 }), 0, y - 2.2, (t - 0.5) * b.len, {});
        for (const sx of [-1, 1]) mbB.box(0.9, 1.6, 1.1, M(COL.steelRust, { metal: 0.4, rough: 0.6 }), sx * (b.halfW + 0.4), y - 0.5, (t - 0.5) * b.len, {});
      }
      const pierN = b.len > 120 ? 2 : 1;
      for (let i = 0; i < pierN; i++) {
        const tt = (i + 1) / (pierN + 1);
        const zc = (tt - 0.5) * b.len;
        const topY = L(b.yA, b.yB, tt) + Math.sin(Math.PI * tt) * b.arch - 1;
        const gy = field.groundHeight(midX + b.ux * zc, midZ + b.uz * zc);
        for (const sx of [-1, 1]) {
          mbB.box(1.1, Math.max(2, topY - gy + 2), 1.4, M(COL.concrete, { rough: 0.92 }), sx * (b.halfW - 1.3), (topY + gy) / 2 - 0.2, zc, {});
          mbB.box(1.8, 0.6, 2.2, M(COL.concrete, { rough: 0.92 }), sx * (b.halfW - 1.3), gy + 0.1, zc, {});
        }
        mbB.box(W + 1.4, 0.6, 1.5, trussMat, 0, topY - 0.4, zc, {});
      }
      // 桁架拱：铁桥做高拱，栈桥做折线桁架
      if (b.style === 'iron') {
        const archH = 8.5;
        for (const sx of [-1, 1]) {
          const px = sx * (b.halfW - 0.18);
          const pts = [];
          for (let i = 0; i <= nSeg; i++) {
            const tt = i / nSeg;
            pts.push([px, L(b.yA, b.yB, tt) + 4.2 + Math.sin(Math.PI * tt) * (archH + b.arch), (tt - 0.5) * b.len]);
          }
          for (let i = 0; i < nSeg; i++) {
            mbB.tube(pts[i], pts[i + 1], 0.28, trussMat, 6);
            if (i % 2 === 0) mbB.tube(pts[i + 1], [px, L(b.yA, b.yB, i / nSeg) + 0.6, (i / nSeg - 0.5) * b.len], 0.1, trussMat, 4);
          }
          mbB.tube(pts[0], [px, b.yA - 0.6, -b.len * 0.5], 0.28, M(COL.concrete, { rough: 0.92 }), 6);
          mbB.tube(pts[nSeg], [px, b.yB - 0.6, b.len * 0.5], 0.28, M(COL.concrete, { rough: 0.92 }), 6);
        }
      } else {
        for (const sx of [-1, 1]) {
          const px = sx * (b.halfW - 0.16);
          const topY = Math.max(b.yA, b.yB) + 6.5;
          for (const t of [0.12, 0.5, 0.88]) {
            const zc = (t - 0.5) * b.len;
            const yb = L(b.yA, b.yB, t) + Math.sin(Math.PI * t) * b.arch;
            mbB.tube([px, yb - 0.6, zc], [px * 0.72, topY + Math.sin(Math.PI * t) * 1.4, zc], 0.12, trussMat, 5);
          }
          mbB.tube([px * 0.72, topY, -b.len * 0.38], [px * 0.72, topY + 1.2, 0], 0.14, trussMat, 5);
          mbB.tube([px * 0.72, topY + 1.2, 0], [px * 0.72, topY, b.len * 0.38], 0.14, trussMat, 5);
        }
      }
      mbB.finalize(g, { name: `bridge-${b.id}-mesh`, castShadow: true, receiveShadow: true });
      // 桥灯：四盏暖色灯与光晕
      const lamps = [];
      for (const t of [0.08, 0.34, 0.66, 0.92]) {
        for (const sx of [-1, 1]) {
          const lx = sx * (b.halfW - 0.3), lz = (t - 0.5) * b.len;
          const ly = L(b.yA, b.yB, t) + Math.sin(Math.PI * t) * b.arch + 2.7;
          const wx = midX + b.ux * lz + b.nx * lx, wz = midZ + b.uz * lz + b.nz * lx;
          const lamp = { x: wx, y: ly, z: wz, color: 0xffbf7a, intensity: 15, distance: 28, phase: wx, kind: 'lamp', lit: true };
          lightSources.push(lamp);
          const glow = halo(wx, ly, wz, 2.6, 0xffbd76, 0.5);
          lamps.push(glow);
        }
      }
      bridgeObjs.set(b.id, { def: b, group: g });
    }

    // ---------- 水面 / 瀑布 ----------
    let waterMat = null;
    const waterMats = [];
    if (pack.ponds?.length || pack.rivers?.length) {
      const wt = look.water || { deep: 0x123a44, shallow: 0x2e7080, skyTop: 0x5f93b5, skyHorizon: 0xecd2ae };
      const normalTex = textures.iceNormal || null;
      const waterBase = { deep: new Color(wt.deep), shallow: new Color(wt.shallow), top: new Color(wt.skyTop), horizon: new Color(wt.skyHorizon) };
      waterBaseRef = waterBase;
      const baseDeep = waterBase.deep, baseShallow = waterBase.shallow, baseTop = waterBase.top, baseHorizon = waterBase.horizon;
      const waterUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new Vector3(0, 0.12, 1).normalize() },
        uSunColor: { value: new Color(0xffd2a2) },
        uDeep: { value: baseDeep.clone() },
        uShallow: { value: baseShallow.clone() },
        uSkyTop: { value: baseTop.clone() },
        uSkyHorizon: { value: baseHorizon.clone() },
        uFogColor: { value: new Color(scene.fog ? scene.fog.color.getHex() : 0xb4c7d2) },
        uFogDensity: { value: scene.fog ? scene.fog.density : 0.0006 },
        uNormalMap: { value: normalTex },
      };
      waterMat = new ShaderMaterial({
        uniforms: waterUniforms,
        vertexShader: `
          varying vec3 vWPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uSunDir, uSunColor, uDeep, uShallow, uSkyTop, uSkyHorizon, uFogColor;
          uniform float uFogDensity;
          uniform sampler2D uNormalMap;
          varying vec3 vWPos;
          void main() {
            vec2 p = vWPos.xz;
            vec3 n1 = texture2D(uNormalMap, p * 0.045 + vec2(uTime * 0.012, uTime * 0.008)).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(uNormalMap, p * 0.115 + vec2(-uTime * 0.018, uTime * 0.013)).xyz * 2.0 - 1.0;
            vec3 n = normalize(vec3((n1.x + n2.x) * 0.85, 1.0, (n1.y + n2.y) * 0.85));
            vec3 V = normalize(cameraPosition - vWPos);
            float ndv = clamp(dot(n, V), 0.0, 1.0);
            float fres = pow(1.0 - ndv, 3.0);
            vec3 R = reflect(-V, n);
            vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(-0.08, 0.32, R.y));
            float sr = max(dot(R, normalize(uSunDir)), 0.0);
            float spec = pow(sr, 200.0) * 2.2 + pow(sr, 22.0) * 0.24;
            float ripple = 0.5 + 0.5 * (sin(p.x * 0.33 + uTime * 0.9) * 0.6 + sin(p.y * 0.27 - uTime * 0.7) * 0.4);
            vec3 base = mix(uDeep, uShallow, 0.18 + 0.32 * ndv + 0.12 * ripple);
            vec3 col = mix(base, sky, 0.14 + 0.5 * fres) + uSunColor * spec;
            col *= 0.93 + 0.12 * ripple;
            float dist = length(cameraPosition - vWPos);
            float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
            col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      waterMat.toneMapped = true;
      waterMats.push(waterMat);
      for (const pond of pack.ponds || []) {
        const geo = new CircleGeometry(1, 64);
        geo.rotateX(-Math.PI / 2);
        const m = new Mesh(geo, waterMat);
        m.position.set(pond.x, pond.y, pond.z);
        m.scale.set(pond.rx, 1, pond.rz);
        m.renderOrder = 1;
        root.add(m);
      }
      for (const river of pack.rivers || []) {
        const pts = river.points;
        const pos = [], uv = [], idx = [];
        let total = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
          const dx = next[0] - prev[0], dz = next[1] - prev[1];
          const len = Math.hypot(dx, dz) || 1;
          const nx = -dz / len, nz = dx / len;
          const w = river.width * 0.44;
          const level = (field.waterAt(p[0], p[1])?.level ?? field.baseLow(p[0], p[1])) + 0.05;
          pos.push(p[0] + nx * w, level, p[1] + nz * w, p[0] - nx * w, level, p[1] - nz * w);
          if (i > 0) total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
          uv.push(0, total / 30, 1, total / 30);
          if (i > 0) {
            const a = (i - 1) * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const m = new Mesh(geo, waterMat);
        m.renderOrder = 1;
        root.add(m);
      }
      updaters.push((dt, t) => {
        waterUniforms.uTime.value = t;
        if (scene.fog) {
          waterUniforms.uFogColor.value.copy(scene.fog.color);
          waterUniforms.uFogDensity.value = scene.fog.density;
        }
        if (typeof sunRig !== 'undefined' && sunRig && sunRig.sun && sunRig.sunDir) {
          waterUniforms.uSunDir.value.copy(sunRig.sunDir);
          waterUniforms.uSunColor.value.copy(sunRig.sun.color).multiplyScalar(Math.min(1.6, sunRig.sun.intensity * 0.42));
        }
        waterUniforms.uSkyHorizon.value.copy(baseHorizon).lerp(scene.fog ? scene.fog.color : baseHorizon, 0.5);
        waterUniforms.uSkyTop.value.copy(baseTop).lerp(scene.fog ? scene.fog.color : baseTop, 0.15);
        waterUniforms.uDeep.value.copy(baseDeep);
        waterUniforms.uShallow.value.copy(baseShallow);
        if (FHX.director && FHX.director.night) {
          waterUniforms.uSkyHorizon.value.multiplyScalar(0.32);
          waterUniforms.uSkyTop.value.multiplyScalar(0.28);
          waterUniforms.uDeep.value.multiplyScalar(0.5);
          waterUniforms.uShallow.value.multiplyScalar(0.5);
        }
      });
    }
    function buildWaterfall(site, y, seedN) {
      const seed = seedN >>> 0;
      // 瀑布朝南（朝向观景位）：崖壁立在瀑布湖北岸，水帘从北崖落进湖里
      const pond = (pack.ponds || []).find((p) => p.kind === 'lake' && Math.hypot(p.x - site.x, p.z - site.z) < p.rz + 170);
      const cx = pond ? pond.x : site.x;
      const cz = pond ? pond.z + pond.rz * 0.78 : site.z + 34;
      const cliffMat = M(WL.cliff, { flat: true, rough: 0.95 });
      rockPile(cx, cz + 4, y, (411 + seed) >>> 0, 10, 17, 7, WL.rockAlt, true);
      for (let i = 0; i < 6; i++) {
        const geo = new BoxGeometry(9 + (i % 3) * 3, 14 + (i % 4) * 4, 7);
        mb.add(geo, cliffMat, { pos: [cx + (i - 2.5) * 8, y + 6 + (i % 2) * 3, cz + Math.abs(i - 2.5) * 2.5], rot: [0.06 * ((i % 3) - 1), 0.25 * i, 0.08 * ((i % 2) - 0.5)] });
      }
      // 瀑布条带（动态流动贴图）
      const w = 10, h = 28;
      const geo = new PlaneGeometry(w, h, 1, 12);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const yy = pos.getY(i);
        pos.setZ(i, Math.sin(yy * 0.4) * 0.5 + Math.cos(yy * 0.9) * 0.2);
      }
      geo.computeVertexNormals();
      const cvs = document.createElement('canvas');
      cvs.width = 64; cvs.height = 256;
      const ctx = cvs.getContext('2d');
      ctx.fillStyle = 'rgba(225,242,250,0.55)'; ctx.fillRect(0, 0, 64, 256);
      const rr = FHX.rng(99);
      for (let i = 0; i < 90; i++) {
        const x = rr() * 64, y0 = rr() * 256, len = 18 + rr() * 70;
        ctx.fillStyle = rr() > 0.35 ? `rgba(255,255,255,${0.25 + rr() * 0.5})` : `rgba(160,205,225,${0.25 + rr() * 0.4})`;
        ctx.fillRect(x, y0, 1.4 + rr() * 3, len);
        ctx.fillRect(x, y0 - 256, 1.4 + rr() * 3, len);
      }
      const tex = new CanvasTexture(cvs);
      tex.wrapS = tex.wrapT = RepeatWrapping;
      tex.repeat.set(1, 2);
      const fm = new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide, color: 0xe8f6ff });
      const fall = new Mesh(geo, fm);
      fall.position.set(cx, y + h / 2 + 2, cz - 2.4);
      root.add(fall);
      const mistTex = softFlakeTexture(128);
      const mists = [];
      for (let i = 0; i < 7; i++) {
        const sp = new Sprite(new SpriteMaterial({ map: mistTex, color: 0xeaf6ff, transparent: true, opacity: 0.22 + (i % 3) * 0.08, depthWrite: false }));
        sp.position.set(cx + (i - 3) * 2.4, y + 1.5 + (i % 2) * 1.4, cz - 7 - (i % 3) * 2);
        sp.scale.set(9 + (i % 3) * 3, 8 + (i % 4) * 2, 1);
        root.add(sp);
        mists.push(sp);
      }
      updaters.push((dt, t) => {
        tex.offset.y = (tex.offset.y - dt * 0.55) % 1;
        for (let i = 0; i < mists.length; i++) {
          const sp = mists[i];
          sp.position.y += dt * (0.35 + i * 0.03);
          if (sp.position.y > y + 8) sp.position.y = y + 0.8;
          sp.material.opacity = 0.16 + 0.1 * Math.sin(t * 1.3 + i);
        }
      });
      lightSources.push({ x: cx, y: y + 5, z: cz - 6, color: 0xcfe8ff, intensity: 12, distance: 30, phase: 2, kind: 'mist', lit: true });
      addCollider(cx, cz + 3, 15, y, 12);
    }

    // ---------- 站点构件 ----------
    for (const s of pack.sites) {
      const y = s.baseY ?? field.groundHeight(s.x, s.z);
      const seedN = (pack.seed + s.index * 131) >>> 0;
      const rng = FHX.rng(seedN);
      if (isAutumn || !ORIGINAL_KIT_IDS.has(s.id)) {
        try {
          buildSiteKit(s, y, seedN, rng);
        } catch (err) {
          console.warn('[expedition] site kit failed', s.id, err);
        }
      }
      if (s.relay) {
        try { relayMast(s.x, s.z, y); } catch (err) { console.warn('[expedition] relay mast failed', s.id, err); }
      }
      if (s.vista) {
        // 观景位：专用观察木平台 + 标牌
        const vy = s.baseY;
        mb.box(4.2, 0.22, 3.2, M(COL.wood, { rough: 0.9 }), s.x + 2.6, vy + 0.42, s.z - 3.2, { rot: [0, 0.4, 0] });
        for (const [ox, oz] of [[1.2, -2.2], [4.0, -2.0], [1.1, -4.2], [4.1, -4.4]]) mb.cyl(0.09, 0.11, 0.6, M(COL.woodDark), s.x + ox, vy + 0.12, s.z + oz, { seg: 6 });
        pole(s.x + 4.3, s.z - 4.3, 2.55, COL.woodDark, vy);
        flag(s.x + 4.3, vy + 2.45, s.z - 4.3, COL.orange, 0.8, 0.3);
      }
    }

    function buildSiteKit(s, y, seedN, rng) {
      const x = s.x, z = s.z, t = s.type;
      if (t === 'ridge' || t === 'col') {
        rockPile(x + 12, z + 6, y, seedN, 7, 12, 3.1, WL.rock);
        rockPile(x - 14, z - 9, y, seedN + 7, 5, 10, 2.4, WL.rockAlt);
        iceSpire(x + 6, z - 12, y, 9, 2.2, seedN + 3);
        elsePole(x, z, y);
      } else if (t === 'blueice' || t === 'ice-tongue') {
        for (let i = 0; i < 6; i++) iceSpire(x + (rng() - 0.5) * 26, z + (rng() - 0.5) * 24, y, 6 + rng() * 10, 1.8 + rng() * 2.2, seedN + i * 13);
        elsePole(x, z, y);
      } else if (t === 'crevasses') {
        for (let i = 0; i < 5; i++) {
          const ox = x + (rng() - 0.5) * 34, oz = z + (rng() - 0.5) * 26;
          const gy = baseGround(ox, oz);
          mb.box(1.4 + rng(), 0.16, 14 + rng() * 9, M(0x16334a, { rough: 0.25, metal: 0.1, env: 1.6 }), ox, gy + 0.1, oz, { rot: [0, rng() * 3, 0] });
        }
        for (let i = 0; i < 4; i++) iceSpire(x + (rng() - 0.5) * 28, z + (rng() - 0.5) * 24, y, 5 + rng() * 6, 1.5 + rng() * 1.3, seedN + i * 7);
        elsePole(x, z, y);
      } else if (t === 'icefall') {
        for (let i = 0; i < 5; i++) iceSpire(x + (i - 2) * 6, z + 12 + (i % 2) * 4, y, 16 + (i % 3) * 5, 3.2 + (i % 2), seedN + i * 5, COL.ice);
        rockPile(x + 2, z + 22, y, seedN + 1, 4, 12, 4.2, 0x4d5f72, true);
        elsePole(x, z, y);
      } else if (t === 'glacier-lake' || t === 'lake') {
        const iceMat = M(WL.iceLake, { rough: WL.iceLakeRough, metal: 0.22, env: 2.0, transparent: true, opacity: 0.9 });
        const geo = new CircleGeometry(1, 48);
        geo.rotateX(-Math.PI / 2);
        const ice = new Mesh(geo, iceMat);
        const rx = s.id === 'glacier-lake' ? 44 : WL.iceLakeOn ? 18 : 0, rz = s.id === 'glacier-lake' ? 28 : 18;
        if (WL.iceLakeOn) {
          ice.position.set(x - 6, y + 0.06, z + 8);
          ice.scale.set(rx, 1, rz);
          root.add(ice);
          for (let i = 0; i < 4; i++) iceSpire(x - 24 + i * 12, z + 26 - (i % 2) * 5, y, 5 + (i % 2) * 3, 1.5, seedN + i * 11);
        } else {
          // 金秋的湖面由水面网格负责，这里只放岸边石头与码头
          rockPile(x - 26, z - 24, y, seedN, 5, 7, 1.4, COL.rock, false);
          mb.box(1.4, 0.2, 7, M(COL.woodDark, { rough: 0.9 }), x + 26, y + 0.5, z + 18, { rot: [0, 0.6, 0] });
        }
        elsePole(x, z, y);
      } else if (t === 'camp' || t === 'old-camp' || t === 'ancient-camp' || t === 'riverside-camp' || t === 'gate') {
        const c1 = WL.tent[Math.floor(rng() * WL.tent.length) % WL.tent.length];
        tent(x + 6, z + 3, y, rng() * 6, c1, 1.0);
        tent(x - 7, z + 6, y, rng() * 6, COL.canvas, 0.86);
        campfire(x - 1, z - 5, y, 1.0);
        crate(x + 9, z - 5, y, 1.1, COL.wood, 0.4); crate(x + 10.3, z - 4.1, y, 0.9, 0x53614a, 0.9);
        crate(x + 9.2, z - 5.6, y + 0.95, 0.8, COL.orange, 0.2);
        for (let i = 0; i < 3; i++) pole(x - 12 + i * 7, z - 9, 2.6 + (i % 2) * 0.8, COL.steelRust, y);
        flag(x + 2, y + 5.4, z + 2, COL.orange, 1.0, 0.4);
        pole(x + 2, z + 2, 5.4, COL.steelDark, y);
      } else if (t === 'station' || t === 'tower' || t === 'cable-station' || t === 'sunken-station') {
        const th = t === 'tower' ? 24 : t === 'cable-station' ? 20 : 14;
        const topY = latticeTower(x, z, y, th, 4.2, t === 'sunken-station' ? 0x7a5a48 : COL.steelRust);
        mb.cyl(0.1, 0.16, 3.2, M(COL.steel, { metal: 0.5 }), x, topY + 1.6, z, { seg: 6 });
        mb.sphere(0.42, M(0xff7a3a, { emissive: 0xff6a22, ei: 2.8, rough: 0.4 }), x, topY + 3.3, z, { wSeg: 8, hSeg: 6 });
        halo(x, topY + 3.3, z, 4.2, 0xff9a55, 0.55);
        lightSources.push({ x, y: topY + 3, z, color: 0xff8f4a, intensity: 18, distance: 44, phase: x * 0.03, kind: 'lamp', lit: true });
        mb.box(5.2, 0.24, 3.2, M(0x1c2a3a, { rough: 0.35, metal: 0.3 }), x + 6.5, y + 2.1, z - 3, { rot: [0, 0.4, 0] });
        for (const [ox, oz] of [[4.6, -1.6], [8.3, -2.6], [4.9, -4.2], [8.6, -4.9]]) mb.cyl(0.07, 0.08, 2.1, M(COL.steel), x + ox, y + 1.05, z + oz, { seg: 5 });
        crate(x - 5, z - 4, y, 1.25, 0xc9c3b4, 0.3);
        if (t === 'cable-station') {
          for (let i = 1; i <= 5; i++) {
            const px = x + 10 + i * 17, pz = z + i * 9;
            const py = baseGround(px, pz);
            pole(px, pz, 9, COL.steelRust, py);
            mb.tube([x + 1, topY - 4, z], [px, py + 9, pz], 0.06, M(COL.rope), 4);
          }
        }
        if (t === 'sunken-station') {
          mb.box(9, 5.5, 6.5, M(0x8f8a7a, { rough: 0.9, metal: 0.15 }), x + 8, y - 0.8, z + 7, { rot: [0.2, 0.5, 0.28] });
          addCollider(x + 8, z + 7, 4, y, 4);
        }
      } else if (t === 'mesa') {
        for (let i = 0; i < 4; i++) {
          const ox = x + 22 + (i % 2) * 14 + rng() * 8, oz = z + 10 + i * 11 + rng() * 6;
          const gy = baseGround(ox, oz);
          const h = 16 + rng() * 16;
          mb.cyl(11 + rng() * 5, 15 + rng() * 6, h, M(COL.ochre, { flat: true, rough: 0.95 }), ox, gy + h / 2 - 1, oz, { seg: 7, rot: [0.04, rng() * 3, 0.05] });
          mb.cyl(11.5 + rng() * 4, 11 + rng() * 3, 2.6, M(0x9b5c36, { flat: true, rough: 0.95 }), ox, gy + h + 1, oz, { seg: 7 });
          addCollider(ox, oz, 13, gy, h);
        }
        rockPile(x + 18, z + 24, y, seedN + 2, 6, 9, 2.6, COL.ochre);
        elsePole(x, z, y);
      } else if (t === 'bones') {
        // 鲸骨：一排肋骨拱
        for (let i = 0; i < 9; i++) {
          const bx = x - 22 + i * 5.4, bz = z + Math.sin(i * 0.55) * 3;
          const gy = baseGround(bx, bz);
          const h = 12 - Math.abs(i - 4) * 1.15;
          const pts = [];
          for (let k = 0; k <= 7; k++) {
            const a = (k / 7) * Math.PI;
            pts.push([bx, gy + Math.sin(a) * h, bz - 3 + Math.cos(a) * -3.2]);
          }
          for (let k = 0; k < 7; k++) mb.tube(pts[k], pts[k + 1], 0.34 - Math.abs(k - 3.5) * 0.02, M(COL.bone, { rough: 0.86 }), 6);
          if (i % 2 === 0) addCollider(bx, bz - 3, 1.2, gy, h);
        }
        mb.cyl(0.55, 0.8, 26, M(COL.bone, { rough: 0.86 }), x, y + 0.6, z + 7, { rot: [0, 0, Math.PI / 2], seg: 7 });
        rockPile(x - 10, z - 12, y, seedN, 4, 8, 1.6, WL.rock);
      } else if (t === 'mine') {
        mb.box(0.14, 0.14, 42, M(COL.steelDark, { metal: 0.5 }), x, y + 0.1, z, { rot: [0, 0.3, 0] });
        for (let i = 0; i < 16; i++) mb.box(1.6, 0.1, 0.16, M(COL.woodDark), x + Math.sin(0.3) * (i - 8) * 2.6, y + 0.14, z + Math.cos(0.3) * (i - 8) * 2.6, { rot: [0, 0.3, 0] });
        // 矿斗
        mb.box(2.4, 1.5, 3.6, M(COL.steelRust, { rough: 0.7, metal: 0.3 }), x + 4, y + 1.2, z + 6, { rot: [0.1, 0.35, 0.06] });
        for (const [ox, oz] of [[-1.1, 1.2], [1.1, 1.2], [-1.1, -1.2], [1.1, -1.2]]) {
          mb.cyl(0.42, 0.42, 0.18, M(COL.steelDark), x + 4 + ox, y + 0.5, z + 6 + oz, { rot: [0, 0, Math.PI / 2], seg: 10 });
        }
        mb.box(4.6, 0.35, 0.35, M(COL.woodDark), x - 8, y + 3.4, z - 10, { rot: [0, 0.3, 0] });
        mb.box(0.35, 3.3, 0.35, M(COL.woodDark), x - 10, y + 1.7, z - 10.6, {});
        mb.box(0.35, 3.3, 0.35, M(COL.woodDark), x - 6, y + 1.7, z - 9.4, {});
        addCollider(x + 4, z + 6, 2.3, y, 2.4);
        rockPile(x + 10, z - 4, y, seedN, 5, 8, 2.4, COL.rockDark);
      } else if (t === 'dunes' || t === 'riverbed' || t === 'river') {
        for (let i = 0; i < 7; i++) {
          const ox = x + (rng() - 0.5) * 34, oz = z + (rng() - 0.5) * 28;
          const gy = baseGround(ox, oz);
          const m = M(t === 'dunes' ? 0xc49a68 : 0xa08a6a, { rough: 0.96, flat: true });
          mb.sphere(1, m, ox, gy + 0.25, oz, { scale: [4 + rng() * 5, 0.7 + rng() * 1.1, 3 + rng() * 4], wSeg: 8, hSeg: 5 });
        }
        rockPile(x + 14, z - 12, y, seedN + 4, 5, 8, 2, t === 'riverbed' ? 0x8e8375 : COL.ochre);
        elsePole(x, z, y);
      } else if (t === 'convoy') {
        for (let i = 0; i < 4; i++) {
          const ox = x - 18 + i * 12, oz = z + (i % 2) * 6 - 3, oy = baseGround(ox, oz), yaw = 0.4 + i * 0.35;
          mb.box(3.2, 1.5, 5.6, M(i % 2 ? COL.orange : 0x9a5a34, { rough: 0.8, metal: 0.2 }), ox, oy + 1.15, oz, { rot: [0.05, yaw, 0.08 * (i % 2 ? 1 : -1)] });
          mb.box(2.8, 1.1, 2.2, M(COL.steelDark, { rough: 0.7 }), ox + Math.sin(yaw) * 1.5, oy + 2.2, oz + Math.cos(yaw) * 1.5, { rot: [0, yaw, 0] });
          for (const [ax, az] of [[-1, -1.7], [1, -1.7], [-1, 1.7], [1, 1.7]]) mb.cyl(0.55, 0.55, 0.35, M(COL.rope), ox + ax * 1.5, oy + 0.5, oz + az, { rot: [0, yaw, Math.PI / 2], seg: 10 });
          addCollider(ox, oz, 2.6, oy, 3);
          if (i < 2) {
            const py = oy;
            mb.cyl(0.05, 0.07, 5.5, M(COL.steel), ox, py + 3.2, oz, { seg: 5 });
            flag(ox, py + 6.3, oz, COL.orange, 0.75, yaw);
          }
        }
        crate(x + 6, z - 8, y, 1.2, COL.steelDark, 0.5);
      } else if (t === 'lookout') {
        // 瞭望塔：四根木柱 + 平台 + 顶棚 + 梯子
        const H = 11;
        for (const [sx, sz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
          mb.tube([x + sx * 1.18, y, z + sz * 1.18], [x + sx, y + H, z + sz], 0.17, M(COL.woodDark, { rough: 0.9 }), 6);
        }
        mb.box(6.6, 0.3, 6.6, M(COL.wood, { rough: 0.9 }), x, y + H, z, {});
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          mb.tube([x + Math.cos(a) * 3, y + H + 1.2, z + Math.sin(a) * 3], [x + Math.cos(a) * 3.1, y + H + 1.2, z + Math.sin(a) * 3.1], 0.1, M(COL.woodDark), 4);
          mb.tube([x + Math.cos(a) * 3, y + H + 0.25, z + Math.sin(a) * 3], [x + Math.cos(a) * 3, y + H + 1.25, z + Math.sin(a) * 3], 0.08, M(COL.woodDark), 5);
        }
        for (let i = 0; i < 4; i++) {
          const a0 = (i * Math.PI) / 2, a1 = ((i + 1) * Math.PI) / 2;
          mb.tube([x + Math.cos(a0) * 3, y + H + 1.25, z + Math.sin(a0) * 3], [x + Math.cos(a1) * 3, y + H + 1.25, z + Math.sin(a1) * 3], 0.07, M(COL.woodDark), 5);
        }
        for (const [sx, sz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) mb.tube([x + sx, y + H, z + sz], [x + sx * 0.8, y + H + 4.2, z + sz * 0.8], 0.11, M(COL.woodDark), 5);
        const roof = new ConeGeometry(5.4, 2.4, 4);
        roof.rotateY(Math.PI / 4);
        mb.add(roof, M(0x8a3f2a, { rough: 0.9 }), { pos: [x, y + H + 5.3, z] });
        // 梯子
        mb.tube([x - 0.5, y, z - 2.6], [x - 0.5, y + H, z - 2.35], 0.07, M(COL.wood), 5);
        mb.tube([x + 0.5, y, z - 2.6], [x + 0.5, y + H, z - 2.35], 0.07, M(COL.wood), 5);
        for (let i = 1; i < 13; i++) mb.box(1, 0.07, 0.07, M(COL.wood), x, y + i * 0.82, z - 2.6 + i * 0.02, {});
        addCollider(x, z, 2.7, y, H);
        campfire(x + 7, z - 4, y, 1.25);
        tent(x - 8, z + 2, y, 0.7, 0xc27a3a, 0.95);
        crate(x + 11, z + 2, y, 1.1, COL.wood, 0.3);
        flag(x + 3.4, y + H + 6.2, z - 2, COL.orange, 1.05, 0.8);
      } else if (t === 'waterfall') {
        buildWaterfall(s, y, seedN);
        tent(x - 12, z - 14, y, 0.5, 0xb9573a, 0.9);
        campfire(x - 6, z - 16, y, 0.9);
        signpost(x + 12, z - 10, y, s.cn, 0.6);
      } else if (t === 'mill') {
        const H = 6.5;
        mb.box(8, H, 6, M(COL.wood, { rough: 0.9 }), x, y + H / 2, z, { rot: [0, 0.25, 0] });
        const roof = new ConeGeometry(6, 3, 4); roof.rotateY(Math.PI / 4);
        mb.add(roof, M(0x5d3a2a, { rough: 0.92 }), { pos: [x, y + H + 1.2, z], rot: [0, 0.25 + Math.PI / 4, 0], scale: [1.2, 0.9, 1] });
        mb.cyl(0.9, 1.0, H + 4, M(COL.rockWarm, { flat: true }), x + 2.8, y + H / 2 + 2, z - 2.2, { seg: 8 });
        // 水车
        const wheel = new Group();
        wheel.position.set(x - 5.2, y + 2.6, z + 0.4);
        const wm = M(COL.woodDark, { rough: 0.9 });
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const rim = new Mesh(new BoxGeometry(0.18, 0.18, 4.8), wm);
          rim.position.set(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0);
          rim.rotation.z = a + Math.PI / 2; // 叶片
          wheel.add(rim);
          const rim2 = new Mesh(new BoxGeometry(0.9, 0.5, 0.2), M(COL.wood, { rough: 0.9 }));
          rim2.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0);
          rim2.rotation.z = a + Math.PI / 2;
          wheel.add(rim2);
        }
        for (let i = 0; i < 3; i++) {
          const spoke = new Mesh(new BoxGeometry(5.2, 0.16, 0.16), wm);
          spoke.rotation.z = (i / 3) * Math.PI;
          wheel.add(spoke);
        }
        wheel.rotation.y = 0.25;
        root.add(wheel);
        updaters.push((dt) => (wheel.rotation.z -= dt * 0.45));
        addCollider(x, z, 4.6, y, H);
        crate(x + 6, z + 3, y, 1.15, COL.wood, 0.2);
        pole(x - 1, z - 5, 3.2, COL.steelRust, y);
        lightSources.push({ x: x - 4, y: y + 3.4, z: z - 3.4, color: 0xffb060, intensity: 16, distance: 32, phase: 1.7, kind: 'lamp', lit: true });
        halo(x - 4, y + 3.4, z - 3.4, 2.2, 0xffb060, 0.45);
      } else if (t === 'grove') {
        signpost(x, z, y, s.cn, 0.3);
        for (let i = 0; i < 3; i++) mb.cyl(0.36, 0.42, 0.55, M(COL.barkDark), x - 7 + i * 2.2, y + 0.27, z + 7 + (i % 2) * 1.2, { seg: 7 });
        flag(x + 8, y + 4.6, z - 8, COL.orange, 0.8, 0.3);
        pole(x + 8, z - 8, 4.6, COL.woodDark, y);
      } else if (t === 'bridge') {
        signpost(x, z, y, '铁桥', -0.4);
        flag(x + 5, y + 3.9, z + 2, COL.orange, 0.8, 0.2);
        pole(x + 5, z + 2, 3.9, COL.steelDark, y);
        mb.box(2.2, 0.55, 0.55, M(COL.wood, { rough: 0.9 }), x + 2.6, y + 0.55, z - 5.4, { rot: [0, 0.4, 0] });
      } else if (t === 'lighthouse') {
        // 冻港灯塔：红白塔身 + 灯室，地标剪影
        const tx = x + 11, tz = z + 4, H = 24;
        const white = M(0xf0ede4, { rough: 0.82 }), red = M(0xb5452f, { rough: 0.8 });
        mb.cyl(3.1, 4.3, H, white, tx, y + H / 2, tz, { seg: 14 });
        mb.cyl(4.42, 4.56, 2.4, red, tx, y + 7.2, tz, { seg: 14 });
        mb.cyl(3.52, 3.66, 2.2, red, tx, y + 15.2, tz, { seg: 14 });
        mb.cyl(4.6, 4.6, 0.45, M(COL.steelDark, { metal: 0.4 }), tx, y + H + 0.2, tz, { seg: 14 });
        mb.cyl(2.3, 2.5, 2.7, M(0x1d2c3a, { rough: 0.35, metal: 0.4 }), tx, y + H + 1.9, tz, { seg: 12 });
        mb.cyl(2.4, 2.4, 0.35, M(0xa83f2c, { rough: 0.6 }), tx, y + H + 3.4, tz, { seg: 12 });
        mb.sphere(1.25, M(0xffe6a8, { emissive: 0xffc25a, ei: 3.4, rough: 0.25 }), tx, y + H + 1.9, tz, { wSeg: 10, hSeg: 7 });
        const gl = halo(tx, y + H + 1.9, tz, 11, 0xffd27a, 0.62);
        lightSources.push({ x: tx, y: y + H + 1.9, z: tz, color: 0xffcf7a, intensity: 30, distance: 80, phase: 1.1, kind: 'lamp', lit: true });
        updaters.push((dt, tt) => { gl.material.opacity = 0.48 + 0.16 * Math.sin(tt * 1.8 + 0.5); });
        addCollider(tx, tz, 4.7, y, H + 4);
        mb.box(5.2, 3.4, 4.6, M(0xd9d3c6, { rough: 0.88 }), tx + 8, y + 1.7, tz + 5, { rot: [0, 0.3, 0] });
        addCollider(tx + 8, tz + 5, 3.1, y, 4);
        campfire(x - 4, z - 5, y, 0.9);
        crate(x + 5, z - 8, y, 1.1, COL.wood, 0.3);
        pole(x - 8, z + 6, 5.2, COL.steelRust, y);
        flag(x - 8, y + 5.9, z + 6, 0xe7e2d8, 0.8, 0.4);
      } else if (t === 'harbor') {
        // 封冻码头：木板栈桥 + 系缆桩 + 货箱
        const dx = x + 10;
        for (let i = 0; i < 9; i++) {
          mb.box(6.2, 0.32, 1.5, M(i % 2 ? COL.wood : 0x8a7458, { rough: 0.92 }), dx, y + 0.48, z - 2 + i * 2.0, { rot: [0, 0.02 * (i % 2), 0] });
        }
        for (let i = 0; i < 5; i++) {
          for (const sx of [-3.2, 3.2]) mb.cyl(0.2, 0.24, 2.0, M(COL.woodDark, { rough: 0.9 }), dx + sx, y + 0.7, z - 2 + i * 4.2, { seg: 6 });
        }
        for (let i = 0; i < 3; i++) mb.cyl(0.3, 0.36, 0.9, M(COL.steelRust, { metal: 0.3 }), dx - 4.2, y + 0.45, z + 2 + i * 5, { seg: 8 });
        crate(dx + 1.2, z + 3, y + 0.7, 1.1, 0x9a5a34, 0.3);
        crate(dx - 1.2, z + 4.2, y + 0.7, 0.9, COL.wood, 0.8);
        crate(x - 7, z + 6, y, 1.0, 0x6b7f86, 0.2);
        mb.sphere(0.55, M(0xd94b35, { rough: 0.7 }), x - 9, y + 0.45, z - 5, { wSeg: 8, hSeg: 6 });
        pole(x - 9, z - 5, 1.4, COL.steelDark, y);
        elsePole(x, z, y);
      } else if (t === 'icefloe') {
        // 浮冰湾：大片冰板与冰丘
        for (let i = 0; i < 9; i++) {
          const ox = x + (rng() - 0.5) * 46, oz = z + (rng() - 0.5) * 38;
          const gy = baseGround(ox, oz);
          const geo = new CylinderGeometry(4 + rng() * 6, 5 + rng() * 7, 0.55 + rng() * 0.5, 7);
          mb.add(geo, M(i % 2 ? 0xbfe0f2 : 0xa6d0e8, { rough: 0.18, metal: 0.08, env: 1.7, flat: true, transparent: true, opacity: 0.92 }), { pos: [ox, gy + 0.2, oz], rot: [0, rng() * 3, 0] });
        }
        for (let i = 0; i < 4; i++) iceSpire(x + (rng() - 0.5) * 34, z + (rng() - 0.5) * 30, y, 5 + rng() * 8, 1.4 + rng() * 1.4, seedN + i * 17, 0xa9d6ee);
        elsePole(x, z, y);
      } else if (t === 'ice-tower') {
        // 蓝冰塔林：一簇高耸冰柱
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
          const rr = i === 0 ? 0 : 10 + rng() * 8;
          iceSpire(x + Math.cos(a) * rr, z + Math.sin(a) * rr, baseGround(x + Math.cos(a) * rr, z + Math.sin(a) * rr), 12 + rng() * 18, 2.0 + rng() * 2.4, seedN + i * 19, i % 2 ? COL.ice : 0x8ecdf0);
        }
        elsePole(x, z, y);
      } else if (t === 'headframe') {
        // 主矿井架：高架井塔 + 天轮 + 卷扬机房
        const hx = x + 9, hz = z - 5;
        const top = latticeTower(hx, hz, y, 26, 5.4, COL.steelRust);
        mb.cyl(3.2, 3.2, 0.45, M(COL.steelDark, { metal: 0.45 }), hx, top + 2.4, hz, { rot: [0, 0, Math.PI / 2], seg: 16 });
        mb.cyl(0.5, 0.5, 0.7, M(COL.steel, { metal: 0.5 }), hx, top + 2.4, hz, { rot: [0, 0, Math.PI / 2], seg: 8 });
        for (let i = 0; i < 4; i++) mb.tube([hx - 2.8, top + 2.4, hz], [hx + 2.8, top + 2.4, hz], 0.07, M(COL.rust || 0x7a4a30), 4);
        mb.tube([hx + 3.0, top + 2.0, hz], [hx + 10, y + 3.2, hz + 5], 0.08, M(COL.rope), 5);
        mb.tube([hx - 3.0, top + 2.0, hz], [hx - 8, y + 3.2, hz - 6], 0.08, M(COL.rope), 5);
        mb.box(8.5, 5.2, 6.2, M(0x6f5a48, { rough: 0.92 }), hx + 11, y + 2.6, hz + 6, { rot: [0, 0.3, 0] });
        mb.box(9.4, 0.5, 7.0, M(0x4d3a2c, { rough: 0.95 }), hx + 11, y + 5.5, hz + 6, { rot: [0.08, 0.3, 0.03] });
        addCollider(hx + 11, hz + 6, 5.0, y, 6);
        mb.box(2.4, 1.4, 3.4, M(COL.steelRust, { rough: 0.75, metal: 0.3 }), x - 8, y + 1.0, z + 8, { rot: [0, 0.5, 0] });
        addCollider(x - 8, z + 8, 2.2, y, 2);
        rockPile(x - 12, z - 8, y, seedN + 5, 5, 8, 2.0, COL.rockDark);
        lightSources.push({ x: hx + 11, y: y + 4.2, z: hz + 6, color: 0xffb06a, intensity: 14, distance: 36, phase: 2.2, kind: 'lamp', lit: true });
        halo(hx + 11, y + 4.2, hz + 6, 2.4, 0xffb06a, 0.45);
        flag(x - 2, y + 6.2, z - 9, COL.orange, 0.9, 0.5);
        pole(x - 2, z - 9, 6.2, COL.steelRust, y);
      } else if (t === 'town') {
        // 矿镇废墟：三座积雪木屋 + 熄灭火堆
        const houses = [
          [x + 15, z + 7, 0.25, 7.5, 4.6, 6.2],
          [x - 14, z + 9, -0.35, 6.8, 4.0, 5.6],
          [x + 4, z - 16, 1.1, 7.0, 4.2, 5.4],
        ];
        for (let i = 0; i < houses.length; i++) {
          const [hx, hz, yaw, w, h, d] = houses[i];
          mb.box(w, h, d, M(i % 2 ? 0x7a5a44 : 0x6a5544, { rough: 0.92 }), hx, y + h / 2, hz, { rot: [0, yaw, 0] });
          mb.box(w + 1.0, 0.45, d + 1.0, M(0x3f3028, { rough: 0.95 }), hx, y + h + 0.3, hz, { rot: [0.06 * (i - 1), yaw, 0.04] });
          mb.box(w * 0.85, 0.5, d * 0.85, M(0xe4e9ee, { rough: 0.88 }), hx, y + h + 0.72, hz, { rot: [0.06 * (i - 1), yaw, 0.04] });
          mb.box(1.1, 2.0, 0.16, M(0x2a211c), hx + Math.sin(yaw) * (d * 0.5 + 0.06), y + 1.0, hz + Math.cos(yaw) * (d * 0.5 + 0.06), { rot: [0, yaw, 0] });
          addCollider(hx, hz, Math.max(w, d) * 0.62, y, h + 1);
        }
        campfire(x + 2, z + 1, y, 1.1);
        crate(x - 5, z - 4, y, 1.15, COL.wood, 0.4);
        crate(x - 3.4, z - 5.3, y, 0.85, COL.steelRust, 0.9);
        flag(x + 6, y + 7.0, z + 6, 0xd97a3a, 1.0, 0.4);
        pole(x + 6, z + 6, 7.0, COL.woodDark, y);
        signpost(x - 7, z + 4, y, s.cn, 0.4);
      } else if (t === 'geyser') {
        // 间歇泉群：石环 + 蒸汽柱
        rockPile(x + 1, z - 1, y, seedN, 9, 11, 0.95, 0x5f5a52);
        mb.cyl(2.6, 3.4, 1.2, M(0x2a3438, { rough: 0.8 }), x, y + 0.55, z, { seg: 9 });
        mb.cyl(1.5, 2.0, 0.9, M(0x58b0a8, { emissive: 0x2a7a72, ei: 0.8, rough: 0.15, metal: 0.1, env: 1.5 }), x, y + 1.1, z, { seg: 10 });
        for (let i = 0; i < 3; i++) {
          const g = halo(x + (i - 1) * 2.2, y + 5 + i * 3.4, z - 1 + i, 8 + i * 3, 0xe6f0f2, 0.2);
          updaters.push((dt, tt) => { g.material.opacity = 0.12 + 0.08 * Math.sin(tt * 0.9 + i * 1.7); g.position.y = y + 4.5 + i * 3.2 + Math.sin(tt * 0.45 + i) * 1.2; });
        }
        lightSources.push({ x, y: y + 3, z, color: 0xbfe8e2, intensity: 10, distance: 28, phase: 0.7, kind: 'mist', lit: true });
        elsePole(x, z, y);
      } else if (t === 'hotspring') {
        // 温泉：碧色水池 + 岩石围边 + 木栈板
        const px = x - 10, pz = z + 2;
        mb.cyl(6.4, 7.0, 1.0, M(0x4a433a, { flat: true, rough: 0.95 }), px, y + 0.15, pz, { seg: 12 });
        mb.cyl(5.5, 5.8, 0.5, M(0x3f9a86, { emissive: 0x1e5a52, ei: 0.55, rough: 0.12, metal: 0.12, env: 1.7 }), px, y + 0.68, pz, { seg: 14 });
        rockPile(px - 4, pz + 3, y, seedN + 2, 6, 8, 1.05, 0x5c5146);
        const g = halo(px, y + 2.6, pz, 8.5, 0xe8f2f2, 0.2);
        updaters.push((dt, tt) => { g.material.opacity = 0.14 + 0.08 * Math.sin(tt * 1.1); });
        addCollider(px, pz, 6.6, y, 1.2);
        tent(x + 11, z - 6, y, 0.4, 0x9a5a34, 0.9);
        campfire(x + 9, z + 5, y, 0.9);
        mb.box(4.8, 0.22, 2.0, M(COL.wood, { rough: 0.9 }), x + 2, y + 0.5, z + 4, { rot: [0, 0.2, 0] });
        signpost(x + 6, z - 2, y, s.cn, -0.3);
      } else if (t === 'outpost') {
        // 前哨站：小木屋 + 储罐 + 风向旗
        const hx = x + 11, hz = z + 6;
        mb.box(6.2, 3.8, 5.2, M(0x6f7f86, { rough: 0.9 }), hx, y + 1.9, hz, { rot: [0, 0.28, 0] });
        mb.box(7.0, 0.4, 6.0, M(0x3d4a52, { rough: 0.92 }), hx, y + 4.0, hz, { rot: [0.05, 0.28, 0.02] });
        mb.box(1.0, 1.9, 0.15, M(0x1b242a), hx - 2.4, y + 0.95, hz + 1.5, { rot: [0, 0.28, 0] });
        addCollider(hx, hz, 3.8, y, 4.4);
        mb.cyl(1.4, 1.4, 3.0, M(COL.steelRust, { rough: 0.7, metal: 0.35 }), x - 9, y + 1.5, z + 5, { seg: 10 });
        mb.cyl(1.46, 1.46, 0.25, M(COL.steelDark), x - 9, y + 3.05, z + 5, { seg: 10 });
        crate(x - 6, z + 1, y, 1.1, COL.wood, 0.5);
        crate(x + 2, z - 8, y, 0.9, 0x53614a, 0.2);
        pole(x + 5, z - 5, 5.8, COL.steelRust, y);
        flag(x + 5, y + 6.5, z - 5, COL.orange, 0.9, 0.5);
        lightSources.push({ x: hx, y: y + 3.2, z: hz, color: 0xffb06a, intensity: 14, distance: 34, phase: x * 0.03, kind: 'lamp', lit: true });
        halo(hx - 3.2, y + 3.2, hz + 1.6, 2.2, 0xffb06a, 0.45);
      } else {
        elsePole(x, z, y);
        rockPile(x + 8, z - 6, y, seedN, 4, 6, 1.8, COL.rock);
      }
    }
    function elsePole(x, z, y) {
      pole(x + 3, z - 3, 5.2, COL.steelRust, y);
      flag(x + 3, y + 5.9, z - 3, COL.orange, 0.85, 0.4);
      signpost(x - 5, z - 2, y, '', 0.2);
    }
    function relayMast(x, z, y) {
      const mx = x + 6, mz = z - 5;
      const top = pole(mx, mz, 8.6, COL.steelRust, y);
      mb.cyl(0.1, 0.14, 1.6, M(COL.steel, { metal: 0.5 }), mx, top + 0.8, mz, { seg: 6 });
      mb.sphere(0.38, M(0xffb060, { emissive: 0xff7a2a, ei: 2.8, rough: 0.35 }), mx, top + 1.7, mz, { wSeg: 8, hSeg: 6 });
      const gl = halo(mx, top + 1.7, mz, 3.4, 0xffa45a, 0.4);
      lightSources.push({ x: mx, y: top + 1.7, z: mz, color: 0xff9a55, intensity: 13, distance: 36, phase: x * 0.021, kind: 'lamp', lit: true });
      updaters.push((dt, t) => { gl.material.opacity = 0.3 + 0.18 * Math.sin(t * 2.4 + x * 0.1); });
    }

    // ---------- 冰原信标 ----------
    for (const b of pack.beacons) {
      const y = b.baseY ?? field.groundHeight(b.x, b.z);
      const topY = latticeTower(b.x, b.z, y, 11, 2.4, COL.steelRust);
      mb.cyl(0.12, 0.2, 3.6, M(COL.steel, { metal: 0.55 }), b.x, topY + 1.8, b.z, { seg: 6 });
      mb.sphere(0.52, M(0xffa24a, { emissive: 0xff7a2a, ei: 2.8, rough: 0.35 }), b.x, topY + 3.7, b.z, { wSeg: 10, hSeg: 7 });
      const glow = halo(b.x, topY + 3.7, b.z, 5.2, 0xffa45a, 0.0);
      mb.box(4.2, 0.16, 2.4, M(0x22324a, { rough: 0.3, metal: 0.4 }), b.x + 5.4, y + 1.9, b.z - 2.2, { rot: [0, 0.4, -0.3] });
      // 光柱：点亮后可见
      const beamGeo = new CylinderGeometry(0.55, 2.4, 70, 12, 1, true);
      const beamMat = new MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
      const beam = new Mesh(beamGeo, beamMat);
      beam.position.set(b.x, topY + 36, b.z);
      beam.visible = false;
      root.add(beam);
      const fl = flag(b.x + 1.2, topY + 5.2, b.z, COL.orange, 0.95, 0.6);
      const src = { x: b.x, y: topY + 3.7, z: b.z, color: 0xffa45a, intensity: 0, distance: 60, phase: b.index * 1.7, kind: 'beacon', lit: false, beaconId: b.id };
      lightSources.push(src);
      const obj = {
        def: b, topY, beam, glow, source: src, lit: false, group: null,
        setLit(on) {
          obj.lit = !!on;
          beam.visible = !!on;
          glow.material.opacity = on ? 0.85 : 0.22;
          src.intensity = on ? 34 : 5;
          src.lit = true;
          glow.scale.setScalar(on ? 7.2 : 4.2);
        },
      };
      obj.setLit(false);
      updaters.push((dt, t) => {
        if (!obj.lit) return;
        beam.material.opacity = 0.12 + 0.07 * Math.sin(t * 2.1 + b.index);
        beam.rotation.y = t * 0.35;
      });
      beaconObjs.set(b.id, obj);
    }

    // ---------- 植被（实例化） ----------
    const treeStats = { count: 0 };
    try {
      if (look.scatter === 'trees') scatterAutumnTrees(); else scatterPolarGrass();
    } catch (err) {
      console.warn('[expedition] flora failed', err);
    }
    function scatterAutumnTrees() {
      const N = quality === 'low' ? 640 : 1320;
      const b = pack.bounds;
      const rng = FHX.rng(pack.seed + 555);
      const place = (list, count, opts) => {
        let g = 0;
        while (list.length < count && g++ < count * 8) {
          const x = L(b.x0 + 60, b.x1 - 60, rng()), z = L(b.z0 + 60, b.z1 - 60, rng());
          const dens = FHX.fbm(x * 0.004, z * 0.004, pack.seed + 31, 3);
          if (dens < 0.46 && rng() > 0.05) continue;
          if (field.nearestRoad(x, z).d < (opts.road ?? 10)) continue;
          if (field.nearestSite(x, z).d < (opts.site ?? 26)) continue;
          if (field.nearestWaterDist(x, z) < (opts.water ?? 3)) continue;
          const y = field.groundHeight(x, z);
          if (y > 62) continue;
          if (field.slopeAt(x, z) > 0.55) continue;
          list.push(Object.assign({ x, y, z, s: 0.7 + rng() * 0.8, rot: rng() * 6.28, lean: (rng() - 0.5) * 0.12, hue: rng(), r2: rng() }, opts.style ? opts.style(rng) : {}));
        }
      };
      const specs = [];
      place(specs, N, {
        style: (r) => {
          const v = r();
          return { kind: v < 0.5 ? 0 : v < 0.86 ? 1 : 2 };
        },
      });
      const shrubs = [];
      place(shrubs, quality === 'low' ? 160 : 330, { road: 7, site: 18, water: 2 });
      treeStats.count = specs.length + shrubs.length;
      const trunkMat = makeFoliageMat(WL.treeTrunk, { rough: 0.86 });
      foliageMats.trunk = trunkMat;
      const colors = WL.treeColors;
      const canopyMats = colors.map((c) => makeFoliageMat(c, { rough: 0.9, flat: true }));
      foliageMats.tree = canopyMats;
      const coniferColors = WL.coniferColors || [0x3f5738, 0x4a6340, 0x566b3f];
      const coniferMats = coniferColors.map((c) => makeFoliageMat(c, { rough: 0.92, flat: true }));
      foliageMats.conifer = coniferMats;
      const trunkGeo = new CylinderGeometry(0.14, 0.26, 1, 5);
      const canopyGeo = new IcosahedronGeometry(1, 1);
      const lobeGeo = new IcosahedronGeometry(1, 0);
      const coneGeo = new ConeGeometry(1, 1, 6);
      for (const s of specs) {
        if (s.kind === 2) {
          // 针叶树：深绿三角锥，给暖色河谷补深色剪影
          const th = 6.4 * s.s;
          mb.add(trunkGeo, trunkMat, { pos: [s.x, s.y - 0.15 + th * 0.22, s.z], rot: [s.lean, s.rot, s.lean * 0.5], scale: [s.s * 0.9, th * 0.45, s.s * 0.9] });
          const ci = Math.floor(s.hue * coniferMats.length) % coniferMats.length;
          for (let k = 0; k < 3; k++) {
            const t = k / 2;
            const rr = (2.15 - t * 1.15) * s.s;
            const hh = (3.0 - t * 0.9) * s.s;
            mb.add(coneGeo, coniferMats[(ci + (k % 2)) % coniferMats.length], {
              pos: [s.x, s.y + th * (0.42 + t * 0.3) + hh * 0.45, s.z],
              rot: [s.lean, s.rot + k * 0.7, s.lean * 0.6],
              scale: [rr, hh, rr],
            });
          }
          continue;
        }
        const th = (s.kind === 0 ? 7.2 : 4.6) * s.s;
        const w = s.s * (s.kind === 0 ? 0.92 : 0.78);
        mb.add(trunkGeo, trunkMat, { pos: [s.x, s.y - 0.15 + th / 2, s.z], rot: [s.lean, s.rot, s.lean * 0.6], scale: [w, th, w] });
        const cr = (s.kind === 0 ? 2.45 : 1.85) * s.s;
        const ci = Math.floor(s.hue * colors.length) % colors.length;
        const topY = s.y + th * (s.kind === 0 ? 0.92 : 0.86);
        mb.add(canopyGeo, canopyMats[ci], {
          pos: [s.x + Math.sin(s.rot) * 0.22, topY, s.z],
          rot: [s.lean, s.rot, s.lean],
          scale: [cr * 1.04, cr * (s.kind === 0 ? 1.28 : 0.96), cr],
        });
        const lobes = [
          { ox: -Math.sin(s.rot) * 0.34 - Math.cos(s.rot) * 0.55, oz: Math.cos(s.rot) * 0.3 - Math.sin(s.rot) * 0.55, y: th * 1.08, k: 0.72, c: 2 },
          { ox: Math.cos(s.rot) * 0.62 + Math.sin(s.rot) * 0.18, oz: Math.sin(s.rot) * 0.62 - Math.cos(s.rot) * 0.28, y: th * 0.86, k: 0.62, c: 1 },
          { ox: Math.sin(s.rot) * 0.55 - Math.cos(s.rot) * 0.12, oz: -Math.cos(s.rot) * 0.5 - Math.sin(s.rot) * 0.34, y: th * 1.18, k: 0.52, c: 3 },
        ];
        const nL = s.r2 > 0.45 ? 3 : 2;
        for (let li = 0; li < nL; li++) {
          const l = lobes[li];
          mb.add(lobeGeo, canopyMats[(ci + l.c) % colors.length], {
            pos: [s.x + l.ox * s.s, s.y + l.y, s.z + l.oz * s.s],
            rot: [s.lean, s.rot + li, s.lean],
            scale: [cr * l.k, cr * l.k * 0.9, cr * l.k * 0.95],
          });
        }
      }
      for (const sh of shrubs) {
        const ci = Math.floor(sh.hue * colors.length) % colors.length;
        const r = (0.75 + sh.r2 * 0.7) * sh.s;
        mb.add(lobeGeo, canopyMats[ci], { pos: [sh.x, sh.y + r * 0.35, sh.z], rot: [0.2, sh.rot, 0.1], scale: [r * 1.5, r * 0.75, r * 1.3] });
        mb.add(lobeGeo, canopyMats[(ci + 2) % colors.length], { pos: [sh.x + r * 0.8, sh.y + r * 0.25, sh.z + r * 0.4], rot: [0.1, sh.rot * 1.3, -0.1], scale: [r * 0.95, r * 0.55, r * 0.9] });
      }
    }
    function scatterPolarGrass() {
      const spots = [];
      const rng = FHX.rng(pack.seed + 777);
      const target = quality === 'low' ? 820 : 2000;
      const b = pack.bounds;
      let guard = 0;
      while (spots.length < target && guard++ < target * 12) {
        const x = L(b.x0 + 60, b.x1 - 60, rng()), z = L(b.z0 + 60, b.z1 - 60, rng());
        const r = field.regionAt(x, z);
        if (!r) continue;
        const rBiome = r.biome;
        if (field.nearestRoad(x, z).d < 8 || field.nearestSite(x, z).d < 14) continue;
        const warm = FHX.fbm(x * 0.006, z * 0.006, pack.seed + 61, 3);
        const nearCamp = field.nearestSite(x, z).d < 90;
        const bias = rBiome === 'plains' || rBiome === 'geothermal' ? 0.62 : rBiome === 'lake' || rBiome === 'fjord' ? 0.56 : 0.5;
        if (!nearCamp && warm < bias) continue;
        if (field.slopeAt(x, z) > 0.32) continue;
        const surf = field.surfaceAt(x, z);
        if (surf === 'ice' || surf === 'rock') continue;
        if ((rBiome === 'plains' || rBiome === 'geothermal') && surf === 'gravel' && rng() < 0.55) continue;
        spots.push({ x, y: field.groundHeight(x, z), z, s: 0.5 + rng() * 0.78, rot: rng() * 6.28, hue: rng() });
      }
      treeStats.count = spots.length;
      const geo = new ConeGeometry(0.32, 1.0, 5);
      const colors = WL.grassColors;
      const mats = colors.map((c) => makeFoliageMat(c, { rough: 0.95, flat: true }));
      foliageMats.grass = mats;
      for (const s of spots) {
        const mi = Math.floor(s.hue * colors.length) % colors.length;
        mb.add(geo, mats[mi], { pos: [s.x, s.y - 0.08 + 0.375 * s.s, s.z], rot: [0.1, s.rot, 0.15], scale: [s.s * 1.25, 0.75 * s.s, s.s * 1.25] });
        mb.add(geo, mats[(mi + 1) % colors.length], { pos: [s.x + 0.32 * s.s, s.y - 0.06 + 0.25 * s.s, s.z + 0.12 * s.s], rot: [0.1, s.rot, 0.15], scale: [s.s * 0.9, 0.5 * s.s, s.s * 0.9] });
      }
    }

    // 合并所有静态几何体
    mb.finalize(root, { name: 'expedition-static', castShadow: true, receiveShadow: true });

    // 接入原版六个地标（仅白境冰原的冻原区）：冻船、营地、观测站、冰拱、风蚀冰脊、蓝冰
    let original = null;
    if (look.reuseOriginal && opts.reuseOriginal !== false) {
      try {
        original = buildWorld(scene, terrain, textures, { quality });
        if (original && original.colliders) {
          for (const c of original.colliders) {
            if (c.gate) continue;
            colliders.push(c);
            colliders[colliders.length - 1].fixed = true;
          }
        }
      } catch (err) {
        console.warn('[expedition] original tundra landmarks failed', err);
      }
    }

    // ---------- 固定点光源池 ----------
    const POOL = 5;
    const lightPool = [];
    for (let i = 0; i < POOL; i++) {
      const pl = new PointLight(0xffaa66, 0, 40, 2);
      pl.castShadow = false;
      root.add(pl);
      lightPool.push(pl);
    }

    const world = {
      root, group: root, colliders, lightSources, bridgeObjs, beaconObjs, treeStats, original,
      setSeason(tokens) {
        if (!tokens) return;
        const w = tokens.world || {};
        const recolor = (arr, list) => {
          if (!arr || !arr.length || !list || !list.length) return;
          for (let i = 0; i < arr.length; i++) {
            const hex = list[i % list.length];
            if (hex != null) arr[i].color.setHex(hex);
          }
        };
        recolor(foliageMats.tree, w.treeColors);
        recolor(foliageMats.conifer, w.coniferColors);
        recolor(foliageMats.grass, w.grassColors);
        if (foliageMats.trunk && w.treeTrunk != null) foliageMats.trunk.color.setHex(w.treeTrunk);
        if (waterBaseRef && tokens.water) {
          waterBaseRef.deep.setHex(tokens.water.deep);
          waterBaseRef.shallow.setHex(tokens.water.shallow);
          waterBaseRef.top.setHex(tokens.water.skyTop);
          waterBaseRef.horizon.setHex(tokens.water.skyHorizon);
        }
      },
      setBeaconLit(id, on) {
        const b = beaconObjs.get(id);
        if (b) b.setLit(on);
      },
      update(dt, t, vehicle) {
        for (let i = 0; i < updaters.length; i++) {
          try { updaters[i](dt, t); } catch {}
        }
        if (original && original.update) original.update(dt, t, camera);
        // 旗帜飘动
        for (let i = 0; i < flags.length; i++) {
          const f = flags[i], p = f.userData.phase;
          f.rotation.y = f.userData.baseY + Math.sin(t * 2.7 + p) * 0.24 + Math.sin(t * 6.4 + p * 1.7) * 0.08;
          f.rotation.z = Math.sin(t * 2.1 + p) * 0.08;
        }
        // 给最近的灯源分配固定池，避免 Three.js 增删灯引起着色器重编译
        const px = vehicle ? vehicle.x : 0, pz = vehicle ? vehicle.z : 0;
        const py = vehicle ? vehicle.y : 0;
        const cand = lightSources.filter((s) => s.lit && s.intensity > 0);
        cand.sort((a, b) => (Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)));
        for (let i = 0; i < POOL; i++) {
          const pl = lightPool[i], s = cand[i];
          if (!s) {
            pl.intensity = 0;
            continue;
          }
          pl.position.set(s.x, s.y, s.z);
          pl.color.setHex(s.color);
          pl.distance = s.distance;
          const dist = Math.hypot(s.x - px, s.y - py, s.z - pz);
          const atten = 1 - FHX.smoothstep(s.distance * 0.7, s.distance * 1.25, dist);
          const flick = s.kind === 'fire' ? 0.84 + Math.sin(t * 13 + s.phase) * 0.1 + Math.sin(t * 29 + s.phase * 2) * 0.06 : 0.94 + Math.sin(t * 1.7 + s.phase) * 0.06;
          const boost = FHX.rt?.nightBoost || 1;
          pl.intensity = s.intensity * atten * flick * boost;
        }
      },
      dispose() {
        scene.remove(root);
        if (original?.ctx?.M) {
          for (const k of Object.keys(original.ctx.M)) {
            const m = original.ctx.M[k];
            if (m && m.dispose) m.dispose();
          }
        }
      },
    };
    return world;
  };
})();
