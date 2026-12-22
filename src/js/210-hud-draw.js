// [游戏代码] 罗盘、小地图与速度表绘制
var compassCtx = byId("compass")?.getContext("2d"),
  minimapCtx = byId("minimap")?.getContext("2d");
function drawCompass(r) {
  if (!compassCtx) return;
  let e = compassCtx,
    t = 420,
    n = 64;
  (e.setTransform(2, 0, 0, 2, 0, 0), e.clearRect(0, 0, t, n));
  let i = t / 2,
    s = 28,
    a = 195,
    o = -r,
    c = {
      0: "N",
      45: "NE",
      90: "E",
      135: "SE",
      180: "S",
      225: "SW",
      270: "W",
      315: "NW",
    },
    l = null;
  if (targetLandmark) {
    let p = Math.atan2(-(targetLandmark.x - vehicle.x), targetLandmark.z - vehicle.z);
    l = wrapAngle(p - o);
  }
  let h = e.createLinearGradient(i - 130, 0, i + 130, 0);
  (h.addColorStop(0, "rgba(255,179,122,0)"),
    h.addColorStop(0.5, "rgba(255,179,122,.10)"),
    h.addColorStop(1, "rgba(255,179,122,0)"),
    (e.fillStyle = h),
    e.fillRect(i - 130, 4, 260, 44),
    (e.textAlign = "center"),
    (e.textBaseline = "middle"));
  for (let p = 0; p < 360; p += 5) {
    let u = wrapAngle(MathUtils.degToRad(p) - o),
      f = i + u * a;
    if (f < -10 || f > t + 10) continue;
    let x = p % 360,
      g = x % 45 === 0,
      m = x % 15 === 0;
    g
      ? ((e.fillStyle = x === 0 ? "#ffb37a" : "rgba(255,252,246,.95)"),
        (e.font = c[x].length === 1 ? "600 13px Manrope, sans-serif" : "600 9.5px Manrope, sans-serif"),
        e.fillText(c[x], f, 16),
        (e.strokeStyle = "rgba(255,252,246,.74)"),
        (e.lineWidth = 1.4),
        e.beginPath(),
        e.moveTo(f, 27),
        e.lineTo(f, 38),
        e.stroke())
      : m
        ? ((e.strokeStyle = "rgba(255,252,246,.46)"),
          (e.lineWidth = 1.1),
          e.beginPath(),
          e.moveTo(f, 29),
          e.lineTo(f, 37),
          e.stroke())
        : ((e.strokeStyle = "rgba(255,252,246,.24)"),
          (e.lineWidth = 1),
          e.beginPath(),
          e.moveTo(f, 32),
          e.lineTo(f, 36),
          e.stroke());
  }
  if (l !== null) {
    let p = i + l * a;
    p > 12 &&
      p < t - 12 &&
      ((e.fillStyle = "#ffb37a"),
      e.beginPath(),
      e.moveTo(p, 47),
      e.lineTo(p - 5, 40),
      e.lineTo(p, 44.5),
      e.lineTo(p + 5, 40),
      e.closePath(),
      e.fill());
  }
  ((e.strokeStyle = "rgba(255,179,122,.9)"),
    (e.lineWidth = 1),
    e.beginPath(),
    e.moveTo(i + 0.5, 0),
    e.lineTo(i + 0.5, 38),
    e.stroke());
  let d = ((MathUtils.radToDeg(o) % 360) + 360) % 360;
  ((e.fillStyle = "rgba(255,252,246,.82)"),
    (e.font = "600 10px Manrope, sans-serif"),
    e.fillText(`${String(Math.round(d)).padStart(3, "0")}°`, i, 58));
}
function drawMinimap() {
  if (!minimapCtx) return;
  let r = minimapCtx,
    e = 420,
    t = e / 2;
  (r.setTransform(1, 0, 0, 1, 0, 0), r.clearRect(0, 0, e, e));
  let n = t - 9;
  (r.save(), r.beginPath(), r.arc(t, t, n, 0, Math.PI * 2), r.clip());
  let i = r.createRadialGradient(t - 35, t - 45, 12, t, t, n);
  (i.addColorStop(0, "rgba(87,138,160,.34)"),
    i.addColorStop(0.55, "rgba(20,48,64,.3)"),
    i.addColorStop(1, "rgba(4,11,17,.66)"),
    (r.fillStyle = i),
    r.fillRect(0, 0, e, e),
    (r.strokeStyle = "rgba(196,226,240,.2)"),
    (r.lineWidth = 2.5));
  for (let c of [0.34, 0.66, 1]) (r.beginPath(), r.arc(t, t, n * c, 0, Math.PI * 2), r.stroke());
  ((r.strokeStyle = "rgba(196,226,240,.1)"), (r.lineWidth = 1.8));
  for (let c = 0; c < 12; c++) {
    let l = (c / 12) * Math.PI * 2;
    (r.beginPath(),
      r.moveTo(t + Math.cos(l) * n * 0.2, t + Math.sin(l) * n * 0.2),
      r.lineTo(t + Math.cos(l) * n, t + Math.sin(l) * n),
      r.stroke());
  }
  ((r.strokeStyle = "rgba(185,220,235,.13)"), (r.lineWidth = 2));
  for (let c = 0; c < 3; c++) {
    r.beginPath();
    for (let l = 0; l <= 56; l++) {
      let h = (l / 56) * Math.PI * 2,
        d = n * (0.46 - c * 0.075) + Math.sin(h * 3 + c * 1.7) * 15 + Math.cos(h * 5 + c) * 6,
        p = t + Math.cos(h) * d,
        u = t + Math.sin(h) * d;
      l === 0 ? r.moveTo(p, u) : r.lineTo(p, u);
    }
    r.stroke();
  }
  let a = (n - 10) / 760,
    o = (c, l) => [t - (c - vehicle.x) * a, t - (l - vehicle.z) * a];
  (r.setLineDash([5, 7]),
    (r.strokeStyle = "rgba(255,255,255,.22)"),
    (r.lineWidth = 2.2),
    r.beginPath(),
    landmarks.forEach((c, l) => {
      let [h, d] = o(c.x, c.z);
      l === 0 ? r.moveTo(h, d) : r.lineTo(h, d);
    }),
    r.stroke(),
    r.setLineDash([]),
    landmarks.forEach((c) => {
      let [l, h] = o(c.x, c.z),
        d = l - t,
        p = h - t,
        u = Math.hypot(d, p),
        f = n - 20,
        x = !1;
      u > f && ((l = t + (d / u) * f), (h = t + (p / u) * f), (x = !0));
      let g = discovered.has(c.id),
        m = targetLandmark && targetLandmark.id === c.id;
      (m &&
        (r.beginPath(),
        r.arc(l, h, 16, 0, Math.PI * 2),
        (r.fillStyle = "rgba(255,179,122,.2)"),
        r.fill(),
        (r.strokeStyle = "rgba(255,179,122,.5)"),
        (r.lineWidth = 2),
        r.stroke()),
        r.beginPath(),
        r.arc(l, h, m ? 8 : x ? 5.5 : 6.5, 0, Math.PI * 2),
        g
          ? ((r.fillStyle = "#f4f0e7"), r.fill())
          : m
            ? ((r.fillStyle = "#ffb37a"), r.fill())
            : ((r.fillStyle = "rgba(7,17,24,.9)"),
              r.fill(),
              (r.strokeStyle = x ? "rgba(255,255,255,.45)" : "rgba(255,255,255,.65)"),
              (r.lineWidth = 2.2),
              r.stroke()),
        m &&
          ((r.fillStyle = "rgba(255,244,232,.95)"),
          (r.font = "700 16px Manrope, sans-serif"),
          (r.textAlign = "center"),
          r.fillText(String(c.index).padStart(2, "0"), l, h - 24)));
    }),
    r.save(),
    r.translate(t, t),
    r.rotate(-vehicle.heading),
    (r.fillStyle = "rgba(255,248,236,.18)"),
    r.beginPath(),
    r.arc(0, 0, 23, 0, Math.PI * 2),
    r.fill(),
    (r.strokeStyle = "rgba(255,179,122,.7)"),
    (r.lineWidth = 2.2),
    r.stroke(),
    (r.fillStyle = "#fff8ee"),
    r.beginPath(),
    r.moveTo(0, -16),
    r.lineTo(10, 12),
    r.lineTo(0, 7),
    r.lineTo(-10, 12),
    r.closePath(),
    r.fill(),
    r.restore(),
    r.restore(),
    (r.strokeStyle = "rgba(255,255,255,.34)"),
    (r.lineWidth = 2.6));
  for (let c = 0; c < 48; c++) {
    let l = (c / 48) * Math.PI * 2,
      h = c % 6 === 0 ? 15 : c % 2 === 0 ? 8 : 4;
    (r.beginPath(),
      r.moveTo(t + Math.cos(l) * (n - h), t + Math.sin(l) * (n - h)),
      r.lineTo(t + Math.cos(l) * n, t + Math.sin(l) * n),
      r.stroke());
  }
}
function updateHud(r) {
  let e = Math.abs(vehicle.forwardSpeed) * 3.6;
  (dom.speedVal && (dom.speedVal.textContent = String(Math.round(e))),
    dom.gaugeLive && (dom.gaugeLive.style.strokeDashoffset = String(100 - clamp(e / 110, 0, 1) * 100)));
  let t = vehicle.forwardSpeed < -0.35 && (vehicle.input.brake || vehicle.input.tBrake || vehicle.brake > 0.3);
  if (
    (dom.gearVal && (dom.gearVal.textContent = t ? "R" : "D"),
    dom.odoVal && (dom.odoVal.textContent = `${(vehicle.odometer / 1e3).toFixed(2)} km`),
    dom.surfaceVal && (dom.surfaceVal.textContent = vehicle.surface === "ice" ? "蓝冰 / ICE" : "雪原 / SNOW"),
    vehicle.surface !== lastSurface &&
      ((lastSurface = vehicle.surface),
      dom.chipSurface &&
        (dom.chipSurface.classList.toggle("active", vehicle.surface === "ice"),
        (dom.chipSurface.innerHTML = `<i></i>${vehicle.surface === "ice" ? "蓝冰" : "雪原"}`))),
    targetLandmark)
  ) {
    let n = targetLandmark.x - vehicle.x,
      i = targetLandmark.z - vehicle.z,
      s = Math.hypot(n, i);
    if ((dom.objDist && (dom.objDist.textContent = (s / 1e3).toFixed(2)), dom.objBearing)) {
      let a = ((MathUtils.radToDeg(Math.atan2(-n, i)) % 360) + 360) % 360;
      dom.objBearing.textContent = `${String(Math.round(a)).padStart(3, "0")}°`;
    }
  }
  ((hudAccumulator += r),
    hudAccumulator > 1 / 24 && ((hudAccumulator = 0), drawCompass(vehicle.heading), drawMinimap()));
}
