// [游戏代码] 程序化音频
var AudioEngine = class {
  constructor() {
    ((this.ctx = null),
      (this.master = null),
      (this.muted = !1),
      (this.started = !1),
      (this.volume = 0.82),
      (this._last = 0));
  }
  start() {
    if (this.started) {
      this.ctx?.resume?.().catch(() => {});
      return;
    }
    let e = window.AudioContext || window.webkitAudioContext;
    if (e)
      try {
        let t = new e({
          latencyHint: "interactive",
        });
        ((this.ctx = t), (this.started = !0));
        let n = t.createGain();
        ((n.gain.value = this.muted ? 0 : this.volume), (this.master = n));
        let i = t.createDynamicsCompressor();
        ((i.threshold.value = -16),
          (i.knee.value = 22),
          (i.ratio.value = 4),
          (i.attack.value = 0.01),
          (i.release.value = 0.25),
          n.connect(i).connect(t.destination));
        let s = this._makeNoise(4);
        this.noiseBuffer = s;
        let a = t.createConvolver();
        a.buffer = this._makeImpulse(2.8, 2.4);
        let o = t.createGain();
        ((o.gain.value = 0.42), a.connect(o).connect(n), (this.reverb = a));
        let c = t.createBufferSource();
        ((c.buffer = s), (c.loop = !0));
        let l = t.createBiquadFilter();
        ((l.type = "bandpass"), (l.frequency.value = 420), (l.Q.value = 0.65));
        let h = t.createGain();
        ((h.gain.value = 0), c.connect(l).connect(h).connect(n));
        let d = t.createBufferSource();
        ((d.buffer = s), (d.loop = !0), (d.playbackRate.value = 1.61));
        let p = t.createBiquadFilter();
        ((p.type = "bandpass"), (p.frequency.value = 1700), (p.Q.value = 1.4));
        let u = t.createGain();
        ((u.gain.value = 0),
          d.connect(p).connect(u).connect(n),
          (this.wind = {
            wind: c,
            windFilter: l,
            windGain: h,
            windHigh: d,
            windHighFilter: p,
            windHighGain: u,
          }));
        let f = t.createGain();
        f.gain.value = 0;
        let x = t.createWaveShaper();
        ((x.curve = this._distortionCurve(18)), (x.oversample = "2x"));
        let g = t.createBiquadFilter();
        ((g.type = "lowpass"), (g.frequency.value = 380), (g.Q.value = 0.9));
        let m = t.createOscillator();
        ((m.type = "sawtooth"), (m.frequency.value = 36));
        let y = t.createOscillator();
        ((y.type = "triangle"), (y.frequency.value = 54));
        let v = t.createOscillator();
        ((v.type = "sine"), (v.frequency.value = 24));
        let _ = t.createGain();
        _.gain.value = 0.36;
        let b = t.createGain();
        b.gain.value = 0.2;
        let S = t.createGain();
        ((S.gain.value = 0.5),
          m.connect(_).connect(x),
          y.connect(b).connect(x),
          v.connect(S).connect(g),
          x.connect(g),
          g.connect(f).connect(n));
        let M = t.createBufferSource();
        ((M.buffer = s), (M.loop = !0), (M.playbackRate.value = 0.75));
        let w = t.createBiquadFilter();
        ((w.type = "bandpass"), (w.frequency.value = 170), (w.Q.value = 1.1));
        let C = t.createGain();
        ((C.gain.value = 0),
          M.connect(w).connect(C).connect(f),
          m.start(),
          y.start(),
          v.start(),
          c.start(),
          d.start(),
          M.start(),
          (this.engine = {
            oscA: m,
            oscA2: y,
            oscSub: v,
            engineLP: g,
            engineBus: f,
            roughGain: C,
            roughFilter: w,
          }));
        let D = t.createBufferSource();
        ((D.buffer = s), (D.loop = !0), (D.playbackRate.value = 1.2));
        let N = t.createBiquadFilter();
        ((N.type = "highpass"), (N.frequency.value = 1200));
        let z = t.createBiquadFilter();
        ((z.type = "lowpass"), (z.frequency.value = 4200));
        let O = t.createGain();
        ((O.gain.value = 0), D.connect(N).connect(z).connect(O).connect(n), D.start());
        let L = t.createBufferSource();
        ((L.buffer = s), (L.loop = !0), (L.playbackRate.value = 0.62));
        let G = t.createBiquadFilter();
        ((G.type = "bandpass"), (G.frequency.value = 520), (G.Q.value = 1.3));
        let W = t.createGain();
        ((W.gain.value = 0),
          L.connect(G).connect(W).connect(n),
          L.start(),
          (this.tires = {
            tireGain: O,
            tireLP: z,
            scrapeGain: W,
            scrapeFilter: G,
          }),
          (this._warm = {
            wind: 0,
            engine: 0,
            tire: 0,
            scrape: 0,
          }),
          t.state === "suspended" && t.resume().catch(() => {}));
      } catch (t) {
        (console.warn("[audio] unavailable", t), (this.started = !1));
      }
  }
  _makeNoise(e = 4) {
    let t = this.ctx,
      n = Math.floor(t.sampleRate * e),
      i = t.createBuffer(1, n, t.sampleRate),
      s = i.getChannelData(0),
      a = 0,
      o = 0,
      c = 0;
    for (let l = 0; l < n; l++) {
      let h = Math.random() * 2 - 1;
      ((a = 0.99765 * a + h * 0.099046),
        (o = 0.963 * o + h * 0.2965164),
        (c = 0.57 * c + h * 1.0526913),
        (s[l] = (a + o + c + h * 0.1848) * 0.22));
    }
    return i;
  }
  _makeImpulse(e = 2.6, t = 2.4) {
    let n = this.ctx,
      i = Math.floor(n.sampleRate * e),
      s = n.createBuffer(2, i, n.sampleRate);
    for (let a = 0; a < 2; a++) {
      let o = s.getChannelData(a);
      for (let c = 0; c < i; c++) {
        let l = c / i;
        o[c] = (Math.random() * 2 - 1) * Math.pow(1 - l, t) * (1 - Math.exp(-c / 200));
      }
    }
    return s;
  }
  _distortionCurve(e = 20) {
    let n = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      let s = (i * 2) / 1024 - 1;
      n[i] = ((3 + e) * s * 20 * Math.PI) / 180 / (Math.PI + e * Math.abs(s));
    }
    return n;
  }
  setMuted(e) {
    ((this.muted = e),
      this.master && this.ctx && this.master.gain.setTargetAtTime(e ? 0 : this.volume, this.ctx.currentTime, 0.08));
  }
  update(e, t, n = !0) {
    if (!this.started || !this.ctx) return;
    let s = this.ctx.currentTime,
      a = Math.abs(t.forwardSpeed),
      o = clamp(a / gameConfig.maxSpeed, 0, 1),
      c = t.throttle,
      l = Math.min(1.2, t.slip),
      h = this._warm,
      d = 3 * e;
    ((h.wind = clamp(damp(h.wind, n ? 1 : 0.15, 1.6, e), 0, 1.2)),
      (h.engine = clamp(damp(h.engine, n ? 1 : 0, 2.5, e), 0, 1.2)),
      (h.tire = clamp(damp(h.tire, n ? 1 : 0, 3.5, e), 0, 1.2)),
      (h.scrape = clamp(damp(h.scrape, n ? 1 : 0, 3, e), 0, 1.2)));
    let p = 0.78 + 0.22 * Math.sin(s * 0.23) + 0.12 * Math.sin(s * 0.61 + 1.7) + 0.05 * Math.sin(s * 1.9);
    (this.wind.windGain.gain.setTargetAtTime(h.wind * (0.13 + o * 0.2) * p, s, 0.25),
      this.wind.windHighGain.gain.setTargetAtTime(h.wind * (0.035 + o * 0.085) * p, s, 0.25),
      this.wind.windFilter.frequency.setTargetAtTime(360 + o * 480 + p * 110, s, 0.35),
      this.wind.windHighFilter.frequency.setTargetAtTime(1400 + o * 1200, s, 0.35));
    let u = 33 + o * 68 + c * 15 + 0;
    (this.engine.oscA.frequency.setTargetAtTime(u, s, 0.07),
      this.engine.oscA2.frequency.setTargetAtTime(u * 1.5 + 2, s, 0.07),
      this.engine.oscSub.frequency.setTargetAtTime(u * 0.5, s, 0.09),
      this.engine.engineLP.frequency.setTargetAtTime(300 + o * 640 + c * 260, s, 0.12),
      this.engine.engineBus.gain.setTargetAtTime(h.engine * (0.055 + c * 0.075 + o * 0.04), s, 0.09),
      this.engine.roughGain.gain.setTargetAtTime(h.engine * (0.05 + c * 0.11), s, 0.1),
      this.engine.roughFilter.frequency.setTargetAtTime(120 + u * 1.6, s, 0.12),
      this.tires.tireGain.gain.setTargetAtTime(
        h.tire * (o * 0.13 + Math.min(0.1, Math.abs(t.lateralSpeed) * 0.012)),
        s,
        0.15
      ),
      this.tires.tireLP.frequency.setTargetAtTime(2600 + o * 1900, s, 0.2),
      this.tires.scrapeGain.gain.setTargetAtTime(h.scrape * Math.min(0.3, l * 0.22 + t.handbrake * 0.14), s, 0.1),
      this.tires.scrapeFilter.frequency.setTargetAtTime(430 + o * 360 + l * 260, s, 0.15));
  }
  shutter() {
    if (!this.started) return;
    let e = this.ctx,
      t = e.currentTime,
      n = e.createBufferSource();
    n.buffer = this.noiseBuffer;
    let i = e.createBiquadFilter();
    ((i.type = "highpass"), (i.frequency.value = 1400));
    let s = e.createBiquadFilter();
    ((s.type = "bandpass"), (s.frequency.value = 2900), (s.Q.value = 1.4));
    let a = e.createGain();
    (a.gain.setValueAtTime(0, t),
      a.gain.linearRampToValueAtTime(0.28, t + 0.006),
      a.gain.exponentialRampToValueAtTime(8e-4, t + 0.09),
      n.connect(i).connect(s).connect(a).connect(this.master),
      n.start(t, Math.random() * 2, 0.16));
    let o = e.createOscillator();
    ((o.type = "triangle"),
      o.frequency.setValueAtTime(170, t + 0.075),
      o.frequency.exponentialRampToValueAtTime(65, t + 0.14));
    let c = e.createGain();
    (c.gain.setValueAtTime(0, t + 0.07),
      c.gain.linearRampToValueAtTime(0.16, t + 0.08),
      c.gain.exponentialRampToValueAtTime(0.001, t + 0.2),
      o.connect(c).connect(this.master),
      o.start(t + 0.07),
      o.stop(t + 0.23));
  }
  click() {
    if (!this.started) return;
    let e = this.ctx,
      t = e.currentTime,
      n = e.createOscillator();
    ((n.type = "sine"), (n.frequency.value = 760));
    let i = e.createGain();
    (i.gain.setValueAtTime(0, t),
      i.gain.linearRampToValueAtTime(0.045, t + 0.008),
      i.gain.exponentialRampToValueAtTime(5e-4, t + 0.12),
      n.frequency.exponentialRampToValueAtTime(520, t + 0.1),
      n.connect(i).connect(this.master),
      n.start(t),
      n.stop(t + 0.14));
  }
  _bell(e, t, n = 2.4, i = 0.09, s = "sine") {
    let a = this.ctx,
      o = a.createOscillator();
    ((o.type = s), (o.frequency.value = e));
    let c = a.createOscillator();
    ((c.type = "sine"), (c.frequency.value = e * 2.003));
    let l = a.createGain();
    (l.gain.setValueAtTime(0, t),
      l.gain.linearRampToValueAtTime(i, t + 0.018),
      l.gain.exponentialRampToValueAtTime(i * 0.32, t + 0.35),
      l.gain.exponentialRampToValueAtTime(3e-4, t + n));
    let h = a.createGain();
    ((h.gain.value = 0.25),
      o.connect(l),
      c.connect(h).connect(l),
      l.connect(this.master),
      this.reverb && l.connect(this.reverb),
      o.start(t),
      o.stop(t + n + 0.1),
      c.start(t),
      c.stop(t + n + 0.1));
  }
  discovery() {
    if (!this.started) return;
    let e = this.ctx.currentTime + 0.02;
    (this._bell(392, e, 2.8, 0.075),
      this._bell(523.25, e + 0.16, 2.6, 0.07),
      this._bell(659.25, e + 0.33, 2.8, 0.08),
      this._bell(783.99, e + 0.52, 3.4, 0.06));
  }
  finale() {
    if (!this.started) return;
    let e = this.ctx.currentTime + 0.05;
    [261.63, 329.63, 392, 523.25, 659.25].forEach((t, n) => this._bell(t, e + n * 0.19, 4.6, 0.06));
  }
  night() {
    if (!this.started) return;
    let e = this.ctx.currentTime + 0.05;
    [196, 261.63, 329.63, 392].forEach((t, n) => this._bell(t, e + n * 0.42, 5.2, 0.055));
  }
};
