// [游戏代码] 界面、输入、结算与触屏
function resetClock() {
  ((lastFrameTime = performance.now()), (elapsedTime = 0));
}
function initUi() {
  ((dom = {
    intro: byId("intro"),
    enterBtn: byId("enterBtn"),
    hud: byId("hud"),
    speedVal: byId("speedVal"),
    gaugeLive: byId("gaugeLive"),
    gearVal: byId("gearVal"),
    odoVal: byId("odoVal"),
    surfaceVal: byId("surfaceVal"),
    objIndex: byId("objIndex"),
    objTitle: byId("objTitle"),
    objTitleEn: byId("objTitleEn"),
    objDist: byId("objDist"),
    objBearing: byId("objBearing"),
    objPips: byId("objPips"),
    compass: byId("compass"),
    minimap: byId("minimap"),
    foundCount: byId("foundCount"),
    flash: byId("flash"),
    cursor: byId("cursor"),
    toast: byId("toast"),
    controlHint: byId("controlHint"),
    discovery: byId("discovery"),
    discIndex: byId("discIndex"),
    discTitle: byId("discTitle"),
    discTitleEn: byId("discTitleEn"),
    discDesc: byId("discDesc"),
    help: byId("help"),
    finale: byId("finale"),
    finaleOdo: byId("finaleOdo"),
    finaleTime: byId("finaleTime"),
    lensFlare: byId("lens-flare"),
    chipLights: byId("chipLights"),
    chipSurface: byId("chipSurface"),
  }),
    buildGaugeTicks(),
    buildPips(),
    (dom.compass.width = 840),
    (dom.compass.height = 128));
  let r = (o) => {
    (o && o.preventDefault(), enterGame());
  };
  (dom.intro.addEventListener("click", r),
    dom.enterBtn.addEventListener("click", (o) => {
      (o.stopPropagation(), r(o));
    }),
    dom.flash.addEventListener("animationend", () => dom.flash.classList.remove("play")));
  let e = window.matchMedia("(pointer: fine)").matches;
  (window.addEventListener(
    "pointermove",
    (o) => {
      let c = (o.clientX / window.innerWidth) * 2 - 1,
        l = -((o.clientY / window.innerHeight) * 2 - 1);
      if ((cameraRig && gameState === "intro" && cameraRig.setPointer(c, l), e && dom.cursor)) {
        let h = dom.cursor;
        if (((h.style.left = `${o.clientX}px`), (h.style.top = `${o.clientY}px`), gameState === "intro")) {
          h.classList.add("show");
          let d = !!o.target?.closest?.("#enterBtn");
          h.classList.toggle("hot", d);
          let p = h.querySelector("span");
          p && (p.textContent = d ? "DRIVE" : "ENTER");
        } else h.classList.remove("show", "hot");
      }
    },
    {
      passive: !0,
    }
  ),
    window.addEventListener("pointerdown", () => dom.cursor?.classList.add("down")),
    window.addEventListener("pointerup", () => dom.cursor?.classList.remove("down")),
    document.addEventListener("pointerleave", () => dom.cursor?.classList.remove("show")),
    window.addEventListener("keydown", onKeyDown),
    window.addEventListener("keyup", onKeyUp),
    window.addEventListener("blur", () => vehicle?.clearInput()));
  let t = null,
    n = 0,
    i = 0;
  (canvas.addEventListener("pointerdown", (o) => {
    gameState !== "drive" ||
      freeView ||
      ((t = o.pointerId),
      (n = o.clientX),
      (i = o.clientY),
      canvas.setPointerCapture?.(o.pointerId),
      cameraRig.beginDrag());
  }),
    canvas.addEventListener("pointermove", (o) => {
      if (t !== o.pointerId || gameState !== "drive") return;
      let c = o.clientX - n,
        l = o.clientY - i;
      ((n = o.clientX), (i = o.clientY), cameraRig.drag(c, l));
    }));
  let s = (o) => {
    t === o.pointerId && ((t = null), cameraRig.endDrag());
  };
  (canvas.addEventListener("pointerup", s),
    canvas.addEventListener("pointercancel", s),
    canvas.addEventListener(
      "wheel",
      (o) => {
        gameState !== "drive" || freeView || (o.preventDefault(), cameraRig.wheel(o.deltaY));
      },
      {
        passive: !1,
      }
    ));
  let a = (o, c) => {
    let l = byId(o);
    l &&
      l.addEventListener("click", (h) => {
        (h.preventDefault(), audio?.start(), audio?.click(), c(h));
      });
  };
  if (
    (a("btnCamera", () => cycleCamera()),
    a("btnPhoto", () => capturePhoto()),
    a("btnSound", () => toggleMute()),
    a("btnHelp", () => toggleHelp(!0)),
    a("helpClose", () => toggleHelp(!1)),
    a("btnCloseHelp", () => toggleHelp(!1)),
    a("btnContinue", () => closeFinale()),
    a("btnAurora", () => {
      isNight ? closeFinale() : enterNight();
    }),
    dom.help?.addEventListener("click", (o) => {
      o.target === byId("help") && toggleHelp(!1);
    }),
    dom.finale?.addEventListener("click", (o) => {
      o.target === dom.finale && closeFinale();
    }),
    updateLightsChip(),
    updateObjective(),
    setupTouchControls(),
    isCoarsePointer)
  ) {
    let o = dom.enterBtn?.querySelector(".enter-text b"),
      c = dom.enterBtn?.querySelector(".enter-text em"),
      l = document.querySelector(".enter-hint");
    (o && (o.textContent = "轻触画面 · 驶入冰原"),
      c && (c.textContent = "TAP TO ENTER THE PHOTOGRAPH"),
      l && (l.textContent = "轻触画面，镜头会带你走进这张照片"));
  }
}
function buildGaugeTicks() {
  let r = byId("gaugeTicks");
  if (!r) return;
  let e = 120,
    t = 115,
    n = 80,
    i = 88;
  for (let s = 0; s <= 10; s++) {
    let o = ((140 + (s / 10) * 260) * Math.PI) / 180,
      c = s % 2 === 0,
      l = e + Math.cos(o) * n,
      h = t + Math.sin(o) * n,
      d = e + Math.cos(o) * (c ? i + 3 : i),
      p = t + Math.sin(o) * (c ? i + 3 : i),
      u = document.createElementNS("http://www.w3.org/2000/svg", "line");
    (u.setAttribute("x1", l.toFixed(2)),
      u.setAttribute("y1", h.toFixed(2)),
      u.setAttribute("x2", d.toFixed(2)),
      u.setAttribute("y2", p.toFixed(2)),
      c && u.setAttribute("class", "major"),
      r.appendChild(u));
  }
}
function buildPips() {
  let r = byId("objPips");
  if (r) {
    r.innerHTML = "";
    for (let e = 0; e < landmarks.length; e++) {
      let t = document.createElement("i");
      ((t.className = "pip"), r.appendChild(t));
    }
  }
}
function updateLightsChip() {
  let r = dom.chipLights;
  r && (r.classList.toggle("active", lightsOn), (r.innerHTML = `<i></i>车灯 ${lightsOn ? "ON" : "OFF"}`));
}
function updateObjective() {
  let r = nextLandmark(discovered);
  if (((targetLandmark = r), !dom.objIndex)) return;
  r
    ? ((dom.objIndex.textContent = String(r.index).padStart(2, "0")),
      (dom.objTitle.textContent = r.cn),
      (dom.objTitleEn.textContent = r.en))
    : ((dom.objIndex.textContent = "06"),
      (dom.objTitle.textContent = "自由探索"),
      (dom.objTitleEn.textContent = "FREE ROAM"),
      (dom.objDist.textContent = "—"),
      (dom.objBearing.textContent = "自由"));
  let e = dom.objPips?.children || [];
  for (let t = 0; t < e.length; t++) {
    let n = landmarks[t];
    (e[t].classList.toggle("done", discovered.has(n.id)), e[t].classList.toggle("active", !!r && n.id === r.id));
  }
  dom.foundCount && (dom.foundCount.textContent = String(discovered.size));
}
function enterGame() {
  gameState === "intro" &&
    ((gameState = "transition"),
    (drivingClassAdded = !1),
    (transitionStart = performance.now()),
    dom.cursor?.classList.remove("show", "hot"),
    document.body.classList.add("leaving", "hint-hidden"),
    dom.flash.classList.remove("play"),
    dom.flash.offsetWidth,
    dom.flash.classList.add("play"),
    cameraRig.beginEnter(),
    audio?.start(),
    audio?.shutter());
}
function teleportTo(r, e, t) {
  (vehicle.teleport(r, e, t),
    ruts.break(),
    vehicleModel.place(r, e, t),
    (cameraRig.orbitYaw = 0),
    (cameraRig.orbitPitch = 0),
    (cameraRig.zoom = 1),
    snapCamera());
}
function snapCamera() {
  if (!cameraRig || !vehicle) return;
  ((cameraRig.mode = "drive"), (cameraRig.transition = null), (freeView = null));
  let r = cameraRig._desiredDrive(vehicle, 0.016);
  (cameraRig.pos.copy(r.pos),
    cameraRig.look.copy(r.look),
    (cameraRig.fov = r.fov),
    (cameraRig.orbitIdle = 10),
    cameraRig.update(0.016, elapsedTime, vehicle));
}
function skipIntro() {
  gameState !== "loading" &&
    (document.body.classList.remove("leaving", "hint-hidden"),
    document.body.classList.add("driving"),
    (gameState = "drive"),
    (vehicle.enabled = !0),
    (driveStartedAt = performance.now()),
    snapCamera(),
    updateObjective(),
    cameraRig.transition && (cameraRig.transition = null),
    scheduleHintHide(9e3));
}
function finishTransition() {
  gameState === "transition" &&
    ((gameState = "drive"),
    (vehicle.enabled = !0),
    (driveStartedAt = performance.now()),
    (cameraRig.mode = "drive"),
    (cameraRig.transition = null),
    (cameraRig.orbitYaw = 0),
    (cameraRig.orbitPitch = 0),
    (cameraRig.zoom = 1),
    cameraRig.pos.copy(camera.position),
    scheduleHintHide(9e3));
}
function scheduleHintHide(r = 9e3) {
  (clearTimeout(hintTimer),
    document.body.classList.remove("hint-hidden"),
    (hintTimer = setTimeout(() => document.body.classList.add("hint-hidden"), r)));
}
function onKeyDown(r) {
  if (r.repeat) {
    gameState === "drive" && vehicle && vehicle.setKey(r.code, !0);
    return;
  }
  if (gameState === "intro" && (r.code === "Enter" || r.code === "Space")) {
    (r.preventDefault(), enterGame());
    return;
  }
  if (gameState !== "transition" && gameState === "drive") {
    if (finaleOpen) {
      (r.code === "Escape" || r.code === "Enter") && (r.preventDefault(), closeFinale());
      return;
    }
    if (helpOpen) {
      (r.code === "Escape" || r.code === "KeyH") && (r.preventDefault(), toggleHelp(!1));
      return;
    }
    if (r.code !== "Escape") {
      if (r.code === "KeyH" || (r.code === "Slash" && r.shiftKey)) {
        (r.preventDefault(), toggleHelp(!0));
        return;
      }
      if (vehicle.setKey(r.code, !0)) {
        (r.preventDefault(), audio?.start());
        return;
      }
      switch (r.code) {
        case "KeyC":
          (r.preventDefault(), cycleCamera());
          break;
        case "KeyM":
          (r.preventDefault(), toggleMute());
          break;
        case "KeyP":
          (r.preventDefault(), capturePhoto());
          break;
        case "KeyL":
          (r.preventDefault(), toggleLights());
          break;
        case "KeyR":
          (r.preventDefault(), resetToLandmark());
          break;
        case "KeyN":
          nightUnlocked && !isNight && (r.preventDefault(), enterNight());
          break;
        default:
          break;
      }
    }
  }
}
function onKeyUp(r) {
  vehicle && vehicle.setKey(r.code, !1) && r.preventDefault?.();
}
function cycleCamera() {
  if (gameState !== "drive") return;
  let r = cameraRig.cycleMode();
  r && showToast(`视角 · ${r.cn} / ${r.en}`);
}
function toggleLights() {
  vehicleModel &&
    ((lightsOn = !lightsOn),
    vehicleModel.setLights(lightsOn),
    updateLightsChip(),
    showToast(lightsOn ? "车灯已打开" : "车灯已关闭"));
}
function toggleMute() {
  ((muted = !muted),
    document.body.classList.toggle("muted", muted),
    audio?.setMuted(muted),
    showToast(muted ? "声音已静音" : "声音已开启"));
}
function toggleHelp(r) {
  ((helpOpen = r), dom.help?.classList.toggle("show", r), r && vehicle?.clearInput());
}
function resetToLandmark() {
  if (gameState !== "drive") return;
  let r = null;
  for (let s of landmarks) discovered.has(s.id) && (r = s);
  let e, t, n, i;
  if (r) {
    let s =
      r.index > 1
        ? landmarks[r.index - 2]
        : {
            x: gameConfig.car.x,
            z: gameConfig.car.z,
          };
    n = Math.atan2(r.x - s.x, r.z - s.z);
    let a = r.radius + 20;
    ((e = r.x - Math.sin(n) * a), (t = r.z - Math.cos(n) * a), (i = `已回到 ${r.cn} 附近`));
  } else ((e = gameConfig.car.x), (t = gameConfig.car.z), (n = gameConfig.car.heading), (i = "已回到出发点"));
  (teleportTo(e, t, n), showToast(i));
}
function checkDiscovery() {
  if (gameState === "drive")
    for (let r of landmarks) {
      if (discovered.has(r.id)) continue;
      if (Math.hypot(vehicle.x - r.x, vehicle.z - r.z) < r.radius) {
        discover(r);
        break;
      }
    }
}
function discover(r, e = !0) {
  discovered.has(r.id) ||
    (discovered.add(r.id),
    updateObjective(),
    e && audio?.discovery(),
    dom.discovery &&
      ((dom.discIndex.textContent = `LANDMARK ${String(r.index).padStart(2, "0")} / ${String(landmarks.length).padStart(2, "0")}`),
      (dom.discTitle.textContent = r.cn),
      (dom.discTitleEn.textContent = r.en),
      (dom.discDesc.textContent = r.desc),
      clearTimeout(discoveryTimer),
      clearTimeout(discoveryTimerUnused),
      dom.discovery.classList.add("show"),
      (discoveryTimer = setTimeout(() => {
        dom.discovery.classList.remove("show");
      }, 5600))),
    discovered.size === landmarks.length &&
      !finaleScheduled &&
      ((finaleScheduled = !0),
      clearTimeout(finaleTimer),
      (finaleTimer = setTimeout(() => {
        showFinale();
      }, 5900))),
    debugLog && console.log("[icefield] discovered", r.id, discovered.size));
}
function showFinale() {
  if (finaleOpen) return;
  ((finaleOpen = !0),
    vehicle.clearInput(),
    dom.finale &&
      ((dom.finaleOdo.textContent = (vehicle.odometer / 1e3).toFixed(2)),
      (dom.finaleTime.textContent = formatTime((performance.now() - driveStartedAt) / 1e3)),
      dom.finale.classList.add("show")));
  let r = byId("btnAurora");
  (r && (r.textContent = isNight ? "极夜已至 · 继续向北" : "等待极夜 · 看极光"), audio?.finale());
}
function closeFinale() {
  ((finaleOpen = !1), dom.finale?.classList.remove("show"), vehicle.clearInput());
}
function enterNight() {
  if (isNight) {
    closeFinale();
    return;
  }
  if ((closeFinale(), (nightUnlocked = !0), (isNight = !0), audio?.night(), nightKit && !nightKit.ready))
    try {
      nightKit.build();
    } catch (r) {
      console.warn("[night] build failed", r);
    }
  ((nightFade = {
    phase: "out",
    t: 0,
  }),
    vehicle.clearInput(),
    document.body.classList.add("night"),
    showToast("极夜降临 · 抬起头，极光正在头顶", 4600));
}
function applyNight() {
  if (!(!nightKit || !nightKit.ready)) {
    if (
      ((scene.background = nightKit.skyTexture),
      scene.backgroundRotation.set(0, 0.32, 0),
      (scene.backgroundIntensity = 1.15),
      (scene.environment = nightKit.environment),
      scene.environmentRotation.set(0, 0.32, 0),
      (scene.environmentIntensity = 0.56),
      scene.fog.color.set(530212),
      (scene.fog.density = 16e-5),
      sunRig.sun.color.set(10995455),
      (sunRig.sun.intensity = 0.42),
      (renderer.toneMappingExposure = 0.9),
      (post.bloom.strength = 0.26),
      (post.bloom.threshold = 0.84),
      (post.bloom.radius = 0.46),
      (post.film.uWarmth.value = 0.3),
      (post.film.uSaturation.value = 1.12),
      (post.film.uContrast.value = 1.06),
      post.setVignette(0.44),
      post.setGrain(0.056),
      vehicleModel.setNight(!0),
      snow &&
        ((snow.ambient.material.uniforms.uOpacity.value = 0.42), (snow.spray.material.uniforms.uOpacity.value = 0.8)),
      world?.ctx?.lights)
    )
      for (let r of world.ctx.lights) r.userData.nightBoost || ((r.userData.nightBoost = !0), (r.intensity *= 1.9));
    sunRig.updateShadowFocus(vehicle.x, terrain.heightAt(vehicle.x, vehicle.z) + 1.2, vehicle.z);
  }
}
function updateNight(r) {
  if (!nightKit || !nightKit.ready) return;
  nightFade &&
    ((nightFade.t += r / (nightFade.phase === "out" ? 1.15 : 2.1)),
    nightFade.t >= 1 &&
      (nightFade.phase === "out"
        ? (applyNight(),
          (nightFade = {
            phase: "in",
            t: 0,
          }))
        : (nightFade = null)));
  let e = 0,
    t = 0;
  if (nightFade) {
    if (nightFade.phase === "out") ((e = smootherstep(nightFade.t)), post.setFade(e), nightKit.setLevel(0));
    else {
      let n = smootherstep(nightFade.t);
      (post.setFade(1 - n), (t = Math.min(1, n * 1.35)), nightKit.setLevel(t));
    }
  } else isNight && (post.setFade(0), nightKit.setLevel(1));
  nightKit.update(elapsedTime, camera.position.x, camera.position.z);
}
function capturePhoto() {
  if (gameState === "drive") {
    (audio?.shutter(),
      document.body.classList.add("capture"),
      dom.flash.classList.remove("play"),
      dom.flash.offsetWidth,
      dom.flash.classList.add("play"));
    try {
      post.render(1e-4, elapsedTime);
      let r = `polar-06_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
      (canvas.toBlob((e) => {
        if (!e) {
          showToast("照片保存失败");
          return;
        }
        let t = document.createElement("a");
        ((t.href = URL.createObjectURL(e)),
          (t.download = r),
          document.body.appendChild(t),
          t.click(),
          t.remove(),
          setTimeout(() => URL.revokeObjectURL(t.href), 8e3));
      }, "image/png"),
        showToast(`照片已保存 · ${r}`, 2800));
    } catch (r) {
      (console.warn("[photo] capture failed", r), showToast("照片保存失败"));
    }
    setTimeout(() => document.body.classList.remove("capture"), 600);
  }
}
function setupTouchControls() {
  let r = byId("touch");
  if (!r) return;
  let e = (t, n) => {
    let i = t.dataset.touch,
      s = vehicle?.input;
    s &&
      (i === "gas" && (s.tGas = n),
      i === "brake" && (s.tBrake = n),
      i === "left" && (s.tLeft = n),
      i === "right" && (s.tRight = n),
      i === "hand" && (s.tHand = n),
      t.classList.toggle("pressed", n),
      n && audio?.start());
  };
  r.querySelectorAll("button[data-touch]").forEach((t) => {
    let n = (s) => {
        (s.preventDefault(), t.setPointerCapture?.(s.pointerId), e(t, !0));
      },
      i = (s) => {
        (s.preventDefault(), e(t, !1));
      };
    (t.addEventListener("pointerdown", n),
      t.addEventListener("pointerup", i),
      t.addEventListener("pointercancel", i),
      t.addEventListener("lostpointercapture", i),
      t.addEventListener("contextmenu", (s) => s.preventDefault()));
  });
}
function showToast(r, e = 2400) {
  ((toastMessage = r),
    dom.toast &&
      ((dom.toast.textContent = r),
      dom.toast.classList.add("show"),
      clearTimeout(toastTimer),
      (toastTimer = setTimeout(() => dom.toast?.classList.remove("show"), e))));
}
function onResize() {
  let r = window.innerWidth,
    e = window.innerHeight;
  ((pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio)),
    (camera.aspect = r / e),
    camera.updateProjectionMatrix(),
    post?.setSize(r, e, pixelRatio),
    snow && snow.updatePointScale(e * pixelRatio, camera.fov));
}
