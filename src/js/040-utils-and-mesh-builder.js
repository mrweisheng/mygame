// [游戏代码] 数学与随机数工具、Canvas 贴图工具、MeshBuilder
var TAU = Math.PI * 2,
  clamp = (r, e = 0, t = 1) => Math.min(t, Math.max(e, r)),
  lerp = (r, e, t) => r + (e - r) * t;
var smoothstep = (r, e, t) => {
    let n = clamp((t - r) / (e - r));
    return n * n * (3 - 2 * n);
  },
  smootherstep = (r) => {
    let e = clamp(r);
    return e * e * e * (e * (e * 6 - 15) + 10);
  },
  damp = (r, e, t, n) => lerp(r, e, 1 - Math.exp(-t * n)),
  wrapAngle = (r) => ((r = (r + Math.PI) % TAU), r < 0 && (r += TAU), r - Math.PI);
function makeRng(r = 1) {
  let e = r >>> 0 || 1;
  return () => ((e ^= e << 13), (e ^= e >>> 17), (e ^= e << 5), (e >>>= 0), e / 4294967296);
}
function formatTime(r) {
  let e = Math.max(0, Math.floor(r)),
    t = Math.floor(e / 60),
    n = e % 60;
  return `${String(t).padStart(2, "0")}:${String(n).padStart(2, "0")}`;
}
function makeCanvas(r, e) {
  let t = document.createElement("canvas");
  return (
    (t.width = r),
    (t.height = e),
    {
      canvas: t,
      ctx: t.getContext("2d"),
    }
  );
}
function canvasTexture(r, { srgb: e = !0, anisotropy: t = 8 } = {}) {
  let n = new CanvasTexture(r);
  return ((n.colorSpace = e ? SRGBColorSpace : NoColorSpace), (n.anisotropy = t), (n.needsUpdate = !0), n);
}
function radialGradientTexture(
  r = [
    [0, "rgba(255,255,255,1)"],
    [0.35, "rgba(255,255,255,.55)"],
    [1, "rgba(255,255,255,0)"],
  ],
  e = 128
) {
  let { canvas: t, ctx: n } = makeCanvas(e, e),
    i = n.createRadialGradient(e / 2, e / 2, 0, e / 2, e / 2, e / 2);
  for (let [a, o] of r) i.addColorStop(a, o);
  ((n.fillStyle = i), n.fillRect(0, 0, e, e));
  let s = canvasTexture(t);
  return ((s.colorSpace = NoColorSpace), s);
}
function softFlakeTexture(r = 128) {
  let { canvas: e, ctx: t } = makeCanvas(r, r),
    n = t.createRadialGradient(r / 2, r / 2, 0, r / 2, r / 2, r / 2);
  (n.addColorStop(0, "rgba(255,255,255,.9)"),
    n.addColorStop(0.32, "rgba(248,251,255,.5)"),
    n.addColorStop(0.7, "rgba(235,244,252,.1)"),
    n.addColorStop(1, "rgba(235,244,252,0)"),
    (t.fillStyle = n),
    t.fillRect(0, 0, r, r));
  let i = makeRng(77);
  for (let a = 0; a < 18; a++) {
    let o = r / 2 + (i() - 0.5) * r * 0.55,
      c = r / 2 + (i() - 0.5) * r * 0.55,
      l = 5 + i() * 16,
      h = t.createRadialGradient(o, c, 0, o, c, l);
    (h.addColorStop(0, "rgba(255,255,255,.2)"),
      h.addColorStop(1, "rgba(255,255,255,0)"),
      (t.fillStyle = h),
      t.fillRect(o - l, c - l, l * 2, l * 2));
  }
  let s = canvasTexture(e);
  return ((s.colorSpace = NoColorSpace), s);
}
function rutTexture() {
  let { canvas: r, ctx: e } = makeCanvas(64, 128);
  e.clearRect(0, 0, 64, 128);
  let t = makeRng(42),
    n = e.createLinearGradient(0, 0, 64, 0);
  (n.addColorStop(0, "rgba(110,135,150,0)"),
    n.addColorStop(0.16, "rgba(110,135,150,.42)"),
    n.addColorStop(0.3, "rgba(60,86,102,.2)"),
    n.addColorStop(0.5, "rgba(50,74,90,.1)"),
    n.addColorStop(0.7, "rgba(60,86,102,.2)"),
    n.addColorStop(0.84, "rgba(110,135,150,.42)"),
    n.addColorStop(1, "rgba(110,135,150,0)"),
    (e.fillStyle = n),
    e.fillRect(0, 0, 64, 128));
  for (let s = 0; s < 128; s += 10) {
    let a = (s / 10) % 2 ? 3 : 0;
    for (let o of [14, 38])
      ((e.fillStyle = `rgba(28,48,60,${0.22 + t() * 0.18})`),
        e.save(),
        e.translate(o + a, s),
        e.rotate(-0.22),
        e.fillRect(0, 0, 12, 5.2),
        e.restore());
  }
  ((e.fillStyle = "rgba(190,214,226,.15)"), e.fillRect(27, 0, 9, 128));
  for (let s = 0; s < 260; s++) {
    let a = t() * 64,
      o = t() * 128;
    ((e.fillStyle = t() > 0.45 ? `rgba(20,38,48,${t() * 0.14})` : `rgba(240,248,255,${t() * 0.2})`),
      e.fillRect(a, o, 1 + t() * 1.5, 1 + t() * 2.5));
  }
  return canvasTexture(r);
}
var tmpMatrix = new Matrix4(),
  tmpQuat = new Quaternion(),
  tmpEuler = new Euler(),
  tmpPos = new Vector3(),
  tmpScale = new Vector3(),
  UP = new Vector3(0, 1, 0),
  tmpDir = new Vector3(),
  MeshBuilder = class {
    constructor() {
      this.buckets = new Map();
    }
    add(e, t, { pos: n = [0, 0, 0], rot: i = [0, 0, 0], scale: s = [1, 1, 1], quat: a = null } = {}) {
      let o = e.index ? e.toNonIndexed() : e.clone();
      (tmpPos.set(n[0], n[1], n[2]),
        a ? tmpQuat.copy(a) : (tmpEuler.set(i[0], i[1], i[2], "XYZ"), tmpQuat.setFromEuler(tmpEuler)),
        tmpScale.set(s[0], s[1], s[2]),
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale),
        o.applyMatrix4(tmpMatrix));
      for (let l of Object.keys(o.attributes)) l !== "position" && l !== "normal" && l !== "uv" && o.deleteAttribute(l);
      (o.attributes.uv ||
        o.setAttribute("uv", new BufferAttribute(new Float32Array((o.attributes.position?.count ?? 0) * 2), 2)),
        o.attributes.normal || o.computeVertexNormals());
      let c = this.buckets.get(t);
      return (c || ((c = []), this.buckets.set(t, c)), c.push(o), this);
    }
    box(e, t, n, i, s, a, o, c = {}) {
      let { r: l = 0, rot: h = [0, 0, 0], seg: d = 2, quat: p = null } = c,
        u;
      return (
        l > 0
          ? (u = new RoundedBoxGeometry(e, t, n, d, Math.min(l, Math.min(e, t, n) * 0.48)))
          : (u = new BoxGeometry(e, t, n)),
        this.add(u, i, {
          pos: [s, a, o],
          rot: h,
          quat: p,
        })
      );
    }
    cyl(e, t, n, i, s, a, o, c = {}) {
      let { rot: l = [0, 0, 0], seg: h = 16, open: d = !1, quat: p = null, radialSeg: u = h } = c,
        f = new CylinderGeometry(e, t, n, u, 1, d);
      return this.add(f, i, {
        pos: [s, a, o],
        rot: l,
        quat: p,
      });
    }
    sphere(e, t, n, i, s, a = {}) {
      let { rot: o = [0, 0, 0], wSeg: c = 16, hSeg: l = 10, scale: h = [1, 1, 1] } = a,
        d = new SphereGeometry(e, c, l);
      return this.add(d, t, {
        pos: [n, i, s],
        rot: o,
        scale: h,
      });
    }
    tube(e, t, n, i, s = 8) {
      tmpDir.set(t[0] - e[0], t[1] - e[1], t[2] - e[2]);
      let a = tmpDir.length();
      if (a < 1e-5) return this;
      (tmpDir.normalize(), tmpQuat.setFromUnitVectors(UP, tmpDir));
      let o = new CylinderGeometry(n, n, a, s, 1, !1);
      return this.add(o, i, {
        pos: [(e[0] + t[0]) / 2, (e[1] + t[1]) / 2, (e[2] + t[2]) / 2],
        quat: tmpQuat.clone(),
      });
    }
    finalize(e, { castShadow: t = !0, receiveShadow: n = !0, name: i = "static" } = {}) {
      let s = new Group();
      s.name = i;
      for (let [a, o] of this.buckets) {
        if (!o.length) continue;
        let c = mergeGeometries(o, !1);
        if (c) {
          c.computeBoundingSphere();
          let l = new Mesh(c, a);
          ((l.castShadow = t && !a.transparent && !a.userData?.noShadow), (l.receiveShadow = n), s.add(l));
        } else {
          console.warn("[MeshBuilder] merge failed for", a.name || a.type, o.length);
          for (let l of o) {
            let h = new Mesh(l, a);
            ((h.castShadow = t && !a.transparent && !a.userData?.noShadow), (h.receiveShadow = n), s.add(h));
          }
        }
      }
      return (this.buckets.clear(), e && e.add(s), s);
    }
  };
function extrudeProfile(r, e, t, n, i = {}) {
  let s = new Shape();
  (r.forEach(([c, l], h) => {
    h === 0 ? s.moveTo(c, l) : s.lineTo(c, l);
  }),
    s.closePath());
  let a = new ExtrudeGeometry(s, {
      depth: e,
      bevelEnabled: i.bevel !== !1,
      bevelSize: i.bevelSize ?? 0.05,
      bevelThickness: i.bevelThickness ?? 0.05,
      bevelSegments: i.bevelSegments ?? 2,
      curveSegments: 12,
    }),
    o = a.index ? a.toNonIndexed() : a;
  return (o.rotateY(-Math.PI / 2), o.translate((i.x ?? 0) + e / 2, i.y ?? 0, i.z ?? 0), n.addGeometryRaw(o, t), o);
}
MeshBuilder.prototype.addGeometryRaw = function (r, e) {
  let t = this.buckets.get(e);
  return (t || ((t = []), this.buckets.set(e, t)), t.push(r), this);
};
function glowSprite(r, e, t = 4, n = 0.8) {
  let i = new SpriteMaterial({
      map: r,
      color: e,
      transparent: !0,
      opacity: n,
      blending: AdditiveBlending,
      depthWrite: !1,
      toneMapped: !1,
    }),
    s = new Sprite(i);
  return (s.scale.set(t, t, 1), (s.renderOrder = 5), s);
}
