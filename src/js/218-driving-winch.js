// [游戏代码] 阶段 3 驾驶与自救：L/H 档、概率打滑/陷车、呼救、绞盘（三阶射程与合成）
//
// 不改原版 120 分片：在它之后重新赋值 Vehicle.prototype 的方法，把档位、打滑、陷车和绞盘拉力加进去。
// 新按键：Q 切 L/H 档；F 按住绞盘收缆（自动选射程内最近锚点）；G 断缆。R 呼救改为回最近已点亮信标。
// 锚点来自电线杆、地标与较大的岩石；射程按 getWinchTier(progress) 取 10 / 20 / 30 m。

const driveTuning = {
  lMaxSpeed: 0.4,
  lTorque: 1.45,
  slipCheckSeconds: 0.25,
  slipChance: { 1: 0.015, 2: 0.1, 3: 0.3 },
  winchReach: { 1: 10, 2: 20, 3: 30 },
  winchReelSpeed: 1.8,
  winchStiffness: 2.4,
  winchDamping: 0.9,
};

const winchState = {
  anchor: null,
  restLength: 0,
  holding: false,
  cable: null,
  anchors: null,
  lastFailToastAt: 0,
};

function driveProgress() {
  return typeof saveSystem !== "undefined" ? saveSystem.progress : null;
}
function driveLowGear() {
  return vehicle && vehicle.gearRange === "L";
}
function driveRiskSurface(v) {
  return v.surface === "ice" ? "ice" : "packed";
}
function driveWinchAnchors() {
  if (winchState.anchors) return winchState.anchors;
  const list = [];
  try {
    for (const pole of getRoadData().poles || []) list.push({ x: pole.x, z: pole.z, kind: "post" });
  } catch {}
  try {
    for (const site of getMapSites()) {
      list.push({ x: site.x, z: site.z, kind: site.kind === "beacon" ? "tower" : "wreck" });
    }
  } catch {}
  try {
    for (const rock of getObstacleRocks()) {
      if (rock.kind === "rock" && rock.r > 1.05) list.push({ x: rock.x, z: rock.z, kind: "rock" });
    }
  } catch {}
  winchState.anchors = list;
  return list;
}
function driveWinchReach() {
  const tier = getWinchTier(driveProgress());
  return driveTuning.winchReach[tier] || 0;
}
function driveToast(text, ms = 2200) {
  if (typeof showToast === "function") showToast(text, ms);
}

// ---- Vehicle.prototype 包装：reset / teleport / update ----

const driveResetBase = Vehicle.prototype.reset;
Vehicle.prototype.reset = function (...args) {
  driveResetBase.apply(this, args);
  this.gearRange = this.gearRange || "H";
  this.sink = 0;
  this.slipTimer = 0;
  this.slipCheckIn = 0;
  this.wheelSpin = 0;
  this.stuckTimer = 0;
  this.stuck = false;
};

const driveTeleportBase = Vehicle.prototype.teleport;
Vehicle.prototype.teleport = function (...args) {
  driveTeleportBase.apply(this, args);
  this.sink = 0;
  this.slipTimer = 0;
  this.slipCheckIn = 0;
  this.wheelSpin = 0;
  this.stuckTimer = 0;
  this.stuck = false;
  driveWinchDetach();
};

Vehicle.prototype.update = function (e, t = 0) {
  const input = this.input;
  const gas = input.gas || input.tGas;
  const brake = input.brake || input.tBrake;
  const left = input.left || input.tLeft;
  const right = input.right || input.tRight;
  const hand = input.hand || input.tHand;
  const ice = iceFactor(this.x, this.z);
  this.surface = ice > 0.55 ? "ice" : "snow";
  const low = this.gearRange === "L";
  const maxSpeed = low ? this.maxSpeed * driveTuning.lMaxSpeed : this.maxSpeed;
  const progress = driveProgress();
  if (this.gearRange !== "L") this.gearRange = "H";
  if (typeof this.sink !== "number") this.sink = 0;
  if (typeof this.slipTimer !== "number") this.slipTimer = 0;
  if (typeof this.slipCheckIn !== "number") this.slipCheckIn = 0;
  if (typeof this.stuckTimer !== "number") this.stuckTimer = 0;
  if (typeof this.wheelSpin !== "number") this.wheelSpin = 0;
  if (typeof this.stuck !== "boolean") this.stuck = false;

  const h = lerp(3.8, 2.35, ice);
  const d = Math.abs(this.forwardSpeed);
  const p = clamp(d / maxSpeed);
  const u = lerp(0.62, 0.12, Math.pow(p, 0.72));
  this.steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  const f = this.steerInput * u;
  this.steerAngle = damp(this.steerAngle, f, this.steerInput !== 0 ? 5.2 : 7.2, e);
  this.throttle = damp(this.throttle, gas ? 1 : 0, 7, e);
  this.brake = damp(this.brake, brake ? 1 : 0, 9, e);
  this.handbrake = damp(this.handbrake, hand ? 1 : 0, 12, e);

  const x = Math.sin(this.heading);
  const g = Math.cos(this.heading);
  const m = Math.cos(this.heading);
  const y = -Math.sin(this.heading);
  let v = this.vx * x + this.vz * g;
  let side = this.vx * m + this.vz * y;

  // 概率打滑（种子随机数存在进度里）
  this.slipCheckIn -= e;
  if (this.enabled && this.slipCheckIn <= 0) {
    this.slipCheckIn += driveTuning.slipCheckSeconds;
    if (!this.slipTimer && !this.stuck && progress && getRisk && (gas || Math.abs(v) > 1)) {
      const risk = getRisk(progress.parts.tires, driveRiskSurface(this));
      let chance = driveTuning.slipChance[risk] || 0;
      const ahead = terrain.heightAt(this.x + x * 4, this.z + g * 4);
      const behind = terrain.heightAt(this.x - x * 4, this.z - g * 4);
      if (ahead - behind > 0.35) chance *= 1.6;
      if (Math.abs(this.steerInput) > 0.5) chance *= 1.3;
      if (gas && this.throttle > 0.8) chance *= 1.4;
      if (!gas && !brake && Math.abs(this.steerInput) < 0.1 && Math.abs(v) > 3) chance *= 0.7;
      if (low) chance *= 0.6;
      if (typeof atmosphereWeatherRisk === "function") chance *= atmosphereWeatherRisk();
      if (nextRandom(progress) < chance) {
        this.slipTimer = 0.8 + nextRandom(progress) * 1.7;
        this.wheelSpin = 1;
      }
    }
  }
  if (this.slipTimer > 0) {
    this.slipTimer = Math.max(0, this.slipTimer - e);
    const rate = this.gearRange === "H" && gas && this.throttle > 0.7 ? 0.12 : 0.04;
    this.sink = clamp(this.sink + rate * e * (low ? 0.5 : 1), 0, 1.5);
  } else if (Math.abs(this.forwardSpeed) < 1 || brake) {
    this.sink = Math.max(0, this.sink - 0.03 * e);
  }
  if (this.enabled && this.slipTimer <= 0) {
    if (Math.abs(this.forwardSpeed) < 0.5 && (gas || brake)) this.stuckTimer += e;
    else this.stuckTimer = Math.max(0, this.stuckTimer - e * 0.5);
    if (this.stuckTimer > 3 || this.sink >= 1) this.stuck = true;
  }
  if (this.stuck) {
    if ((low && gas) || brake) this.sink = Math.max(0, this.sink - 0.065 * e);
    if (this.sink < 0.2) {
      this.stuck = false;
      this.stuckTimer = 0;
    }
  }
  this.wheelSpin = Math.max(0, this.wheelSpin - e * 0.8);
  const traction = (this.slipTimer > 0 ? 0.35 : 1) * (this.stuck ? 0.15 : 1);

  let b = 0;
  if (this.throttle > 0.005) {
    const D = clamp(v / maxSpeed, 0, 1);
    b +=
      this.throttle *
      10.2 *
      (1 - D * D * 0.94) *
      (v < -0.3 ? 1.7 : 1) *
      (low ? driveTuning.lTorque : 1) *
      traction;
  }
  if (this.brake > 0.005) {
    if (v > 0.35) b -= this.brake * 15.5;
    else {
      const D = clamp(-v / this.maxReverse, 0, 1);
      b -= this.brake * 5.6 * (1 - D * D * 0.92) * (low ? 1.1 : 1) * Math.max(0.25, traction);
    }
  }
  b -= v * 0.055 + v * Math.abs(v) * 0.0016;
  // 手刹：只做减速，不做甩尾漂移
  if (this.handbrake > 0.01 && Math.abs(v) > 0.05) b -= Math.sign(v) * this.handbrake * 16;

  // 绞盘拉力（作用在车身上，不经过轮胎，所以陷车时也能拉）
  let winchLateral = 0;
  if (winchState.anchor) {
    const dx = winchState.anchor.x - this.x;
    const dz = winchState.anchor.z - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist > winchState.restLength && dist > 0.01) {
      const radial = (this.vx * dx + this.vz * dz) / dist;
      const pull = clamp((dist - winchState.restLength) * driveTuning.winchStiffness - radial * driveTuning.winchDamping, 0, 9);
      const ux = dx / dist;
      const uz = dz / dist;
      b += (ux * x + uz * g) * pull;
      winchLateral = (ux * m + uz * y) * pull;
    }
  }

  const S = Math.abs(v) < 2 && Math.abs(side) < 2.4;
  const w = ((!gas && !brake) || (hand && !gas)) && S;
  if (w) {
    v = 0;
    side = 0;
    this.yawRate = 0;
    this.vx = 0;
    this.vz = 0;
  } else {
    v += b * e;
    side += winchLateral * e;
    v > maxSpeed && (v = damp(v, maxSpeed, 4, e));
    v < -this.maxReverse && (v = damp(v, -this.maxReverse, 4, e));
    const total = Math.hypot(v, side);
    let grip = lerp(0.52, 3.6, 1 - smoothstep(2.8, 6.5, total));
    if (this.surface === "ice" && !low) grip = lerp(0.52, 2.35, 1 - smoothstep(2.8, 6.5, total));
    else grip = h;
    if (this.slipTimer > 0) grip *= 0.6;
    if (this.stuck) grip *= 0.45;
    if (this.slipTimer > 0) side += Math.sin(t * 14.3 + this.x * 0.3) * 0.8 * e;
    side *= Math.exp(-grip * e);
    Math.abs(side) < 0.015 && (side = 0);
    let yawRate = (v / this.wheelbase) * Math.tan(this.steerAngle);
    yawRate = clamp(yawRate, -1.35, 1.35);
    this.yawRate = damp(this.yawRate, yawRate, this.handbrake > 0.15 ? 6.6 : 4.8, e);
    this.heading += this.yawRate * e;
    this.vx = x * v + m * side;
    this.vz = g * v + y * side;
    this.x += this.vx * e;
    this.z += this.vz * e;
    this._resolveCollisions();
  }
  const speed = w ? 0 : Math.hypot(this.vx, this.vz);
  if (w) this.steerAngle = damp(this.steerAngle, 0, 8, e);
  this.speed = speed;
  this.forwardSpeed = v;
  this.lateralSpeed = side;
  this.accelLong = b;
  const spinSlip = this.slipTimer > 0 ? 0.7 + 0.3 * Math.min(1, this.wheelSpin) : 0;
  this.slip = clamp(Math.abs(side) / 5.5 + spinSlip, 0, 1.2);
  this.bump = this.surface === "snow" ? Math.sin(t * 23) * 0.002 * Math.min(1, d / 10) : 0;
  if (this.enabled && !w) this.odometer += speed * e;
};

// ---- 绞盘：选择锚点、收缆、断缆、显示钢缆 ----

function driveWinchEnsureCable() {
  if (winchState.cable || typeof scene === "undefined") return;
  const geometry = new CylinderGeometry(0.028, 0.028, 1, 5, 1);
  const material = new MeshBasicMaterial({ color: 0xffb37a });
  const mesh = new Mesh(geometry, material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  winchState.cable = mesh;
}
function driveWinchDetach() {
  winchState.anchor = null;
  winchState.restLength = 0;
  winchState.holding = false;
  if (winchState.cable) winchState.cable.visible = false;
}
function driveWinchTryAttach() {
  const progress = driveProgress();
  const tier = getWinchTier(progress);
  const reach = driveWinchReach();
  if (!tier) {
    driveToast("未装备绞盘 · 可在车库购买或打卡获得");
    return false;
  }
  if (!vehicle) return false;
  let best = null;
  let bestDist = Infinity;
  for (const anchor of driveWinchAnchors()) {
    const dist = Math.hypot(anchor.x - vehicle.x, anchor.z - vehicle.z);
    if (dist < 2.2 || dist > reach) continue;
    if (dist < bestDist) {
      best = anchor;
      bestDist = dist;
    }
  }
  if (!best) {
    const now = performance.now();
    if (now - winchState.lastFailToastAt > 2200) {
      winchState.lastFailToastAt = now;
      driveToast(`射程 ${reach} m 内没有可挂点`);
    }
    return false;
  }
  winchState.anchor = { x: best.x, z: best.z, kind: best.kind };
  winchState.restLength = Math.min(bestDist, reach);
  const label = { post: "电线杆", tower: "信标塔", wreck: "残骸", rock: "岩石" }[best.kind] || "锚点";
  driveToast(`绞盘已挂到${label} · 射程 ${reach} m`);
  driveWinchEnsureCable();
  return true;
}
function driveWinchUpdate(dt) {
  if (!vehicle) return;
  if (winchState.holding && !winchState.anchor) driveWinchTryAttach();
  if (winchState.anchor) {
    if (winchState.holding) {
      winchState.restLength = Math.max(1.5, winchState.restLength - driveTuning.winchReelSpeed * dt);
    }
    driveWinchEnsureCable();
    const cable = winchState.cable;
    if (cable) {
      const ax = winchState.anchor.x;
      const az = winchState.anchor.z;
      const ay = terrain.heightAt(ax, az) + 0.8;
      const fx = vehicle.x + Math.sin(vehicle.heading) * 2.1;
      const fz = vehicle.z + Math.cos(vehicle.heading) * 2.1;
      const fy = terrain.heightAt(vehicle.x, vehicle.z) + 1.35;
      const dx = ax - fx;
      const dy = ay - fy;
      const dz = az - fz;
      const len = Math.max(0.01, Math.hypot(dx, dy, dz));
      cable.position.set((ax + fx) / 2, (ay + fy) / 2, (az + fz) / 2);
      cable.scale.set(1, len, 1);
      cable.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(dx / len, dy / len, dz / len));
      cable.visible = true;
    }
  } else if (winchState.cable) {
    winchState.cable.visible = false;
  }
}

// ---- 呼救：R 键回到最近已点亮信标（没有则出发点），并记入统计 ----

const resetToLandmarkOriginal = resetToLandmark;
resetToLandmark = function () {
  const progress = driveProgress();
  if (progress && vehicle) {
    const lit = getMapSites().filter((site) => site.kind === "beacon" && progress.beacons.includes(site.id));
    let best = null;
    let bestDist = Infinity;
    for (const site of lit) {
      const dist = Math.hypot(site.x - vehicle.x, site.z - vehicle.z);
      if (dist < bestDist) {
        best = site;
        bestDist = dist;
      }
    }
    if (best) {
      teleportTo(best.x, best.z - 30, 0);
      driveToast("已呼救 · 回到最近点亮的极光信标", 2600);
    } else {
      teleportTo(gameConfig.car.x, gameConfig.car.z, gameConfig.car.heading);
      driveToast("已呼救 · 回到出发点", 2600);
    }
    progress.stats.rescues = (progress.stats.rescues || 0) + 1;
    markProgressChanged();
    vehicle.sink = 0;
    vehicle.stuck = false;
    vehicle.stuckTimer = 0;
    vehicle.slipTimer = 0;
  } else if (typeof resetToLandmarkOriginal === "function") resetToLandmarkOriginal();
};

// ---- 按键与 HUD 包装 ----

const driveKeyAllowed = () =>
  gameState === "drive" &&
  vehicle &&
  saveSystem.progress &&
  !helpOpen &&
  !finaleOpen &&
  !(typeof mapOverlayOpen === "function" && mapOverlayOpen()) &&
  !(typeof saveMenu !== "undefined" && saveMenu.open) &&
  !exploration.ceremony;

const onKeyDownDriveBase = onKeyDown;
onKeyDown = function (event) {
  if (driveKeyAllowed() && !event.repeat) {
    if (event.code === "KeyQ") {
      event.preventDefault();
      vehicle.gearRange = vehicle.gearRange === "L" ? "H" : "L";
      driveToast(vehicle.gearRange === "L" ? "低速档 L · 慢而稳，打滑风险更低" : "高速档 H · 速度正常");
      return;
    }
    if (event.code === "KeyF") {
      event.preventDefault();
      winchState.holding = true;
      driveWinchTryAttach();
      return;
    }
    if (event.code === "KeyG") {
      event.preventDefault();
      if (winchState.anchor) {
        driveWinchDetach();
        driveToast("已断开绞盘");
      }
      return;
    }
  }
  onKeyDownDriveBase(event);
};

const onKeyUpDriveBase = onKeyUp;
onKeyUp = function (event) {
  if (event.code === "KeyF") winchState.holding = false;
  onKeyUpDriveBase(event);
};

const runFrameWithDriveBase = mainLoop;
let driveLastFrameAt = 0;
mainLoop = function (time) {
  const dt = driveLastFrameAt ? clamp((time - driveLastFrameAt) / 1000, 0, 0.1) : 0.016;
  driveLastFrameAt = time;
  if (exploreEnabled && gameState === "drive") driveWinchUpdate(dt);
  runFrameWithDriveBase(time);
};

const updateHudWithDriveBase = updateHud;
updateHud = function (dt) {
  updateHudWithDriveBase(dt);
  if (!dom.gearVal || !vehicle) return;
  const reversing = vehicle.forwardSpeed < -0.35 && (vehicle.input.brake || vehicle.input.tBrake || vehicle.brake > 0.3);
  dom.gearVal.textContent = reversing ? "R" : vehicle.gearRange === "L" ? "L" : "H";
  dom.gearVal.classList.toggle("low-gear", vehicle.gearRange === "L" && !reversing);
  dom.gearVal.classList.toggle("stuck-gear", !!vehicle.stuck);
};

const createDebugApiWithDrive = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithDrive();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    drive: {
      range: () => vehicle?.gearRange || "H",
      setRange: (range) => {
        if (vehicle) vehicle.gearRange = range === "L" ? "L" : "H";
      },
      winchTier: () => getWinchTier(saveSystem.progress),
      winchReach: () => driveWinchReach(),
      winchAnchor: () => (winchState.anchor ? { ...winchState.anchor } : null),
      winchAttach: () => driveWinchTryAttach(),
      winchDetach: () => driveWinchDetach(),
      stuck: () => !!(vehicle && vehicle.stuck),
      sink: () => (vehicle ? vehicle.sink : 0),
      slipTimer: () => (vehicle ? vehicle.slipTimer : 0),
      merge: (tier) => runProgress((p) => mergePart(p, "winch", tier)),
      buy: (id) => runProgress((p) => buyPart(p, id)),
      equip: (id) => runProgress((p) => equipPart(p, id)),
    },
  });
};

