// [游戏代码] 常量、材质、Canvas 贴纸与车贴
var TAU_DECALS = Math.PI * 2,
  WHEEL_RADIUS = 0.7,
  WHEEL_Y = 0.7,
  WHEEL_TRACK_RATIO = 1.17,
  AXLE_Z = [2.1, -0.42, -1.74],
  CABIN_WIDTH = 2.14,
  BOX_WIDTH = 2.24;
function createMaterials() {
  let r = {};
  return (
    (r.orange = new MeshPhysicalMaterial({
      name: "paint-orange",
      color: 13060116,
      roughness: 0.31,
      metalness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.25,
    })),
    (r.orangeDim = new MeshPhysicalMaterial({
      name: "paint-orange-dim",
      color: 10303248,
      roughness: 0.42,
      metalness: 0.2,
      clearcoat: 0.6,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1,
    })),
    (r.cream = new MeshPhysicalMaterial({
      name: "paint-cream",
      color: 14077888,
      roughness: 0.43,
      metalness: 0.06,
      clearcoat: 0.72,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.05,
    })),
    (r.creamDim = new MeshStandardMaterial({
      name: "cream-dim",
      color: 12169891,
      roughness: 0.62,
      metalness: 0.05,
    })),
    (r.black = new MeshStandardMaterial({
      name: "black-trim",
      color: 1382427,
      roughness: 0.66,
      metalness: 0.22,
      envMapIntensity: 0.65,
    })),
    (r.plastic = new MeshStandardMaterial({
      name: "black-plastic",
      color: 790032,
      roughness: 0.88,
      metalness: 0.02,
    })),
    (r.steel = new MeshStandardMaterial({
      name: "steel",
      color: 7634309,
      roughness: 0.3,
      metalness: 0.95,
      envMapIntensity: 1.1,
    })),
    (r.steelDark = new MeshStandardMaterial({
      name: "steel-dark",
      color: 2961975,
      roughness: 0.52,
      metalness: 0.82,
      envMapIntensity: 0.8,
    })),
    (r.chrome = new MeshStandardMaterial({
      name: "chrome",
      color: 12371404,
      roughness: 0.12,
      metalness: 1,
      envMapIntensity: 1.4,
    })),
    (r.rubber = new MeshStandardMaterial({
      name: "rubber",
      color: 592395,
      roughness: 0.94,
      metalness: 0,
      side: DoubleSide,
    })),
    (r.rim = new MeshStandardMaterial({
      name: "rim",
      color: 2040615,
      roughness: 0.42,
      metalness: 0.88,
      envMapIntensity: 0.9,
    })),
    (r.rimAccent = new MeshStandardMaterial({
      name: "rim-accent",
      color: 13060116,
      roughness: 0.42,
      metalness: 0.5,
    })),
    (r.olive = new MeshStandardMaterial({
      name: "can-olive",
      color: 5002051,
      roughness: 0.62,
      metalness: 0.42,
    })),
    (r.wood = new MeshStandardMaterial({
      name: "wood",
      color: 8018490,
      roughness: 0.82,
      metalness: 0,
    })),
    (r.snow = new MeshStandardMaterial({
      name: "snow-cap",
      color: 15331317,
      roughness: 0.82,
      metalness: 0,
      envMapIntensity: 0.85,
    })),
    (r.glassDark = new MeshPhysicalMaterial({
      name: "glass-dark",
      color: 462871,
      roughness: 0.045,
      metalness: 0,
      transparent: !0,
      opacity: 0.86,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
      depthWrite: !1,
    })),
    (r.glassWarm = new MeshPhysicalMaterial({
      name: "glass-warm",
      color: 2365971,
      roughness: 0.07,
      metalness: 0,
      transparent: !0,
      opacity: 0.88,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1,
      emissive: 16753246,
      emissiveIntensity: 0.3,
      depthWrite: !1,
    })),
    (r.lightWhite = new MeshBasicMaterial({
      name: "lamp-white",
      color: new Color(5, 4.1, 2.8),
    })),
    (r.lightWhite.userData.noShadow = !0),
    (r.lightRoof = new MeshBasicMaterial({
      name: "lamp-roof",
      color: new Color(5.5, 4.3, 2.8),
    })),
    (r.lightRoof.userData.noShadow = !0),
    (r.lightRed = new MeshBasicMaterial({
      name: "lamp-red",
      color: new Color(4.2, 0.28, 0.12),
    })),
    (r.lightRed.userData.noShadow = !0),
    (r.lightAmber = new MeshBasicMaterial({
      name: "lamp-amber",
      color: new Color(3.8, 1.25, 0.18),
    })),
    (r.lightAmber.userData.noShadow = !0),
    (r.lightOff = new MeshStandardMaterial({
      name: "lamp-off",
      color: 1579805,
      roughness: 0.2,
      metalness: 0.5,
    })),
    (r.cell = new MeshStandardMaterial({
      name: "solar-cell",
      color: 726564,
      roughness: 0.24,
      metalness: 0.55,
      envMapIntensity: 1.1,
    })),
    (r.cellLine = new MeshStandardMaterial({
      name: "solar-line",
      color: 6058372,
      roughness: 0.35,
      metalness: 0.6,
    })),
    r
  );
}
function drawSpacedText(r, e, t, n, i = 0) {
  let s = t;
  for (let a of e) (r.fillText(a, s, n), (s += r.measureText(a).width + i));
  return s;
}
function makeSideStripeTexture() {
  let { canvas: r, ctx: e } = makeCanvas(1536, 512);
  e.clearRect(0, 0, 1536, 512);
  let t = "#1b2022";
  ((e.fillStyle = t),
    (e.textBaseline = "alphabetic"),
    (e.font = "600 23px Manrope, Arial, sans-serif"),
    drawSpacedText(e, "SVALBARD  ·  ARCTIC EXPEDITION  ·  78°13′N", 46, 72, 4.2),
    (e.font = "700 178px Manrope, Arial, sans-serif"),
    e.fillText("POLAR", 40, 250));
  let n = e.measureText("POLAR").width;
  return (
    e.fillText("06", 40 + n + 28, 250),
    (e.fillStyle = "#c74814"),
    e.fillRect(46, 280, 320, 7),
    (e.fillStyle = t),
    (e.font = "600 25px Manrope, Arial, sans-serif"),
    drawSpacedText(e, "FROZEN HORIZON  /  6×6  /  SINCE 2014", 48, 342, 3.9),
    (e.fillStyle = "rgba(27,32,34,.58)"),
    e.fillRect(48, 370, 820, 1.5),
    (e.font = "500 21px Manrope, Arial, sans-serif"),
    drawSpacedText(e, "BUILT FOR THE LONG WINTER  ·  POLAR 06", 48, 412, 3),
    e.save(),
    e.translate(1280, 220),
    (e.strokeStyle = t),
    (e.lineWidth = 4),
    e.beginPath(),
    e.arc(0, 0, 152, 0, TAU_DECALS),
    e.stroke(),
    (e.lineWidth = 1.5),
    e.beginPath(),
    e.arc(0, 0, 136, 0, TAU_DECALS),
    e.stroke(),
    (e.fillStyle = "#c74814"),
    e.beginPath(),
    e.arc(0, 0, 116, 0, TAU_DECALS),
    e.fill(),
    (e.fillStyle = "#e9e1d3"),
    e.beginPath(),
    e.moveTo(-78, 40),
    e.lineTo(-26, -42),
    e.lineTo(7, -3),
    e.lineTo(31, -31),
    e.lineTo(82, 40),
    e.closePath(),
    e.fill(),
    (e.fillStyle = t),
    e.beginPath(),
    e.moveTo(-26, -42),
    e.lineTo(-9, -17),
    e.lineTo(-20, -20),
    e.lineTo(-30, -6),
    e.lineTo(-38, -20),
    e.lineTo(-47, -11),
    e.closePath(),
    e.fill(),
    (e.fillStyle = "#e9e1d3"),
    (e.font = "700 23px Manrope, Arial, sans-serif"),
    (e.textAlign = "center"),
    e.fillText("78°N", 0, 80),
    e.restore(),
    (e.fillStyle = t),
    (e.textAlign = "left"),
    canvasTexture(r)
  );
}
function makeDoorBadgeTexture() {
  let { canvas: r, ctx: e } = makeCanvas(512, 512);
  (e.clearRect(0, 0, 512, 512), e.translate(256, 256));
  let t = "#f0e9dc";
  return (
    (e.strokeStyle = t),
    (e.lineWidth = 6),
    e.beginPath(),
    e.arc(0, 0, 200, 0, TAU_DECALS),
    e.stroke(),
    (e.lineWidth = 2),
    e.beginPath(),
    e.arc(0, 0, 184, 0, TAU_DECALS),
    e.stroke(),
    e.beginPath(),
    e.arc(0, 0, 140, 0, TAU_DECALS),
    e.stroke(),
    (e.fillStyle = "#c74814"),
    e.beginPath(),
    e.arc(0, 0, 134, 0, TAU_DECALS),
    e.fill(),
    (e.fillStyle = t),
    e.beginPath(),
    e.moveTo(-86, 50),
    e.lineTo(-28, -48),
    e.lineTo(0, -8),
    e.lineTo(30, -52),
    e.lineTo(88, 50),
    e.closePath(),
    e.fill(),
    (e.fillStyle = t),
    (e.textAlign = "center"),
    (e.font = "700 26px Manrope, Arial, sans-serif"),
    drawSpacedText(e, "POLAR 06", -80, 148, 3),
    (e.font = "600 20px Manrope, Arial, sans-serif"),
    drawSpacedText(e, "78°13′N  ·  SVALBARD", -122, -160, 2.4),
    (e.textAlign = "left"),
    canvasTexture(r)
  );
}
function makePlateTexture(r = "SV 7806") {
  let { canvas: e, ctx: t } = makeCanvas(512, 128);
  return (
    (t.fillStyle = "#e8e2d5"),
    t.fillRect(0, 0, 512, 128),
    (t.strokeStyle = "#1b1d1e"),
    (t.lineWidth = 7),
    t.strokeRect(5, 5, 502, 118),
    (t.fillStyle = "#1b2e55"),
    t.fillRect(12, 12, 58, 104),
    (t.fillStyle = "#f0ede6"),
    (t.font = "700 27px Manrope, Arial, sans-serif"),
    (t.textAlign = "center"),
    t.fillText("S", 41, 74),
    (t.fillStyle = "#161819"),
    (t.font = "700 82px Manrope, Arial, sans-serif"),
    (t.textAlign = "center"),
    t.fillText(r, 292, 94),
    (t.font = "600 13px Manrope, Arial, sans-serif"),
    t.fillText("SVALBARD", 292, 24),
    (t.textAlign = "left"),
    canvasTexture(e)
  );
}
function makeWordmarkTexture() {
  let { canvas: r, ctx: e } = makeCanvas(1024, 160);
  return (
    e.clearRect(0, 0, 1024, 160),
    (e.fillStyle = "rgba(28,31,33,.9)"),
    (e.font = "700 102px Manrope, Arial, sans-serif"),
    (e.textBaseline = "middle"),
    e.fillText("FROZEN HORIZON", 18, 78),
    (e.fillStyle = "#c74814"),
    e.fillRect(18, 128, 360, 8),
    canvasTexture(r)
  );
}
function buildWheelTemplate(r) {
  let e = new MeshBuilder();
  e.add(new TorusGeometry(0.535, 0.15, 14, 40), r.rubber, {
    rot: [0, Math.PI / 2, 0],
    scale: [1, 1, 1.72],
  });
  let t = new BoxGeometry(0.245, 0.14, 0.1),
    n = 22;
  for (let s of [-0.15, 0.15])
    for (let a = 0; a < n; a++) {
      let o = (a / n) * TAU_DECALS + (s > 0 ? Math.PI / n : 0),
        c = 0.695;
      e.add(t, r.rubber, {
        pos: [s, -Math.sin(o) * c, Math.cos(o) * c],
        rot: [o, 0, 0],
      });
    }
  for (let s of [-0.255, 0.255])
    for (let a = 0; a < n; a++) {
      let o = (a / n) * TAU_DECALS;
      e.add(new BoxGeometry(0.035, 0.12, 0.075), r.rubber, {
        pos: [s, -Math.sin(o) * 0.635, Math.cos(o) * 0.635],
        rot: [o, 0, 0],
      });
    }
  e.cyl(0.365, 0.365, 0.5, r.rim, 0, 0, 0, {
    rot: [0, 0, Math.PI / 2],
    seg: 28,
  });
  for (let s of [-1, 1]) {
    (e.add(new TorusGeometry(0.335, 0.026, 8, 32), r.rimAccent, {
      pos: [s * 0.272, 0, 0],
      rot: [0, Math.PI / 2, 0],
    }),
      e.add(new TorusGeometry(0.245, 0.018, 6, 26), r.steelDark, {
        pos: [s * 0.28, 0, 0],
        rot: [0, Math.PI / 2, 0],
      }),
      e.cyl(0.115, 0.135, 0.09, r.steel, s * 0.305, 0, 0, {
        rot: [0, 0, Math.PI / 2],
        seg: 18,
      }));
    for (let a = 0; a < 8; a++) {
      let o = (a / 8) * TAU_DECALS;
      e.cyl(0.023, 0.023, 0.05, r.chrome, s * 0.35, Math.cos(o) * 0.19, Math.sin(o) * 0.19, {
        rot: [0, 0, Math.PI / 2],
        seg: 8,
      });
    }
    for (let a = 0; a < 6; a++) {
      let o = (a / 6) * TAU_DECALS;
      e.box(0.035, 0.04, 0.22, r.rim, s * 0.283, Math.cos(o) * 0.15, Math.sin(o) * 0.15, {
        rot: [o + Math.PI / 2, 0, 0],
      });
    }
  }
  return (
    e.cyl(0.31, 0.31, 0.035, r.steelDark, 0, 0, 0, {
      rot: [0, 0, Math.PI / 2],
      seg: 24,
    }),
    e.finalize(null, {
      name: "wheel-template",
      receiveShadow: !0,
    })
  );
}
function makeWheelPivots(r) {
  let e = new Group(),
    t = new Group();
  for (let n of r.children) {
    let i = new Mesh(n.geometry, n.material);
    ((i.castShadow = !0), (i.receiveShadow = !0), t.add(i));
  }
  return (
    e.add(t),
    {
      pivot: e,
      spin: t,
    }
  );
}
