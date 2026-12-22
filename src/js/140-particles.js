// [游戏代码] 飘雪与扬雪粒子
var SNOW_POINTS_VERT = `
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;
  uniform float uPointScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPointScale / max(-mv.z, 0.35), 1.0, 132.0);
    vAlpha = aAlpha;
  }
`,
  SNOW_POINTS_FRAG = `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * vAlpha * uOpacity;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
  }
`,
  PointCloud = class {
    constructor(e, t, n, { color: i = [0.9, 0.95, 1], opacity: s = 1, blending: a = NormalBlending } = {}) {
      ((this.count = t),
        (this.positions = new Float32Array(t * 3)),
        (this.sizes = new Float32Array(t)),
        (this.alphas = new Float32Array(t)));
      let o = new BufferGeometry();
      (o.setAttribute("position", new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage)),
        o.setAttribute("aSize", new BufferAttribute(this.sizes, 1).setUsage(DynamicDrawUsage)),
        o.setAttribute("aAlpha", new BufferAttribute(this.alphas, 1).setUsage(DynamicDrawUsage)));
      let c = new ShaderMaterial({
        uniforms: {
          uMap: {
            value: n,
          },
          uColor: {
            value: new Color(i[0], i[1], i[2]),
          },
          uOpacity: {
            value: s,
          },
          uPointScale: {
            value: 1e3,
          },
        },
        vertexShader: SNOW_POINTS_VERT,
        fragmentShader: SNOW_POINTS_FRAG,
        transparent: !0,
        depthWrite: !1,
        depthTest: !0,
        blending: a,
      });
      ((this.points = new Points(o, c)),
        (this.points.frustumCulled = !1),
        (this.points.renderOrder = 4),
        e.add(this.points),
        (this.material = c),
        (this.geometry = o));
    }
    set(e, t, n, i, s, a) {
      let o = e * 3;
      ((this.positions[o] = t),
        (this.positions[o + 1] = n),
        (this.positions[o + 2] = i),
        (this.sizes[e] = s),
        (this.alphas[e] = a));
    }
    commit() {
      ((this.geometry.attributes.position.needsUpdate = !0),
        (this.geometry.attributes.aSize.needsUpdate = !0),
        (this.geometry.attributes.aAlpha.needsUpdate = !0));
    }
  },
  SnowSystem = class {
    constructor(e, t) {
      ((this.terrain = t),
        (this.rng = makeRng(20261214)),
        (this.softTex = softFlakeTexture(128)),
        (this.ambient = new PointCloud(e, 520, this.softTex, {
          color: [0.92, 0.96, 1],
          opacity: 1,
        })),
        (this.spray = new PointCloud(e, 460, this.softTex, {
          color: [0.88, 0.94, 0.99],
          opacity: 1,
        })),
        this._initAmbient(),
        this._initSpray(),
        (this.emitAcc = 0),
        (this.windClock = 0));
    }
    _initAmbient() {
      let e = this.ambient.count;
      this.amb = [];
      let t = 34;
      for (let n = 0; n < e; n++) {
        let i = this.rng() < 0.18,
          s = {
            x: gameConfig.introCamera.x + (this.rng() * 2 - 1) * t,
            z: gameConfig.introCamera.z + (this.rng() * 2 - 1) * t,
            off: Math.pow(this.rng(), 1.8) * 2.1 + 0.04,
            speed: 0.65 + this.rng() * 0.7,
            phase: this.rng() * Math.PI * 2,
            size: i ? 0.65 + this.rng() * 0.95 : 0.08 + this.rng() * 0.24,
            alpha: i ? 0.1 + this.rng() * 0.13 : 0.22 + this.rng() * 0.32,
            wobble: 0.2 + this.rng() * 0.8,
          };
        ((s.y = this.terrain.heightAt(s.x, s.z) + s.off),
          this.amb.push(s),
          this.ambient.set(n, s.x, s.y, s.z, s.size, 0));
      }
    }
    _initSpray() {
      let e = this.spray.count;
      this.sprayData = [];
      for (let t = 0; t < e; t++)
        (this.sprayData.push({
          active: !1,
          x: 0,
          y: -1e3,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          age: 0,
          life: 0,
          size: 0.3,
          alpha: 0,
        }),
          this.spray.set(t, 0, -1e3, 0, 0.01, 0));
      this.sprayHead = 0;
    }
    updatePointScale(e, t) {
      let n = e / (2 * Math.tan((t * Math.PI) / 360));
      ((this.ambient.material.uniforms.uPointScale.value = n), (this.spray.material.uniforms.uPointScale.value = n));
    }
    _updateAmbient(e, t, n, i) {
      let a = 2.7 + Math.sin(t * 0.23) * 0.9 + Math.sin(t * 0.61 + 2.1) * 0.4,
        o = this.ambient;
      for (let c = 0; c < o.count; c++) {
        let l = this.amb[c],
          h = l.speed * (0.7 + 0.3 * Math.sin(t * 0.5 + l.phase));
        ((l.x += a * h * 0.92 * e),
          (l.z += (a * h * 0.36 + Math.sin(t * 0.9 + l.phase) * l.wobble) * e),
          l.x - n > 34 ? (l.x -= 68) : l.x - n < -34 && (l.x += 68),
          l.z - i > 34 ? (l.z -= 68) : l.z - i < -34 && (l.z += 68));
        let p = this.terrain.heightAt(l.x, l.z) + l.off + Math.sin(t * 0.8 * l.speed + l.phase) * 0.12;
        l.y = damp(l.y, p, 2, e);
        let u = 0.72 + 0.28 * Math.sin(t * 0.7 * l.speed + l.phase * 1.7);
        o.set(c, l.x, l.y, l.z, l.size, l.alpha * u);
      }
      o.commit();
    }
    _emitSpray(e, t, n) {
      if (e <= 0) return;
      this.emitAcc += e * t;
      let i = this.rng,
        s = this.spray,
        a = n.heading,
        o = Math.sin(a),
        c = Math.cos(a),
        l = Math.cos(a),
        h = -Math.sin(a),
        d = clamp(Math.abs(n.forwardSpeed) / gameConfig.maxSpeed, 0, 1);
      for (; this.emitAcc >= 1;) {
        this.emitAcc -= 1;
        let u = i() < 0.14 && n.slip > 0.2 ? 2.1 : i() < 0.55 ? -1.74 : -0.42,
          f = i() < 0.5 ? -1 : 1,
          x = n.x + o * u + l * f * 1.16,
          g = n.z + c * u + h * f * 1.16,
          m = this.terrain.heightAt(x, g),
          y = (0.55 + d * 1.4 + n.slip * 2) * (0.65 + i() * 0.8),
          v = this.sprayHead;
        this.sprayHead = (this.sprayHead + 1) % s.count;
        let _ = this.sprayData[v];
        ((_.active = !0),
          (_.x = x - o * 0.25 + (i() - 0.5) * 0.25),
          (_.y = m + 0.1 + i() * 0.16),
          (_.z = g - c * 0.25 + (i() - 0.5) * 0.25),
          (_.vx = n.vx * 0.22 - o * y + l * f * (0.5 + n.slip * 2) * (0.4 + i() * 0.9) + (i() - 0.5) * 1.2),
          (_.vy = 1 + d * 1.9 + n.slip * 2.1 + i() * 1.6),
          (_.vz = n.vz * 0.22 - c * y + h * f * (0.5 + n.slip * 2) * (0.4 + i() * 0.9) + (i() - 0.5) * 1.2),
          (_.age = 0),
          (_.life = 0.55 + i() * 1.05 + n.slip * 0.45),
          (_.size = 0.13 + i() * 0.34 + d * 0.17 + n.slip * 0.18),
          (_.alpha = 0.26 + i() * 0.28));
      }
    }
    _updateSpray(e, t, n) {
      let i = this.spray;
      for (let s = 0; s < i.count; s++) {
        let a = this.sprayData[s];
        if (!a.active) continue;
        if (((a.age += e), a.age >= a.life)) {
          ((a.active = !1), i.set(s, 0, -1e3, 0, 0.01, 0));
          continue;
        }
        a.vy -= 4.2 * e;
        let o = Math.exp(-1.25 * e);
        ((a.vx *= o),
          (a.vz *= o),
          (a.vy *= Math.exp(-0.6 * e)),
          (a.x += a.vx * e),
          (a.y += a.vy * e),
          (a.z += a.vz * e));
        let c = this.terrain.heightAt(a.x, a.z);
        a.y < c + 0.03 && ((a.y = c + 0.03), (a.vy = Math.abs(a.vy) * 0.12), (a.vx *= 0.7), (a.vz *= 0.7));
        let l = a.age / a.life,
          h = Math.min(1, l * 8) * (1 - l) * (1 - l * 0.3),
          d = 1 + l * 0.7;
        i.set(s, a.x, a.y, a.z, a.size * d, a.alpha * h);
      }
      i.commit();
    }
    update(e, t, n, i, s) {
      if ((this._updateAmbient(e, t, n.position.x, n.position.z), s && i)) {
        let a = Math.abs(i.forwardSpeed),
          o = clamp(a / gameConfig.maxSpeed, 0, 1),
          c = Math.abs(i.lateralSpeed),
          l = 0;
        (a > 2.2 && ((l += 38 * Math.pow(o, 1.15) + Math.min(75, c * 16) + i.handbrake * 26), (l += c > 1.2 ? 38 : 0)),
          a > 0.8 && Math.abs(i.steerAngle) > 0.3 && a < 6 && (l += 10),
          this._emitSpray(l * (0.8 + 0.35 * Math.sin(t * 3.1)), e, i),
          this._updateSpray(e, t, i));
      } else this._updateSpray(e, t, null);
    }
  },
  TrackBuffer = class {
    constructor(e, t, n = 1500) {
      ((this.max = n), (this.head = 0), (this.count = 0));
      let i = new Float32Array(n * 4 * 3),
        s = new Float32Array(n * 4 * 2),
        a = new Uint32Array(n * 6);
      for (let c = 0; c < n; c++) {
        let l = c * 4;
        a.set([l, l + 1, l + 2, l + 1, l + 3, l + 2], c * 6);
      }
      let o = new BufferGeometry();
      (o.setAttribute("position", new BufferAttribute(i, 3).setUsage(DynamicDrawUsage)),
        o.setAttribute("uv", new BufferAttribute(s, 2).setUsage(DynamicDrawUsage)),
        o.setIndex(new BufferAttribute(a, 1)),
        (o.boundingSphere = new Sphere(new Vector3(), 1e7)),
        (this.geometry = o),
        (this.positions = i),
        (this.uvs = s),
        (this.mesh = new Mesh(
          o,
          new MeshBasicMaterial({
            map: t,
            transparent: !0,
            opacity: 0.92,
            depthWrite: !1,
            side: DoubleSide,
            polygonOffset: !0,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
            color: 12175828,
            fog: !0,
          })
        )),
        (this.mesh.frustumCulled = !1),
        (this.mesh.renderOrder = 1),
        e.add(this.mesh),
        (this.v = 0));
    }
    add(e, t, n) {
      let i = this.head,
        s = i * 4,
        a = this.positions,
        o = this.uvs,
        c = this.v,
        l = this.v + n / 1.45;
      ((a[s * 3] = e.left[0]),
        (a[s * 3 + 1] = e.left[1]),
        (a[s * 3 + 2] = e.left[2]),
        (a[s * 3 + 3] = e.right[0]),
        (a[s * 3 + 4] = e.right[1]),
        (a[s * 3 + 5] = e.right[2]),
        (a[s * 3 + 6] = t.left[0]),
        (a[s * 3 + 7] = t.left[1]),
        (a[s * 3 + 8] = t.left[2]),
        (a[s * 3 + 9] = t.right[0]),
        (a[s * 3 + 10] = t.right[1]),
        (a[s * 3 + 11] = t.right[2]));
      let h = i * 8;
      ((o[h] = 0),
        (o[h + 1] = c),
        (o[h + 2] = 1),
        (o[h + 3] = c),
        (o[h + 4] = 0),
        (o[h + 5] = l),
        (o[h + 6] = 1),
        (o[h + 7] = l),
        (this.v += n / 1.45),
        (this.head = (this.head + 1) % this.max),
        this.count++,
        (this.geometry.attributes.position.needsUpdate = !0),
        (this.geometry.attributes.uv.needsUpdate = !0));
    }
  },
  Ruts = class {
    constructor(e, t) {
      this.terrain = t;
      let n = rutTexture();
      ((n.wrapS = n.wrapT = RepeatWrapping),
        (this.left = new TrackBuffer(e, n, 1500)),
        (this.right = new TrackBuffer(e, n, 1500)),
        (this.lastL = null),
        (this.lastR = null),
        (this.lastCX = null),
        (this.lastCZ = null),
        (this.acc = 0));
    }
    break() {
      ((this.lastL = this.lastR = null), (this.lastCX = this.lastCZ = null));
    }
    addAt(e, t, n, i = !1) {
      let s = Math.sin(n),
        a = Math.cos(n),
        o = Math.cos(n),
        c = -Math.sin(n),
        l = e - s * 1.74,
        h = t - a * 1.74;
      if (!i && this.lastCX !== null && Math.hypot(l - this.lastCX, h - this.lastCZ) < 0.32) return;
      let d = this.lastCX === null ? 0.4 : Math.hypot(l - this.lastCX, h - this.lastCZ),
        p = 1.17,
        u = 0.235,
        f = (m) => {
          let y = [m[0] - o * u, 0, m[2] - c * u],
            v = [m[0] + o * u, 0, m[2] + c * u];
          return (
            (y[1] = this.terrain.heightAt(y[0], y[2]) + 0.035),
            (v[1] = this.terrain.heightAt(v[0], v[2]) + 0.035),
            {
              left: y,
              right: v,
            }
          );
        },
        x = f([l - o * p, 0, h - c * p]),
        g = f([l + o * p, 0, h + c * p]);
      (this.lastL && (this.left.add(this.lastL, x, d), this.right.add(this.lastR, g, d)),
        (this.lastL = x),
        (this.lastR = g),
        (this.lastCX = l),
        (this.lastCZ = h));
    }
    seed(e, t, n, i = 125) {
      let s = Math.sin(n),
        a = Math.cos(n),
        o = Math.cos(n),
        c = -Math.sin(n),
        l = Math.ceil(i / 0.42),
        h = [];
      for (let d = 0; d <= l; d++) {
        let p = i * (1 - d / l),
          u = 1.85 * Math.sin(p * 0.052 + 0.15) * Math.pow(p / i, 0.72) + 0.4 * Math.sin(p * 0.14) * (p / i);
        h.push({
          x: e - s * p + o * u,
          z: t - a * p + c * u,
          s: p,
        });
      }
      this.break();
      for (let d = 0; d < h.length; d++) {
        let p;
        if (d < h.length - 1) {
          let u = h[d + 1].x - h[d].x,
            f = h[d + 1].z - h[d].z;
          p = Math.atan2(u, f);
        } else p = n;
        this.addAt(h[d].x, h[d].z, p, !0);
      }
    }
  };
