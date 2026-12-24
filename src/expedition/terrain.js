// [Expedition] 流式分块地形（CPU 高度缓存与 GPU 网格分离）+ 固定世界远山
(function () {
  const CHUNK = 256, CELLS = 64, HALF = CHUNK / 2, STEP = CHUNK / CELLS;
  FHX.CHUNK_SIZE = CHUNK;

  FHX.Terrain = class {
    constructor(scene, field, textures, { quality = 'high' } = {}) {
      this.scene = scene;
      this.field = field;
      this.pack = field.pack;
      this.quality = quality;
      this.radius = quality === 'low' ? 1 : 2;
      this.group = new Group();
      this.group.name = 'expedition-terrain';
      scene.add(this.group);
      this.chunks = new Map();
      this.queue = [];
      this.stats = { chunks: 0, built: 0, queue: 0, lastBuildMs: 0 };
      this.material = this._makeMaterial(textures);
      this._lastCX = 0;
      this._lastCZ = 0;
    }
    _makeMaterial(tex) {
      const mat = new MeshStandardMaterial({
        name: 'expedition-terrain',
        map: tex.diffuse,
        normalMap: tex.normal,
        normalScale: new Vector2(0.85, 0.85),
        roughnessMap: tex.roughness,
        roughness: 1,
        metalness: 0,
        vertexColors: true,
        envMapIntensity: 1.15,
        dithering: true,
      });
      const iceDiff = tex.iceDiffuse, iceRough = tex.iceRough;
      const seasonTint = { value: new Vector3(1, 1, 1) };
      const seasonMix = { value: 0 };
      const seasonSnow = { value: 0 };
      mat.userData.season = { seasonTint, seasonMix, seasonSnow };
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uIceDiff = { value: iceDiff };
        shader.uniforms.uIceRough = { value: iceRough };
        shader.uniforms.uSeasonTint = seasonTint;
        shader.uniforms.uSeasonMix = seasonMix;
        shader.uniforms.uSeasonSnow = seasonSnow;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 aSurf;\nvarying vec2 vSurf;\nvarying vec3 vWPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec2 vSurf;
            varying vec3 vWPos;
            uniform sampler2D uIceDiff;
            uniform sampler2D uIceRough;
            uniform vec3 uSeasonTint;
            uniform float uSeasonMix;
            uniform float uSeasonSnow;
            float fhHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
            float fhNoise(vec2 p) {
              vec2 i = floor(p), f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              float a = fhHash(i), b = fhHash(i + vec2(1.0, 0.0)), c = fhHash(i + vec2(0.0, 1.0)), d = fhHash(i + vec2(1.0, 1.0));
              return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
            }`)
          .replace(
            '#include <map_fragment>',
            `vec4 fhSnow = texture2D( map, vMapUv );
             vec4 fhIce = texture2D( uIceDiff, vMapUv * 1.25 + vec2(0.13, 0.07) );
             float fhIceMix = clamp( vSurf.x, 0.0, 1.0 );
             vec4 fhTex = mix( fhSnow, fhIce, fhIceMix );
             diffuseColor *= fhTex;
             // 大尺度斑块 + 细粒变化，打散平铺感
             float fhN1 = fhNoise(vWPos.xz * 0.045);
             float fhN2 = fhNoise(vWPos.xz * 0.19 + 17.0);
             float fhMacro = 0.9 + 0.18 * fhN1 + 0.08 * (fhN2 - 0.5);
             diffuseColor.rgb *= fhMacro;
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.07, 1.0, 0.9), smoothstep(0.35, 0.8, fhN1) * 0.32);
             // 岩面/陡坡冷暖与高度变化
             float fhRock = clamp(vSurf.y, 0.0, 1.0);
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.88, 0.86), fhRock * 0.4);
             float fhBand = fhNoise(vec2(vWPos.y * 0.09, (vWPos.x + vWPos.z) * 0.012));
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 0.94, 0.8), fhRock * smoothstep(0.36, 0.76, fhBand) * 0.5);
             // 季节：整体色调 + 冬日积雪覆盖
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uSeasonTint, uSeasonMix);
             float fhSnowMask = uSeasonSnow * (0.6 + 0.36 * fhNoise(vWPos.xz * 0.07)) * (1.0 - 0.45 * fhRock * (1.0 - smoothstep(0.1, 0.45, fhN1)));
             diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.98), clamp(fhSnowMask, 0.0, 0.92));`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `float roughnessFactor = roughness;
             float fhR = texture2D( roughnessMap, vRoughnessMapUv ).g;
             float fhIceR = texture2D( uIceRough, vRoughnessMapUv * 1.25 + vec2(0.13, 0.07) ).g;
             roughnessFactor *= mix( fhR, fhIceR * 0.42, clamp( vSurf.x, 0.0, 1.0 ) );
             roughnessFactor *= 0.9 + 0.16 * fhNoise(vWPos.xz * 0.045);
             roughnessFactor = mix(roughnessFactor, 0.84, clamp(uSeasonSnow * 0.6, 0.0, 0.8));`
          );
      };
      mat.customProgramCacheKey = () => 'fh-terrain-v3';
      return mat;
    }
    setSeason(seasonTokens) {
      const s = this.material.userData.season;
      if (!s) return;
      const t = (seasonTokens && seasonTokens.terrain) || {};
      const tint = t.tint || [1, 1, 1];
      s.seasonTint.value.set(tint[0], tint[1], tint[2]);
      s.seasonMix.value = t.mix ?? 0;
      s.seasonSnow.value = t.snow ?? 0;
    }
    _key(cx, cz) {
      return `${cx},${cz}`;
    }
    _gridFor(cx, cz) {
      const key = this._key(cx, cz);
      let chunk = this.chunks.get(key);
      if (chunk && chunk.grid) return chunk;
      return null;
    }
    _sampleGrid(chunk, x, z) {
      const gx = (x - chunk.x0) / STEP, gz = (z - chunk.z0) / STEP;
      const ix = Math.floor(gx), iz = Math.floor(gz);
      const fx = gx - ix, fz = gz - iz;
      const n = CELLS + 1;
      const i0 = Math.max(0, Math.min(CELLS, ix)), i1 = Math.min(CELLS, i0 + 1);
      const j0 = Math.max(0, Math.min(CELLS, iz)), j1 = Math.min(CELLS, j0 + 1);
      const h = chunk.grid;
      const a = h[j0 * n + i0], b = h[j0 * n + i1], c = h[j1 * n + i0], d = h[j1 * n + i1];
      return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
    }
    groundHeightAt(x, z) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
      const c = this._gridFor(cx, cz);
      if (c && c.grid) return this._sampleGrid(c, x, z);
      return this.field.groundHeight(x, z);
    }
    heightAt(x, z) {
      const d = this.field.deckAt(x, z);
      if (d) return d.y;
      return this.groundHeightAt(x, z);
    }
    deckAt(x, z) {
      return this.field.deckAt(x, z);
    }
    normalAt(x, z, out) {
      if (this.field.deckAt(x, z)) return out && out.set ? out.set(0, 1, 0) : { x: 0, y: 1, z: 0 };
      const e = 1.4;
      const gx = this.groundHeightAt(x + e, z) - this.groundHeightAt(x - e, z);
      const gz = this.groundHeightAt(x, z + e) - this.groundHeightAt(x, z - e);
      const len = Math.hypot(gx, 2 * e, gz) || 1;
      if (out && out.set) return out.set(-gx / len, (2 * e) / len, -gz / len);
      return { x: -gx / len, y: (2 * e) / len, z: -gz / len };
    }
    slopeAt(x, z) {
      const e = 1.4;
      const gx = (this.groundHeightAt(x + e, z) - this.groundHeightAt(x - e, z)) / (2 * e);
      const gz = (this.groundHeightAt(x, z + e) - this.groundHeightAt(x, z - e)) / (2 * e);
      return Math.hypot(gx, gz);
    }
    surfaceAt(x, z) {
      return this.field.surfaceAt(x, z);
    }
    weightsAt(x, z) {
      return this.field.surfaceWeights(x, z);
    }
    _paletteColor(regionId, w) {
      const pal = (this.pack.palette && (this.pack.palette[regionId] || this.pack.palette[this.pack.regions[0].id])) || {};
      let r = 0, g = 0, b = 0;
      for (const id of FHX.SURFACE_IDS) {
        const f = (pal[id] || FHX.SURFACES[id].f);
        const ww = w[id] || 0;
        r += f[0] * ww;
        g += f[1] * ww;
        b += f[2] * ww;
      }
      return [r, g, b];
    }
    _buildGrid(cx, cz) {
      const x0 = cx * CHUNK, z0 = cz * CHUNK;
      const n = CELLS + 1;
      const grid = new Float32Array(n * n);
      for (let j = 0; j < n; j++) {
        const z = z0 + j * STEP;
        for (let i = 0; i < n; i++) grid[j * n + i] = this.field.groundHeight(x0 + i * STEP, z);
      }
      return { cx, cz, x0, z0, grid };
    }
    _buildMesh(chunk) {
      const t0 = performance.now();
      const n = CELLS + 1;
      const grid = chunk.grid;
      const count = n * n;
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const surf = new Float32Array(count * 2);
      const uv = new Float32Array(count * 2);
      const idx = new Uint32Array(CELLS * CELLS * 6);
      const regionAt = this.pack.regionAt || (() => this.pack.regions[0].id);
      const field = this.field;
      for (let j = 0; j < n; j++) {
        const z = chunk.z0 + j * STEP;
        for (let i = 0; i < n; i++) {
          const x = chunk.x0 + i * STEP;
          const k = j * n + i;
          const h = grid[k];
          pos[k * 3] = x;
          pos[k * 3 + 1] = h;
          pos[k * 3 + 2] = z;
          uv[k * 2] = x / 16;
          uv[k * 2 + 1] = z / 16;
          const i0 = Math.max(0, i - 1), i1 = Math.min(CELLS, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(CELLS, j + 1);
          const gx = (grid[j * n + i1] - grid[j * n + i0]) / ((i1 - i0) * STEP);
          const gz = (grid[j1 * n + i] - grid[j0 * n + i]) / ((j1 - j0) * STEP);
          const slope = Math.hypot(gx, gz);
          const w = field.surfaceWeights(x, z, slope);
          const rgb = this._paletteColor(regionAt(x, z), w);
          // 轻微明暗变化，避免大片单色
          const variation = 0.92 + 0.16 * FHX.hash2(i + chunk.cx * 97, j + chunk.cz * 89, 7);
          // 岩壁/陡坡按高度做层理明暗，打散光板崖面
          const strata = 1 + Math.sin(h * 0.32 + FHX.fbm(x * 0.018, z * 0.018, 3, 2) * 6.28) * 0.1 * Math.min(1, w.rock * 1.8);
          const vm = variation * strata;
          col[k * 3] = rgb[0] * vm;
          col[k * 3 + 1] = rgb[1] * vm;
          col[k * 3 + 2] = rgb[2] * vm;
          surf[k * 2] = Math.min(1, w.ice * 1.5);
          surf[k * 2 + 1] = w.rock;
        }
      }
      let p = 0;
      for (let j = 0; j < CELLS; j++) {
        for (let i = 0; i < CELLS; i++) {
          const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
          idx[p++] = a; idx[p++] = c; idx[p++] = b;
          idx[p++] = b; idx[p++] = c; idx[p++] = d;
        }
      }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(pos, 3));
      geo.setAttribute('color', new BufferAttribute(col, 3));
      geo.setAttribute('aSurf', new BufferAttribute(surf, 2));
      geo.setAttribute('uv', new BufferAttribute(uv, 2));
      geo.setIndex(new BufferAttribute(idx, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new Mesh(geo, this.material);
      mesh.name = `chunk-${chunk.cx}-${chunk.cz}`;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      this.group.add(mesh);
      chunk.mesh = mesh;
      chunk.builtAt = performance.now();
      this.stats.built++;
      this.stats.lastBuildMs = Math.round(performance.now() - t0);
      return mesh;
    }
    _ensureChunk(cx, cz) {
      const key = this._key(cx, cz);
      if (this.chunks.has(key)) return this.chunks.get(key);
      const chunk = this._buildGrid(cx, cz);
      this._buildMesh(chunk);
      this.chunks.set(key, chunk);
      return chunk;
    }
    preloadAround(x, z, radius = 1) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
      for (let dz = -radius; dz <= radius; dz++)
        for (let dx = -radius; dx <= radius; dx++) this._ensureChunk(cx + dx, cz + dz);
      this._lastCX = cx;
      this._lastCZ = cz;
      this.queue.length = 0;
      this._collectQueue(cx, cz);
    }
    _collectQueue(cx, cz) {
      const r = this.radius;
      const wanted = [];
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          const k = this._key(cx + dx, cz + dz);
          if (!this.chunks.has(k)) wanted.push({ cx: cx + dx, cz: cz + dz, d: dx * dx + dz * dz });
        }
      wanted.sort((a, b) => a.d - b.d);
      this.queue = wanted;
      this.stats.queue = wanted.length;
    }
    update(x, z, budget = 1) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
      if (cx !== this._lastCX || cz !== this._lastCZ) {
        this._lastCX = cx;
        this._lastCZ = cz;
        this._collectQueue(cx, cz);
        // 卸载离得太远的块
        const keep = this.radius + 1;
        for (const [key, chunk] of this.chunks) {
          if (Math.abs(chunk.cx - cx) > keep || Math.abs(chunk.cz - cz) > keep) {
            if (chunk.mesh) {
              this.group.remove(chunk.mesh);
              chunk.mesh.geometry.dispose();
            }
            this.chunks.delete(key);
          }
        }
      }
      let built = 0;
      while (this.queue.length && built < budget) {
        const item = this.queue.shift();
        if (!this.chunks.has(this._key(item.cx, item.cz))) {
          this._ensureChunk(item.cx, item.cz);
          built++;
        }
      }
      this.stats.chunks = this.chunks.size;
      this.stats.queue = this.queue.length;
      return built;
    }
    dispose() {
      for (const chunk of this.chunks.values()) {
        if (chunk.mesh) {
          this.group.remove(chunk.mesh);
          chunk.mesh.geometry.dispose();
        }
      }
      this.chunks.clear();
      this.queue.length = 0;
      if (this.group.parent) this.group.parent.remove(this.group);
    }
  };

  // 固定在世界里的远山：三层同心山脊，由近到远逐渐被雾色吃掉，产生层次与空气透视。
  FHX.buildBackdrop = function (scene, pack, { quality = 'high' } = {}) {
    const cx = (pack.bounds.x0 + pack.bounds.x1) / 2, cz = (pack.bounds.z0 + pack.bounds.z1) / 2;
    const halfW = (pack.bounds.x1 - pack.bounds.x0) / 2, halfD = (pack.bounds.z1 - pack.bounds.z0) / 2;
    const baseR = Math.max(halfW, halfD) * 1.05;
    const bd = FHX.artFor(pack).backdrop;
    const haze = new Color(bd.haze);
    const snow = new Color(bd.snow);
    const rock = new Color(bd.rock);
    const warm = new Color(bd.rock).lerp(new Color(0x8a4a2a), 0.22);
    const tmp = new Color();
    const segs = quality === 'low' ? 64 : 96;
    const layers = [
      { r0: 1.55, span: 1050, rows: 5, amp: 0.4, hazeBase: 0.4, hazeTop: 0.6, phase: 0.4, seedOff: 0, mixWarm: 0.08 },
      { r0: 2.05, span: 1500, rows: 5, amp: 0.62, hazeBase: 0.56, hazeTop: 0.76, phase: 2.1, seedOff: 31, mixWarm: 0 },
    ];
    const group = new Group();
    group.name = 'backdrop';
    const disposables = [];
    const mats = [];
    layers.forEach((ly, li) => {
      const verts = [], cols = [], idx = [];
      const w = segs + 1;
      for (let r = 0; r <= ly.rows; r++) {
        const tr = r / ly.rows;
        const radius = baseR * ly.r0 + tr * ly.span;
        for (let a = 0; a <= segs; a++) {
          const ang = (a / segs) * Math.PI * 2;
          const dx = Math.cos(ang), dz = Math.sin(ang);
          const px = dx * 0.95 + pack.seed * 0.01 + ly.phase, pz = dz * 0.95 + ly.phase * 0.6;
          const broad = FHX.fbm(px, pz, pack.seed + 91 + ly.seedOff, 2);
          const ridge = FX(px * 2.3, pz * 2.3, pack.seed + 97 + ly.seedOff);
          const peak = bd.peak * ly.amp * (0.25 + broad * 0.6) + ridge * 42 * ly.amp;
          const env = Math.pow(Math.sin(Math.min(1, tr * 0.96) * Math.PI * 0.5), 1.05);
          const y = -35 + env * (70 + peak);
          verts.push(cx + dx * radius, y, cz + dz * radius);
          const snowMix = FHX.clamp((y - 90) / 320, 0, 1) * 0.6;
          tmp.copy(rock).lerp(warm, ly.mixWarm).lerp(snow, snowMix * bd.snowMix).lerp(haze, ly.hazeBase + tr * ly.hazeTop * 0.65);
          cols.push(tmp.r, tmp.g, tmp.b);
        }
      }
      for (let r = 0; r < ly.rows; r++)
        for (let a = 0; a < segs; a++) {
          const i0 = r * w + a, i1 = i0 + 1, j0 = i0 + w, j1 = j0 + 1;
          idx.push(i0, j0, i1, i1, j0, j1);
        }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
      geo.setAttribute('color', new BufferAttribute(new Float32Array(cols), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.45, fog: true });
      const mesh = new Mesh(geo, mat);
      mesh.name = `expedition-backdrop-${li}`;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
      disposables.push(geo, mat);
      mats.push(mat);
    });
    scene.add(group);
    return {
      group,
      setSeason(seasonTokens) {
        const t = (seasonTokens && seasonTokens.terrain) || {};
        const tint = t.tint || [1, 1, 1];
        for (const m of mats) m.color.setRGB(tint[0], tint[1], tint[2]);
      },
      dispose() {
        scene.remove(group);
        for (const d of disposables) d.dispose?.();
      },
    };
  };
  // 背景山脊用的两个小噪声函数（与 field 的噪声同源）
  function DX(x, z, s) { return FHX.fbm(x, z, s, 3) - 0.5; }
  function FX(x, z, s) { return FHX.ridged(x, z, s, 4); }
})();
