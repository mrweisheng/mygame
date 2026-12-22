// [游戏代码] 主循环、镜头光晕、调试接口、启动
function mainLoop(r) {
  if ((requestAnimationFrame(mainLoop), gameState === "loading")) return;
  let e = (r - lastFrameTime) / 1e3;
  lastFrameTime = r;
  let t = clamp(Number.isFinite(e) ? e : 0.016, 0.001, 0.05);
  if (((elapsedTime += t), gameState === "transition")) {
    let n = (performance.now() - transitionStart) / 1e3;
    !drivingClassAdded &&
      n > 0.78 &&
      ((drivingClassAdded = !0), document.body.classList.remove("leaving"), document.body.classList.add("driving"));
  }
  if (
    (gameState === "drive" &&
      vehicle.enabled &&
      ((!helpOpen && !finaleOpen) || vehicle.clearInput(),
      vehicle.update(t, elapsedTime),
      checkDiscovery(),
      vehicle.odometer > 1 && ruts.addAt(vehicle.x, vehicle.z, vehicle.heading)),
    vehicleModel.place(vehicle.x, vehicle.z, vehicle.heading),
    vehicleModel.update(t, {
      time: elapsedTime,
      speed: gameState === "drive" ? vehicle.forwardSpeed : 0,
      steerAngle: vehicle.steerAngle,
      throttle: gameState === "drive" ? vehicle.throttle : 0,
      braking: gameState === "drive" ? vehicle.brake : 0,
      slip: gameState === "drive" ? vehicle.slip : 0,
    }),
    freeView
      ? (camera.position.set(...freeView.pos),
        camera.up.set(0, 1, 0),
        camera.lookAt(...freeView.target),
        (camera.fov = freeView.fov),
        camera.updateProjectionMatrix(),
        cameraRig.pos.copy(camera.position))
      : cameraRig.update(t, elapsedTime, vehicle),
    gameState === "transition" && cameraRig.mode === "drive" && finishTransition(),
    gameState === "transition" && cameraRig.transition)
  ) {
    let n = cameraRig.transition.t;
    post.setLetterbox(Math.sin(Math.PI * clamp(n)) * 0.055);
  } else if (gameState === "drive") {
    let n = post.film.uLetterbox.value;
    n > 2e-4 ? post.setLetterbox(damp(n, 0, 6, t)) : n !== 0 && post.setLetterbox(0);
  }
  (terrain.update(camera.position.x, camera.position.z),
    horizon && horizon.update(camera.position.x, camera.position.z),
    sunRig.updateShadowFocus(vehicle.x, terrain.heightAt(vehicle.x, vehicle.z) + 1.2, vehicle.z),
    snow &&
      (snow.update(t, elapsedTime, camera, vehicle, gameState === "drive" && vehicle.enabled),
      snow.updatePointScale(window.innerHeight * pixelRatio, camera.fov)),
    world && world.update(t, elapsedTime, camera),
    audio && audio.update(t, vehicle, gameState === "transition" || gameState === "drive"),
    isNight ? updateNight(t) : post && post.film.uFade.value > 0 && post.setFade(0),
    updateLensFlare(),
    gameState !== "intro" && updateHud(t),
    gameState === "intro" && post.film.uLetterbox.value > 0 && post.setLetterbox(0),
    post.render(t, elapsedTime));
}
var flareTmpVec = new Vector3();
function updateLensFlare() {
  let r = dom.lensFlare;
  if (!r) return;
  if (isNight || nightFade) {
    r.style.opacity = "0";
    return;
  }
  if (
    (flareTmpVec.copy(camera.position).addScaledVector(sunRig.sunDir, 4e3).project(camera),
    !(flareTmpVec.z < 1 && Math.abs(flareTmpVec.x) < 1.15 && Math.abs(flareTmpVec.y) < 1.15) || gameState === "loading")
  ) {
    r.style.opacity = "0";
    return;
  }
  let t = (flareTmpVec.x * 0.5 + 0.5) * 100,
    n = (-flareTmpVec.y * 0.5 + 0.5) * 100;
  (r.style.setProperty("--fx", `${t.toFixed(2)}%`), r.style.setProperty("--fy", `${n.toFixed(2)}%`));
  let i = clamp(1.2 - Math.max(Math.abs(flareTmpVec.x), Math.abs(flareTmpVec.y)) * 0.45, 0, 1),
    s = gameState === "intro" ? 0.34 : 0.22;
  r.style.opacity = (s * i).toFixed(3);
}
function createDebugApi() {
  return {
    get state() {
      return gameState;
    },
    get mode() {
      return cameraRig?.mode;
    },
    get target() {
      return targetLandmark;
    },
    get discovered() {
      return [...discovered];
    },
    get speedKmh() {
      return Math.abs(vehicle?.forwardSpeed || 0) * 3.6;
    },
    get pos() {
      return vehicle
        ? {
            x: vehicle.x,
            z: vehicle.z,
            heading: vehicle.heading,
            y: terrain.heightAt(vehicle.x, vehicle.z),
          }
        : null;
    },
    get camera() {
      return {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        fov: camera.fov,
      };
    },
    get renderer() {
      return rendererName;
    },
    get isSoftware() {
      return isSoftware;
    },
    get night() {
      return isNight;
    },
    get audioStarted() {
      return !!audio?.started;
    },
    get vehiclePose() {
      return vehicleModel
        ? {
            bob: vehicleModel.bob,
            lean: vehicleModel.lean,
            pitch: vehicleModel.visualPitch,
            rootY: vehicleModel.root.position.y,
            wheelSpin: vehicleModel.wheels[0]?.spin.rotation.x || 0,
            wheelSteer: vehicleModel.wheels[0]?.pivot.rotation.y || 0,
          }
        : null;
    },
    enter: enterGame,
    skipIntro: skipIntro,
    teleport(r, e, t = 0) {
      teleportTo(r, e, t);
    },
    snapCamera: snapCamera,
    setFreeView(r, e, t = 50) {
      freeView = {
        pos: r,
        target: e,
        fov: t,
      };
    },
    clearFreeView() {
      freeView = null;
    },
    setInput(r, e) {
      let t = vehicle.input;
      (r === "gas" && ((t.gas = e), (t.tGas = e)),
        r === "brake" && ((t.brake = e), (t.tBrake = e)),
        r === "left" && ((t.left = e), (t.tLeft = e)),
        r === "right" && ((t.right = e), (t.tRight = e)),
        r === "hand" && ((t.hand = e), (t.tHand = e)));
    },
    key(r, e) {
      vehicle.setKey(r, e);
    },
    discover(r) {
      let e = landmarks.find((t) => t.id === r);
      e && discover(e);
    },
    discoverAll() {
      for (let r of landmarks) discover(r, !1);
    },
    cycleCamera: cycleCamera,
    toggleLights: toggleLights,
    toggleHelp: toggleHelp,
    reset: resetToLandmark,
    showFinale: showFinale,
    closeFinale: closeFinale,
    enterNight: enterNight,
    finishNightFade() {
      nightFade &&
        (nightFade.phase === "out" &&
          (applyNight(),
          (nightFade = {
            phase: "in",
            t: 0.7,
          })),
        (nightFade = null),
        post.setFade(0),
        nightKit?.setLevel(1));
    },
    capturePhoto: capturePhoto,
    get input() {
      return vehicle?.input;
    },
  };
}
boot().catch((r) => {
  console.error(r);
  let e = byId("loader")?.querySelector(".loader-title");
  (e && (e.textContent = "底片冲洗失败"),
    loaderStatus && (loaderStatus.textContent = String(r?.message || r).slice(0, 120)),
    document.body.classList.add("error"));
});
