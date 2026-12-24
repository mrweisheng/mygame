// [Expedition] 统一车辆物理：六地表参数表、坡度重力、真实高度与腾空、桥面护栏、涉水与脱困
(function () {
  const C = FHX.clamp, L = FHX.lerp;

  const TIRE_GRIP = {
    at: { packed: 1, deep: 0.86, ice: 0.76, mud: 0.9, gravel: 0.92, rock: 0.88 },
    studded: { packed: 1, deep: 0.86, ice: 1.06, mud: 0.82, gravel: 0.84, rock: 0.88 },
    mud: { packed: 1, deep: 1.04, ice: 0.7, mud: 1.08, gravel: 0.96, rock: 0.9 },
    paddle: { packed: 0.9, deep: 1.1, ice: 0.68, mud: 0.86, gravel: 0.98, rock: 0.8 },
    chains: { packed: 1, deep: 0.86, ice: 1.05, mud: 0.72, gravel: 0.76, rock: 0.85 },
    tracks: { packed: 0.98, deep: 1.02, ice: 0.86, mud: 1.04, gravel: 1.0, rock: 0.96 },
  };
  const TIRE_SPEED = { at: 1, studded: 0.95, mud: 0.95, paddle: 1.0, chains: 0.8, tracks: 0.6 };
  const SURF_RISK = { packed: 0.015, deep: 0.06, ice: 0.18, mud: 0.16, gravel: 0.04, rock: 0.07 };
  const TIRE_RISK = {
    studded: { ice: 0.35, packed: 0.8, mud: 0.9 },
    mud: { mud: 0.35, deep: 0.55, gravel: 0.7, rock: 0.6 },
    paddle: { deep: 0.35, mud: 0.6, packed: 1.15, rock: 1.25 },
    chains: { ice: 0.4, mud: 1.35, gravel: 1.2, rock: 1.1 },
    tracks: { ice: 0.75, mud: 0.45, deep: 0.45, rock: 0.65 },
  };
  // 每秒打滑概率（大致）：压实雪 1–2%、深雪/砂砾/岩坡 中、冰/泥 高；L 档 ×0.6；天气再乘倍率
  FHX.getSurfaceRisk = function (tire, surf, weatherRisk = 1, gear = 'H', turning = false, hardThrottle = false) {
    let r = SURF_RISK[surf] ?? 0.05;
    const mod = TIRE_RISK[tire];
    if (mod && mod[surf] != null) r *= mod[surf];
    r *= Math.max(0.5, Math.min(2, weatherRisk || 1));
    if (gear === 'L') r *= 0.6;
    if (turning) r *= 1.15;
    if (hardThrottle) r *= 1.25;
    return Math.min(1, r);
  };
  FHX.riskInfo = function (risk) {
    if (risk >= 0.12) return { level: 3, cn: '高风险', en: 'HIGH' };
    if (risk >= 0.045) return { level: 2, cn: '中风险', en: 'MED' };
    return { level: 1, cn: '低风险', en: 'LOW' };
  };
  function riskRand() {
    const save = FHX.rt && FHX.rt.save;
    if (save && FHX.nextRandom) return FHX.nextRandom(save);
    return Math.random();
  }

  FHX.Vehicle = class {
    constructor(terrain, field, opts = {}) {
      this.terrain = terrain;
      this.field = field;
      this.wheelbase = 5.3;
      this.baseMaxSpeed = opts.maxSpeed || 27.8;
      this.maxReverse = 8.2;
      this.colliders = [];
      this.colliderRefs = [];
      this.tires = 'at';
      this.snorkel = false;
      this.winchTier = 0;
      this.gear = 'H';
      this.input = { gas: false, brake: false, left: false, right: false, hand: false, winch: false, tGas: false, tBrake: false, tLeft: false, tRight: false, tHand: false };
      this.enabled = false;
      this.needsRecovery = null;
      this.reset(opts.x ?? 0, opts.z ?? 0, opts.heading ?? 0);
    }
    reset(x, z, heading = 0) {
      this.x = x;
      this.z = z;
      this.heading = heading;
      this.vx = this.vz = 0;
      this.yawRate = 0;
      this.steerAngle = this.steerInput = 0;
      this.throttle = this.brake = this.handbrake = 0;
      this.speed = this.forwardSpeed = this.lateralSpeed = 0;
      this.slip = 0;
      this.odometer = 0;
      this.pitch = this.roll = 0;
      this.accelLong = 0;
      this.surface = this.field ? this.field.surfaceAt(x, z) : 'packed';
      this.bump = 0;
      this.vy = 0;
      this.airborne = false;
      this.fallFrom = null;
      this.waterTime = 0;
      this.winchActive = false;
      this.winchPoint = null;
      this.winchAnchor = null;
      this.winchRange = 0;
      this.slipTimer = 0;
      this.slipCooldown = 0;
      this.slipping = false;
      this.sink = 0;
      this.stuck = false;
      this.stuckTime = 0;
      this.riskLevel = 0.015;
      this.recoverHint = false;
      this.parked = false;
      this.y = this.terrain ? this.terrain.heightAt(x, z) : 0;
      this.groundY = this.y;
    }
    setParts(parts) {
      if (!parts) return;
      if (parts.tires && TIRE_GRIP[parts.tires]) this.tires = parts.tires;
      this.snorkel = !!parts.snorkel || (Array.isArray(parts.owned) && parts.owned.includes('snorkel'));
      this.winchTier = FHX.getWinchTier ? FHX.getWinchTier(parts) : (parts.winchTier ?? (Array.isArray(parts.owned) && parts.owned.includes('winch') ? 1 : 0));
      this.winchRange = this.winchTier >= 1 ? [0, 10, 20, 30][Math.min(3, this.winchTier)] : 0;
    }
    setKey(code, down) {
      switch (code) {
        case 'KeyW': case 'ArrowUp': this.input.gas = down; return true;
        case 'KeyS': case 'ArrowDown': this.input.brake = down; return true;
        case 'KeyA': case 'ArrowLeft': this.input.left = down; return true;
        case 'KeyD': case 'ArrowRight': this.input.right = down; return true;
        case 'Space': this.input.hand = down; return true;
        case 'KeyF': this.input.winch = down; return true;
        default: return false;
      }
    }
    clearInput() {
      const i = this.input;
      i.gas = i.brake = i.left = i.right = i.hand = i.winch = false;
      i.tGas = i.tBrake = i.tLeft = i.tRight = i.tHand = false;
    }
    teleport(x, z, heading = this.heading) {
      this.reset(x, z, heading);
      this.y = this.terrain.heightAt(x, z);
      this.groundY = this.y;
    }
    _resolveCollisions() {
      const list = this.colliderRefs && this.colliderRefs.length ? this.colliderRefs : this.colliders;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || e.bridge) continue;
        const dx = this.x - e.x, dz = this.z - e.z;
        const rad = (e.r || 1) + 1.55;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad || d2 < 1e-6) continue;
        // 只有处在同一高度层才碰撞（桥面护栏由桥自己处理）
        const ey = e.y;
        if (Number.isFinite(ey) && Math.abs(ey - this.y) > (e.h || 4)) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, nz = dz / d;
        this.x += nx * (rad - d);
        this.z += nz * (rad - d);
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.2;
          this.vz -= nz * vn * 1.2;
          this.vx *= 0.8;
          this.vz *= 0.8;
          this.yawRate *= 0.5;
          this.bump = Math.min(1, this.bump + Math.abs(vn) * 0.12);
        }
      }
    }
    update(dt, time = 0) {
      if (!this.enabled) {
        this.throttle = FHX.damp(this.throttle, 0, 6, dt);
        this.brake = FHX.damp(this.brake, 0, 6, dt);
        this.handbrake = FHX.damp(this.handbrake, 0, 12, dt);
        this.parked = false;
        if (this.terrain) {
          this.y = this.terrain.heightAt(this.x, this.z);
          this.groundY = this.y;
        }
        return;
      }
      const inp = this.input;
      const gas = inp.gas || inp.tGas, brake = inp.brake || inp.tBrake;
      const left = inp.left || inp.tLeft, right = inp.right || inp.tRight;
      const hand = inp.hand || inp.tHand;
      const field = this.field;
      const surf = this.surface;
      const sd = FHX.SURFACES[surf] || FHX.SURFACES.packed;
      const tg = (TIRE_GRIP[this.tires] && TIRE_GRIP[this.tires][surf]) || 0.9;
      const grip = C(sd.grip * tg * (FHX.weatherGrip ?? 1) * (FHX.timeGrip ?? 1), 0.1, 1.15);
      const lowGear = this.gear === 'L';
      const gearSpeed = lowGear ? 0.46 : 1;
      const gearTorque = lowGear ? 1.52 : 1;
      const maxSpeed = this.baseMaxSpeed * sd.maxSpeed * (TIRE_SPEED[this.tires] || 1) * gearSpeed;

      const sh = Math.sin(this.heading), ch = Math.cos(this.heading);
      // 车头方向 v，右向 lat
      let v = this.vx * sh + this.vz * ch;
      let lat = this.vx * ch - this.vz * sh;

      const speedN = Math.abs(v) / Math.max(1, this.baseMaxSpeed);
      const steerMax = L(0.62, 0.14, Math.pow(C(speedN), 0.72)) * (lowGear ? 1.08 : 1) * (this.tires === 'tracks' ? 0.86 : 1);
      this.steerInput = (left ? 1 : 0) - (right ? 1 : 0);
      this.steerAngle = FHX.damp(this.steerAngle, this.steerInput * steerMax, this.steerInput ? 5.2 : 7.2, dt);
      this.throttle = FHX.damp(this.throttle, gas ? 1 : 0, 7, dt);
      this.brake = FHX.damp(this.brake, brake ? 1 : 0, 9, dt);
      this.handbrake = FHX.damp(this.handbrake, hand ? 1 : 0, 12, dt);

      // 风险与概率打滑（每 0.25 s 掷一次，种子来自存档）
      const risk = FHX.getSurfaceRisk(this.tires, surf, FHX.weatherRisk ?? 1, this.gear, left || right, gas && this.throttle > 0.5);
      this.riskLevel = risk;
      if (this.slipCooldown > 0) this.slipCooldown = Math.max(0, this.slipCooldown - dt);
      if (this.slipTimer > 0) this.slipTimer = Math.max(0, this.slipTimer - dt);
      else if (!this.stuck && Math.abs(this.forwardSpeed || 0) > 1.2 && this.slipCooldown <= 0) {
        this._riskAcc = (this._riskAcc || 0) + dt;
        if (this._riskAcc >= 0.25) {
          this._riskAcc = 0;
          if (riskRand() < risk * 0.25) {
            const dur = 0.8 + riskRand() * 1.7;
            this.slipTimer = dur;
            this.slipCooldown = dur + 0.4;
            const side = riskRand() < 0.5 ? -1 : 1;
            const kick = (0.5 + riskRand() * 0.5) * 2.2 * side;
            const sk = Math.sin(this.heading), ck = Math.cos(this.heading);
            this.vx += ck * kick;
            this.vz -= sk * kick;
            this.bump = Math.min(1, this.bump + 0.15);
          }
        }
      }
      this.slipping = this.slipTimer > 0;

      // 坡度：沿车头方向的地面坡降产生重力分量
      let slopeAlong = 0, slopeLat = 0;
      if (field) {
        const e = 2.2;
        const gx = (field.groundHeight(this.x + e, this.z) - field.groundHeight(this.x - e, this.z)) / (2 * e);
        const gz = (field.groundHeight(this.x, this.z + e) - field.groundHeight(this.x, this.z - e)) / (2 * e);
        slopeAlong = gx * sh + gz * ch;
        slopeLat = gx * ch - gz * sh;
      }
      let a = 0;
      if (this.throttle > 0.005) {
        const D = C(v / maxSpeed, -1, 1);
        a += this.throttle * 12.2 * gearTorque * (0.34 + 0.66 * grip) * (1 - D * D * 0.92) * (v < -0.3 ? 1.6 : 1);
      }
      if (this.brake > 0.005) {
        if (v > 0.35) a -= this.brake * 15.2;
        else {
          const D = C(-v / this.maxReverse, 0, 1);
          a -= this.brake * 5.6 * (1 - D * D * 0.9) * (0.5 + 0.5 * grip);
        }
      }
      a -= 9.8 * slopeAlong * (0.5 + 0.25 * sd.drag) * (this.airborne ? 0 : 1);
      if (this.handbrake > 0.01) a -= Math.sign(v) * this.handbrake * (3.2 + 5 * Math.min(1, Math.hypot(v, lat) / 12));
      // 滚动阻力与风阻
      const roll = sd.roll * 0.42 + 0.028;
      a -= v * roll * (1 + (lowGear ? 0.25 : 0));
      a -= v * Math.abs(v) * 0.00175 * sd.drag;
      // 松软地表低速下陷
      if (sd.sink > 0 && Math.abs(v) < 4.5) a -= v * sd.sink * 1.4;
      // 打滑时驱动力下降；陷车时只有 L 档/倒车能慢慢挪
      if (this.slipping) a *= 0.35;
      if (this.stuck) a *= lowGear || v < -0.2 ? 0.55 : 0.14;
      const nearStop = Math.abs(v) < 1.5 && Math.abs(lat) < 2.0;
      const onSlope = Math.abs(slopeAlong) > 0.04 || Math.abs(slopeLat) > 0.07;
      const parked = !gas && !brake && nearStop && !onSlope;
      const handParked = hand && !gas && nearStop;
      this.parked = !!(parked || handParked);
      if (parked || handParked) {
        v = 0;
        lat = 0;
        this.yawRate = 0;
        this.steerAngle = FHX.damp(this.steerAngle, 0, 8, dt);
      } else {
        v += a * dt;
        if (v > maxSpeed) v = FHX.damp(v, maxSpeed, 4, dt);
        if (v < -this.maxReverse) v = FHX.damp(v, -this.maxReverse, 4, dt);
        // 横向抓地：冰面保留侧滑，压实雪/碎石很快稳定
        const latGrip = hand && this.handbrake > 0.15 ? L(1.4, 2.3, grip) : L(1.25, 6.2, grip);
        lat *= Math.exp(-latGrip * dt);
        lat -= 9.8 * slopeLat * dt * 0.5 * (1.1 - grip * 0.5);
        if (this.slipping) lat += Math.sin(time * 17 + this.odometer * 0.7) * 1.7 * dt;
        if (Math.abs(lat) < 0.012) lat = 0;
        let yawTarget = (v / this.wheelbase) * Math.tan(this.steerAngle);
        if (this.handbrake > 0.2 && Math.abs(v) > 3) yawTarget *= 1.3;
        yawTarget = C(yawTarget, -1.35, 1.35);
        this.yawRate = FHX.damp(this.yawRate, yawTarget, this.handbrake > 0.15 ? 6.4 : 4.8, dt);
        const oldHeading = this.heading;
        this.heading += this.yawRate * dt;
        // 用更新后的朝向合成世界速度（保持车身坐标系里的前向 / 侧向速度）
        const nsh = Math.sin(this.heading), nch = Math.cos(this.heading);
        this.vx = nsh * v + nch * lat;
        this.vz = nch * v - nsh * lat;
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this._resolveCollisions();
        if (this.heading !== oldHeading) this.bump += Math.abs(this.yawRate) * 0;
      }

      // 绞盘自救：朝射程内最近的固定物拉过去（Lv1 10 m / Lv2 20 m / Lv3 30 m；G 断缆）
      this.winchActive = false;
      this.winchPoint = null;
      this.winchAnchor = null;
      this.winchRange = this.winchTier >= 1 ? [0, 10, 20, 30][Math.min(3, this.winchTier)] : 0;
      this.winchPulled = false;
      if (inp.winch && this.winchRange > 0 && (this.stuck || Math.abs(v) < 6)) {
        let best = null, bd = this.winchRange;
        const list = this.colliderRefs && this.colliderRefs.length ? this.colliderRefs : this.colliders;
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (!e || e.bridge) continue;
          const d = Math.hypot(e.x - this.x, e.z - this.z) - (e.r || 0) * 0.5;
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          const dx = best.x - this.x, dz = best.z - this.z;
          const d = Math.hypot(dx, dz) || 1;
          const pull = (5.2 + this.winchTier * 2.4) * (0.45 + grip * 0.55);
          this.vx += (dx / d) * pull * dt * 2.2;
          this.vz += (dz / d) * pull * dt * 2.2;
          this.winchActive = true;
          this.winchPoint = { x: best.x, y: (best.y ?? this.y) + 1, z: best.z };
          this.winchAnchor = best;
          this.winchPulled = true;
        }
      }

      // 桥面侧向护栏：把车限制在桥面宽度内并吸收撞栏速度
      const deck = this.terrain.deckAt ? this.terrain.deckAt(this.x, this.z) : null;
      if (deck) {
        const limit = deck.bridge.halfW - 1.35;
        if (Math.abs(deck.lateral) > limit) {
          const b = deck.bridge;
          const over = Math.abs(deck.lateral) - limit;
          const sgn = Math.sign(deck.lateral);
          this.x -= b.nx * sgn * over;
          this.z -= b.nz * sgn * over;
          const vn = this.vx * b.nx * sgn + this.vz * b.nz * sgn;
          if (vn > 0) {
            this.vx -= b.nx * sgn * vn * 1.15;
            this.vz -= b.nz * sgn * vn * 1.15;
            this.yawRate *= 0.55;
            this.bump = Math.min(1, this.bump + vn * 0.08);
          }
        }
      }

      // 垂直方向：真实车高、冲出桥沿后腾空下坠、落地冲击
      const ground = this.terrain.heightAt(this.x, this.z);
      this.groundY = ground;
      if (!this.airborne) {
        if (ground < this.y - 1.15) {
          this.airborne = true;
          this.vy = 0;
          this.fallFrom = this.y;
        } else {
          this.y = ground;
        }
      }
      if (this.airborne) {
        this.vy -= 18 * dt;
        this.y += this.vy * dt;
        if (this.y <= ground) {
          const drop = (this.fallFrom ?? this.y) - ground;
          this.y = ground;
          this.airborne = false;
          this.vy = 0;
          this.vx *= 0.72;
          this.vz *= 0.72;
          this.bump = Math.min(1, this.bump + 0.55);
          if (drop > 5.5) {
            this.needsRecovery = '坠入桥下深谷';
            this.fallFrom = null;
          }
        }
        if (this.y < ground - 45) this.needsRecovery = '坠入桥下深谷';
      }

      // 涉水：超过涉水喉允许的深度会熄火并脱困（在桥面上时不算落水）
      if (field && field.waterAt && !deck) {
        const w = field.waterAt(this.x, this.z);
        const limit = this.snorkel ? 1.75 : 1.05;
        if (w && w.depth > limit) {
          this.waterTime += dt;
          this.vx *= Math.exp(-3.2 * dt);
          this.vz *= Math.exp(-3.2 * dt);
          this.bump = Math.min(1, this.bump + dt * 0.7);
          if (this.waterTime > 0.85) this.needsRecovery = '涉水过深熄火';
        } else if (w && w.depth > 0.35) {
          this.waterTime = Math.max(0, this.waterTime - dt * 0.5);
          this.vx *= Math.exp(-0.9 * dt);
          this.vz *= Math.exp(-0.9 * dt);
        } else {
          this.waterTime = 0;
        }
      }

      // 出界保护
      if (field && field.pack) {
        const b = field.pack.bounds;
        if (this.x < b.x0 + 3 || this.x > b.x1 - 3 || this.z < b.z0 + 3 || this.z > b.z1 - 3) {
          this.x = C(this.x, b.x0 + 4, b.x1 - 4);
          this.z = C(this.z, b.z0 + 4, b.z1 - 4);
          this.vx *= 0.2;
          this.vz *= 0.2;
        }
      }

      // 下陷累积与陷车判定（低速猛踩油门最容易陷；L 档 / 倒车 / 绞盘可脱困）
      if (!this.airborne) {
        if (this.slipping && this.throttle > 0.4 && Math.abs(v) < 8) this.sink = Math.min(1, this.sink + dt * (lowGear ? 0.06 : 0.16));
        else if (Math.abs(v) > 2.2) this.sink = Math.max(0, this.sink - dt * 0.06);
        if (Math.abs(v) < 0.5 && (gas || brake)) this.stuckTime += dt;
        else this.stuckTime = Math.max(0, this.stuckTime - dt * 1.5);
        if (!this.stuck && (this.sink >= 1 || this.stuckTime > 3)) this.stuck = true;
        if (this.stuck && Math.abs(v) > 1.4) {
          this.stuck = false;
          this.stuckTime = 0;
          this.sink = Math.min(this.sink, 0.45);
        }
        if (this.stuck && this.winchPulled) {
          this.stuck = false;
          this.stuckTime = 0;
          this.sink = Math.max(0, this.sink - 0.02);
        }
      } else {
        this.stuck = false;
        this.stuckTime = 0;
      }

      // 读回车身坐标速度供仪表 / 音效 / 扬雪
      const nsh2 = Math.sin(this.heading), nch2 = Math.cos(this.heading);
      this.forwardSpeed = this.vx * nsh2 + this.vz * nch2;
      this.lateralSpeed = this.vx * nch2 - this.vz * nsh2;
      this.surface = field ? field.surfaceAt(this.x, this.z) : 'packed';
      const speed = Math.hypot(this.vx, this.vz);
      this.speed = speed;
      this.accelLong = a;
      const slide = C(Math.abs(this.lateralSpeed) / 5.5 + (this.handbrake > 0.2 && speed > 4 ? 0.15 : 0), 0, 1.2);
      this.slip = FHX.damp(this.slip, slide + (surf === 'ice' ? Math.abs(this.steerAngle) * speedN * 0.35 : 0), 8, dt);
      this.bump = FHX.damp(this.bump, 0, 6, dt);
      const rough = sd.bump * 0.22 * Math.min(1, speed / 12);
      this.bump += Math.sin(time * 19 + this.odometer * 0.6) * 0.0028 * rough;
      if (this.enabled) this.odometer += speed * dt;
    }
  };
})();
