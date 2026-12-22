// [游戏代码] 夜空与极光
var TAU_NIGHT = Math.PI * 2;
function makeNightSkyTexture(r) {
  let { canvas: i, ctx: s } = makeCanvas(2048, 1024),
    a = makeRng(7813),
    o = s.createLinearGradient(0, 0, 0, 512);
  (o.addColorStop(0, "#01040d"),
    o.addColorStop(0.45, "#030b18"),
    o.addColorStop(0.78, "#061a28"),
    o.addColorStop(0.93, "#0a2b35"),
    o.addColorStop(1, "#103b42"),
    (s.fillStyle = o),
    s.fillRect(0, 0, 2048, 512));
  let c = s.createLinearGradient(0, 512, 0, 1024);
  (c.addColorStop(0, "#071922"),
    c.addColorStop(0.4, "#030b12"),
    c.addColorStop(1, "#010407"),
    (s.fillStyle = c),
    s.fillRect(0, 512, 2048, 512),
    (s.globalCompositeOperation = "lighter"));
  let l = (u) => 0.24 - (u / 2048 - 0.5) * 0.19 + Math.sin((u / 2048) * TAU_NIGHT * 2 + 0.6) * 0.025;
  for (let u = 0; u < 380; u++) {
    let f = a() * 2048,
      x = (l(f) + (a() - 0.5) * 0.08) * 512,
      g = 16 + a() * 72,
      m = (0.03 + a() * 0.075) * Math.exp(-Math.pow((x / 512 - l(f)) / 0.055, 2)),
      y = s.createRadialGradient(f, x, 0, f, x, g),
      v = a() > 0.55 ? "158,186,236" : "212,208,238";
    (y.addColorStop(0, `rgba(${v},${m})`),
      y.addColorStop(1, "rgba(0,0,0,0)"),
      (s.fillStyle = y),
      s.fillRect(f - g, x - g, g * 2, g * 2));
  }
  s.globalCompositeOperation = "source-over";
  for (let u = 0; u < 110; u++) {
    let f = a() * 2048,
      x = (l(f) + (a() - 0.5) * 0.035 + 0.006) * 512,
      g = 8 + a() * 42,
      m = 0.06 + a() * 0.12,
      y = s.createRadialGradient(f, x, 0, f, x, g);
    (y.addColorStop(0, `rgba(2,5,12,${m})`),
      y.addColorStop(1, "rgba(2,5,12,0)"),
      (s.fillStyle = y),
      s.fillRect(f - g, x - g, g * 2, g * 2));
  }
  s.globalCompositeOperation = "lighter";
  for (let u = 0; u < 5200; u++) {
    let f = a() * 2048,
      g = Math.pow(a(), 0.82) * 0.99 * 512,
      m = Math.exp(-Math.pow((g / 512 - l(f)) / 0.085, 2));
    if (a() > 0.36 + m * 0.64) continue;
    let y = a() < 0.018 + m * 0.03,
      v = y ? 1.1 + a() * 1.6 : 0.28 + a() * 0.72,
      _ = y ? 0.65 + a() * 0.35 : 0.2 + a() * 0.65,
      S = a() < 0.22 ? `rgba(255,225,192,${_})` : a() < 0.35 ? `rgba(184,214,255,${_})` : `rgba(238,244,255,${_})`;
    if (((s.fillStyle = S), s.beginPath(), s.arc(f, g, v, 0, TAU_NIGHT), s.fill(), y)) {
      let M = s.createRadialGradient(f, g, 0, f, g, v * 8);
      (M.addColorStop(0, `rgba(210,230,255,${0.28 * _})`),
        M.addColorStop(1, "rgba(0,0,0,0)"),
        (s.fillStyle = M),
        s.fillRect(f - v * 8, g - v * 8, v * 16, v * 16));
    }
  }
  for (let u = 0; u < 4; u++) {
    let f = 100 + a() * 1848,
      x = 40 + a() * 250,
      g = 30 + a() * 60,
      m = s.createLinearGradient(f, x, f + g, x + g * 0.35);
    (m.addColorStop(0, "rgba(220,235,255,0)"),
      m.addColorStop(0.5, "rgba(220,235,255,.4)"),
      m.addColorStop(1, "rgba(220,235,255,0)"),
      (s.strokeStyle = m),
      (s.lineWidth = 1.2),
      s.beginPath(),
      s.moveTo(f, x),
      s.lineTo(f + g, x + g * 0.35),
      s.stroke());
  }
  s.globalCompositeOperation = "source-over";
  let h = canvasTexture(i, {
    anisotropy: 4,
  });
  ((h.mapping = EquirectangularReflectionMapping), (h.wrapS = RepeatWrapping), (h.wrapT = ClampToEdgeWrapping));
  let d = new PMREMGenerator(r);
  d.compileEquirectangularShader();
  let p = d.fromEquirectangular(h);
  return {
    texture: h,
    environment: p.texture,
    pmrem: d,
  };
}
var AURORA_VERT = `
  uniform float uTime;
  uniform float uPhase;
  uniform float uBase;
  uniform float uHeight;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float v = uv.y;
    // gentle breathing of the whole curtain + vertical rays bending in the wind
    p.y += sin(uv.x * 6.2831853 * 3.0 + uTime * 0.23 + uPhase) * 55.0 * (0.4 + v);
    p.y += sin(uv.x * 6.2831853 * 9.0 - uTime * 0.31 + uPhase * 2.0) * 35.0 * v;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,
  AURORA_FRAG = `
  precision highp float;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPhase;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec2 vUv;

  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  float noise1(float x) {
    float i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(hash(i), hash(i + 1.0), f);
  }
  float fbm1(float x) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * noise1(x); x = x * 2.03 + 11.7; a *= 0.5; }
    return s;
  }

  void main() {
    float u = vUv.x;
    float v = vUv.y;
    float a = u * 6.2831853 + uPhase;
    float t = uTime * 0.06;

    // big drifting gaps and folds along the oval — clear windows show the stars
    float drift = fbm1(cos(a) * 1.9 + t * 1.4 + 4.1 + uPhase) * 0.72 + 0.28 * sin(a * 2.0 + uTime * 0.045 + uPhase * 1.7);
    float gate = smoothstep(-0.25, 0.25, sin(a * 2.0 - uTime * 0.03 + uPhase + 0.7));
    float gaps = smoothstep(0.38, 0.7, drift + 0.06) * (0.3 + 0.7 * gate);

    // vertical rays: high-frequency stripes that wander slowly
    float raySeed = a * 19.0 + sin(a * 5.0 + uTime * 0.2 + uPhase) * 3.2 + v * 2.4;
    float rays = 0.5 + 0.5 * noise1(raySeed * 3.1);
    rays *= 0.68 + 0.32 * sin(a * 74.0 + sin(a * 13.0 + uTime * 0.4 + uPhase) * 3.0 + v * 4.0);
    float fine = noise1(a * 163.0 + uTime * 0.7 + uPhase);
    rays = pow(max(rays + fine * 0.22, 0.0), 1.5);

    // vertical falloff: sharp lower hem, long fading rays above
    float hem = smoothstep(0.0, 0.055, v);
    float topFade = 1.0 - smoothstep(0.45, 1.0, v);
    float body = pow(1.0 - v, 1.35) * hem;
    float edge = exp(-pow((v - 0.028) / 0.035, 2.0));

    float alpha = gaps * (body * (0.16 + 0.46 * rays) + edge * 0.42 * (0.5 + 0.5 * rays)) * topFade;
    vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.42, v));
    col = mix(col, uColorC, smoothstep(0.38, 0.95, v));
    col += uColorA * edge * 1.2;
    col *= 0.66 + 0.6 * rays;
    gl_FragColor = vec4(col, clamp(alpha * uOpacity, 0.0, 1.0));
  }
`;
function buildAurora() {
  let r = new Group();
  r.name = "aurora";
  let e = [
      {
        radius: 1900,
        base: 360,
        height: 560,
        phase: 0,
        opacity: 0.88,
        A: [0.16, 1.05, 0.52],
        B: [0.06, 0.62, 0.7],
        C: [0.32, 0.26, 0.74],
        seg: 260,
        seed: 1,
      },
      {
        radius: 2700,
        base: 520,
        height: 680,
        phase: 2.1,
        opacity: 0.5,
        A: [0.22, 0.9, 0.58],
        B: [0.18, 0.42, 0.82],
        C: [0.55, 0.25, 0.7],
        seg: 280,
        seed: 2,
      },
      {
        radius: 3500,
        base: 600,
        height: 900,
        phase: 4.3,
        opacity: 0.28,
        A: [0.18, 0.85, 0.55],
        B: [0.12, 0.5, 0.72],
        C: [0.38, 0.3, 0.7],
        seg: 220,
        seed: 3,
      },
    ],
    t = [];
  for (let n of e) {
    let i = n.seg,
      s = 8,
      a = new Float32Array((i + 1) * (s + 1) * 3),
      o = new Float32Array((i + 1) * (s + 1) * 2),
      c = [],
      l = 0,
      h = 0;
    for (let x = 0; x <= s; x++) {
      let g = x / s;
      for (let m = 0; m <= i; m++) {
        let y = (m / i) * TAU_NIGHT,
          v = Math.sin(y * 3 + n.phase) * 46 + Math.sin(y * 7 - n.phase * 1.7) * 22,
          _ = n.radius + Math.sin(y * 2 + n.phase + 1.1) * 160 + g * 60;
        ((a[l++] = Math.cos(y) * _),
          (a[l++] = n.base + v + g * n.height),
          (a[l++] = Math.sin(y) * _),
          (o[h++] = m / i),
          (o[h++] = g));
      }
    }
    let d = i + 1;
    for (let x = 0; x < s; x++)
      for (let g = 0; g < i; g++) {
        let m = x * d + g,
          y = m + 1,
          v = m + d,
          _ = v + 1;
        c.push(m, v, y, y, v, _);
      }
    let p = new BufferGeometry();
    (p.setAttribute("position", new BufferAttribute(a, 3)),
      p.setAttribute("uv", new BufferAttribute(o, 2)),
      p.setIndex(c),
      (p.boundingSphere = new Sphere(new Vector3(), 6e3)));
    let u = new ShaderMaterial({
      uniforms: {
        uTime: {
          value: 0,
        },
        uOpacity: {
          value: 0,
        },
        uPhase: {
          value: n.phase,
        },
        uBase: {
          value: n.base,
        },
        uHeight: {
          value: n.height,
        },
        uColorA: {
          value: new Color(...n.A),
        },
        uColorB: {
          value: new Color(...n.B),
        },
        uColorC: {
          value: new Color(...n.C),
        },
      },
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: !0,
      depthWrite: !1,
      depthTest: !0,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: !1,
    });
    t.push({
      mat: u,
      peak: n.opacity,
    });
    let f = new Mesh(p, u);
    ((f.frustumCulled = !1), (f.renderOrder = 3), r.add(f));
  }
  return (
    (r.visible = !1),
    {
      group: r,
      materials: t,
    }
  );
}
function createNightKit(r, e) {
  let t = !1,
    n = null,
    i = null,
    s = 0;
  return {
    get ready() {
      return t;
    },
    build() {
      t || ((t = !0), (n = makeNightSkyTexture(e)), (i = buildAurora()), r.add(i.group));
    },
    get skyTexture() {
      return n?.texture;
    },
    get environment() {
      return n?.environment;
    },
    get auroraGroup() {
      return i?.group;
    },
    setLevel(a) {
      if (((s = clamp(a, 0, 1)), i)) {
        i.group.visible = s > 0.002;
        for (let { mat: o, peak: c } of i.materials) o.uniforms.uOpacity.value = s * c;
      }
    },
    update(a, o, c) {
      if (t && i) {
        i.group.position.set(o, 0, c);
        for (let { mat: l } of i.materials) l.uniforms.uTime.value = a;
      }
    },
  };
}
