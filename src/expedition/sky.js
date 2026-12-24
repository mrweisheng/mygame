// [Expedition] 程序化天空穹顶：渐变天空 + 太阳/月亮 + 光晕 + 程序化云带 + 星空，随时段/季节/天气统一变色
(function () {
  const SKY_VERT = `
    varying vec3 vDir;
    void main() {
      vDir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const SKY_FRAG = `
    precision highp float;
    uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uGround, uCloudColor, uCloudShade;
    uniform float uTime, uStars, uCloudCover, uSunGlow, uWind;
    varying vec3 vDir;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(11.7, 5.3); a *= 0.5; }
      return v;
    }
    void main() {
      vec3 dir = normalize(vDir);
      float y = dir.y;
      float up = pow(clamp(y, 0.0, 1.0), 0.55);
      vec3 col = mix(uHorizon, uZenith, up);
      col = mix(col, uGround, smoothstep(0.0, 0.12, -y));
      vec3 sd = normalize(uSunDir);
      float sdot = max(dot(dir, sd), 0.0);
      float disc = smoothstep(0.99962, 0.9999, sdot);
      float glow = pow(sdot, 64.0) * 0.5 + pow(sdot, 8.0) * 0.16;
      col += uSunColor * (disc * 2.6 + glow) * uSunGlow;
      if (y > 0.005) {
        vec2 uv = dir.xz / (y + 0.22) * 1.85 + vec2(uTime * 0.0045 * uWind, uTime * 0.0018 * uWind);
        float n = fbm(uv * 1.15);
        float n2 = fbm(uv * 2.6 + vec2(3.7, 1.9));
        float shape = n * 0.72 + n2 * 0.28;
        float cov = smoothstep(0.5 - uCloudCover * 0.32, 0.78 - uCloudCover * 0.14, shape) * smoothstep(0.0, 0.12, y);
        float lit = pow(max(dot(dir, normalize(sd + vec3(0.0, 0.22, 0.0))), 0.0), 2.0);
        vec3 cc = mix(uCloudShade * 0.82, uCloudColor, 0.2 + 0.7 * lit);
        col = mix(col, cc, cov * 0.86);
      }
      if (uStars > 0.01 && y > 0.0) {
        vec2 suv = vec2(atan(dir.z, dir.x), asin(clamp(y, -1.0, 1.0))) * 46.0;
        vec2 id = floor(suv);
        vec2 f = fract(suv) - 0.5;
        float rnd = hash(id);
        vec2 off = vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5;
        float d = length(f - off * 0.65);
        float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 2.2) + rnd * 40.0);
        float star = smoothstep(0.085, 0.0, d) * step(0.8, rnd) * tw;
        col += vec3(0.85, 0.92, 1.0) * star * uStars * (0.65 + 0.5 * smoothstep(0.0, 0.35, y));
      }
      gl_FragColor = vec4(col, 1.0);
    }`;

  FHX.createSkyDome = function (scene) {
    const geo = new SphereGeometry(1, 32, 20);
    const uniforms = {
      uSunDir: { value: new Vector3(0, 0.12, 1).normalize() },
      uSunColor: { value: new Color(0xffd2a2) },
      uZenith: { value: new Color(0x335f8f) },
      uHorizon: { value: new Color(0xe8b98a) },
      uGround: { value: new Color(0x8a8f9c) },
      uCloudColor: { value: new Color(0xf2d2ae) },
      uCloudShade: { value: new Color(0x8a8a98) },
      uTime: { value: 0 },
      uStars: { value: 0 },
      uCloudCover: { value: 0.36 },
      uSunGlow: { value: 1 },
      uWind: { value: 1 },
    };
    const mat = new ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: 1, // BackSide（打包的 Three 核心未导出该常量）
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const mesh = new Mesh(geo, mat);
    mesh.name = 'sky-dome';
    mesh.scale.setScalar(9500);
    mesh.frustumCulled = false;
    mesh.renderOrder = -100;
    scene.add(mesh);
    return {
      mesh,
      uniforms,
      setLook(l) {
        if (l.sunDir) uniforms.uSunDir.value.set(l.sunDir[0], l.sunDir[1], l.sunDir[2]).normalize();
        if (l.sunColor) setRgb(uniforms.uSunColor.value, l.sunColor);
        if (l.zenith) setRgb(uniforms.uZenith.value, l.zenith);
        if (l.horizon) setRgb(uniforms.uHorizon.value, l.horizon);
        if (l.ground) setRgb(uniforms.uGround.value, l.ground);
        if (l.cloud) setRgb(uniforms.uCloudColor.value, l.cloud);
        if (l.cloudShade) setRgb(uniforms.uCloudShade.value, l.cloudShade);
        if (l.cloudCover != null) uniforms.uCloudCover.value = l.cloudCover;
        if (l.stars != null) uniforms.uStars.value = l.stars;
        if (l.sunGlow != null) uniforms.uSunGlow.value = l.sunGlow;
        if (l.wind != null) uniforms.uWind.value = l.wind;
      },
      update(time, camera) {
        mesh.position.copy(camera.position);
        uniforms.uTime.value = time;
      },
      dispose() {
        scene.remove(mesh);
        geo.dispose();
        mat.dispose();
      },
    };
  };
  function setRgb(color, rgb) {
    if (rgb && rgb.isColor) color.copy(rgb);
    else if (Array.isArray(rgb)) color.setRGB(rgb[0], rgb[1], rgb[2], SRGBColorSpace);
    else if (typeof rgb === 'number') color.setHex(rgb);
  }
})();
