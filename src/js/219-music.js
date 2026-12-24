// [游戏代码] 1.4 音乐与反馈音：B · 氛围电子（合成器铺底 + 正弦低音 + 稀疏钢琴回声 + 三角波闪烁）
//
// 纯 Web Audio 合成，离线零素材；沿用 170 AudioEngine 的 ctx/master/reverb，不新增文件。
// 自适应状态：explore（探索）/ approach（接近已发现的未打卡点）/ night（极夜极光）。
// 成就反馈四层（即时叮 / 类别短句 / 一串金币叮 / 音乐压低一瞬）；打卡仪式音：
// 轻「咔」→ 世界钟声 → 上扬扫频接区域动机短句。

const GAME_MUSIC = {
  bpm: 72,
  beat: 60 / 72,
  dayProgression: [
    { root: 45, type: "minor", voicing: [45, 52, 57, 60, 64, 67] }, // Am9
    { root: 41, type: "major", voicing: [41, 48, 53, 57, 60, 64] }, // Fmaj7
    { root: 48, type: "major", voicing: [48, 55, 60, 62, 64, 67] }, // Cadd9
  ],
  nightProgression: [
    { root: 50, type: "minor", voicing: [50, 57, 62, 65, 69, 74] }, // Dm
    { root: 46, type: "major", voicing: [46, 53, 58, 62, 65, 70] }, // Bb
    { root: 53, type: "major", voicing: [53, 60, 65, 69, 72, 77] }, // F
  ],
  baseLevel: 0.5,
};

function gameMusicHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
function gameMusicMotif(chord, night, k) {
  const intervals = chord.type === "minor" ? [0, 3, 7, 5] : [0, 4, 7, 5];
  return (night ? 74 : 69) + intervals[k % 4];
}

class GameMusicEngine {
  constructor(audio) {
    const ctx = audio.ctx;
    this.audio = audio;
    this.ctx = ctx;
    this.state = "explore";
    this.bar = 0;
    this.engineDuck = 0;
    this.duckUntil = 0;
    this.lastMixAt = 0;
    this.timer = 0;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(audio.master);
    // 给音乐一点空间：混响发送
    this.send = ctx.createGain();
    this.send.gain.value = 0.26;
    this.masterGain.connect(this.send);
    if (audio.reverb) this.send.connect(audio.reverb);
    // 钢琴回声
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = GAME_MUSIC.beat * 1.5;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = 0.34;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.32;
    this.masterGain.connect(this.delay);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.wet);
    this.wet.connect(this.masterGain);
    this.nextBarTime = ctx.currentTime + 0.25;
    this.masterGain.gain.setTargetAtTime(GAME_MUSIC.baseLevel, ctx.currentTime + 0.05, 1.6);
    this.timer = setInterval(() => this.schedule(), 80);
  }
  setState(state) {
    if (!state || state === this.state) return;
    this.state = state;
  }
  duck(seconds = 1.1, amount = 0.45) {
    const now = this.ctx.currentTime;
    this.duckUntil = Math.max(this.duckUntil, now + seconds);
  }
  setEngineDuck(value) {
    this.engineDuck = clamp(value, 0, 1);
  }
  tickMix() {
    const now = this.ctx.currentTime;
    if (now - this.lastMixAt < 0.12) return;
    this.lastMixAt = now;
    const ducked = now < this.duckUntil ? 0.45 : 0;
    const factor = Math.max(ducked, this.engineDuck * 0.35);
    const target = GAME_MUSIC.baseLevel * (1 - factor);
    this.masterGain.gain.setTargetAtTime(target, now, 0.12);
  }
  chordFor(bar) {
    const prog = this.state === "night" ? GAME_MUSIC.nightProgression : GAME_MUSIC.dayProgression;
    return prog[Math.floor(bar / 2) % prog.length];
  }
  schedule() {
    const now = this.ctx.currentTime;
    if (this.nextBarTime < now - 1.5) this.nextBarTime = now + 0.15;
    const beat = GAME_MUSIC.beat;
    while (this.nextBarTime < now + 0.8) {
      this.scheduleBar(this.bar, this.nextBarTime);
      this.bar++;
      this.nextBarTime += beat * 4;
    }
  }
  scheduleBar(bar, time) {
    const chord = this.chordFor(bar);
    const beat = GAME_MUSIC.beat;
    const night = this.state === "night";
    this.pad(time, chord, night ? 0.034 : 0.028, beat * 4);
    if (!night) this.bass(time, chord.root, 0.07, beat * 3.1);
    if (night) {
      if (bar % 2 === 0) {
        for (let k = 0; k < 4; k++) {
          this.bell(time + k * beat, gameMusicMotif(chord, true, k) + 12, 0.032, 2.4, "triangle");
        }
      }
      if (Math.random() < 0.7) {
        const notes = chord.voicing.slice(3);
        const note = notes[Math.floor(Math.random() * notes.length)] + 24;
        this.sparkle(time + Math.random() * beat * 3, note, 0.022, 2.8);
      }
    } else {
      if (bar % 2 === 0) {
        for (let k = 0; k < 4; k++) {
          this.piano(time + k * beat + (Math.random() * 0.04 - 0.02), gameMusicMotif(chord, false, k), beat * 1.35, 0.06);
        }
      }
      for (let k = 0; k < 4; k++) {
        if (Math.random() < 0.28) {
          const note = chord.voicing[Math.floor(Math.random() * chord.voicing.length)] + 12;
          this.piano(time + k * beat + Math.random() * 0.3, note, beat * 1.2, 0.04);
        }
      }
      if (this.state === "approach") {
        for (let k = 0; k < 4; k++) {
          if (Math.random() < 0.55) {
            const note = chord.voicing[Math.floor(Math.random() * chord.voicing.length)] + 24;
            this.sparkle(time + k * beat + Math.random() * 0.4, note, 0.022, 2.2);
          }
        }
      }
    }
  }
  pad(time, chord, gain, dur) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(720, time);
    filter.Q.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 2.4);
    env.gain.setValueAtTime(gain, time + dur + 1.2);
    env.gain.linearRampToValueAtTime(0, time + dur + 5.2);
    filter.connect(env);
    env.connect(this.masterGain);
    for (const midi of chord.voicing.slice(1, 5)) {
      for (const cents of [-9, 9]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = gameMusicHz(midi);
        osc.detune.value = cents;
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 5.4);
      }
    }
    lfo.stop(time + dur + 5.4);
  }
  bass(time, midi, gain, dur) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = gameMusicHz(midi);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.5);
    env.gain.setValueAtTime(gain, time + dur);
    env.gain.linearRampToValueAtTime(0, time + dur + 1.8);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 2);
  }
  piano(time, midi, dur, gain) {
    const ctx = this.ctx;
    const f = gameMusicHz(midi);
    const a = ctx.createOscillator();
    a.type = "triangle";
    a.frequency.value = f;
    const b = ctx.createOscillator();
    b.type = "sine";
    b.frequency.value = f * 2.001;
    const bh = ctx.createGain();
    bh.gain.value = 0.18;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.015);
    env.gain.exponentialRampToValueAtTime(gain * 0.28, time + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0004, time + dur + 1.1);
    a.connect(env);
    b.connect(bh);
    bh.connect(env);
    env.connect(this.masterGain);
    a.start(time);
    b.start(time);
    a.stop(time + dur + 1.2);
    b.stop(time + dur + 1.2);
  }
  sparkle(time, midi, gain, dur = 2.2) {
    const ctx = this.ctx;
    const f = gameMusicHz(midi);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = f;
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = f * 3.01;
    const h = ctx.createGain();
    h.gain.value = 0.15;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0003, time + dur);
    osc.connect(env);
    osc2.connect(h);
    h.connect(env);
    env.connect(this.masterGain);
    env.connect(this.delay);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.1);
    osc2.stop(time + dur + 0.1);
  }
  bell(time, midi, gain, dur, type = "triangle") {
    const ctx = this.ctx;
    const f = gameMusicHz(midi);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = f * 2.003;
    const h = ctx.createGain();
    h.gain.value = 0.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.012);
    env.gain.exponentialRampToValueAtTime(gain * 0.3, time + 0.4);
    env.gain.exponentialRampToValueAtTime(0.0003, time + dur);
    osc.connect(env);
    osc2.connect(h);
    h.connect(env);
    env.connect(this.masterGain);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.1);
    osc2.stop(time + dur + 0.1);
  }
}

// ---- AudioEngine 扩展：启动音乐、成就反馈音、打卡仪式音 ----

const gameMusicStartBase = AudioEngine.prototype.start;
AudioEngine.prototype.start = function () {
  gameMusicStartBase.call(this);
  if (this.started && !this.music) {
    try {
      this.music = new GameMusicEngine(this);
    } catch (err) {
      console.warn("[music] unavailable", err);
      this.music = null;
    }
  }
};

AudioEngine.prototype.achievement = function (category = "collect") {
  if (!this.started || !this.ctx) return;
  const t = this.ctx.currentTime;
  // 即时层：清脆一叮
  this._bell(1568, t + 0.01, 0.3, 0.055);
  // 识别层：2–4 音短乐句，三类各不相同
  const phrases = {
    explore: [783.99, 659.25],
    collect: [880, 1046.5, 1318.5],
    challenge: [659.25, 987.77, 1318.5],
  };
  const phrase = phrases[category] || phrases.collect;
  phrase.forEach((f, i) => this._bell(f, t + 0.12 + i * 0.17, 1.7, 0.06));
  // 奖励层：一串「叮叮叮」
  for (let i = 0; i < 4; i++) this._bell(1174.66 + i * 95, t + 0.38 + i * 0.075, 0.5, 0.036);
  // 音乐层：压低音乐
  this.music?.duck(1.1, 0.45);
};

const gameDiscoveryBase = AudioEngine.prototype.discovery;
AudioEngine.prototype.discovery = function () {
  if (!this.started || !this.ctx) {
    gameDiscoveryBase.call(this);
    return;
  }
  const t = this.ctx.currentTime;
  // 1. 留白：一声很轻的「咔」
  this._bell(1200, t + 0.01, 0.16, 0.02);
  this.music?.duck(3.4, 0.5);
  // 2. 世界里的声音先响：钟声上行
  [392, 523.25, 659.25, 783.99].forEach((f, i) => this._bell(f, t + 0.22 + i * 0.15, 2.2, 0.052));
  // 3. 音乐进：上扬扫频接冰原动机短句
  const osc = this.ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(196, t + 0.55);
  osc.frequency.exponentialRampToValueAtTime(587.33, t + 1.45);
  const env = this.ctx.createGain();
  env.gain.setValueAtTime(0, t + 0.55);
  env.gain.linearRampToValueAtTime(0.028, t + 1.1);
  env.gain.linearRampToValueAtTime(0, t + 1.75);
  osc.connect(env);
  env.connect(this.master);
  if (this.reverb) env.connect(this.reverb);
  osc.start(t + 0.55);
  osc.stop(t + 1.8);
  [440, 523.25, 659.25, 587.33, 880].forEach((f, i) => this._bell(f, t + 1.05 + i * 0.24, 2.8, 0.045));
};

// ---- 每帧状态联动：探索 / 接近打卡点 / 极夜极光，以及引擎对音乐的压低 ----

let gameMusicLastFrame = 0;
const runFrameWithMusicBase = mainLoop;
mainLoop = function (time) {
  const dt = gameMusicLastFrame ? clamp((time - gameMusicLastFrame) / 1000, 0, 0.1) : 0.016;
  gameMusicLastFrame = time;
  if (exploreEnabled && audio?.music && typeof saveSystem !== "undefined" && saveSystem.progress && vehicle) {
    let state = "explore";
    if (isNight) state = "night";
    else {
      const progress = saveSystem.progress;
      const near = getMapSites().some(
        (site) =>
          site.kind === "point" &&
          !progress.checkIns.includes(site.id) &&
          siteIsKnown(site) &&
          Math.hypot(site.x - vehicle.x, site.z - vehicle.z) < 260
      );
      if (near) state = "approach";
    }
    audio.music.setState(state);
    const engine =
      clamp(Math.abs(vehicle.forwardSpeed) / gameConfig.maxSpeed, 0, 1) * 0.6 + clamp(vehicle.throttle, 0, 1) * 0.4;
    audio.music.setEngineDuck(engine);
    audio.music.tickMix(dt);
  }
  runFrameWithMusicBase(time);
};

const createDebugApiWithMusic = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithMusic();
  return Object.assign(api, {
    audioState: () => ({
      started: !!audio?.started,
      music: !!audio?.music,
      state: audio?.music?.state || null,
      bar: audio?.music?.bar ?? 0,
    }),
  });
};
