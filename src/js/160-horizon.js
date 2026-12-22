// [游戏代码] 地平线远山
function buildWorld(r, e, t, { quality: n = "high" } = {}) {
  let i = radialGradientTexture(
      [
        [0, "rgba(255,255,255,1)"],
        [0.2, "rgba(255,255,255,.72)"],
        [0.52, "rgba(255,255,255,.18)"],
        [1, "rgba(255,255,255,0)"],
      ],
      128
    ),
    s = {
      M: createWorldMaterials(),
      textures: t,
      terrain: e,
      glowTex: i,
      updaters: [],
      lights: [],
      icePatches: [],
      extraMeshes: [],
    };
  s.addPennant = (h, d, p, u, f, x, g, m) => {
    let y = makePennantGeometry(f, x),
      v = new Mesh(y, m);
    (v.position.set(d, p, u), (v.rotation.y = g), (v.castShadow = !1), h.add(v));
    let _ = Math.abs(Math.sin(d * 0.37 + u * 0.53)) * TAU;
    return (
      s.updaters.push((b, S) => {
        ((v.rotation.y = g + Math.sin(S * 3.1 + _) * 0.3 + Math.sin(S * 7.3 + _ * 1.7) * 0.1),
          (v.rotation.z = Math.sin(S * 2.2 + _) * 0.07));
      }),
      v
    );
  };
  let a = {
      ridge: buildWindRidge,
      blueice: buildBlueIce,
      wreck: buildIcebreaker,
      camp: buildWreck,
      station: buildWeatherStation,
      arch: buildIceArch,
    },
    o = [],
    c = [];
  for (let h of landmarks) {
    let d = a[h.id];
    if (!d) continue;
    let p = new Group();
    p.name = `site-${h.id}`;
    let u = e.heightAt(h.x, h.z);
    (p.position.set(h.x, u, h.z), (p.rotation.y = h.yaw), r.add(p));
    let f = s.lights.length,
      x = s.updaters.length,
      g = {};
    try {
      g = d(s, h, p) || {};
    } catch (y) {
      console.error("[world] failed to build", h.id, y);
    }
    for (let y = f; y < s.lights.length; y++) {
      let v = s.lights[y];
      v.parent || p.add(v);
    }
    let m = (g.colliders || []).map((y) => {
      let v = offsetByYaw(h, y.x, y.z),
        _ = {
          x: v.x,
          z: v.z,
          r: y.r,
          site: h.id,
        };
      return (
        o.push(_),
        {
          x: v.x,
          z: v.z,
          r: y.r,
        }
      );
    });
    c.push({
      lm: h,
      group: p,
      colliders: m,
      updaterStart: x,
      updaterEnd: s.updaters.length,
    });
  }
  let l = buildOpeningDecor(r, e, s);
  return {
    ctx: s,
    sites: c,
    colliders: o,
    decor: l,
    update(h, d, p) {
      for (let u = 0; u < s.updaters.length; u++)
        try {
          s.updaters[u](h, d, p);
        } catch {}
    },
  };
}
function buildHorizon(r, { quality: e = "high" } = {}) {
  let t = e === "low" ? 480 : 1e3,
    n = 32,
    i = 4600,
    s = 10800,
    a = Math.PI * 2;
  function o(O, L) {
    let G = Math.sin(O * 127.1 + L * 311.7) * 43758.5453123;
    return G - Math.floor(G);
  }
  function c(O, L) {
    let G = Math.floor(O),
      W = Math.floor(L),
      K = O - G,
      ne = L - W,
      oe = K * K * (3 - 2 * K),
      he = ne * ne * (3 - 2 * ne),
      ee = o(G, W),
      ie = o(G + 1, W),
      ce = o(G, W + 1),
      de = o(G + 1, W + 1);
    return (ee * (1 - oe) + ie * oe) * (1 - he) + (ce * (1 - oe) + de * oe) * he;
  }
  function l(O, L, G = 4) {
    let W = 0,
      K = 0.5,
      ne = O,
      oe = L;
    for (let he = 0; he < G; he++) {
      W += K * c(ne, oe);
      let ee = ne * 2.07 + oe * 0.31 + 13.7,
        ie = oe * 2.07 - ne * 0.22 + 7.1;
      ((ne = ee), (oe = ie), (K *= 0.5));
    }
    return W;
  }
  function h(O) {
    return ((O = (O + Math.PI) % a), O < 0 && (O += a), O - Math.PI);
  }
  function d(O, L, G) {
    let W = h(O - L) / G;
    return Math.exp(-0.5 * W * W);
  }
  function p(O) {
    let L = 55;
    return (
      (L += 930 * d(O, 0.31, 0.075)),
      (L += 1230 * d(O, 0.57, 0.085)),
      (L += 990 * d(O, 0.9, 0.115)),
      (L += 720 * d(O, 1.38, 0.2)),
      (L += 1040 * d(O, -0.42, 0.07)),
      (L += 1360 * d(O, -0.73, 0.078)),
      (L += 960 * d(O, -1.08, 0.115)),
      (L += 700 * d(O, -1.58, 0.22)),
      (L += 860 * d(O, -1.48, 0.1)),
      (L += 720 * d(O, -1.92, 0.13)),
      (L += 680 * d(O, 1.82, 0.14)),
      (L += 760 * d(O, 2.62, 0.2)),
      (L += 820 * d(O, 2.2, 0.3)),
      (L += 940 * d(O, Math.PI, 0.3)),
      (L += 800 * d(O, -2.62, 0.28)),
      L * 0.74
    );
  }
  let u = t + 1,
    f = new Float32Array(u * (n + 1) * 3),
    x = new Float32Array(u * (n + 1) * 3),
    g = [],
    m = new Color(2899796),
    y = new Color(5794685),
    v = new Color(15791611),
    _ = new Color(12571876),
    b = new Color(),
    S = 0,
    M = 0;
  for (let O = 0; O <= n; O++) {
    let L = O / n,
      G = i + (s - i) * L;
    for (let W = 0; W <= t; W++) {
      let K = (W / t) * a - Math.PI,
        ne = Math.cos(K),
        oe = Math.sin(K),
        he =
          Math.pow(Math.sin(Math.min(1, L * 1.06) * Math.PI), 0.62) *
          (0.55 + 0.45 * smoothstep(0.03, 0.34, L)) *
          (1 - 0.35 * smoothstep(0.68, 1, L)),
        ee = 1 - 0.36 * smoothstep(0.64, 1, L),
        ie = p(K),
        ce = l(ne * 2.3 + 1.7, oe * 2.3 - 0.8, 4) - 0.5,
        de = l(ne * 6.4 + 4.1, oe * 6.4 + 1.4, 3) - 0.5,
        I = l(ne * 18 - 2.2, oe * 18 + 6.3, 2) - 0.5,
        T = l(ne * 41 + 2.8, oe * 41 - 5.1, 2) - 0.5,
        H = 1 - Math.abs(2 * l(ne * 4.4 + 7.3, oe * 4.4 - 2.6, 3) - 1),
        j = (H - 0.62) * 560,
        P = ie * he * ee + (ce * 330 + de * 540 + I * 290 + T * 120 + j * 1) * he * Math.pow(L, 0.55),
        U = Math.pow(Math.max(0, Math.sin(K * 5 + 1.6) * Math.sin(K * 3 - 0.7)), 3) * 0.35;
      ((P *= 1 - U * he), O === 0 && (P = -15));
      let A = ne * G,
        F = oe * G;
      ((f[S++] = A), (f[S++] = P), (f[S++] = F));
      let B = clamp(smoothstep(120, 560, P) + de * 0.22 + (H - 0.64) * 0.2, 0, 1),
        J = clamp(0.35 + ce * 0.8 + I * 0.3, 0, 1);
      b.copy(m).lerp(y, J);
      let V = v.clone().lerp(_, clamp(0.25 + de * 0.7, 0, 1));
      (b.lerp(V, B), (x[M++] = b.r), (x[M++] = b.g), (x[M++] = b.b));
    }
  }
  let w = t + 1;
  for (let O = 0; O < n; O++)
    for (let L = 0; L < t; L++) {
      let G = O * w + L,
        W = G + 1,
        K = G + w,
        ne = K + 1;
      g.push(G, K, W, W, K, ne);
    }
  let C = new BufferGeometry();
  (C.setAttribute("position", new BufferAttribute(f, 3)),
    C.setAttribute("color", new BufferAttribute(x, 3)),
    C.setIndex(g),
    C.computeVertexNormals(),
    C.computeBoundingSphere());
  let D = new MeshStandardMaterial({
      name: "distant-mountains",
      vertexColors: !0,
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.55,
      fog: !0,
    }),
    N = new Mesh(C, D);
  ((N.frustumCulled = !1), (N.castShadow = !1), (N.receiveShadow = !1), (N.name = "horizon"));
  let z = new Group();
  return (
    (z.name = "horizon-ring"),
    z.add(N),
    r.add(z),
    {
      group: z,
      mesh: N,
      update(O, L) {
        ((z.position.x = O), (z.position.z = L));
      },
    }
  );
}
