// [游戏代码] 相机
var camTmpA = new Vector3(),
  camTmpB = new Vector3(),
  camTmpC = new Vector3(),
  CameraRig = class {
    constructor(e, t) {
      ((this.camera = e),
        (this.terrain = t),
        (this.mode = "intro"),
        (this.pointer = new Vector2(0, 0)),
        (this.smoothPointer = new Vector2(0, 0)),
        (this.fov = gameConfig.introCamera.fov),
        (this.introPos = new Vector3()),
        (this.introLook = new Vector3()),
        (this.pos = new Vector3()),
        (this.look = new Vector3()),
        (this.velocity = new Vector3()),
        (this.modeIndex = 0),
        (this.orbitYaw = 0),
        (this.orbitPitch = 0),
        (this.zoom = 1),
        (this.orbitIdle = 10),
        (this.dragging = !1),
        (this.lastInput = -10),
        (this.transition = null),
        (this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? !1),
        (this.introFov = gameConfig.introCamera.fov),
        this.setIntroPose(0, !0));
    }
    get modeInfo() {
      return cameraPresets[this.modeIndex];
    }
    narrowFactor(e = this.camera.aspect) {
      return clamp((0.95 - e) / 0.5, 0, 1);
    }
    setIntroPose(e = 0, t = !1) {
      let n = this.terrain,
        i = gameConfig.introCamera,
        s = gameConfig.introLook,
        a = this.narrowFactor(),
        o = n.heightAt(gameConfig.car.x, gameConfig.car.z),
        c = this.reducedMotion ? 0 : 1,
        l = Math.atan2(s.x - i.x, s.z - i.z),
        h = a * 3.4,
        d = n.heightAt(i.x - Math.sin(l) * h, i.z - Math.cos(l) * h);
      ((this.introFov = gameConfig.introCamera.fov + a * 21),
        this.introPos.set(
          i.x + Math.sin(e * 0.11) * 0.055 * c - Math.sin(l) * h,
          d + i.height + Math.sin(e * 0.17 + 0.8) * 0.022 * c,
          i.z + Math.cos(e * 0.09) * 0.035 * c - Math.cos(l) * h
        ),
        this.introLook.set(s.x + Math.sin(e * 0.13 + 1.1) * 0.1 * c, o + s.y + Math.sin(e * 0.19) * 0.03 * c, s.z));
      let p = this.smoothPointer.x,
        u = this.smoothPointer.y;
      ((this.introPos.x += p * 0.34),
        (this.introPos.y += -u * 0.1),
        (this.introPos.z += Math.abs(p) * 0.12),
        (this.introLook.x += p * 0.9),
        (this.introLook.y += -u * 0.42),
        t && (this.pos.copy(this.introPos), this.look.copy(this.introLook)));
    }
    setPointer(e, t) {
      this.pointer.set(clamp(e, -1, 1), clamp(t, -1, 1));
    }
    beginEnter() {
      if (this.mode !== "intro") return !1;
      this.setIntroPose(0, !1);
      let e = this.camera.position.clone(),
        t = this.camera.quaternion.clone(),
        n = this.camera.fov,
        i = new Vector3(0, 0, -1).applyQuaternion(t),
        s = e.clone().addScaledVector(i, 14);
      return (
        (this.transition = {
          t: 0,
          dur: this.reducedMotion ? 0.2 : 2.65,
          fromPos: e,
          fromLook: s,
          fromFov: n,
          lifted: 0,
        }),
        (this.mode = "transition"),
        !0
      );
    }
    skipIntro() {
      ((this.mode = "drive"),
        (this.transition = null),
        this.pos.copy(this.camera.position),
        (this.orbitYaw = 0),
        (this.orbitPitch = 0),
        (this.zoom = 1));
    }
    cycleMode() {
      return this.mode !== "drive"
        ? null
        : ((this.modeIndex = (this.modeIndex + 1) % cameraPresets.length),
          (this.orbitYaw = 0),
          (this.orbitPitch = 0),
          (this.zoom = 1),
          this.modeInfo);
    }
    beginDrag() {
      ((this.dragging = !0), (this.orbitIdle = 0));
    }
    drag(e, t) {
      this.mode === "drive" &&
        ((this.orbitYaw = clamp(this.orbitYaw - e * 0.0042, -Math.PI * 0.92, Math.PI * 0.92)),
        (this.orbitPitch = clamp(this.orbitPitch + t * 0.0028, -0.26, 0.9)),
        (this.orbitIdle = 0));
    }
    endDrag() {
      ((this.dragging = !1), (this.orbitIdle = 0));
    }
    wheel(e) {
      this.mode === "drive" && ((this.zoom = clamp(this.zoom * (1 + e * 75e-5), 0.72, 1.55)), (this.orbitIdle = 0));
    }
    _desiredDrive(e, t, n = this.modeInfo) {
      let i = clamp(Math.abs(e.forwardSpeed) / gameConfig.maxSpeed, 0, 1),
        s = this.terrain.heightAt(e.x, e.z),
        a = n,
        o = e.heading + this.orbitYaw,
        c = Math.sin(o),
        l = Math.cos(o),
        h = Math.cos(o),
        d = -Math.sin(o),
        p = this.zoom,
        u = this.narrowFactor(),
        f = (a.behind + i * 1.35) * p * (1 + u * 0.34),
        x = (a.height + i * 0.28 + u * 0.55 + this.orbitPitch * (n.behind * 0.55)) * p,
        g = (a.side || 0) * p;
      camTmpA.set(e.x - c * f + h * g, s + x, e.z - l * f + d * g);
      let m = this.terrain.heightAt(camTmpA.x, camTmpA.z);
      return (
        (camTmpA.y = Math.max(camTmpA.y, m + 0.62)),
        camTmpB.set(e.x + Math.sin(e.heading) * a.lookAhead, s + a.lookHeight, e.z + Math.cos(e.heading) * a.lookAhead),
        {
          pos: camTmpA,
          look: camTmpB,
          fov: a.fov + i * 5.2 + u * 16,
          speedRatio: i,
        }
      );
    }
    update(e, t, n) {
      let i = this.camera;
      if (
        ((this.smoothPointer.x = damp(this.smoothPointer.x, this.pointer.x, 2.6, e)),
        (this.smoothPointer.y = damp(this.smoothPointer.y, this.pointer.y, 2.6, e)),
        this.mode === "intro")
      ) {
        (this.setIntroPose(t, !1),
          this.pos.copy(this.introPos),
          this.look.copy(this.introLook),
          i.position.copy(this.pos),
          i.lookAt(this.look),
          (i.fov = this.introFov),
          i.updateProjectionMatrix());
        return;
      }
      if (this.mode === "transition" && this.transition) {
        let f = this.transition;
        f.t = Math.min(1, f.t + e / f.dur);
        let x = smootherstep(f.t),
          g = this._desiredDrive(n, e, cameraPresets[0]),
          m = Math.sin(Math.PI * x) * (this.reducedMotion ? 0 : 0.65);
        (camTmpC.copy(f.fromPos).lerp(g.pos, x),
          (camTmpC.y += m),
          i.position.copy(camTmpC),
          camTmpB.copy(f.fromLook).lerp(g.look, smootherstep(clamp((f.t - 0.12) / 0.88))),
          i.lookAt(camTmpB),
          (i.fov = lerp(f.fromFov, g.fov, x)),
          i.updateProjectionMatrix(),
          this.pos.copy(i.position),
          this.look.copy(camTmpB),
          (this.fov = i.fov),
          f.t >= 1 && ((this.mode = "drive"), (this.transition = null), (this.orbitIdle = 10)));
        return;
      }
      (this.dragging || (this.orbitIdle += e),
        !this.dragging &&
          this.orbitIdle > 2.6 &&
          Math.abs(n.forwardSpeed) > 1.2 &&
          ((this.orbitYaw = damp(this.orbitYaw, 0, 1.6, e)), (this.orbitPitch = damp(this.orbitPitch, 0, 1.6, e))));
      let s = this._desiredDrive(n, e),
        a = Math.abs(n.forwardSpeed),
        o = this.dragging ? 9 : 5.2;
      ((this.pos.x = damp(this.pos.x, s.pos.x, o, e)),
        (this.pos.z = damp(this.pos.z, s.pos.z, o, e)),
        (this.pos.y = damp(this.pos.y, s.pos.y, 4.6, e)),
        (this.look.x = damp(this.look.x, s.look.x, 7, e)),
        (this.look.y = damp(this.look.y, s.look.y, 5.5, e)),
        (this.look.z = damp(this.look.z, s.look.z, 7, e)),
        (this.fov = damp(this.fov, s.fov, 2.6, e)));
      let c = Math.hypot(n.vx, n.vz),
        l = smoothstep(0.25, 4, c),
        h = (7e-4 + s.speedRatio * 0.0018 + Math.min(1, n.slip) * 0.0015) * l * (this.reducedMotion ? 0.2 : 1),
        d = Math.sin(t * 16.3) * h + Math.sin(t * 23.7 + 1.2) * h * 0.35,
        p = Math.sin(t * 19.1 + 0.7) * h * 0.7 + Math.sin(t * 27.4) * h * 0.25;
      (i.position.set(
        this.pos.x + d,
        Math.max(this.terrain.heightAt(this.pos.x, this.pos.z) + 0.5, this.pos.y + p),
        this.pos.z + d * 0.35
      ),
        i.up.set(0, 1, 0),
        i.lookAt(this.look.x + d * 1.4, this.look.y + p * 1, this.look.z));
      let u = clamp(-n.steerAngle * s.speedRatio * 0.045 - n.lateralSpeed * 0.0018, -0.028, 0.028);
      (i.rotateZ(u), (i.fov = this.fov), i.updateProjectionMatrix());
    }
  };
