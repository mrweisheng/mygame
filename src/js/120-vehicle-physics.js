// [游戏代码] 车辆物理
var Vehicle = class {
  constructor(e, t = gameConfig.car) {
    ((this.terrain = e),
      (this.wheelbase = 5.3),
      (this.maxSpeed = gameConfig.maxSpeed),
      (this.maxReverse = 8.2),
      this.reset(t.x, t.z, t.heading),
      (this.input = {
        gas: !1,
        brake: !1,
        left: !1,
        right: !1,
        hand: !1,
        tGas: !1,
        tBrake: !1,
        tLeft: !1,
        tRight: !1,
        tHand: !1,
      }),
      (this.enabled = !1),
      (this.colliders = []));
  }
  reset(e, t, n) {
    ((this.x = e),
      (this.z = t),
      (this.heading = n),
      (this.vx = 0),
      (this.vz = 0),
      (this.yawRate = 0),
      (this.steerAngle = 0),
      (this.steerInput = 0),
      (this.throttle = 0),
      (this.brake = 0),
      (this.handbrake = 0),
      (this.speed = 0),
      (this.forwardSpeed = 0),
      (this.lateralSpeed = 0),
      (this.slip = 0),
      (this.odometer = 0),
      (this.pitch = 0),
      (this.roll = 0),
      (this.accelLong = 0),
      (this.surface = "ice"),
      (this.bump = 0));
  }
  setKey(e, t) {
    switch (e) {
      case "KeyW":
      case "ArrowUp":
        this.input.gas = t;
        break;
      case "KeyS":
      case "ArrowDown":
        this.input.brake = t;
        break;
      case "KeyA":
      case "ArrowLeft":
        this.input.left = t;
        break;
      case "KeyD":
      case "ArrowRight":
        this.input.right = t;
        break;
      case "Space":
        this.input.hand = t;
        break;
      default:
        return !1;
    }
    return !0;
  }
  clearInput() {
    let e = this.input;
    ((e.gas = e.brake = e.left = e.right = e.hand = !1), (e.tGas = e.tBrake = e.tLeft = e.tRight = e.tHand = !1));
  }
  update(e, t = 0) {
    let n = this.input,
      i = n.gas || n.tGas,
      s = n.brake || n.tBrake,
      a = n.left || n.tLeft,
      o = n.right || n.tRight,
      c = n.hand || n.tHand,
      l = iceFactor(this.x, this.z);
    this.surface = l > 0.55 ? "ice" : "snow";
    let h = lerp(3.8, 2.35, l),
      d = Math.abs(this.forwardSpeed),
      p = clamp(d / this.maxSpeed),
      u = lerp(0.62, 0.12, Math.pow(p, 0.72));
    this.steerInput = (a ? 1 : 0) - (o ? 1 : 0);
    let f = this.steerInput * u;
    ((this.steerAngle = damp(this.steerAngle, f, this.steerInput !== 0 ? 5.2 : 7.2, e)),
      (this.throttle = damp(this.throttle, i ? 1 : 0, 7, e)),
      (this.brake = damp(this.brake, s ? 1 : 0, 9, e)),
      (this.handbrake = damp(this.handbrake, c ? 1 : 0, 12, e)));
    let x = Math.sin(this.heading),
      g = Math.cos(this.heading),
      m = Math.cos(this.heading),
      y = -Math.sin(this.heading),
      v = this.vx * x + this.vz * g,
      _ = this.vx * m + this.vz * y,
      b = 0;
    if (this.throttle > 0.005) {
      let D = clamp(v / this.maxSpeed, 0, 1);
      b += this.throttle * 10.2 * (1 - D * D * 0.94) * (v < -0.3 ? 1.7 : 1);
    }
    if (this.brake > 0.005)
      if (v > 0.35) b -= this.brake * 15.5;
      else {
        let D = clamp(-v / this.maxReverse, 0, 1);
        b -= this.brake * 5.6 * (1 - D * D * 0.92);
      }
    ((b -= v * 0.055 + v * Math.abs(v) * 0.0016),
      this.handbrake > 0.01 && (b -= Math.sign(v) * this.handbrake * (3 + 5 * Math.min(1, Math.hypot(v, _) / 12))));
    let S = Math.abs(v) < 2 && Math.abs(_) < 2.4,
      w = ((!i && !s) || (c && !i)) && S;
    if (w) ((v = 0), (_ = 0), (this.yawRate = 0), (this.vx = 0), (this.vz = 0));
    else {
      ((v += b * e),
        v > this.maxSpeed && (v = damp(v, this.maxSpeed, 4, e)),
        v < -this.maxReverse && (v = damp(v, -this.maxReverse, 4, e)));
      let D = Math.hypot(v, _),
        N = lerp(0.52, 3.6, 1 - smoothstep(2.8, 6.5, D)),
        z = c > 0 ? N : h;
      ((_ *= Math.exp(-z * e)), Math.abs(_) < 0.015 && (_ = 0));
      let O = (v / this.wheelbase) * Math.tan(this.steerAngle);
      (this.handbrake > 0.15 && (O *= 1.28 + 0.35 * (1 - clamp(d / 16))),
        (O = clamp(O, -1.35, 1.35)),
        (this.yawRate = damp(this.yawRate, O, this.handbrake > 0.15 ? 6.6 : 4.8, e)),
        (this.heading += this.yawRate * e),
        (this.vx = x * v + m * _),
        (this.vz = g * v + y * _),
        (this.x += this.vx * e),
        (this.z += this.vz * e),
        this._resolveCollisions());
    }
    let C = w ? 0 : Math.hypot(this.vx, this.vz);
    (w && (this.steerAngle = damp(this.steerAngle, 0, 8, e)),
      (this.speed = C),
      (this.forwardSpeed = v),
      (this.lateralSpeed = _),
      (this.accelLong = b),
      (this.slip = clamp(Math.abs(_) / 5.5 + (this.handbrake > 0.2 && d > 4 ? 0.15 : 0), 0, 1.2)),
      (this.bump = this.surface === "snow" ? Math.sin(t * 23) * 0.002 * Math.min(1, d / 10) : 0),
      this.enabled && !w && (this.odometer += C * e));
  }
  _resolveCollisions() {
    for (let e of this.colliders) {
      let t = this.x - e.x,
        n = this.z - e.z,
        i = e.r + 1.45,
        s = t * t + n * n;
      if (s < i * i && s > 1e-6) {
        let a = Math.sqrt(s),
          o = t / a,
          c = n / a,
          l = i - a;
        ((this.x += o * l), (this.z += c * l));
        let h = this.vx * o + this.vz * c;
        h < 0 &&
          ((this.vx -= o * h * 1.25),
          (this.vz -= c * h * 1.25),
          (this.vx *= 0.82),
          (this.vz *= 0.82),
          (this.yawRate *= 0.5));
      }
    }
  }
  teleport(e, t, n = this.heading) {
    ((this.x = e),
      (this.z = t),
      (this.heading = n),
      (this.vx = 0),
      (this.vz = 0),
      (this.yawRate = 0),
      (this.steerAngle = 0),
      (this.speed = 0),
      (this.forwardSpeed = 0),
      (this.lateralSpeed = 0));
  }
};
