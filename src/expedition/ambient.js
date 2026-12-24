// [Expedition] 环境粒子：按季节/主题切换（落叶 / 花瓣 / 花粉 / 飘雪 / 钻石尘 / 扬尘），单 Points 着色器 1 draw call
(function () {
  const KINDS = {
    leaves: { count: 300, blending: NormalBlending, shape: 1, colors: [0xe3a13a, 0xd9772b, 0xc65128, 0xe6c25c, 0xb54628, 0xc98a3a], size: [0.18, 0.38], fall: 0.62, drift: 0.5, swirl: 1.0, opacity: 0.9, twinkle: 0 },
    petals: { count: 240, blending: NormalBlending, shape: 1, colors: [0xffd6e2, 0xf7b7cc, 0xffffff, 0xf2a7c0, 0xffe9f0], size: [0.11, 0.22], fall: 0.4, drift: 0.72, swirl: 1.35, opacity: 0.92, twinkle: 0 },
    pollen: { count: 160, blending: AdditiveBlending, shape: 0, colors: [0xffe9a8, 0xfff6d8, 0xe8f2c8], size: [0.05, 0.11], fall: 0.02, drift: 0.4, swirl: 1.6, opacity: 0.55, twinkle: 30 },
    snow: { count: 340, blending: NormalBlending, shape: 0, colors: [0xffffff, 0xeaf2ff, 0xdfeaff], size: [0.12, 0.26], fall: 1.15, drift: 0.45, swirl: 0.7, opacity: 0.82, twinkle: 0 },
    diamond: { count: 220, blending: AdditiveBlending, shape: 0, colors: [0xdfeeff, 0xbfe0ff], size: [0.05, 0.13], fall: 0, drift: 0.22, swirl: 0.4, opacity: 0.72, twinkle: 0 },
    dust: { count: 200, blending: NormalBlending, shape: 0, colors: [0xd9b98a, 0xc9a67a, 0xe6cfa8], size: [0.06, 0.14], fall: 0.04, drift: 1.4, swirl: 0.5, opacity: 0.48, twinkle: 0 },
    none: { count: 0 },
  };
  FHX.AMBIENT_KINDS = KINDS;

  FHX.createAmbient = function (scene, pack, opts = {}) {
    const look = FHX.artFor(pack);
    let kind = opts.kind;
    if (!kind) {
      if (opts.tokens && opts.tokens.particles) kind = opts.tokens.particles;
      else kind = look.scatter === 'trees' ? 'leaves' : 'diamond';
    }
    const cfg = KINDS[kind] || KINDS.diamond;
    const COUNT = cfg.count || 0;
    if (!COUNT) {
      return { group: null, kind, update() {}, dispose() {} };
    }
    const isFlower = cfg.shape === 1;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const misc = new Float32Array(COUNT * 4);
    const rng = FHX.rng(((pack.seed || 1) ^ 0x51ed) >>> 0);
    const data = [];
    const col = new Color();
    for (let i = 0; i < COUNT; i++) {
      const d = {
        x: rng() * 90 - 45,
        y: rng() * 26,
        z: rng() * 90 - 45,
        phase: rng() * Math.PI * 2,
        speed: 0.6 + rng() * 1.2,
        size: cfg.size[0] + rng() * (cfg.size[1] - cfg.size[0]),
        spin: rng() * Math.PI * 2,
        hue: rng(),
      };
      data.push(d);
      col.setHex(cfg.colors[Math.floor(d.hue * cfg.colors.length) % cfg.colors.length]);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
      misc[i * 4] = d.phase;
      misc[i * 4 + 1] = d.speed;
      misc[i * 4 + 2] = d.size;
      misc[i * 4 + 3] = d.spin;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new BufferAttribute(colors, 3));
    geo.setAttribute('aMisc', new BufferAttribute(misc, 4));
    geo.boundingSphere = new Sphere(new Vector3(), 1e6);
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: cfg.blending,
      uniforms: {
        uTime: { value: 0 },
        uScale: { value: 600 },
        uShape: { value: cfg.shape },
        uOpacity: { value: cfg.opacity },
        uTwinkle: { value: cfg.twinkle ? 1 : 0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute vec4 aMisc;
        uniform float uScale;
        varying vec3 vColor;
        varying float vSpin;
        void main() {
          vColor = aColor;
          vSpin = aMisc.w;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aMisc.z * uScale / max(1.0, -mv.z), 1.0, 76.0);
        }`,
      fragmentShader: `
        uniform float uShape;
        uniform float uOpacity;
        uniform float uTwinkle;
        uniform float uTime;
        varying vec3 vColor;
        varying float vSpin;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float cs = cos(vSpin), sn = sin(vSpin);
          p = mat2(cs, -sn, sn, cs) * p;
          if (uShape > 0.5) {
            float body = smoothstep(0.5, 0.34, length(vec2(p.x * 1.55, p.y * 0.72)));
            float rib = smoothstep(0.035, 0.0, abs(p.x));
            float a = body * (1.0 - rib * 0.3);
            if (a < 0.02) discard;
            gl_FragColor = vec4(vColor * (0.82 + 0.32 * body - rib * 0.2), a * uOpacity);
          } else {
            float r = length(p);
            float tw = uTwinkle > 0.5 ? 0.55 + 0.45 * sin(uTime * 3.2 + vSpin * 7.0) : 1.0;
            float a = smoothstep(0.5, 0.0, r) * tw;
            if (a < 0.02) discard;
            gl_FragColor = vec4(vColor * (uTwinkle > 0.5 ? 1.5 : 1.0), a * uOpacity);
          }
        }`,
    });
    const pts = new Points(geo, mat);
    pts.name = `ambient-${kind}`;
    pts.frustumCulled = false;
    pts.renderOrder = 4;
    scene.add(pts);
    return {
      group: pts,
      kind,
      update(dt, t, camera) {
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        const fall = cfg.fall, drift = cfg.drift, swirl = cfg.swirl;
        for (let i = 0; i < COUNT; i++) {
          const d = data[i];
          if (fall > 0.04) {
            d.y -= dt * fall * (0.55 + d.speed * 0.5);
            d.x += dt * (drift * (0.55 * Math.sin(t * 0.7 * swirl + d.phase) + 0.4));
            d.z += dt * (drift * 0.6 * Math.cos(t * 0.5 * swirl + d.phase * 1.3));
            if (d.y < 0) {
              d.y = 24 + rng() * 4;
              d.x = rng() * 90 - 45;
              d.z = rng() * 90 - 45;
            }
          } else {
            d.x += dt * (drift * 1.6 * Math.sin(t * 0.3 * swirl + d.phase) + drift * 0.25);
            d.z += dt * (drift * 1.3 * Math.cos(t * 0.27 * swirl + d.phase * 1.7));
            d.y += dt * 0.12 * Math.sin(t * 0.5 * swirl + d.phase * 2.1);
          }
          if (d.x > 48) d.x -= 96;
          if (d.x < -48) d.x += 96;
          if (d.z > 48) d.z -= 96;
          if (d.z < -48) d.z += 96;
          positions[i * 3] = cx + d.x;
          positions[i * 3 + 1] = cy + d.y - 6;
          positions[i * 3 + 2] = cz + d.z;
        }
        geo.attributes.position.needsUpdate = true;
        mat.uniforms.uTime.value = t;
        mat.uniforms.uScale.value = window.innerHeight * (pixelRatio || 1) * ((FHX.rt && FHX.rt.renderScale) || 1) * 0.72;
      },
      dispose() {
        scene.remove(pts);
        geo.dispose();
        mat.dispose();
      },
    };
  };
})();
