// [游戏代码] 地标与世界组装
function createWorldMaterials() {
  let r = {};
  return (
    (r.snow = new MeshStandardMaterial({
      name: "site-snow",
      color: 15134196,
      roughness: 0.86,
      metalness: 0,
      envMapIntensity: 0.75,
    })),
    (r.snowBlue = new MeshStandardMaterial({
      name: "site-snow-blue",
      color: 12376292,
      roughness: 0.72,
      metalness: 0,
      envMapIntensity: 0.85,
    })),
    (r.ice = new MeshPhysicalMaterial({
      name: "site-ice",
      color: 8835039,
      roughness: 0.18,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
      flatShading: !0,
    })),
    (r.iceLight = new MeshPhysicalMaterial({
      name: "site-ice-light",
      color: 13102837,
      roughness: 0.12,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
      flatShading: !0,
    })),
    (r.iceClear = new MeshPhysicalMaterial({
      name: "site-ice-clear",
      color: 9163490,
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
      flatShading: !0,
      transparent: !0,
      opacity: 0.78,
      depthWrite: !0,
    })),
    (r.iceArch = new MeshPhysicalMaterial({
      name: "site-ice-arch",
      color: 7060689,
      roughness: 0.17,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
      flatShading: !0,
      transparent: !0,
      opacity: 0.9,
      depthWrite: !0,
      emissive: 733504,
      emissiveIntensity: 0.35,
    })),
    (r.iceChunk = new MeshStandardMaterial({
      name: "site-ice-chunk",
      color: 7322573,
      roughness: 0.28,
      metalness: 0,
      envMapIntensity: 1,
      flatShading: !0,
    })),
    (r.rock = new MeshStandardMaterial({
      name: "site-rock",
      color: 2370095,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: !0,
    })),
    (r.hull = new MeshStandardMaterial({
      name: "ship-hull",
      color: 1844784,
      roughness: 0.52,
      metalness: 0.55,
      envMapIntensity: 0.8,
    })),
    (r.hullRed = new MeshStandardMaterial({
      name: "ship-red",
      color: 8069400,
      roughness: 0.56,
      metalness: 0.35,
      envMapIntensity: 0.8,
    })),
    (r.hullRust = new MeshStandardMaterial({
      name: "ship-rust",
      color: 5909278,
      roughness: 0.78,
      metalness: 0.25,
    })),
    (r.shipWhite = new MeshStandardMaterial({
      name: "ship-white",
      color: 13947076,
      roughness: 0.52,
      metalness: 0.12,
      envMapIntensity: 0.85,
    })),
    (r.shipCream = new MeshStandardMaterial({
      name: "ship-cream",
      color: 12367269,
      roughness: 0.6,
      metalness: 0.06,
    })),
    (r.deck = new MeshStandardMaterial({
      name: "ship-deck",
      color: 4934212,
      roughness: 0.86,
      metalness: 0.1,
    })),
    (r.shipOrange = new MeshStandardMaterial({
      name: "ship-orange",
      color: 13851678,
      roughness: 0.56,
      metalness: 0.18,
      envMapIntensity: 0.9,
    })),
    (r.shipOrange.side = DoubleSide),
    (r.craneYellow = new MeshStandardMaterial({
      name: "crane-yellow",
      color: 13209125,
      roughness: 0.58,
      metalness: 0.22,
    })),
    (r.shipSteel = new MeshStandardMaterial({
      name: "ship-steel",
      color: 6252655,
      roughness: 0.42,
      metalness: 0.85,
      envMapIntensity: 0.9,
    })),
    (r.rail = new MeshStandardMaterial({
      name: "rail",
      color: 9080200,
      roughness: 0.6,
      metalness: 0.6,
    })),
    (r.wood = new MeshStandardMaterial({
      name: "site-wood",
      color: 7296056,
      roughness: 0.86,
      metalness: 0,
    })),
    (r.rope = new MeshStandardMaterial({
      name: "rope",
      color: 3287842,
      roughness: 0.92,
      metalness: 0,
    })),
    (r.pipe = new MeshStandardMaterial({
      name: "pipe",
      color: 3949127,
      roughness: 0.62,
      metalness: 0.6,
    })),
    (r.black = new MeshStandardMaterial({
      name: "site-black",
      color: 1316891,
      roughness: 0.7,
      metalness: 0.25,
    })),
    (r.tentOrange = new MeshStandardMaterial({
      name: "tent-orange",
      color: 14507807,
      roughness: 0.8,
      metalness: 0,
      side: DoubleSide,
    })),
    (r.tentYellow = new MeshStandardMaterial({
      name: "tent-yellow",
      color: 14260781,
      roughness: 0.8,
      metalness: 0,
      side: DoubleSide,
    })),
    (r.tentRed = new MeshStandardMaterial({
      name: "tent-red",
      color: 12141601,
      roughness: 0.82,
      metalness: 0,
      side: DoubleSide,
    })),
    (r.tentDark = new MeshStandardMaterial({
      name: "tent-door",
      color: 1578258,
      roughness: 0.9,
      metalness: 0,
    })),
    (r.tentGlow = new MeshStandardMaterial({
      name: "tent-glow",
      color: 2628112,
      roughness: 0.7,
      metalness: 0,
      emissive: 16749638,
      emissiveIntensity: 1.6,
      side: DoubleSide,
    })),
    (r.metalWhite = new MeshStandardMaterial({
      name: "metal-white",
      color: 14211282,
      roughness: 0.46,
      metalness: 0.35,
      envMapIntensity: 0.8,
    })),
    (r.metalWhite.side = DoubleSide),
    (r.metalRed = new MeshStandardMaterial({
      name: "metal-red",
      color: 12733217,
      roughness: 0.5,
      metalness: 0.3,
      envMapIntensity: 0.8,
    })),
    (r.metalGalv = new MeshStandardMaterial({
      name: "metal-galv",
      color: 9279389,
      roughness: 0.38,
      metalness: 0.92,
      envMapIntensity: 1,
    })),
    (r.hut = new MeshStandardMaterial({
      name: "hut-orange",
      color: 12408103,
      roughness: 0.68,
      metalness: 0.12,
    })),
    (r.hutRoof = new MeshStandardMaterial({
      name: "hut-roof",
      color: 3157290,
      roughness: 0.8,
      metalness: 0.2,
    })),
    (r.canvas = new MeshStandardMaterial({
      name: "tarp",
      color: 14010792,
      roughness: 0.9,
      metalness: 0,
    })),
    (r.canvasGreen = new MeshStandardMaterial({
      name: "tarp-green",
      color: 5858381,
      roughness: 0.9,
      metalness: 0,
    })),
    (r.container = new MeshStandardMaterial({
      name: "container-blue",
      color: 2179926,
      roughness: 0.62,
      metalness: 0.35,
    })),
    (r.containerRed = new MeshStandardMaterial({
      name: "container-red",
      color: 8334621,
      roughness: 0.68,
      metalness: 0.3,
    })),
    (r.solar = new MeshStandardMaterial({
      name: "site-solar",
      color: 726562,
      roughness: 0.25,
      metalness: 0.55,
      envMapIntensity: 1,
    })),
    (r.solarLine = new MeshStandardMaterial({
      name: "site-solar-line",
      color: 5532540,
      roughness: 0.35,
      metalness: 0.6,
    })),
    (r.tentPole = new MeshStandardMaterial({
      name: "pole",
      color: 9146773,
      roughness: 0.45,
      metalness: 0.8,
    })),
    (r.pole = r.tentPole),
    (r.lampWarm = new MeshBasicMaterial({
      name: "site-lamp-warm",
      color: new Color(4.4, 3.3, 2),
    })),
    (r.lampWarm.userData.noShadow = !0),
    (r.lampRed = new MeshBasicMaterial({
      name: "site-lamp-red",
      color: new Color(5, 0.3, 0.15),
    })),
    (r.lampRed.userData.noShadow = !0),
    (r.lampAmber = new MeshBasicMaterial({
      name: "site-lamp-amber",
      color: new Color(4, 1.7, 0.25),
    })),
    (r.lampAmber.userData.noShadow = !0),
    (r.flame = new MeshBasicMaterial({
      name: "flame",
      color: new Color(4.2, 1.6, 0.3),
      transparent: !0,
      opacity: 0.95,
    })),
    (r.flame.userData.noShadow = !0),
    (r.flameCore = new MeshBasicMaterial({
      name: "flame-core",
      color: new Color(6, 3.8, 1.2),
      transparent: !0,
      opacity: 1,
    })),
    (r.flameCore.userData.noShadow = !0),
    r
  );
}
var worldTmpVec = new Vector3();
function offsetByYaw(r, e, t) {
  let n = Math.cos(r.yaw),
    i = Math.sin(r.yaw);
  return {
    x: r.x + n * e + i * t,
    z: r.z - i * e + n * t,
  };
}
function addSnowDrift(r, e, t, n, i = 1.5, s = 1.4, a = 0.35, o = 1, c = 0, l = e.snow) {
  r.sphere(i, l, t, c + i * a * 0.45, n, {
    scale: [s, a, o],
    wSeg: 12,
    hSeg: 6,
  });
}
var poleGeometry = new CylinderGeometry(0.35, 1, 1, 5, 1, !1),
  rockGeometry = new IcosahedronGeometry(1, 0),
  crateGeometry = new BoxGeometry(1, 1, 1);
function addPole(r, e, t, n, i, s, a, o = 0, c = 0, l = 0, h = 0) {
  r.add(poleGeometry, e, {
    pos: [t, h + s * 0.42, n],
    rot: [o, l, c],
    scale: [i, s, a],
  });
}
function addRock(r, e, t, n, i, s, a, o = 0, c = 0, l = 0, h = 0) {
  r.add(rockGeometry, e, {
    pos: [t, h + s * 0.42, n],
    rot: [o, c, l],
    scale: [i, s, a],
  });
}
function makePennantGeometry(r = 1, e = 0.36) {
  let t = new BufferGeometry(),
    n = new Float32Array([0, 0.1, 0, -r, 0.06, 0.04, -r * 0.93, -e * 0.55, 0.02, -r * 0.12, -e * 0.35, 0]);
  return (
    t.setAttribute("position", new BufferAttribute(n, 3)),
    t.setIndex([0, 1, 2, 0, 2, 3]),
    t.computeVertexNormals(),
    t
  );
}
var pennantGeometries = {
  wide: makePennantGeometry(1.15, 0.38),
  long: makePennantGeometry(1.5, 0.32),
  small: makePennantGeometry(0.72, 0.28),
};
function addFlagpole(r, e, t, n, i = 5, s = 0, a = "wide", o = e.shipOrange, c = e.metalWhite, l = 0) {
  (r.cyl(0.035, 0.05, i, c, t, s + i / 2, n, {
    seg: 8,
  }),
    r.sphere(0.075, e.metalGalv, t, s + i + 0.03, n, {
      wSeg: 8,
      hSeg: 6,
    }),
    r.add(pennantGeometries[a], o, {
      pos: [t, s + i - 0.12, n],
      rot: [0, l, 0],
    }),
    r.cyl(0.1, 0.16, 0.25, e.rock, t, s + 0.1, n, {
      seg: 8,
    }));
}
function addRockCluster(r, e, t, n, i = 1, s = 0) {
  (addRock(r, e.rock, t, n, 0.7 * i, 0.55 * i, 0.65 * i, 0.1, 0.4, 0.1, s),
    addRock(r, e.rock, t + 0.08 * i, n - 0.05 * i, 0.5 * i, 0.5 * i, 0.45 * i, 0.2, 1.2, 0.1, s + 0.42 * i),
    addSnowDrift(r, e, t, n, 0.6 * i, 1.2, 0.25, 1, s + 0.8 * i));
}
function makeIcePoolAlphaTexture(r = 3) {
  let { canvas: e, ctx: t } = makeCanvas(512, 512),
    n = makeRng(r);
  ((t.fillStyle = "#000"), t.fillRect(0, 0, 512, 512));
  let i = t.getImageData(0, 0, 512, 512),
    s = i.data,
    a = 5,
    o = [n() * TAU, n() * TAU, n() * TAU, n() * TAU];
  for (let l = 0; l < 512; l++)
    for (let h = 0; h < 512; h++) {
      let d = (h / 511) * 2 - 1,
        p = (l / 511) * 2 - 1,
        u = Math.sqrt(d * d + p * p),
        f = Math.atan2(p, d),
        x = 0.86 + 0.08 * Math.sin(f * 3 + o[0]) + 0.05 * Math.sin(f * 7 + o[1]) + 0.03 * Math.sin(f * 13 + o[2]),
        g = 1 - clamp((u - x * 0.72) / (0.28 * x)),
        m = Math.pow(Math.max(0, Math.sin(d * 5.1 + 1.3) * Math.sin(p * 4.7 - 0.7)), 6) * 0.35;
      ((g = clamp(g * (0.88 + 0.12 * Math.sin(f * 5 + o[3])) - m * (u > 0.3 ? 1 : 0))), (g = Math.pow(g, 1.4)));
      let y = (l * 512 + h) * 4;
      ((s[y] = s[y + 1] = s[y + 2] = 255), (s[y + 3] = Math.round(g * 255)));
    }
  t.putImageData(i, 0, 0);
  let c = canvasTexture(e, {
    srgb: !1,
  });
  return ((c.wrapS = c.wrapT = ClampToEdgeWrapping), c);
}
function addIcePool(r, e, t, n, { radius: i = 24, texScale: s = 2.8, seed: a = 3, groupY: o = 0 } = {}) {
  let l = new Float32Array(2187),
    h = new Float32Array(729 * 2),
    d = new Float32Array(729 * 2),
    p = [],
    u = Math.cos(t.yaw),
    f = Math.sin(t.yaw);
  for (let v = 0; v <= 26; v++)
    for (let _ = 0; _ <= 26; _++) {
      let b = (_ / 26) * 2 - 1,
        S = (v / 26) * 2 - 1,
        M = b * i,
        w = S * i,
        C = t.x + u * M + f * w,
        D = t.z - f * M + u * w,
        N = v * 27 + _;
      ((l[N * 3] = M),
        (l[N * 3 + 1] = e.heightAt(C, D) - o + 0.035),
        (l[N * 3 + 2] = w),
        (h[N * 2] = (b * 0.5 + 0.5) * s),
        (h[N * 2 + 1] = (S * 0.5 + 0.5) * s),
        (d[N * 2] = b * 0.5 + 0.5),
        (d[N * 2 + 1] = S * 0.5 + 0.5));
    }
  for (let v = 0; v < 26; v++)
    for (let _ = 0; _ < 26; _++) {
      let b = v * 27 + _,
        S = b + 1,
        M = b + 27,
        w = M + 1;
      p.push(b, M, S, S, M, w);
    }
  let x = new BufferGeometry();
  (x.setAttribute("position", new BufferAttribute(l, 3)),
    x.setAttribute("uv", new BufferAttribute(h, 2)),
    x.setAttribute("uv1", new BufferAttribute(d, 2)),
    x.setIndex(p),
    x.computeVertexNormals(),
    (x.boundingSphere = new Sphere(new Vector3(), i * 2)));
  let g = makeIcePoolAlphaTexture(a);
  g.channel = 1;
  let m = new MeshStandardMaterial({
    name: "ice-pool",
    map: n.textures.iceDiffuse,
    normalMap: n.textures.iceNormal,
    roughnessMap: n.textures.iceRough,
    alphaMap: g,
    roughness: 0.42,
    metalness: 0,
    color: 14020340,
    envMapIntensity: 1.15,
    transparent: !0,
    opacity: 0.96,
    depthWrite: !1,
    polygonOffset: !0,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.alphaMap.channel = 1;
  let y = new Mesh(x, m);
  return ((y.receiveShadow = !0), (y.renderOrder = 1), r.add(y), n.icePatches.push(y), y);
}
function buildWindRidge(r, e, t) {
  let { M: n } = r,
    i = new MeshBuilder(),
    s = makeRng(101);
  for (let a = 0; a < 16; a++) {
    let o = -17 + a * 2.25 + (s() - 0.5) * 1.2;
    addSnowDrift(
      i,
      n,
      o,
      (s() - 0.5) * 3.2,
      2.2 + s() * 1.1,
      1.3,
      0.24 + s() * 0.14,
      0.95 + s() * 0.4,
      -0.2,
      n.snowBlue
    );
  }
  for (let a = 0; a < 13; a++) {
    let o = -15 + a * 2.45 + (s() - 0.5) * 0.9,
      c = 0.55 + 0.45 * Math.sin(((a + 0.5) / 13) * Math.PI),
      l = (2 + s() * 3.3) * c + 1.1,
      h = 0.75 + s() * 0.9,
      d = 0.6 + s() * 0.9,
      p = (s() - 0.5) * 4.2 + Math.sin(a * 0.9) * 1.2;
    (addPole(
      i,
      a % 3 === 0 ? n.iceLight : n.ice,
      o,
      p,
      h,
      l,
      d,
      (s() - 0.5) * 0.55,
      (s() - 0.5) * 0.7 + (a % 2 ? 0.18 : -0.16),
      s() * TAU,
      -0.25
    ),
      a % 2 === 0 &&
        addPole(
          i,
          n.ice,
          o + 0.9,
          p - 1.5,
          h * 0.6,
          l * 0.55,
          d * 0.7,
          0.7 + s() * 0.4,
          -0.8 - s() * 0.3,
          s() * TAU,
          -0.1
        ));
  }
  (addPole(i, n.iceLight, -2.2, 1.2, 1.5, 6.2, 1.2, -0.16, 0.28, 0.5, -0.3),
    addPole(i, n.ice, 3.2, -0.8, 1.3, 5.3, 1.1, 0.22, -0.22, 2.1, -0.3),
    addPole(i, n.iceLight, -7, -1.6, 1.15, 4.8, 1, 0.25, 0.35, 1.2, -0.2));
  for (let a = 0; a < 34; a++) {
    let o = (s() - 0.5) * 34,
      c = (s() - 0.5) * 10 + (s() > 0.5 ? 2.4 : -2.4),
      l = 0.25 + s() * 0.75;
    addRock(
      i,
      s() > 0.55 ? n.iceChunk : n.ice,
      o,
      c,
      l * (0.7 + s() * 0.8),
      l * (0.5 + s() * 0.8),
      l * (0.7 + s() * 0.7),
      s() * 2,
      s() * TAU,
      s() * 2,
      -0.1
    );
  }
  for (let a = 0; a < 9; a++) {
    let o = -13 + s() * 26;
    addPole(
      i,
      n.iceLight,
      o,
      2.8 + s() * 2.2,
      0.28 + s() * 0.25,
      0.8 + s() * 1.3,
      0.28 + s() * 0.25,
      (s() - 0.5) * 0.3,
      (s() - 0.5) * 0.3,
      s() * TAU,
      0
    );
  }
  return (
    addFlagpole(i, n, -16.5, -3.4, 4.6, 0, "long", n.shipOrange, n.metalWhite, 0.3),
    addFlagpole(i, n, 16.2, 2.4, 3.9, 0, "small", n.shipOrange, n.metalWhite, 2.4),
    addRockCluster(i, n, 14.6, -3.5, 1),
    addRockCluster(i, n, -13.8, 4.2, 0.8),
    i.finalize(t, {
      name: "wind-ridge",
      castShadow: !0,
      receiveShadow: !0,
    }),
    r.addPennant(t, -16.5, 4.66, -3.4, 1.6, 0.5, 0.25, n.shipOrange),
    r.addPennant(t, 16.2, 3.98, 2.4, 1.1, 0.36, 2.5, n.shipOrange),
    {
      colliders: [
        {
          x: -9.5,
          z: 0.3,
          r: 4.4,
        },
        {
          x: -0.5,
          z: 0.2,
          r: 5,
        },
        {
          x: 9,
          z: 0,
          r: 4.4,
        },
      ],
    }
  );
}
function buildBlueIce(r, e, t) {
  let { M: n, terrain: i } = r;
  addIcePool(t, i, e, r, {
    radius: 27,
    texScale: 3.3,
    seed: 6,
    groupY: t.position.y,
  });
  let s = new MeshBuilder(),
    a = makeRng(202);
  (addPole(s, n.iceClear, 0, 1.2, 1.25, 5.9, 1.1, -0.08, 0.16, 0.3, -0.2),
    addPole(s, n.iceClear, 2.1, 0.2, 0.95, 4.9, 0.9, 0.2, -0.22, 1.2, -0.2),
    addPole(s, n.iceClear, -2.2, 0.4, 1, 4.5, 0.95, -0.24, 0.2, 2, -0.2),
    addPole(s, n.iceClear, 1.1, -1.2, 0.78, 3.4, 0.8, 0.35, 0.12, 0.7, -0.15),
    addPole(s, n.iceLight, -1, -1.9, 0.85, 3, 0.8, -0.25, -0.3, 1.5, -0.15),
    addPole(s, n.iceClear, -5.4, 2, 0.9, 4.2, 0.85, 0.14, 0.4, 0.5, -0.2),
    addPole(s, n.iceClear, -6.3, 1.2, 0.6, 2.6, 0.6, -0.2, 0.2, 1.8, -0.1),
    addPole(s, n.iceClear, 5, 2.6, 0.8, 3.7, 0.8, -0.15, -0.28, 2.6, -0.2),
    addPole(s, n.iceLight, 6.1, 1, 0.56, 2.2, 0.55, 0.3, 0.35, 0.9, -0.1),
    addPole(s, n.ice, -0.5, 5.4, 0.8, 3.2, 0.8, 0.18, -0.2, 1.1, -0.2),
    addPole(s, n.iceLight, 3.4, 5, 0.52, 2, 0.55, -0.2, 0.15, 2.2, -0.1));
  for (let o = 0; o < 26; o++) {
    let c = a() * TAU,
      l = 2 + a() * 7.2,
      h = 0.22 + a() * 0.65;
    addRock(
      s,
      a() > 0.4 ? n.ice : n.iceChunk,
      Math.cos(c) * l,
      Math.sin(c) * l + 1.4,
      h * (0.8 + a() * 0.6),
      h * (0.5 + a() * 0.7),
      h * (0.8 + a() * 0.5),
      a() * 2,
      a() * TAU,
      a() * 2,
      0
    );
  }
  for (let o = 0; o < 14; o++) {
    let c = a() * TAU,
      l = 3.2 + a() * 6;
    addSnowDrift(s, n, Math.cos(c) * l, Math.sin(c) * l + 1.2, 1.5 + a() * 1.2, 1.4, 0.22 + a() * 0.1, 1, 0);
  }
  {
    for (let l = 0; l < 3; l++) {
      let h = (l / 3) * TAU + 0.5;
      s.tube([5.4, 0.05, -3.7], [5.4 + Math.cos(h) * 0.55, 1.45, -3.7 + Math.sin(h) * 0.55], 0.028, n.black, 6);
    }
    (s.box(0.42, 0.3, 0.34, n.black, 5.4, 1.55, -3.7, {
      r: 0.04,
    }),
      s.cyl(0.11, 0.11, 0.2, n.pipe, 5.4, 1.55, -3.7 - 0.26, {
        rot: [Math.PI / 2, 0, 0],
        seg: 16,
      }),
      s.cyl(0.08, 0.08, 0.215, n.iceLight, 5.4, 1.55, -3.7 - 0.265, {
        rot: [Math.PI / 2, 0, 0],
        seg: 16,
      }),
      s.box(0.5, 0.34, 0.36, n.hut, 5.4 + 1.4, 0.18, -3.7 + 0.5, {
        r: 0.04,
      }));
  }
  return (
    addFlagpole(s, n, -8.6, -2.6, 4.6, 0, "long", n.shipOrange, n.metalWhite, 0.2),
    addFlagpole(s, n, 8.2, 4.3, 4, 0, "small", n.shipOrange, n.metalWhite, 2.2),
    addRockCluster(s, n, -7, 5.6, 0.9),
    s.finalize(t, {
      name: "blue-ice",
      castShadow: !0,
      receiveShadow: !0,
    }),
    r.addPennant(t, -8.6, 4.66, -2.6, 1.6, 0.5, 0.3, n.shipOrange),
    r.addPennant(t, 8.2, 4.08, 4.3, 1.1, 0.36, 2.3, n.shipOrange),
    {
      colliders: [
        {
          x: 0.2,
          z: 1,
          r: 3.2,
        },
        {
          x: -5.4,
          z: 1.8,
          r: 2.1,
        },
        {
          x: 5.2,
          z: 2.2,
          r: 1.9,
        },
        {
          x: 5.4,
          z: -3.7,
          r: 1.2,
        },
      ],
    }
  );
}
function addTent(r, e, { x: t, z: n, r: i, h: s, yaw: a, mat: o, glow: c = !0, doorDir: l = 0 }) {
  let { M: h } = r,
    d = new SphereGeometry(i, 26, 14, 0, TAU, 0, Math.PI / 2);
  e.add(d, o, {
    pos: [t, 0.02, n],
    scale: [1, s / i, 1],
    rot: [0, a, 0],
  });
  for (let b = 0; b < 7; b++) {
    let S = (b / 7) * TAU + 0.3;
    addSnowDrift(
      e,
      h,
      t + Math.cos(S) * i * 0.96,
      n + Math.sin(S) * i * 0.96,
      0.75 + (b % 3) * 0.18,
      1.25,
      0.28,
      0.9,
      0
    );
  }
  let p = Math.cos(l),
    u = Math.sin(l),
    f = t + p * i * 0.86,
    x = n + u * i * 0.86,
    g = Math.atan2(p, u),
    m = new Vector3(f, Math.min(s * 0.46, 1.05), x),
    y = new CircleGeometry(0.62, 18),
    v = new Mesh(y, h.tentGlow);
  (v.scale.set(0.82, 1.3, 1),
    v.position.copy(m),
    (v.rotation.y = g),
    v.position.add(new Vector3(p * 0.04, 0, u * 0.04)),
    r.extraMeshes.push(v));
  let _ = new TorusGeometry(0.7, 0.05, 6, 20);
  (e.add(_, h.black, {
    pos: [f + p * 0.02, Math.min(s * 0.46, 1.05), x + u * 0.02],
    rot: [0, g, 0],
    scale: [0.84, 1.28, 1],
  }),
    e.tube([t, s, n], [t + Math.cos(a + 0.6) * i * 1.65, 0.12, n + Math.sin(a + 0.6) * i * 1.65], 0.013, h.pole, 5),
    e.tube([t, s, n], [t + Math.cos(a + 2.6) * i * 1.6, 0.12, n + Math.sin(a + 2.6) * i * 1.6], 0.013, h.pole, 5),
    e.tube([t, s, n], [t + Math.cos(a - 1.1) * i * 1.6, 0.12, n + Math.sin(a - 1.1) * i * 1.6], 0.013, h.pole, 5),
    addSnowDrift(e, h, t, n, 0.55 * i, 1, 0.19, 1, s - 0.12));
}
function buildWreck(r, e, t) {
  let { M: n } = r,
    i = new MeshBuilder(),
    s = makeRng(404),
    a = [
      {
        x: -5.1,
        z: -2.5,
        r: 2.6,
        h: 2.65,
        yaw: 0.4,
        mat: n.tentOrange,
      },
      {
        x: 5,
        z: -1.7,
        r: 2.1,
        h: 2.2,
        yaw: 1.8,
        mat: n.tentYellow,
      },
      {
        x: 1,
        z: 5.7,
        r: 1.85,
        h: 1.95,
        yaw: 2.8,
        mat: n.tentOrange,
      },
      {
        x: -4.4,
        z: 4.8,
        r: 1.65,
        h: 1.75,
        yaw: 0.8,
        mat: n.tentRed,
      },
    ];
  for (let M of a)
    addTent(r, i, {
      ...M,
      doorDir: Math.atan2(-M.x, -M.z),
    });
  let o = 0.05;
  for (let M = 0; M < 9; M++) {
    let w = (M / 9) * TAU;
    addRock(i, n.rock, Math.cos(w) * 1, Math.sin(w) * 1, 0.24 + s() * 0.08, 0.22, 0.26, 0.2, w, 0.1, o);
  }
  for (let M = 0; M < 4; M++) {
    let w = (M / 4) * TAU + 0.4;
    i.tube(
      [Math.cos(w) * 0.72, 0.25, Math.sin(w) * 0.72],
      [Math.cos(w + 2.4) * 0.1, 0.95, Math.sin(w + 2.4) * 0.1],
      0.085,
      n.wood,
      7
    );
  }
  let c = [
    [-2.7, 1.8, 1.25, 0.75, 0.85, 0.3],
    [2.7, 1.6, 0.9, 0.65, 0.7, 1.7],
    [2.4, 2.5, 0.8, 0.55, 0.62, 2.8],
  ];
  for (let [M, w, C, D, N, z] of c) {
    i.box(C, D, N, n.canvas, M, o + D / 2, w, {
      r: 0.045,
      rot: [0, z, 0],
    });
    for (let O of [-1, 1])
      i.box(0.06, D * 0.55, 0.07, n.black, M + O * C * 0.34, o + D, w - N * 0.05, {
        rot: [0, z, 0],
      });
    i.box(C * 0.92, 0.04, 0.06, n.black, M, o + D * 0.72, w + N * 0.48, {
      rot: [0, z, 0],
    });
  }
  let l = [
    [6.5, -4.1, n.metalRed],
    [7.15, -4.25, n.shipSteel],
    [6.75, -3.55, n.container],
    [6.1, -4.3, n.metalRed],
  ];
  for (let [M, w, C] of l)
    (i.cyl(0.3, 0.3, 0.9, C, M, o + 0.45, w, {
      seg: 18,
    }),
      i.cyl(0.31, 0.31, 0.06, n.black, M, o + 0.3, w, {
        seg: 18,
      }),
      i.cyl(0.31, 0.31, 0.06, n.black, M, o + 0.62, w, {
        seg: 18,
      }),
      i.box(0.15, 0.03, 0.3, n.black, M, o + 0.91, w, {
        r: 0.01,
      }));
  (i.box(2, 0.06, 0.08, n.wood, 3.4, 0.82, 3.2, {
    rot: [0.1, 0.5, -0.55],
  }),
    i.box(2, 0.06, 0.08, n.wood, 3.85, 0.82, 3.45, {
      rot: [0.1, 0.5, -0.55],
    }),
    i.box(0.08, 0.06, 0.75, n.pipe, 2.65, 0.56, 3, {
      rot: [0.1, 0.5, -0.55],
    }),
    i.box(0.08, 0.06, 0.75, n.pipe, 3.72, 1.1, 3.42, {
      rot: [0.1, 0.5, -0.55],
    }));
  for (let M of [-1, 1]) i.tube([-7.3, 0, 2.7 + M * 0.85], [-7.3, 1.5, 2.7 + M * 0.85], 0.035, n.pipe, 6);
  i.box(2.4, 0.06, 1.5, n.solar, -7.2, 1.75, 2.7, {
    rot: [-0.55, 0.25, -0.1],
    r: 0.02,
  });
  for (let M = 0; M < 4; M++)
    i.box(2.3, 0.015, 0.018, n.solarLine, -7.2 + (M - 1.5) * 0, 1.75, 2.7, {
      rot: [-0.55, 0.25, -0.1],
      r: 0,
    });
  let h = 7.2,
    d = 4.6,
    p = 11.2;
  i.tube([h, 0, d], [h, p, d], 0.055, n.metalWhite, 8);
  for (let [M, w] of [
    [8.4, 1.9],
    [9.7, 1.3],
    [10.7, 0.8],
  ])
    i.tube([h - w, M, d], [h + w, M, d], 0.028, n.metalWhite, 6);
  (i.tube([h - 0.9, 8.4, d], [h, 10.7, d], 0.018, n.metalWhite, 5),
    i.tube([h + 0.9, 8.4, d], [h, 10.7, d], 0.018, n.metalWhite, 5),
    i.box(0.24, 0.16, 0.4, n.black, h + 1.6, 8.45, d, {
      r: 0.03,
    }),
    i.sphere(0.105, n.lampRed, h, p + 0.12, d, {
      wSeg: 10,
      hSeg: 8,
    }));
  for (let [M, w] of [
    [h - 3.2, d - 2.4],
    [h + 3, d - 2.2],
    [h + 0.5, d + 3.4],
  ])
    i.tube([h, p - 1.4, d], [M, 0.05, w], 0.012, n.pole, 4);
  let u = [
    [-8.2, 4.7, 5.6],
    [8.4, 0.5, 5.4],
  ];
  for (let [M, w, C] of u) i.tube([M, 0, w], [M, C, w], 0.04, n.metalWhite, 6);
  let f = [-8.2, 5.2, 4.7],
    x = [8.4, 5, 0.5];
  for (let M = 0; M < 4; M++) {
    let w = M / 4,
      C = (M + 1) / 4,
      D = (N) => -Math.sin(N * Math.PI) * 0.9;
    i.tube(
      [lerp(f[0], x[0], w), lerp(f[1], x[1], w) + D(w) - 0.1, lerp(f[2], x[2], w)],
      [lerp(f[0], x[0], C), lerp(f[1], x[1], C) + D(C) - 0.1, lerp(f[2], x[2], C)],
      0.012,
      n.rope,
      4
    );
  }
  let g = [n.tentOrange, n.tentYellow, n.tentRed, n.metalWhite];
  for (let M = 0; M < 14; M++) {
    let w = (M + 0.5) / 14,
      C = lerp(f[0], x[0], w),
      D = lerp(f[2], x[2], w),
      N = lerp(f[1], x[1], w) - Math.sin(w * Math.PI) * 0.9 - 0.12;
    i.add(pennantGeometries.small, g[M % g.length], {
      pos: [C, N, D],
      rot: [0, Math.atan2(x[0] - f[0], x[2] - f[2]) + Math.PI / 2 + 0.1 * Math.sin(M), 0],
      scale: [0.5, 0.5, 0.5],
    });
  }
  (addFlagpole(i, n, -8, -5, 5.2, 0, "wide", n.shipOrange, n.metalWhite, 0.3),
    addFlagpole(i, n, 8.4, 6.3, 4.4, 0, "small", n.shipOrange, n.metalWhite, 2.1));
  for (let M = 0; M < 6; M++)
    i.cyl(0.085, 0.09, 1, n.wood, -2.6 + (M % 3) * 0.2, 0.12 + Math.floor(M / 3) * 0.17, 3.2 + (M % 2) * 0.1, {
      rot: [0.04, 0.3 + M * 0.2, Math.PI / 2 + 0.06],
      seg: 7,
    });
  for (let M = 0; M < 8; M++) {
    let w = s() * TAU,
      C = 8 + s() * 3;
    addSnowDrift(i, n, Math.cos(w) * C, Math.sin(w) * C, 1.8, 1.4, 0.22, 0.9, 0, n.snowBlue);
  }
  i.finalize(t, {
    name: "base-camp",
    castShadow: !0,
    receiveShadow: !0,
  });
  let m = new Group();
  m.position.set(0, 0.12, 0);
  let y = n.flame,
    v = n.flameCore;
  for (let M = 0; M < 5; M++) {
    let w = new ConeGeometry(0.16 + M * 0.025, 0.9 - M * 0.09, 6, 1, !0),
      C = new Mesh(w, M % 2 ? y : v);
    (C.position.set(Math.cos(M * 1.7) * 0.17, 0.52 + (M % 2) * 0.08, Math.sin(M * 1.7) * 0.17),
      (C.rotation.z = Math.sin(M) * 0.18),
      m.add(C));
  }
  t.add(m);
  let _ = new PointLight(16748357, 22, 28, 2);
  (_.position.set(0, 1.25, 0), t.add(_), r.lights.push(_));
  let b = glowSprite(r.glowTex, new Color(1, 0.5, 0.2), 1, 0.75);
  (b.position.set(0, 0.85, 0),
    b.scale.set(6.5, 6.5, 1),
    t.add(b),
    r.updaters.push((M, w) => {
      let C = 0.86 + 0.1 * Math.sin(w * 12.3) + 0.06 * Math.sin(w * 23.7 + 1.1) + 0.05 * Math.sin(w * 7.2);
      ((_.intensity = 22 * C),
        (b.material.opacity = 0.62 * C),
        m.children.forEach((D, N) => {
          let z = 0.88 + 0.18 * Math.sin(w * (9 + N * 1.3) + N * 1.9);
          (D.scale.set(0.9 + 0.1 * z, z, 0.9 + 0.1 * z), (D.rotation.y = w * (1.2 + N * 0.3) + N));
        }));
    }));
  for (let M of r.extraMeshes.splice(0)) t.add(M);
  (r.addPennant(t, -8, 5.25, -5, 1.6, 0.5, 0.2, n.shipOrange),
    r.addPennant(t, 8.4, 4.48, 6.3, 1.1, 0.36, 2.3, n.shipOrange));
  let S = glowSprite(r.glowTex, new Color(1, 0.12, 0.05), 1, 0.7);
  return (
    S.position.set(h, p + 0.14, d),
    S.scale.set(2, 2, 1),
    t.add(S),
    r.updaters.push((M, w) => {
      let C = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(w * 2.4)), 4);
      ((S.material.opacity = 0.25 + 0.7 * C), S.scale.setScalar(1.5 + 1 * C));
    }),
    {
      colliders: [
        {
          x: -5.1,
          z: -2.5,
          r: 2.7,
        },
        {
          x: 5,
          z: -1.7,
          r: 2.2,
        },
        {
          x: 1,
          z: 5.7,
          r: 1.95,
        },
        {
          x: -4.4,
          z: 4.8,
          r: 1.75,
        },
        {
          x: 0,
          z: 0,
          r: 1.35,
        },
        {
          x: h,
          z: d,
          r: 1.2,
        },
        {
          x: 6.8,
          z: -3.9,
          r: 1.4,
        },
        {
          x: -7.2,
          z: 2.7,
          r: 1.4,
        },
      ],
    }
  );
}
function makeHullPlateTexture(r = 8, e = 1, t = 1, n = 0.62) {
  let s = e === 1 ? 128 : e * 96,
    { canvas: a, ctx: o } = makeCanvas(1024, s);
  ((o.fillStyle = "#0d171e"), o.fillRect(0, 0, 1024, s));
  let c = makeRng(t),
    l = 18,
    h = 14,
    d = (1024 - l * 2) / r,
    p = (s - h * 2) / e,
    u = ["#ffd48f", "#ffc373", "#ffe2ae", "#ffb05a", "#f7c98c"];
  for (let x = 0; x < e; x++)
    for (let g = 0; g < r; g++) {
      let m = l + g * d + 7,
        y = h + x * p + 9,
        v = d - 14,
        _ = p - 19;
      if (((o.fillStyle = "#17242d"), o.fillRect(m - 4, y - 4, v + 8, _ + 8), c() < n)) {
        let b = o.createLinearGradient(m, y, m + v, y + _);
        (b.addColorStop(0, u[Math.floor(c() * u.length)]),
          b.addColorStop(0.6, u[Math.floor(c() * u.length)]),
          b.addColorStop(1, "#9b5c2b"),
          (o.fillStyle = b),
          o.fillRect(m, y, v, _),
          (o.fillStyle = "rgba(30,20,12,.35)"),
          c() > 0.5 && o.fillRect(m + v * 0.5 - 1.5, y, 3, _),
          c() > 0.6 && o.fillRect(m, y + _ * 0.45, v, 2.5),
          (o.fillStyle = "rgba(55,35,20,.35)"),
          o.fillRect(m, y, v * (0.12 + c() * 0.15), _));
      } else {
        let b = o.createLinearGradient(m, y, m, y + _);
        (b.addColorStop(0, "#223645"),
          b.addColorStop(1, "#0f1b24"),
          (o.fillStyle = b),
          o.fillRect(m, y, v, _),
          (o.fillStyle = "rgba(170,205,220,.12)"),
          o.fillRect(m + 4, y + 6, v * 0.3, 4));
      }
    }
  let f = canvasTexture(a);
  return ((f.anisotropy = 8), f);
}
function makeShipNameTexture(r = "NORDLYS") {
  let { canvas: e, ctx: t } = makeCanvas(1024, 256);
  return (
    t.clearRect(0, 0, 1024, 256),
    (t.font = "700 176px Manrope, Arial, sans-serif"),
    (t.textAlign = "center"),
    (t.textBaseline = "middle"),
    (t.fillStyle = "rgba(236,229,214,.92)"),
    t.fillText(r, 512, 132),
    (t.font = "600 25px Manrope, Arial, sans-serif"),
    (t.fillStyle = "rgba(236,229,214,.58)"),
    drawSpacedTextCentered(t, "SVALBARD  ·  1987", 512, 230, 5.5),
    (t.textAlign = "left"),
    canvasTexture(e)
  );
}
function drawSpacedTextCentered(r, e, t, n, i) {
  let s = 0;
  for (let o of e) s += r.measureText(o).width + i;
  s -= i;
  let a = t - s / 2;
  for (let o of e) (r.fillText(o, a, n), (a += r.measureText(o).width + i));
}
function smoothstep01(r) {
  return ((r = clamp(r, 0, 1)), r * r * (3 - 2 * r));
}
function hullWidthAt(r) {
  return 1 - 0.72 * smoothstep01((r - 4) / 21) - 0.22 * smoothstep01((-8 - r) / 16);
}
function buildIcebreaker(r, e, t) {
  let { M: n } = r;
  addIcePool(t, r.terrain, e, r, {
    radius: 40,
    texScale: 4.6,
    seed: 13,
    groupY: t.position.y,
  });
  let i = new Group();
  ((i.position.y = 0.95), (i.rotation.order = "YXZ"), (i.rotation.x = 0.05), (i.rotation.z = -0.022), t.add(i));
  let s = new MeshBuilder();
  {
    let _ = [
        [-24, 1.2],
        [-23.6, -1.4],
        [-19, -4],
        [8, -4.6],
        [19, -2.4],
        [25, 2.4],
        [24, 4.1],
        [14, 3.85],
        [-21, 3.6],
      ],
      b = new Shape();
    (_.forEach(([w, C], D) => (D === 0 ? b.moveTo(w, C) : b.lineTo(w, C))), b.closePath());
    let S = new ExtrudeGeometry(b, {
      depth: 9,
      bevelEnabled: !0,
      bevelSize: 0.28,
      bevelThickness: 0.28,
      bevelSegments: 2,
      curveSegments: 12,
    });
    S.translate(0, 0, -4.5);
    let M = S.attributes.position;
    for (let w = 0; w < M.count; w++) {
      let C = M.getX(w);
      M.setZ(w, M.getZ(w) * hullWidthAt(C));
    }
    (S.computeVertexNormals(), s.addGeometryRaw(S.index ? S.toNonIndexed() : S, n.hullRed));
  }
  (s.box(34, 0.62, 9.52, n.black, -3, 0.7, 0, {
    r: 0.08,
  }),
    s.box(40, 1.3, 1.1, n.black, 0, -4.3, 0, {
      r: 0.1,
    }),
    s.box(15, 0.14, 8.3, n.deck, -15.5, 3.54, 0, {
      r: 0.02,
    }),
    s.box(12, 0.14, 8.85, n.deck, -2, 3.56, 0, {
      r: 0.02,
    }),
    s.box(9, 0.14, 7.4, n.deck, 8.5, 3.72, 0, {
      r: 0.02,
    }),
    s.box(8, 0.14, 4.8, n.deck, 17, 3.9, 0, {
      r: 0.02,
    }),
    s.box(3.4, 0.14, 2.4, n.deck, 22.5, 4.12, 0, {
      r: 0.02,
    }),
    s.box(9, 0.2, 0.18, n.hullRed, 16.5, 4.35, -2.42, {
      r: 0.03,
    }),
    s.box(9, 0.2, 0.18, n.hullRed, 16.5, 4.35, 2.42, {
      r: 0.03,
    }),
    s.box(12.6, 4.55, 6.3, n.shipWhite, -10.8, 5.9, 0, {
      r: 0.16,
      seg: 3,
    }),
    s.box(7.2, 2.2, 5.1, n.shipWhite, -7.6, 9.25, 0, {
      r: 0.14,
      seg: 3,
    }));
  for (let _ of [-1, 1])
    (s.box(2.6, 0.15, 1.55, n.shipWhite, -6.4, 8.32, _ * 3.32, {
      r: 0.04,
    }),
      s.tube([-7.65, 7.8, _ * 3.9], [-7.65, 9, _ * 3.9], 0.04, n.rail, 6),
      s.tube([-5.15, 7.8, _ * 3.9], [-5.15, 9, _ * 3.9], 0.04, n.rail, 6),
      s.tube([-7.7, 9.02, _ * 4.02], [-5.1, 9.02, _ * 4.02], 0.035, n.rail, 6),
      s.tube([-7.7, 8.72, _ * 4.02], [-5.1, 8.72, _ * 4.02], 0.028, n.rail, 5));
  (s.box(12.9, 0.16, 6.6, n.shipCream, -10.8, 8.22, 0, {
    r: 0.05,
  }),
    s.sphere(1.4, n.snow, -12.5, 8.42, 0.6, {
      scale: [3.2, 0.16, 1.4],
      wSeg: 16,
      hSeg: 6,
    }),
    s.sphere(0.9, n.snow, -9, 8.4, -1.6, {
      scale: [2.4, 0.16, 1],
      wSeg: 14,
      hSeg: 6,
    }),
    s.sphere(0.95, n.snow, -7.6, 10.38, 0.2, {
      scale: [3.4, 0.15, 2.5],
      wSeg: 16,
      hSeg: 6,
    }),
    s.sphere(0.8, n.snow, -3.9, 10.4, -0.4, {
      scale: [1.4, 0.18, 2],
      wSeg: 12,
      hSeg: 6,
    }),
    s.sphere(1.4, n.snow, 5, 3.74, 1.8, {
      scale: [2.6, 0.22, 1.7],
      wSeg: 14,
      hSeg: 6,
    }),
    s.sphere(1.2, n.snow, -19, 3.66, -1.2, {
      scale: [2.2, 0.2, 1.8],
      wSeg: 14,
      hSeg: 6,
    }),
    s.sphere(1, n.snow, 19.5, 4, 0.2, {
      scale: [2, 0.16, 1.2],
      wSeg: 12,
      hSeg: 6,
    }),
    s.box(7.24, 0.08, 5.16, n.black, -7.6, 8.76, 0, {
      r: 0.03,
    }),
    s.box(12.62, 0.08, 6.36, n.black, -10.8, 7.35, 0, {
      r: 0.03,
    }),
    s.box(12.62, 0.08, 6.36, n.black, -10.8, 5.9, 0, {
      r: 0.03,
    }),
    s.cyl(0.86, 1.02, 4.25, n.hull, -15.2, 10.25, 0, {
      seg: 22,
    }),
    s.cyl(0.9, 0.9, 0.62, n.shipOrange, -15.2, 11.55, 0, {
      seg: 22,
    }),
    s.cyl(0.83, 0.83, 0.28, n.black, -15.2, 12.38, 0, {
      seg: 22,
    }),
    s.cyl(0.22, 0.22, 0.9, n.black, -15.2, 12.9, 0.3, {
      seg: 12,
    }),
    s.cyl(0.86, 1.02, 2.8, n.shipWhite, -12.2, 9.6, 0, {
      seg: 18,
    }),
    s.cyl(0.8, 0.8, 0.25, n.black, -12.2, 11.1, 0, {
      seg: 18,
    }));
  let a = -9,
    o = 0;
  (s.tube([a, 10.4, o], [a, 17.1, o], 0.12, n.shipWhite, 10),
    s.tube([a - 2.6, 13.2, o], [a + 2.6, 13.2, o], 0.055, n.rail, 7),
    s.tube([a - 1.7, 15, o], [a + 1.7, 15, o], 0.045, n.rail, 7),
    s.tube([a, 16.2, o - 1], [a, 16.2, o + 1], 0.035, n.rail, 6),
    s.box(2.1, 0.26, 0.36, n.shipWhite, a, 12.55, o + 0.05, {
      r: 0.1,
      rot: [0, 0.2, 0],
    }),
    s.tube([a, 16.95, o], [a, 17.6, o], 0.03, n.rail, 6),
    s.sphere(0.12, n.lampRed, a, 17.15, o, {
      wSeg: 10,
      hSeg: 8,
    }),
    s.sphere(0.09, n.lampWarm, a - 2.4, 13.2, o, {
      wSeg: 8,
      hSeg: 6,
    }),
    s.sphere(0.09, n.lampWarm, a + 2.4, 13.2, o, {
      wSeg: 8,
      hSeg: 6,
    }),
    s.tube([a, 16.5, o], [22.5, 4.3, 0], 0.014, n.rope, 4),
    s.tube([a, 16, o], [-22.5, 4.1, 0], 0.014, n.rope, 4),
    s.tube([a, 14.5, o], [a + 3.4, 10.3, 2.5], 0.012, n.rope, 4),
    s.tube([a, 14.5, o], [a + 3.4, 10.3, -2.5], 0.012, n.rope, 4),
    s.box(0.95, 1.8, 0.16, n.black, -4.45, 4.7, 2, {
      r: 0.04,
    }),
    s.box(0.06, 1.2, 0.22, n.shipSteel, -4.3, 4.8, 2, {
      r: 0.02,
    }));
  for (let _ = 0; _ < 4; _++)
    (s.cyl(0.16, 0.16, 1.1, n.shipSteel, -17.4 + _ * 2.2, 8.4, -2.2, {
      seg: 12,
    }),
      s.cyl(0.21, 0.21, 0.18, n.black, -17.4 + _ * 2.2, 8.98, -2.2, {
        seg: 12,
      }));
  s.box(1.5, 0.6, 1.15, n.shipSteel, -17.6, 4, 2.2, {
    r: 0.06,
  });
  for (let _ of [-1, 1]) {
    (s.box(3, 1, 1, n.shipOrange, -1.8, 6.55, _ * 3.55, {
      r: 0.42,
      seg: 3,
    }),
      s.box(2.5, 0.22, 0.92, n.shipWhite, -1.8, 7.06, _ * 3.55, {
        r: 0.1,
      }));
    for (let b of [-2.8, -0.8])
      (s.tube([b, 8.1, _ * 3.4], [b, 8.72, _ * 4.35], 0.055, n.shipSteel, 6),
        s.tube([b, 8.72, _ * 4.35], [b, 7.1, _ * 4.05], 0.025, n.rope, 5));
  }
  (s.cyl(0.82, 0.92, 1.5, n.shipOrange, 8.8, 4.45, 0, {
    seg: 18,
  }),
    s.box(1.5, 1.4, 1.5, n.shipOrange, 8.8, 5.65, 0.3, {
      r: 0.12,
    }),
    s.tube([8.8, 5.9, 0], [15.3, 9.1, 0], 0.16, n.craneYellow, 8),
    s.tube([15.3, 9.1, 0], [15.5, 4.9, 0], 0.025, n.rope, 5),
    s.sphere(0.16, n.shipSteel, 15.5, 4.85, 0, {
      wSeg: 10,
      hSeg: 8,
    }),
    s.box(2, 0.55, 2.2, n.shipCream, 4.2, 3.95, 0, {
      r: 0.08,
    }),
    s.box(2.4, 0.35, 1.6, n.shipOrange, 12.8, 4.2, -1.2, {
      r: 0.06,
    }));
  let c = [
    [-22, 3, 4.18],
    [3, 12, 3.45],
    [12, 20.5, 2.05],
  ];
  for (let _ of [-1, 1])
    for (let [b, S, M] of c) {
      let w = 4.34 + Math.max(0, (b + S) * 0.5 - 6) * 0.02;
      (s.tube([b, w + 0.08, _ * M], [S, w + 0.08, _ * M], 0.032, n.rail, 6),
        s.tube([b, w - 0.34, _ * M], [S, w - 0.34, _ * M], 0.024, n.rail, 5));
      let C = Math.max(2, Math.round((S - b) / 2.4));
      for (let D = 0; D <= C; D++) {
        let N = lerp(b, S, D / C);
        s.tube([N, w - 0.62, _ * M], [N, w + 0.1, _ * M], 0.025, n.rail, 5);
      }
    }
  for (let _ = 0; _ < 11; _++) {
    let b = -19 + _ * 3.45;
    if (b > 14.5) break;
    let S = 4.76 * hullWidthAt(b) + 0.02,
      M = _ % 4 === 0 || _ % 7 === 0;
    for (let w of [-1, 1])
      (s.cyl(0.2, 0.2, 0.07, n.shipSteel, b, 1.95, w * S, {
        rot: [Math.PI / 2, 0, 0],
        seg: 16,
      }),
        s.cyl(0.135, 0.135, 0.075, M ? n.lampWarm : n.black, b, 1.95, w * (S + 0.02), {
          rot: [Math.PI / 2, 0, 0],
          seg: 16,
        }));
  }
  for (let _ of [-1, 1])
    (s.box(0.9, 1.1, 0.25, n.black, 22.9, 3, _ * 2, {
      r: 0.05,
      rot: [0, 0, 0.3],
    }),
      s.box(0.16, 0.16, 1.4, n.shipSteel, 23.3, 2.85, _ * 1.5, {
        r: 0.04,
        rot: [0.4, 0, 0],
      }));
  s.finalize(i, {
    name: "icebreaker",
    castShadow: !0,
    receiveShadow: !0,
  });
  let l = new MeshBasicMaterial({
    map: makeHullPlateTexture(7, 1, 31, 0.7),
    color: new Color(1.7, 1.55, 1.35),
  });
  l.color.multiplyScalar(1.4);
  let h = new MeshBasicMaterial({
    map: makeHullPlateTexture(8, 1, 47, 0.55),
    color: new Color(1.5, 1.4, 1.2),
  });
  h.color.multiplyScalar(1.25);
  let d = new MeshBasicMaterial({
    map: makeHullPlateTexture(5, 1, 53, 0.8),
    color: new Color(1.8, 1.6, 1.35),
  });
  d.color.multiplyScalar(1.4);
  let p = (_, b, S, M, w, C, D) => {
    let N = new Mesh(new PlaneGeometry(b, S), _);
    return (N.position.set(M, w, C), (N.rotation.y = D), i.add(N), N);
  };
  (p(l, 6.5, 0.72, -7.6, 9.55, 2.565, 0),
    p(l, 6.5, 0.72, -7.6, 9.55, -2.565, Math.PI),
    p(d, 4.45, 0.78, -3.985, 9.6, 0, Math.PI / 2),
    p(h, 10.8, 0.68, -10.8, 6.72, 3.185, 0),
    p(h, 10.8, 0.68, -10.8, 6.72, -3.185, Math.PI),
    p(h, 10.8, 0.65, -10.8, 5.25, -3.19, Math.PI),
    p(h, 10.8, 0.65, -10.8, 5.25, 3.19, 0));
  let u = makeShipNameTexture("NORDLYS"),
    f = new MeshStandardMaterial({
      map: u,
      transparent: !0,
      roughness: 0.6,
      metalness: 0,
      depthWrite: !1,
      polygonOffset: !0,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      color: 16052197,
    });
  (p(f, 5.8, 1.45, 11.8, 2.75, -4.75 * hullWidthAt(11.8) - 0.03, Math.PI),
    p(f, 5.8, 1.45, 11.8, 2.75, 4.75 * hullWidthAt(11.8) + 0.03, 0));
  let x = new PointLight(16757350, 14, 30, 2);
  (x.position.set(-7, 7.4, -1.2), i.add(x));
  let g = glowSprite(r.glowTex, new Color(1, 0.13, 0.05), 1, 0.85);
  (g.position.set(a, 17.15, o), g.scale.set(3.4, 3.4, 1), i.add(g));
  let m = glowSprite(r.glowTex, new Color(1, 0.66, 0.34), 1, 0.6);
  (m.position.set(-4.15, 5.4, -3.2),
    m.scale.set(2.4, 2.4, 1),
    i.add(m),
    r.updaters.push((_, b) => {
      let S = Math.pow(Math.max(0, Math.sin(b * 1.5)), 6);
      ((g.material.opacity = 0.25 + 0.75 * S),
        g.scale.setScalar(2.4 + 1.4 * S),
        (x.intensity = 14 * (0.92 + 0.08 * Math.sin(b * 9.3))));
    }));
  let y = new MeshBuilder(),
    v = makeRng(313);
  for (let _ = 0; _ < 26; _++) {
    let b = -23 + _ * 1.85 + (v() - 0.5) * 1.2,
      M = (_ % 2 ? -1 : 1) * (4.9 * hullWidthAt(clamp(b, -24, 24)) + 0.5 + v() * 1.6),
      w = 1.2 + v() * 2.4;
    addPole(
      y,
      v() > 0.45 ? n.iceChunk : n.ice,
      b,
      M,
      0.6 + v() * 1,
      w,
      0.6 + v() * 0.8,
      (v() - 0.5) * 0.5,
      (v() - 0.5) * 0.6,
      v() * TAU,
      -0.4
    );
  }
  for (let _ = 0; _ < 36; _++) {
    let b = (v() - 0.5) * 58,
      M = (v() > 0.5 ? -1 : 1) * (5.2 * hullWidthAt(clamp(b, -24, 24)) + 0.8 + v() * 5.5),
      w = 0.35 + v() * 0.9;
    addRock(
      y,
      v() > 0.4 ? n.iceChunk : n.ice,
      b,
      M,
      w * (0.8 + v() * 0.8),
      w * (0.5 + v() * 0.7),
      w * (0.8 + v() * 0.7),
      v() * 2,
      v() * TAU,
      v() * 2,
      -0.35
    );
  }
  for (let _ = 0; _ < 12; _++) {
    let b = -25 + _ * 4.4 + (v() - 0.5) * 1.5,
      M = (_ % 2 ? -1 : 1) * (5.5 * hullWidthAt(clamp(b, -24, 24)) + 2.2 + v() * 2.8);
    addSnowDrift(y, n, b, M, 2.4 + v() * 1.3, 1.4, 0.24 + v() * 0.12, 0.9 + v() * 0.4, 0, n.snowBlue);
  }
  for (let _ = 0; _ < 8; _++)
    addPole(
      y,
      n.ice,
      25.2 + v() * 2.4,
      (v() - 0.5) * 4.4,
      0.5 + v() * 0.8,
      1 + v() * 2,
      0.5 + v() * 0.7,
      (v() - 0.5) * 0.5,
      0.2 + v() * 0.6,
      v() * TAU,
      -0.2
    );
  return (
    addFlagpole(y, n, 24, -0.6, 5.4, 0, "long", n.shipOrange, n.metalWhite, 0.3),
    addFlagpole(y, n, -22.5, 3, 4.4, 0, "small", n.shipOrange, n.metalWhite, 2.1),
    y.finalize(t, {
      name: "wreck-ice",
      castShadow: !0,
      receiveShadow: !0,
    }),
    {
      colliders: [
        {
          x: -16,
          z: 0,
          r: 5.4,
        },
        {
          x: -7,
          z: 0,
          r: 5.4,
        },
        {
          x: 2.5,
          z: 0,
          r: 5.1,
        },
        {
          x: 11,
          z: 0,
          r: 4.4,
        },
        {
          x: 18.5,
          z: 0,
          r: 3.3,
        },
        {
          x: 23.5,
          z: 0,
          r: 2.2,
        },
      ],
    }
  );
}
function buildWeatherStation(r, e, t) {
  let { M: n } = r,
    i = new MeshBuilder(),
    s = makeRng(505),
    a = 18.4,
    o = 9;
  i.box(4, 0.22, 4, n.deck, 0, 0.05, 0, {
    r: 0.04,
  });
  for (let b = 0; b < 4; b++) {
    let S = (b / 4) * TAU + 0.6;
    addSnowDrift(i, n, Math.cos(S) * 2.4, Math.sin(S) * 2.4, 1.2, 1.5, 0.28, 1, 0, n.snowBlue);
  }
  let c = (b) => lerp(1.42, 0.36, b),
    l = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    h = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ];
  for (let b = 0; b < o; b++) {
    let S = b / o,
      M = (b + 1) / o,
      w = S * a,
      C = M * a,
      D = c(S),
      N = c(M),
      z = b % 2 === 0 ? n.metalWhite : n.metalRed;
    for (let [O, L] of l) i.tube([O * D, w, L * D], [O * N, C, L * N], 0.075, z, 7);
    for (let [O, L] of h) {
      let G = [l[O][0] * D, w, l[O][1] * D],
        W = [l[L][0] * D, w, l[L][1] * D],
        K = [l[O][0] * N, C, l[O][1] * N],
        ne = [l[L][0] * N, C, l[L][1] * N];
      (i.tube(K, ne, 0.035, n.metalGalv, 6),
        b % 2 === 0 ? i.tube(G, ne, 0.03, n.metalGalv, 5) : i.tube(W, K, 0.03, n.metalGalv, 5));
    }
  }
  let d = a + 0.05;
  (i.box(1.55, 0.12, 1.55, n.metalGalv, 0, d, 0, {
    r: 0.03,
  }),
    i.box(1.1, 0.1, 1.1, n.deck, 0, d + 0.1, 0, {
      r: 0.02,
    }));
  for (let [b, S] of l) i.tube([b * 0.72, d, S * 0.72], [b * 0.72, d + 1.05, S * 0.72], 0.032, n.metalGalv, 6);
  for (let [b, S] of h)
    (i.tube(
      [l[b][0] * 0.72, d + 1.05, l[b][1] * 0.72],
      [l[S][0] * 0.72, d + 1.05, l[S][1] * 0.72],
      0.03,
      n.metalGalv,
      6
    ),
      i.tube(
        [l[b][0] * 0.72, d + 0.55, l[b][1] * 0.72],
        [l[S][0] * 0.72, d + 0.55, l[S][1] * 0.72],
        0.022,
        n.metalGalv,
        5
      ));
  i.tube([0, d + 0.15, 0], [0, d + 2.65, 0], 0.055, n.metalGalv, 8);
  let p = d + 2.7;
  i.cyl(0.15, 0.15, 0.22, n.black, 0, p, 0, {
    seg: 12,
  });
  for (let b = 0; b < 3; b++) {
    let S = (b / 3) * TAU + 0.4,
      M = Math.cos(S) * 0.48,
      w = Math.sin(S) * 0.48;
    (i.tube([0, p, 0], [M, p, w], 0.022, n.metalGalv, 5),
      i.add(new SphereGeometry(0.12, 12, 8, 0, TAU, 0, Math.PI / 2), n.black, {
        pos: [M, p - 0.04, w],
        rot: [Math.PI / 2, 0, -S + Math.PI / 2],
        scale: [1, 1, 1.2],
      }));
  }
  (i.tube([0, p + 0.25, 0], [0, p + 0.95, 0], 0.028, n.metalGalv, 6),
    i.box(0.06, 0.26, 0.56, n.metalRed, 0, p + 0.72, 0.12, {
      r: 0.02,
    }),
    i.add(pennantGeometries.small, n.shipOrange, {
      pos: [0, p + 0.86, 0],
      rot: [0, 0.2, 0],
      scale: [0.6, 0.6, 0.6],
    }),
    i.tube([0, p + 0.95, 0], [0, p + 1.6, 0], 0.02, n.metalGalv, 5),
    i.box(1.15, 0.05, 0.8, n.solar, 0.72, d + 1.2, 0.35, {
      rot: [-0.5, 0.35, -0.25],
      r: 0.02,
    }),
    i.tube([0.1, d + 0.95, 0.12], [0.75, d + 1.2, 0.35], 0.025, n.metalGalv, 5),
    i.sphere(0.085, n.lampRed, 0, d + 2.96, 0, {
      wSeg: 10,
      hSeg: 8,
    }));
  let u = -5.4,
    f = -1.8;
  (i.box(3.6, 2.45, 3, n.hut, u, 1.25, f, {
    r: 0.08,
    seg: 3,
  }),
    i.box(4.02, 0.17, 3.42, n.hutRoof, u, 2.56, f, {
      r: 0.04,
      rot: [0, 0, 0.03],
    }),
    i.sphere(1, n.snow, u - 0.3, 2.72, f + 0.2, {
      scale: [1.6, 0.2, 1.35],
      wSeg: 16,
      hSeg: 6,
    }),
    i.box(3.72, 0.08, 3.1, n.black, u, 0.14, f, {
      r: 0.02,
    }),
    i.box(0.92, 1.85, 0.08, n.tentDark, u - 0.95, 1.02, f - 1.52, {
      r: 0.03,
    }),
    i.box(0.42, 0.5, 0.1, n.black, u - 0.95, 1.78, f - 1.55, {
      r: 0.06,
    }),
    i.box(1, 0.72, 0.1, n.black, u + 0.65, 1.62, f - 1.52, {
      r: 0.03,
    }),
    i.box(0.84, 0.56, 0.06, n.lampWarm, u + 0.65, 1.62, f - 1.57, {
      r: 0.02,
    }),
    i.box(0.045, 0.58, 0.08, n.black, u + 0.65, 1.62, f - 1.58),
    i.box(0.85, 0.04, 0.08, n.black, u + 0.65, 1.62, f - 1.58),
    i.box(0.1, 0.7, 0.85, n.black, u + 1.82, 1.6, f + 0.2, {
      r: 0.03,
    }),
    i.box(0.06, 0.54, 0.68, n.lampWarm, u + 1.87, 1.6, f + 0.2, {
      r: 0.02,
    }),
    i.tube([u + 1.3, 2.5, f + 0.8], [u + 1.3, 3.65, f + 0.8], 0.07, n.pipe, 8),
    i.cyl(0.16, 0.13, 0.13, n.black, u + 1.3, 3.7, f + 0.8, {
      seg: 10,
    }),
    i.tube([u - 1.6, 0.1, f - 1.55], [u - 1.6, 2.46, f - 1.55], 0.035, n.metalGalv, 5),
    i.tube([u + 1.6, 0.1, f - 1.55], [u + 1.6, 2.46, f - 1.55], 0.035, n.metalGalv, 5),
    i.box(3.5, 0.1, 0.9, n.deck, u, 0.1, f - 2, {
      r: 0.02,
    }),
    addSnowDrift(i, n, u - 2.1, f + 0.7, 1.2, 1.5, 0.3, 1.1, 0, n.snow),
    addSnowDrift(i, n, u + 1.7, f - 1.9, 1, 1.3, 0.3, 0.95, 0, n.snow),
    i.tube([u + 1.8, 0.25, f + 0.8], [-1, 0.3, -0.6], 0.045, n.pipe, 6),
    i.tube([-1, 0.3, -0.6], [0, 0.3, 0], 0.045, n.pipe, 6));
  let x = 4,
    g = -2.7;
  for (let [b, S] of [
    [-0.45, -0.35],
    [0.45, -0.35],
    [-0.45, 0.35],
    [0.45, 0.35],
  ])
    i.tube([x + b, 0, g + S], [x + b, 1.05, g + S], 0.035, n.metalGalv, 6);
  i.box(1.25, 1.35, 1.02, n.metalWhite, x, 1.72, g, {
    r: 0.035,
  });
  for (let b = 0; b < 6; b++)
    i.box(1.28, 0.035, 1.05, n.black, x, 1.2 + b * 0.2, g, {
      r: 0,
    });
  (i.box(1.42, 0.09, 1.2, n.hutRoof, x, 2.45, g, {
    r: 0.02,
  }),
    i.sphere(0.6, n.snow, x, 2.55, g, {
      scale: [1.2, 0.18, 1],
      wSeg: 12,
      hSeg: 6,
    }),
    addSnowDrift(i, n, x - 0.9, g - 0.7, 0.8, 1.3, 0.25, 1, 0, n.snow));
  let m = 4.3,
    y = 3;
  (i.tube([m, 0, y], [m, 2.4, y], 0.065, n.metalGalv, 8),
    i.box(0.9, 0.12, 0.9, n.deck, m, 0.06, y, {
      r: 0.03,
    }));
  {
    let b = [
        new Vector2(0.02, 0),
        new Vector2(0.25, 0.03),
        new Vector2(0.56, 0.14),
        new Vector2(0.82, 0.34),
        new Vector2(0.95, 0.58),
      ],
      S = new LatheGeometry(b, 22),
      M = new Quaternion().setFromEuler(new Euler(-1.02, 0.1, 0.35));
    i.add(S, n.metalWhite, {
      pos: [m, 2.85, y],
      quat: M.clone(),
    });
    let w = new Vector3(0, 0.9, 0).applyQuaternion(M).add(new Vector3(m, 2.85, y));
    (i.tube([m, 2.85, y], [w.x, w.y, w.z], 0.022, n.metalGalv, 6),
      i.sphere(0.075, n.black, w.x, w.y, w.z, {
        wSeg: 8,
        hSeg: 6,
      }));
  }
  (i.box(1.2, 0.85, 0.8, n.metalGalv, 1.7, 0.45, 3, {
    r: 0.06,
  }),
    i.box(0.45, 0.35, 0.82, n.hutRoof, 1.4, 0.95, 3, {
      r: 0.04,
    }),
    i.cyl(0.22, 0.22, 0.95, n.metalRed, 2.25, 0.5, 3.45, {
      rot: [Math.PI / 2, 0, 0],
      seg: 14,
    }),
    addSnowDrift(i, n, 1.6, 3.2, 0.9, 1.2, 0.24, 0.9, 0, n.snow),
    addFlagpole(i, n, -8.2, 2.4, 5.2, 0, "long", n.shipOrange, n.metalWhite, 0.3),
    addFlagpole(i, n, 7.1, -4.2, 4.4, 0, "small", n.shipOrange, n.metalWhite, 2.2),
    addRockCluster(i, n, -7.8, -4.6, 0.9),
    i.finalize(t, {
      name: "weather-station",
      castShadow: !0,
      receiveShadow: !0,
    }));
  let v = glowSprite(r.glowTex, new Color(1, 0.13, 0.05), 1, 0.8);
  (v.position.set(0, d + 2.96, 0),
    v.scale.set(3, 3, 1),
    t.add(v),
    r.updaters.push((b, S) => {
      let M = Math.pow(Math.max(0, Math.sin(S * 2.1)), 5);
      ((v.material.opacity = 0.25 + 0.7 * M), v.scale.setScalar(2.2 + 1.2 * M));
    }));
  let _ = new PointLight(16754780, 7.5, 11, 2);
  return (
    _.position.set(u + 0.65, 1.65, f - 2.25),
    t.add(_),
    r.lights.push(_),
    r.addPennant(t, -8.2, 5.24, 2.4, 1.6, 0.5, 0.25, n.shipOrange),
    r.addPennant(t, 7.1, 4.45, -4.2, 1.1, 0.36, 2.3, n.shipOrange),
    {
      colliders: [
        {
          x: 0,
          z: 0,
          r: 2.3,
        },
        {
          x: u,
          z: f,
          r: 2.85,
        },
        {
          x: u,
          z: f - 1.6,
          r: 1.2,
        },
        {
          x,
          z: g,
          r: 1.25,
        },
        {
          x: m,
          z: y,
          r: 1.2,
        },
        {
          x: 1.7,
          z: 3,
          r: 1.1,
        },
      ],
    }
  );
}
function buildIceArch(r, e, t) {
  let { M: n } = r;
  addIcePool(t, r.terrain, e, r, {
    radius: 24,
    texScale: 3,
    seed: 22,
    groupY: t.position.y,
  });
  let i = new MeshBuilder(),
    s = makeRng(606),
    a = 9.25,
    o = 5.3,
    c = 3.25,
    l = -0.8,
    h = 5.4,
    d = 22,
    p = [];
  p.push([-a, l]);
  for (let x = 0; x <= d; x++) {
    let g = Math.PI * (1 - x / d);
    p.push([Math.cos(g) * a, c + Math.sin(g) * a]);
  }
  p.push([a, l], [o, l], [o, c]);
  for (let x = 0; x <= d; x++) {
    let g = Math.PI * (x / d);
    p.push([Math.cos(g) * o, c + Math.sin(g) * o]);
  }
  p.push([-o, l]);
  {
    let x = new Shape();
    (p.forEach(([y, v], _) => (_ === 0 ? x.moveTo(y, v) : x.lineTo(y, v))), x.closePath());
    let g = new ExtrudeGeometry(x, {
      depth: h,
      bevelEnabled: !0,
      bevelSize: 0.42,
      bevelThickness: 0.42,
      bevelSegments: 3,
      curveSegments: 6,
    });
    g.translate(0, 0, -h / 2);
    let m = g.attributes.position;
    for (let y = 0; y < m.count; y++) {
      let v = m.getX(y),
        _ = m.getY(y),
        b = m.getZ(y),
        S = Math.sin(_ * 0.83 + b * 0.6) * 0.18 + Math.sin(_ * 2.1 + 1.2) * 0.06,
        M = Math.sin(v * 0.72 + b * 0.5) * 0.14 + Math.sin(v * 1.9 + 0.4) * 0.05,
        w = Math.sin(v * 0.55 + _ * 0.9) * 0.22 + Math.sin(_ * 2.4 + v * 1.3) * 0.06;
      m.setXYZ(y, v + S, _ + M, b + w);
    }
    (g.computeVertexNormals(), i.addGeometryRaw(g.index ? g.toNonIndexed() : g, n.iceArch));
  }
  for (let x = 0; x < 17; x++) {
    let g = 0.16 + (x / 16) * (Math.PI - 0.32),
      m = a + 0.1 + (x % 2) * 0.15,
      y = Math.cos(g) * m,
      v = c + Math.sin(g) * m + 0.18,
      _ = (s() - 0.5) * h * 0.85;
    i.sphere(1.25, n.snow, y, v, _, {
      scale: [1.15, 0.26 + s() * 0.12, 0.95 + s() * 0.35],
      wSeg: 12,
      hSeg: 7,
      rot: [0, s() * TAU, Math.PI / 2 - g],
    });
  }
  let u = new ConeGeometry(1, 1, 6, 1);
  for (let x = 0; x < 30; x++) {
    let g = 0.35 + s() * (Math.PI - 0.7),
      m = o - 0.05 + s() * 0.25,
      y = 0.6 + s() * 2.1,
      v = Math.cos(g) * m,
      _ = c + Math.sin(g) * m - y * 0.45,
      b = (s() - 0.5) * h * 0.82,
      S = 0.07 + s() * 0.13;
    i.add(u, s() > 0.4 ? n.iceLight : n.ice, {
      pos: [v, _, b],
      rot: [Math.PI, 0, 0],
      scale: [S, y, S],
    });
  }
  for (let x of [-1, 1]) {
    for (let g = 0; g < 5; g++)
      addSnowDrift(
        i,
        n,
        x * (7.1 + (s() - 0.5) * 2.2),
        (s() - 0.5) * 6.5,
        2 + s() * 1.2,
        1.3,
        0.28 + s() * 0.12,
        1,
        -0.1,
        n.snowBlue
      );
    for (let g = 0; g < 21; g++) {
      let m = 0.25 + s() * 0.95,
        y = x * (7.1 + (s() - 0.5) * 4.6),
        v = (s() - 0.5) * 10.5;
      addRock(
        i,
        s() > 0.45 ? n.ice : n.iceChunk,
        y,
        v,
        m * (0.8 + s() * 0.8),
        m * (0.6 + s() * 0.8),
        m * (0.8 + s() * 0.7),
        s() * 2,
        s() * TAU,
        s() * 2,
        -0.1
      );
    }
    for (let g = 0; g < 4; g++)
      addPole(
        i,
        n.ice,
        x * (9.6 + s() * 2.6),
        (s() - 0.5) * 7.5,
        0.5 + s() * 0.6,
        1.4 + s() * 2.2,
        0.5 + s() * 0.6,
        (s() - 0.5) * 0.5,
        (s() - 0.5) * 0.6,
        s() * TAU,
        -0.1
      );
  }
  for (let x = 0; x < 8; x++) {
    let g = x % 2 ? 1 : -1;
    addPole(
      i,
      n.iceLight,
      g * (8.5 + s() * 3.4),
      (s() - 0.5) * 8,
      0.42 + s() * 0.45,
      1.6 + s() * 2.6,
      0.42 + s() * 0.45,
      (s() - 0.5) * 0.4,
      (s() - 0.5) * 0.5,
      s() * TAU,
      -0.1
    );
  }
  (addFlagpole(i, n, -12.2, -4, 5, 0, "long", n.shipOrange, n.metalWhite, 0.25),
    addFlagpole(i, n, 12.4, 3.6, 4.3, 0, "small", n.shipOrange, n.metalWhite, 2.2),
    addRockCluster(i, n, 11.6, -4.6, 1),
    i.finalize(t, {
      name: "ice-arch",
      castShadow: !0,
      receiveShadow: !0,
    }));
  let f = glowSprite(r.glowTex, new Color(0.75, 0.9, 1), 1, 0.32);
  return (
    f.position.set(0, 7.3, 0),
    f.scale.set(8, 5, 1),
    t.add(f),
    r.addPennant(t, -12.2, 5.04, -4, 1.6, 0.5, 0.25, n.shipOrange),
    r.addPennant(t, 12.4, 4.34, 3.6, 1.1, 0.36, 2.3, n.shipOrange),
    {
      colliders: [
        {
          x: -7.25,
          z: 0,
          r: 3.15,
        },
        {
          x: 7.25,
          z: 0,
          r: 3.15,
        },
        {
          x: -11.3,
          z: -4,
          r: 1.1,
        },
        {
          x: 11.4,
          z: 3.5,
          r: 1.1,
        },
      ],
    }
  );
}
function buildOpeningDecor(r, e, t) {
  let { M: n } = t,
    i = new MeshBuilder(),
    s = makeRng(909),
    a = [
      [4.65, -3.7, 0.36, 0.6],
      [5.55, -5.2, 0.44, 0.78],
      [3.75, -1.35, 0.3, 0.48],
      [6.1, -8.4, 0.52, 0.9],
      [7.7, -6.4, 0.4, 0.7],
      [9.2, -3.2, 0.5, 0.85],
      [5.2, -0.2, 0.3, 0.45],
      [11, -8.8, 0.6, 1],
    ];
  for (let [x, g, m, y] of a) {
    let v = e.heightAt(x, g);
    (addPole(
      i,
      s() > 0.5 ? n.ice : n.iceChunk,
      x,
      g,
      m,
      y,
      m * 0.9,
      (s() - 0.5) * 0.5,
      (s() - 0.5) * 0.6,
      s() * TAU,
      v - 0.08
    ),
      addRock(i, n.iceChunk, x + 0.5, g + 0.4, m * 0.5, y * 0.35, m * 0.5, s(), s() * TAU, s(), v - 0.05));
  }
  let o = [
    [5.15, -2.35, 1.35, 0.27],
    [4.3, -6.2, 1, 0.22],
    [6.7, -4.1, 1.2, 0.24],
    [8, -9, 1.6, 0.26],
    [6.6, -0.8, 1.05, 0.22],
    [-8.4, 2.2, 1.9, 0.28],
    [-9.5, -4, 1.2, 0.22],
  ];
  for (let [x, g, m, y] of o) addSnowDrift(i, n, x, g, m, 1.4, y, 1, e.heightAt(x, g) - 0.02, n.snowBlue);
  let c = landmarks[0],
    l = c.x - -2.6,
    h = c.z - -0.6,
    d = Math.hypot(l, h),
    p = h / d,
    u = -l / d;
  for (let x = 0; x < 6; x++) {
    let g = 0.17 + x * 0.135,
      m = -2.6 + l * g + p * (2.6 + x * 0.15),
      y = -0.6 + h * g + u * (2.6 + x * 0.15),
      v = e.heightAt(m, y),
      _ = 2.7 + (x % 2) * 0.55;
    (i.cyl(0.035, 0.045, _, n.metalWhite, m, v + _ / 2, y, {
      seg: 7,
    }),
      i.sphere(0.055, n.shipOrange, m, v + _ + 0.02, y, {
        wSeg: 7,
        hSeg: 5,
      }),
      i.add(pennantGeometries.small, n.shipOrange, {
        pos: [m, v + _ - 0.08, y],
        rot: [0, 0.6 + x * 0.7, 0],
        scale: [1, 1, 1],
      }),
      addSnowDrift(i, n, m, y, 0.45, 1.2, 0.3, 1, v - 0.02, n.snowBlue));
  }
  for (let x = 0; x < 28; x++) {
    let g = s() * TAU,
      m = 32 + s() * 130,
      y = -2.6 + Math.cos(g) * m * 0.8,
      v = 25 + Math.sin(g) * m;
    if (Math.hypot(y + 2.6, v + 0.6) < 24) continue;
    let _ = e.heightAt(y, v),
      b = 0.2 + s() * 0.55;
    s() > 0.45
      ? addPole(
          i,
          n.iceChunk,
          y,
          v,
          b,
          b * (1.2 + s() * 1.3),
          b,
          (s() - 0.5) * 0.6,
          (s() - 0.5) * 0.8,
          s() * TAU,
          _ - 0.1
        )
      : addSnowDrift(i, n, y, v, 1.6 + s() * 1.8, 1.5, 0.2 + s() * 0.08, 0.85, _ - 0.04, n.snowBlue);
  }
  let f = new Group();
  ((f.name = "opening-decor"),
    r.add(f),
    i.finalize(f, {
      name: "opening-decor-mesh",
      castShadow: !0,
      receiveShadow: !0,
    }));
  for (let x = 0; x < 6; x++) {
    let g = 0.17 + x * 0.135,
      m = -2.6 + l * g + p * (2.6 + x * 0.15),
      y = -0.6 + h * g + u * (2.6 + x * 0.15),
      v = e.heightAt(m, y),
      _ = 2.7 + (x % 2) * 0.55;
    t.addPennant(f, m, v + _ - 0.08, y, 0.8, 0.3, 0.6 + x * 0.7, n.shipOrange);
  }
  return f;
}
