// [Expedition] 驾驶音效：六地表轮胎/刮擦音色、换挡、过坎/落地闷响、涉水、绞盘电机
(function () {
  const C = FHX.clamp;
  const SURFACE_AUDIO = {
    packed: { lp: [2300, 1400], scrape: [520, 260], gain: 1.0, scrapeGain: 1.0 },
    deep: { lp: [1500, 900], scrape: [420, 220], gain: 0.82, scrapeGain: 0.7 },
    ice: { lp: [3400, 1800], scrape: [760, 420], gain: 1.12, scrapeGain: 1.45 },
    mud: { lp: [900, 520], scrape: [300, 180], gain: 1.05, scrapeGain: 0.9 },
    gravel: { lp: [2700, 1700], scrape: [620, 340], gain: 1.15, scrapeGain: 1.15 },
    rock: { lp: [1700, 1100], scrape: [480, 280], gain: 1.0, scrapeGain: 1.25 },
  };
  FHX.SURFACE_AUDIO = SURFACE_AUDIO;

  const baseUpdate = AudioEngine.prototype.update;
  AudioEngine.prototype.update = function (dt, vehicle, active) {
    baseUpdate.call(this, dt, vehicle, active);
    if (!this.started || !this.ctx || !vehicle) return;
    const s = this.ctx.currentTime;
    const p = SURFACE_AUDIO[vehicle.surface] || SURFACE_AUDIO.packed;
    const o = C(Math.abs(vehicle.forwardSpeed) / gameConfig.maxSpeed, 0, 1);
    const warm = this._warm || { tire: 0, scrape: 0 };
    this.tires.tireLP.frequency.setTargetAtTime(p.lp[0] + o * p.lp[1], s, 0.18);
    this.tires.scrapeFilter.frequency.setTargetAtTime(p.scrape[0] + o * p.scrape[1] + (vehicle.slip || 0) * 240, s, 0.15);
    const tireGain = warm.tire * (o * 0.13 + Math.min(0.1, Math.abs(vehicle.lateralSpeed || 0) * 0.012)) * p.gain;
    this.tires.tireGain.gain.setTargetAtTime(tireGain, s, 0.15);
    const scrapeGain = warm.scrape * Math.min(0.34, Math.min(1.2, vehicle.slip || 0) * 0.22 + (vehicle.handbrake || 0) * 0.14) * p.scrapeGain;
    this.tires.scrapeGain.gain.setTargetAtTime(scrapeGain, s, 0.1);
    if (vehicle.gear === 'L') {
      const u = 33 + o * 40 + (vehicle.throttle || 0) * 20;
      this.engine.oscA.frequency.setTargetAtTime(u, s, 0.09);
      this.engine.oscA2.frequency.setTargetAtTime(u * 1.5 + 2, s, 0.09);
      this.engine.oscSub.frequency.setTargetAtTime(u * 0.5, s, 0.1);
    }
    this._updateWinch(vehicle, active, s);
  };

  AudioEngine.prototype.gear = function () {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 240;
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random(), 0.12);
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.08, t + 0.01);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.16);
  };

  AudioEngine.prototype.thump = function (k = 0.5) {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const a = C(k, 0.08, 1);
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22 * a, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.24);
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.12 * a, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    n.connect(f).connect(ng).connect(this.master);
    n.start(t, Math.random(), 0.16);
  };

  AudioEngine.prototype.splash = function () {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(320, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random(), 0.5);
  };

  AudioEngine.prototype._ensureWinch = function () {
    if (this._winch || !this.ctx) return;
    const t = this.ctx;
    const o = t.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 68;
    const f = t.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 420;
    f.Q.value = 1.4;
    const g = t.createGain();
    g.gain.value = 0;
    const n = t.createBufferSource();
    n.buffer = this.noiseBuffer;
    n.loop = true;
    const ng = t.createGain();
    ng.gain.value = 0.35;
    o.connect(f).connect(g);
    n.connect(ng).connect(g);
    g.connect(this.master);
    o.start();
    n.start();
    this._winch = { osc: o, filter: f, gain: g };
  };
  AudioEngine.prototype._updateWinch = function (vehicle, active, s) {
    const on = !!(active && vehicle.winchActive && vehicle.input && vehicle.input.winch);
    if (on) this._ensureWinch();
    if (!this._winch) return;
    this._winch.gain.gain.setTargetAtTime(on ? 0.055 : 0, s, on ? 0.08 : 0.18);
    if (on) {
      const tier = vehicle.winchTier || 1;
      this._winch.osc.frequency.setTargetAtTime(58 + tier * 9 + Math.sin(s * 11) * 4, s, 0.08);
      this._winch.filter.frequency.setTargetAtTime(380 + tier * 60, s, 0.1);
    }
  };
})();
