// [游戏代码] 资源配置、全局配置、冻河公式、地标表、地形
var resolveAsset = (r) => (typeof window < "u" && window.__FROZEN_ASSETS?.[r]) || r,
  assetUrl = {
    sky: resolveAsset("./assets/sky/arctic_dusk_4k.hdr"),
    height: resolveAsset("./assets/textures/height_rg.png"),
    snowDiffuse: resolveAsset("./assets/textures/snow_diff_2k.jpg"),
    snowNormal: resolveAsset("./assets/textures/snow_nor_gl_2k.jpg"),
    snowRough: resolveAsset("./assets/textures/snow_rough_2k.jpg"),
    iceDiffuse: resolveAsset("./assets/textures/ice_diff_1k.jpg"),
    iceNormal: resolveAsset("./assets/textures/ice_nor_1k.jpg"),
    iceRough: resolveAsset("./assets/textures/ice_rough_1k.jpg"),
  },
  heightmapConfig = {
    tile: 1024,
    min: -2,
    max: 2,
    resolution: 512,
  },
  worldConfig = {
    rotation: -0.882596,
    sunElevation: 0.1158,
    sunDir: [0, 0.1158, 0.9933],
    fogColor: 11451333,
    fogDensity: 13e-5,
  },
  gameConfig = {
    car: {
      x: -2.6,
      z: -0.6,
      heading: 0.19,
    },
    introCamera: {
      x: 2.55,
      z: -11.6,
      height: 1.58,
      fov: 46.5,
    },
    introLook: {
      x: 0.05,
      y: 1.92,
      z: 3,
    },
    maxSpeed: 27.8,
  };
function channelCenter(r) {
  return -6 + 10 * Math.sin(r * 0.016 + 0.3) + 4 * Math.sin(r * 0.05);
}
function channelWidth(r) {
  return 8 + 2.5 * Math.sin(r * 0.021 + 1) + 2 * Math.sin(r * 0.061 + 2.2);
}
function iceFactor(r, e) {
  let t = Math.abs(r - channelCenter(e));
  return 1 - smoothstep(channelWidth(e) - 2, channelWidth(e) + 3.5, t);
}
var landmarks = [
    {
      id: "ridge",
      index: 1,
      x: -52,
      z: 185,
      yaw: 0.52,
      cn: "风蚀冰脊",
      en: "WIND RIDGE",
      desc: "风把雪雕成刀刃，冰脊在低光里泛着蓝。",
      radius: 36,
      mapRadius: 28,
    },
    {
      id: "blueice",
      index: 2,
      x: 116,
      z: 392,
      yaw: -0.35,
      cn: "蓝冰",
      en: "BLUE ICE",
      desc: "千年积雪被风剥开，露出冰川最安静的心脏。",
      radius: 38,
      mapRadius: 26,
    },
    {
      id: "wreck",
      index: 3,
      x: 236,
      z: 722,
      yaw: 1.74,
      cn: "冻船",
      en: "THE WRECK",
      desc: "破冰船“北风号”停在时间的裂缝里，像一句没说完的话。",
      radius: 56,
      mapRadius: 40,
    },
    {
      id: "camp",
      index: 4,
      x: 28,
      z: 1012,
      yaw: -0.42,
      cn: "极地营地",
      en: "BASE CAMP",
      desc: "橙色帐篷，是白色世界里最小的火。",
      radius: 38,
      mapRadius: 27,
    },
    {
      id: "station",
      index: 5,
      x: -236,
      z: 1282,
      yaw: -0.62,
      cn: "观测站",
      en: "WEATHER STATION",
      desc: "这里记录风、温度，也记录每一个经过的人。",
      radius: 36,
      mapRadius: 25,
    },
    {
      id: "arch",
      index: 6,
      x: -94,
      z: 1626,
      yaw: 0.38,
      cn: "冰拱",
      en: "ICE ARCH",
      desc: "海水与风用一整个冬天，雕出一扇通向极夜的门。",
      radius: 40,
      mapRadius: 26,
    },
  ],
  cameraPresets = [
    {
      id: "chase",
      cn: "追尾",
      en: "CHASE",
      height: 3.62,
      behind: 8.9,
      side: 0,
      lookHeight: 2.1,
      lookAhead: 2.7,
      fov: 57,
    },
    {
      id: "low",
      cn: "低机位",
      en: "LOW",
      height: 1.18,
      behind: 7.4,
      side: -1.8,
      lookHeight: 1.75,
      lookAhead: 4,
      fov: 62,
    },
    {
      id: "drone",
      cn: "航拍",
      en: "DRONE",
      height: 8.2,
      behind: 13.6,
      side: 1.2,
      lookHeight: 1.2,
      lookAhead: 2,
      fov: 48,
    },
  ],
  gpsOrigin = {
    latMin: 4680 + 13.4,
    lonMin: 900 + 39.2,
  };
function nextLandmark(r, e = landmarks) {
  return e.find((t) => !r.has(t.id)) || null;
}
async function loadHeightmap(r) {
  let e = new Image();
  ((e.decoding = "async"), (e.src = r), await e.decode());
  let t = e.naturalWidth,
    n = e.naturalHeight,
    i = document.createElement("canvas");
  ((i.width = t), (i.height = n));
  let s = i.getContext("2d", {
    willReadFrequently: !0,
  });
  s.drawImage(e, 0, 0);
  let a = s.getImageData(0, 0, t, n).data,
    o = new Float32Array(t * n);
  for (let c = 0; c < t * n; c++) {
    let l = a[c * 4] * 256 + a[c * 4 + 1];
    o[c] = heightmapConfig.min + (heightmapConfig.max - heightmapConfig.min) * (l / 65535);
  }
  return {
    width: t,
    height: n,
    heights: o,
  };
}
var Terrain = class {
  constructor(e, t, n, { quality: i = "high" } = {}) {
    ((this.scene = e),
      (this.width = t.width),
      (this.height = t.height),
      (this.heights = t.heights),
      (this.quality = i),
      (this.core = {
        x0: -1024,
        x1: 1024,
        z0: -512,
        z1: 2048,
      }),
      (this.fineCell = i === "high" ? 4 : 8),
      (this.coarse = {
        x0: -8192,
        x1: 8192,
        z0: -8192,
        z1: 10240,
      }),
      (this.coarseCell = 64));
    let s = n.diffuse,
      a = n.normal,
      o = n.roughness,
      c = n.iceDiffuse,
      l = n.iceNormal,
      h = n.iceRough;
    ((this.material = new MeshStandardMaterial({
      map: s,
      normalMap: a,
      normalScale: new Vector2(0.8, 0.8),
      roughnessMap: o,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 1,
      dithering: !0,
    })),
      (this.material.onBeforeCompile = (d) => {
        ((d.uniforms.uIceDiff = {
          value: c,
        }),
          (d.uniforms.uIceNormal = {
            value: l,
          }),
          (d.uniforms.uIceRough = {
            value: h,
          }),
          (d.vertexShader = d.vertexShader
            .replace(
              "#include <common>",
              `
          #include <common>
          varying vec3 vTerrainWorld;
          varying vec3 vTerrainNormalW;
          `
            )
            .replace(
              "#include <begin_vertex>",
              `
          #include <begin_vertex>
          vTerrainWorld = transformed;
          vTerrainNormalW = normalize(normal);
          `
            )),
          (d.fragmentShader = d.fragmentShader
            .replace(
              "#include <common>",
              `
          #include <common>
          varying vec3 vTerrainWorld;
          varying vec3 vTerrainNormalW;
          uniform sampler2D uIceDiff;
          uniform sampler2D uIceNormal;
          uniform sampler2D uIceRough;

          float tfHash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }
          float tfNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = tfHash12(i);
            float b = tfHash12(i + vec2(1.0, 0.0));
            float c = tfHash12(i + vec2(0.0, 1.0));
            float d = tfHash12(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float tfFbm(vec2 p) {
            float s = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              s += a * tfNoise(p);
              p = p * 2.03 + vec2(17.7, 9.2);
              a *= 0.5;
            }
            return s;
          }
          float tfFbm2(vec2 p) {
            float s = 0.0;
            float a = 0.5;
            for (int i = 0; i < 2; i++) {
              s += a * tfNoise(p);
              p = p * 2.08 + vec2(7.7, 3.2);
              a *= 0.5;
            }
            return s;
          }
          `
            )
            .replace(
              "#include <map_fragment>",
              `
          float terrainIceMix = 1.0;
          {
            vec2 wp = vTerrainWorld.xz;
            vec2 macroP = wp * 0.0075 + vec2(21.0, 4.0);
            float macro = tfFbm2(macroP);
            float broad = tfFbm(wp * 0.0046 + vec2(4.3, -1.7));
            float warp = tfFbm2(wp * 0.022 + vec2(11.0, 2.0));
            float pores = tfFbm2(wp * 0.043 + vec2(3.7, 8.1));

            // The winding frozen river — must match channelCenter/channelWidth in config.js
            float chCenter = -6.0 + 10.0 * sin(wp.y * 0.016 + 0.3) + 4.0 * sin(wp.y * 0.05);
            float chWidth = 8.0 + 2.5 * sin(wp.y * 0.021 + 1.0) + 2.0 * sin(wp.y * 0.061 + 2.2);
            float ch = 1.0 - smoothstep(chWidth - 2.0, chWidth + 3.5, abs(wp.x - chCenter));
            ch = smoothstep(0.16, 0.82, ch + (warp - 0.5) * 0.6);

            float patches = smoothstep(0.60, 0.74, broad + (warp - 0.5) * 0.2);
            float iceRaw = max(ch, patches);
            float iceMix = smoothstep(0.24, 0.76, iceRaw + (pores - 0.5) * 0.32);

            // Snow — two tiled scales from Poly Haven's snow_02, broken up by macro noise
            vec3 snowA = texture2D(map, wp / 19.0).rgb;
            vec3 snowB = texture2D(map, wp / 71.0 + vec2(0.31, 0.17)).rgb;
            vec3 snow = mix(snowA, snowB, 0.42);
            snow *= mix(vec3(0.92, 0.96, 1.02), vec3(1.06, 1.045, 1.02), macro);
            snow = mix(snow, vec3(0.93, 0.96, 1.00), 0.16);

            // Blue ice: generated crack fields on the exposed meltwater ice.
            vec3 iceA = texture2D(uIceDiff, wp / 31.0).rgb;
            vec3 iceB = texture2D(uIceDiff, wp / 97.0 + vec2(0.37, 0.11)).rgb;
            vec3 iceCol = (iceA * 0.74 + iceB * 0.26) * 1.38;
            iceCol *= mix(vec3(0.84, 0.90, 0.94), vec3(1.10, 1.07, 1.02), smoothstep(0.22, 0.78, broad));
            float frostPatch = smoothstep(0.58, 0.80, pores + 0.18 * sin(wp.x * 0.11 + wp.y * 0.07));
            iceCol = mix(iceCol, vec3(0.62, 0.84, 0.88), frostPatch * 0.22);
            iceCol = mix(iceCol, vec3(0.04, 0.20, 0.26), smoothstep(0.55, 0.85, pores) * 0.16);

            float edge = iceMix * (1.0 - iceMix) * 4.0;
            iceCol = mix(iceCol, snow * 0.96, edge * 0.42);
            iceCol = mix(iceCol, snow * 0.97, frostPatch * iceMix * 0.30);

            terrainIceMix = clamp(iceMix + edge * 0.1, 0.0, 1.0);
            diffuseColor.rgb = mix(snow, iceCol, iceMix);
          }
          `
            )
            .replace(
              "#include <roughnessmap_fragment>",
              `
          vec2 wpR = vTerrainWorld.xz;
          float roughTex = texture2D(roughnessMap, wpR / 23.0).g;
          float snowRough = clamp(roughTex * 0.95 + 0.10, 0.45, 1.0);
          float iceR1 = texture2D(uIceRough, wpR / 31.0).g;
          float iceR2 = texture2D(uIceRough, wpR / 97.0 + vec2(0.37, 0.11)).g;
          float iceRough = clamp(mix(iceR1, iceR2, 0.3) * 0.92 + 0.075, 0.09, 0.62);
          float roughnessFactor = mix(snowRough, iceRough, terrainIceMix);
          `
            )
            .replace(
              "#include <normal_fragment_maps>",
              `
          {
            vec2 wpN = vTerrainWorld.xz;
            vec3 baseN = normalize(vTerrainNormalW);
            vec3 sn1 = texture2D(normalMap, wpN / 9.0).xyz * 2.0 - 1.0;
            vec3 sn2 = texture2D(normalMap, wpN / 37.0 + vec2(0.17, 0.31)).xyz * 2.0 - 1.0;
            vec2 sxy = (sn1.xy * 0.55 + sn2.xy * 0.34) * (1.0 - terrainIceMix);
            vec3 in1 = texture2D(uIceNormal, wpN / 31.0).xyz * 2.0 - 1.0;
            vec3 in2 = texture2D(uIceNormal, wpN / 97.0 + vec2(0.37, 0.11)).xyz * 2.0 - 1.0;
            vec2 ixy = (in1.xy * 0.95 + in2.xy * 0.42) * terrainIceMix;
            vec3 Nw = normalize(baseN + vec3(sxy.x + ixy.x, 0.0, sxy.y + ixy.y) * 0.8);
            normal = normalize((viewMatrix * vec4(Nw, 0.0)).xyz);
          }
          `
            )));
      }),
      (this.material.customProgramCacheKey = () => "frozen-horizon-terrain-v5"),
      (this.group = new Group()),
      (this.group.name = "terrain-static"),
      (this.meshes = []),
      e.add(this.group),
      this._buildAll());
  }
  sampleRaw(e, t) {
    let n = this.width,
      i = (e / heightmapConfig.tile) * n - 0.5,
      s = (t / heightmapConfig.tile) * n - 0.5;
    ((i = ((i % n) + n) % n), (s = ((s % n) + n) % n));
    let a = Math.floor(i),
      o = Math.floor(s),
      c = i - a,
      l = s - o,
      h = (a + 1) % n,
      d = (o + 1) % n,
      p = this.heights,
      u = p[o * n + a],
      f = p[o * n + h],
      x = p[d * n + a],
      g = p[d * n + h];
    return (u * (1 - c) + f * c) * (1 - l) + (x * (1 - c) + g * c) * l;
  }
  _triHeight(e, t, n, i) {
    let s = (e - n.x0) / i,
      a = (t - n.z0) / i,
      o = Math.round((n.x1 - n.x0) / i),
      c = Math.round((n.z1 - n.z0) / i),
      l = Math.floor(s),
      h = Math.floor(a);
    (l < 0 && ((l = 0), (s = 0)),
      h < 0 && ((h = 0), (a = 0)),
      l >= o && ((l = o - 1), (s = o)),
      h >= c && ((h = c - 1), (a = c)));
    let d = Math.min(1, Math.max(0, s - l)),
      p = Math.min(1, Math.max(0, a - h)),
      u = n.x0 + l * i,
      f = n.z0 + h * i,
      x = u + i,
      g = f + i,
      m = this.sampleRaw(u, f),
      y = this.sampleRaw(x, f),
      v = this.sampleRaw(u, g),
      _ = this.sampleRaw(x, g);
    return d + p <= 1 ? m + d * (y - m) + p * (v - m) : _ + (1 - d) * (v - _) + (1 - p) * (y - _);
  }
  heightAt(e, t) {
    let n = this.core;
    return e >= n.x0 && e <= n.x1 && t >= n.z0 && t <= n.z1
      ? this._triHeight(e, t, this.core, this.fineCell)
      : this._triHeight(e, t, this.coarse, this.coarseCell);
  }
  normalAt(e, t, n = new Vector3()) {
    let s = this.sampleRaw(e - 1.2, t) - this.sampleRaw(e + 1.2, t),
      a = this.sampleRaw(e, t - 1.2) - this.sampleRaw(e, t + 1.2);
    return n.set(s, 2 * 1.2, a).normalize();
  }
  surfaceAt(e, t) {
    return iceFactor(e, t) > 0.55 ? "ice" : "snow";
  }
  _buildRegion(e, t, n) {
    let i = Math.round((e.x1 - e.x0) / t),
      s = Math.round((e.z1 - e.z0) / t),
      a = (i + 1) * (s + 1),
      o = new Float32Array(a * 3),
      c = new Float32Array(a * 3),
      l = new Float32Array(a * 2),
      h = new Uint32Array(i * s * 6),
      d = Math.max(1.5, t * 0.45),
      p = 0,
      u = 0,
      f = 0,
      x = 0;
    for (let v = 0; v <= s; v++) {
      let _ = e.z0 + v * t;
      for (let b = 0; b <= i; b++) {
        let S = e.x0 + b * t,
          M = this.sampleRaw(S, _),
          w = this.sampleRaw(S - d, _) - this.sampleRaw(S + d, _),
          C = this.sampleRaw(S, _ - d) - this.sampleRaw(S, _ + d),
          D = 1 / Math.hypot(w, 2 * d, C);
        ((o[p++] = S),
          (o[p++] = M),
          (o[p++] = _),
          (c[u++] = w * D),
          (c[u++] = 2 * d * D),
          (c[u++] = C * D),
          (l[f++] = S / 19),
          (l[f++] = _ / 19));
      }
    }
    let g = i + 1;
    for (let v = 0; v < s; v++)
      for (let _ = 0; _ < i; _++) {
        let b = v * g + _,
          S = b + 1,
          M = b + g,
          w = M + 1;
        ((h[x++] = b), (h[x++] = M), (h[x++] = S), (h[x++] = S), (h[x++] = M), (h[x++] = w));
      }
    let m = new BufferGeometry();
    (m.setAttribute("position", new BufferAttribute(o, 3)),
      m.setAttribute("normal", new BufferAttribute(c, 3)),
      m.setAttribute("uv", new BufferAttribute(l, 2)),
      m.setIndex(new BufferAttribute(h, 1)),
      m.computeBoundingSphere());
    let y = new Mesh(m, this.material);
    return ((y.name = n), (y.castShadow = !1), (y.receiveShadow = !0), this.group.add(y), this.meshes.push(y), y);
  }
  _buildAll() {
    let e = this.fineCell;
    this._buildRegion(this.core, e, "terrain-core");
    let t = this.coarseCell,
      n = this.coarse,
      i = this.core;
    (this._buildRegion(
      {
        x0: n.x0,
        x1: n.x1,
        z0: i.z1,
        z1: n.z1,
      },
      t,
      "terrain-north"
    ),
      this._buildRegion(
        {
          x0: n.x0,
          x1: n.x1,
          z0: n.z0,
          z1: i.z0,
        },
        t,
        "terrain-south"
      ),
      this._buildRegion(
        {
          x0: i.x1,
          x1: n.x1,
          z0: i.z0,
          z1: i.z1,
        },
        t,
        "terrain-east"
      ),
      this._buildRegion(
        {
          x0: n.x0,
          x1: i.x0,
          z0: i.z0,
          z1: i.z1,
        },
        t,
        "terrain-west"
      ));
  }
  update() {}
};
