// 白境 · 配乐试听页。
// 三种风格，各 60 秒，结构完全一样，方便比较：
//   0–20 秒   探索巡航：铺底 + 低音 + 钢琴动机
//   20–40 秒  接近未打卡的点：高音闪烁层渐入
//   40–60 秒  极夜极光：钢琴和低音退场，只剩铺底和钟琴，调式上移一个四度
// 采样乐器用 smplr（MIT）。第一次播放要从网上下载音色，之后浏览器会缓存。
// 这只是试听：定下风格之后，这套调度会搬进游戏，改成跟着画面状态切换。

const CDNS = ["https://cdn.jsdelivr.net/npm/smplr@1.3.0/+esm", "https://esm.sh/smplr@1.3.0"];
const BPM = 72;
const BEAT = 60 / BPM;
const BARS_PER_PHASE = 6; // 一个段落 6 小节 = 20 秒
const TOTAL_BARS = BARS_PER_PHASE * 3;
const PHASES = [
  { name: "探索巡航", desc: "铺底、钢琴动机、低音" },
  { name: "接近未打卡的点", desc: "高音闪烁层渐入" },
  { name: "极夜极光", desc: "只剩铺底和钟琴，调式上移" },
];
const LOOKAHEAD = 0.6; // 提前多少秒把音符排进音频线程
const rnd = (min, max) => min + Math.random() * (max - min);
const chance = (p) => Math.random() < p;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// 和声。每个段落三个和弦，各两小节。voicing 从低到高；type 决定动机用小三度还是大三度。
const PROGRESSIONS = [
  [
    { root: 33, type: "minor", voicing: [45, 52, 57, 60, 64, 67] }, // Am9
    { root: 29, type: "major", voicing: [41, 48, 53, 57, 60, 64] }, // Fmaj7
    { root: 36, type: "major", voicing: [48, 55, 60, 62, 64, 67] }, // Cadd9
  ],
  [
    { root: 31, type: "major", voicing: [43, 50, 55, 59, 62, 67] }, // G
    { root: 28, type: "minor", voicing: [40, 47, 52, 55, 59, 64] }, // Em
    { root: 33, type: "minor", voicing: [45, 52, 57, 60, 64, 67] }, // Am
  ],
  [
    { root: 38, type: "minor", voicing: [50, 57, 62, 65, 69, 74] }, // Dm，整体上移
    { root: 34, type: "major", voicing: [46, 53, 58, 62, 65, 70] }, // Bb
    { root: 41, type: "major", voicing: [53, 60, 65, 69, 72, 77] }, // F
  ],
];
// 冰原动机：四个音，相对主音的半音数。极夜段整体上移到属调。
const MOTIF = { minor: [0, 3, 7, 5], major: [0, 4, 7, 5] };
const MOTIF_TONIC = [69, 69, 74];
const motifNote = (chord, phase, k) => MOTIF_TONIC[phase] + MOTIF[chord.type][k];
const chordAt = (bar) => {
  const phase = Math.floor(bar / BARS_PER_PHASE);
  return PROGRESSIONS[phase][Math.floor((bar % BARS_PER_PHASE) / 2) % 3];
};

// ---------- 音频骨架：主音量、限幅、混响、四个声部总线 ----------
const state = {
  ctx: null,
  smplr: null,
  buses: null,
  extra: [], // 当前风格临时加的节点，停止时拆掉
  instruments: {},
  voices: new Set(), // 正在响的合成器振荡器
  progress: {}, // 下载进度
  styleId: null,
  style: null,
  playing: false,
  timer: 0,
  raf: 0,
  startTime: 0,
  beatIndex: 0,
  notesPlayed: 0,
  volume: 0.8,
};

function makeImpulse(ctx, seconds, decay) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

async function ensureContext() {
  if (!state.ctx) {
    const ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    const master = ctx.createGain();
    master.gain.value = state.volume;
    master.connect(limiter);
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx, 3.4, 2.6);
    reverb.connect(master);
    const bus = (send) => {
      const node = ctx.createGain();
      const sendNode = ctx.createGain();
      sendNode.gain.value = send;
      node.connect(master);
      node.connect(sendNode);
      sendNode.connect(reverb);
      return node;
    };
    state.buses = {
      master,
      pad: bus(0.35),
      piano: bus(0.3),
      bass: bus(0.12),
      sparkle: bus(0.6),
      levels: { pad: 1, piano: 1, bass: 1, sparkle: 0 },
    };
    state.ctx = ctx;
  }
  if (state.ctx.state === "suspended") await state.ctx.resume();
}

function setVolume(value) {
  state.volume = value;
  if (state.buses) state.buses.master.gain.setTargetAtTime(value, state.ctx.currentTime, 0.05);
}

// 把某个声部的音量在 seconds 秒内平滑地滑到 target
function ramp(busName, target, time, seconds = 4) {
  const gain = state.buses[busName].gain;
  const { levels } = state.buses;
  gain.cancelScheduledValues(time);
  gain.setValueAtTime(levels[busName], time);
  gain.linearRampToValueAtTime(target, time + seconds);
  levels[busName] = target;
}

function resetBuses() {
  const { levels } = state.buses;
  for (const name of Object.keys(levels)) {
    const target = name === "sparkle" ? 0 : 1;
    levels[name] = target;
    state.buses[name].gain.cancelScheduledValues(0);
    state.buses[name].gain.setValueAtTime(target, 0);
  }
}

async function loadSmplr() {
  if (state.smplr) return state.smplr;
  for (const url of CDNS) {
    try {
      state.smplr = await import(url);
      return state.smplr;
    } catch (err) {
      console.warn("smplr 下载失败：", url, err);
    }
  }
  throw new Error("下载音频库失败，请检查网络后重试");
}

// Soundfont 音色改为本地文件（由构建脚本从 src/audition/samples 复制到 dist/audition-samples），不再依赖外网。
const soundfontUrl = (name) => `./audition-samples/${name}-ogg.js`;

// 采样乐器。第一次用到才下载。bus：接到哪个声部。
const INSTRUMENTS = {
  piano: {
    label: "钢琴",
    bus: "piano",
    create: (s, ctx, options) =>
      s.SplendidGrandPiano(ctx, {
        ...options,
        volume: 92,
        notesToLoad: { notes: Array.from({ length: 69 }, (_, i) => 28 + i), velocityRange: [1, 127] },
      }),
  },
  strings: { label: "弦乐", bus: "pad", create: (s, ctx, options) => s.Soundfont(ctx, { ...options, instrumentUrl: soundfontUrl("string_ensemble_1") }) },
  bass: { label: "低音提琴", bus: "bass", create: (s, ctx, options) => s.Smolken(ctx, { ...options, instrument: "Pizzicato" }) },
  glock: { label: "钟琴", bus: "sparkle", create: (s, ctx, options) => s.Soundfont(ctx, { ...options, instrumentUrl: soundfontUrl("glockenspiel") }) },
  celesta: { label: "钢片琴", bus: "sparkle", create: (s, ctx, options) => s.Soundfont(ctx, { ...options, instrumentUrl: soundfontUrl("celesta") }) },
};

function progressText() {
  const parts = Object.entries(state.progress).map(([name, p]) => `${INSTRUMENTS[name].label} ${p.loaded}/${p.total}`);
  return parts.length ? `下载音色：${parts.join("、")}` : "";
}

async function getInstrument(name) {
  if (state.instruments[name]) return state.instruments[name];
  const smplr = await loadSmplr();
  let storage;
  try {
    storage = smplr.CacheStorage(); // 浏览器里缓存样本，下次不用再下。需要安全环境（https 或本机地址）
  } catch {}
  const def = INSTRUMENTS[name];
  const instrument = await def.create(smplr, state.ctx, {
    destination: state.buses[def.bus],
    storage,
    onLoadProgress: ({ loaded, total }) => {
      state.progress[name] = { loaded, total };
      if (state.loading) setStatus(state.styleId, progressText());
    },
  });
  await instrument.ready;
  state.instruments[name] = instrument;
  return instrument;
}

// ---------- 合成器声部（不依赖采样） ----------
function trackVoice(node, stopAt) {
  state.voices.add(node);
  node.addEventListener("ended", () => state.voices.delete(node));
  node.stop(stopAt);
}

// 一个和弦铺底：每个音两只失谐振荡器，过低通，慢起慢收
function synthChord(busName, time, dur, notes, { gain, attack, release, cutoff, detune, type, lfoRate, lfoDepth }) {
  const ctx = state.ctx;
  const end = time + dur + release + 0.3;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, time);
  filter.Q.value = 0.4;
  if (lfoDepth) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const depth = ctx.createGain();
    depth.gain.value = lfoDepth;
    lfo.connect(depth);
    depth.connect(filter.frequency);
    lfo.start(time);
    trackVoice(lfo, end);
  }
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(gain, time + attack);
  env.gain.setValueAtTime(gain, time + dur);
  env.gain.linearRampToValueAtTime(0, time + dur + release);
  filter.connect(env);
  env.connect(state.buses[busName]);
  for (const midi of notes) {
    for (const cents of [-detune, detune]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = midiToHz(midi);
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(time);
      trackVoice(osc, end);
    }
  }
}

// 单个音：低音、闪烁都用它
function synthNote(busName, time, dur, midi, { gain, attack, release, type, harmonic = 0 }) {
  const ctx = state.ctx;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(gain, time + attack);
  env.gain.setValueAtTime(gain, time + dur);
  env.gain.linearRampToValueAtTime(0, time + dur + release);
  env.connect(state.buses[busName]);
  const end = time + dur + release + 0.1;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = midiToHz(midi);
  osc.connect(env);
  osc.start(time);
  trackVoice(osc, end);
  if (harmonic) {
    const overtone = ctx.createOscillator();
    overtone.type = "sine";
    overtone.frequency.value = midiToHz(midi + 12);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = harmonic;
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    overtone.start(time);
    trackVoice(overtone, end);
  }
}

// ---------- 调度：按拍往前排音符 ----------
function timeOfBeat(index) {
  return state.startTime + index * BEAT;
}

function schedulerTick() {
  const ctx = state.ctx;
  while (state.beatIndex < TOTAL_BARS * 4 && timeOfBeat(state.beatIndex) < ctx.currentTime + LOOKAHEAD) {
    const index = state.beatIndex;
    const bar = Math.floor(index / 4);
    const beatInBar = index % 4;
    const phase = Math.floor(bar / BARS_PER_PHASE);
    const time = timeOfBeat(index);
    const chord = chordAt(bar);
    if (beatInBar === 0) {
      if (bar % BARS_PER_PHASE === 0) state.style.setPhase(phase, time);
      state.style.onBar({ bar, phase, time, chord });
    }
    state.style.onBeat({ bar, beatInBar, phase, time, chord });
    state.beatIndex++;
  }
}

// 采样乐器发音的小包装：顺手计数，方便测试
function playNote(instrument, options) {
  instrument.start(options);
  state.notesPlayed++;
}

// ---------- 三种风格 ----------
const STYLES = {
  neoclassical: {
    needs: ["piano", "strings", "bass", "glock"],
    setPhase(phase, time) {
      // 极夜：钢琴和低音慢慢退场，只剩弦乐和钟琴
      if (phase === 1) ramp("sparkle", 1, time, 6);
      if (phase === 2) {
        ramp("piano", 0, time, 6);
        ramp("bass", 0, time, 6);
      }
    },
    onBar({ bar, phase, time, chord }) {
      const { strings, bass, piano, glock } = state.instruments;
      const chordTones = chord.voicing.slice(2);
      // 弦乐：整小节的长音，中途再触发一次接住尾音
      for (const note of chordTones) {
        playNote(strings, { note, time, velocity: 58, duration: BEAT * 2 });
        playNote(strings, { note, time: time + BEAT * 2, velocity: 52, duration: BEAT * 2 });
      }
      if (phase < 2) {
        playNote(bass, { note: chord.root, time, velocity: 86, duration: 0.5 });
        playNote(bass, { note: chord.root + 7, time: time + BEAT * 2, velocity: 58, duration: 0.45 });
        // 钢琴左手：八分音符分解和弦
        const pattern = [2, 3, 4, 5, 4, 3, 5, 4];
        pattern.forEach((voice, k) => {
          playNote(piano, {
            note: chord.voicing[voice],
            time: time + (k * BEAT) / 2 + rnd(0, 0.02),
            velocity: (k % 2 === 0 ? 50 : 42) + rnd(-4, 4),
            duration: BEAT * 0.6,
          });
        });
        // 钢琴右手：隔一小节弹一次冰原动机
        if (bar % 2 === 1) {
          [76, 70, 80, 66].forEach((velocity, k) => {
            playNote(piano, { note: motifNote(chord, phase, k), time: time + k * BEAT + rnd(0, 0.03), velocity, duration: BEAT * 1.3 });
          });
        }
      } else {
        // 极夜：钟琴接过动机，隔一小节一次
        if (bar % 2 === 0) {
          [62, 56, 66, 52].forEach((velocity, k) => {
            playNote(glock, { note: motifNote(chord, phase, k) + 12, time: time + k * BEAT, velocity, duration: BEAT * 1.2 });
          });
        }
      }
    },
    onBeat({ beatInBar, phase, time, chord }) {
      const { glock } = state.instruments;
      if (phase === 0) return;
      // 接近打卡点：高音区随机的钟琴闪光
      const density = phase === 1 ? 0.5 : 0.3;
      if (beatInBar !== 0 && chance(density)) {
        playNote(glock, {
          note: Math.min(96, pick(chord.voicing.slice(3)) + 24),
          time: time + rnd(0, 0.35),
          velocity: rnd(32, phase === 1 ? 50 : 40),
          duration: 0.25,
        });
      }
    },
  },

  electronic: {
    needs: ["piano"],
    padCutoff: 700,
    setPhase(phase, time) {
      if (phase === 1) {
        ramp("sparkle", 1, time, 6);
        this.padCutoff = 1100;
      }
      if (phase === 2) {
        // 极夜：滤波器关小，低音和钢琴退场
        this.padCutoff = 420;
        ramp("piano", 0, time, 6);
        ramp("bass", 0, time, 4);
      }
    },
    prepare() {
      // 给钢琴声部挂一条回声：钢琴总线 → 延迟 → 反馈回延迟，延迟 → 湿声 → 主输出
      const ctx = state.ctx;
      const delay = ctx.createDelay(2);
      delay.delayTime.value = BEAT * 1.5;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.36;
      const wet = ctx.createGain();
      wet.gain.value = 0.4;
      state.buses.piano.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(state.buses.master);
      state.extra.push(delay, feedback, wet);
    },
    teardown() {
      state.buses.piano.disconnect(state.extra[0]);
      for (const node of state.extra) node.disconnect();
      state.extra = [];
    },
    onBar({ bar, phase, time, chord }) {
      const { piano } = state.instruments;
      synthChord("pad", time, BEAT * 4, chord.voicing.slice(1, 5), {
        gain: 0.032,
        attack: 3,
        release: 5,
        cutoff: this.padCutoff,
        detune: 9,
        type: "sawtooth",
        lfoRate: 0.07,
        lfoDepth: 320,
      });
      if (phase < 2) {
        synthNote("bass", time, BEAT * 3.2, chord.root, { gain: 0.1, attack: 0.5, release: 1.6, type: "sine" });
        synthNote("bass", time + BEAT * 2, BEAT * 1.4, chord.root, { gain: 0.05, attack: 0.3, release: 1, type: "sine", harmonic: 0.3 });
        // 钢琴：动机隔小节出现，中间零星几个高音
        if (bar % 2 === 0 || phase === 1) {
          [74, 68, 78, 64].forEach((velocity, k) => {
            playNote(piano, { note: motifNote(chord, phase, k), time: time + k * BEAT + rnd(0, 0.04), velocity, duration: BEAT * 1.6 });
          });
        }
        for (let k = 0; k < 4; k++) {
          if (chance(0.3)) {
            playNote(piano, { note: pick(chord.voicing.slice(3)) + 12, time: time + k * BEAT + rnd(0, 0.4), velocity: rnd(36, 48), duration: BEAT * 1.5 });
          }
        }
      } else if (bar % 2 === 0) {
        // 极夜：高音合成器接过动机
        [0, 1, 2, 3].forEach((k) => {
          synthNote("sparkle", time + k * BEAT * 2, BEAT * 1.5, motifNote(chord, phase, k) + 12, {
            gain: 0.04,
            attack: 0.05,
            release: 3,
            type: "triangle",
          });
        });
      }
    },
    onBeat({ beatInBar, phase, time, chord }) {
      if (phase === 0) return;
      if (beatInBar !== 0 && chance(phase === 1 ? 0.5 : 0.25)) {
        synthNote("sparkle", time + rnd(0, 0.3), 0.5, Math.min(100, pick(chord.voicing.slice(3)) + 24), {
          gain: 0.03,
          attack: 0.03,
          release: 2.6,
          type: "triangle",
        });
      }
    },
  },

  minimal: {
    needs: ["piano", "celesta"],
    setPhase(phase, time) {
      if (phase === 1) ramp("sparkle", 1, time, 8);
      if (phase === 2) ramp("piano", 0, time, 8);
    },
    onBar({ bar, phase, time, chord }) {
      const { piano, celesta } = state.instruments;
      // 只有主音、五度、八度的长音垫子
      synthChord("pad", time, BEAT * 4, [chord.root + 24, chord.root + 31, chord.root + 36], {
        gain: 0.028,
        attack: 5,
        release: 6,
        cutoff: 700,
        detune: 4,
        type: "sine",
      });
      if (phase < 2) {
        // 钢琴：每小节只弹动机里的两个音，留白
        const steps = bar % 2 === 0 ? [0, 2] : [1, 3];
        playNote(piano, { note: motifNote(chord, phase, steps[0]), time: time + BEAT * 0.5, velocity: 60, duration: BEAT * 2.2 });
        playNote(piano, { note: motifNote(chord, phase, steps[1]), time: time + BEAT * 2.5, velocity: 52, duration: BEAT * 2 });
      } else {
        // 极夜：钢片琴慢慢地把动机弹一遍
        [0, 2].forEach((k) => playNote(celesta, { note: motifNote(chord, phase, k), time: time + k * BEAT * 2, velocity: 48, duration: BEAT * 1.5 }));
      }
    },
    onBeat({ bar, beatInBar, phase, time, chord }) {
      const { celesta } = state.instruments;
      if (phase === 0 || beatInBar % 2 === 1) return;
      // 钢片琴在高八度上应答钢琴
      if (bar % 2 === 1 && beatInBar === 2) {
        playNote(celesta, { note: motifNote(chord, phase, 0) + 12, time: time + BEAT * 0.5, velocity: 36, duration: BEAT });
      } else if (chance(0.35)) {
        playNote(celesta, { note: motifNote(chord, phase, pick([1, 2, 3])) + 12, time: time + BEAT * 0.5, velocity: 30, duration: BEAT });
      }
    },
  },
};

// ---------- 播放控制 ----------
const cards = new Map();

function setStatus(styleId, text) {
  const card = cards.get(styleId);
  if (card && card.status) card.status.textContent = text;
}

async function play(styleId) {
  if (state.styleId === styleId && state.playing) {
    stop("已停止");
    return;
  }
  stop();
  await ensureContext();
  const style = STYLES[styleId];
  state.styleId = styleId;
  state.style = style;
  state.loading = true;
  try {
    for (const name of style.needs) {
      setStatus(styleId, progressText() || "正在准备音色……");
      await getInstrument(name);
    }
  } catch (err) {
    console.error(err);
    state.loading = false;
    state.style = null;
    setStatus(styleId, `失败：${err?.message || err}`);
    return;
  }
  state.loading = false;
  resetBuses();
  style.prepare?.();
  state.playing = true;
  state.notesPlayed = 0;
  state.startTime = state.ctx.currentTime + 0.3;
  state.beatIndex = 0;
  style.setPhase(0, state.startTime);
  state.timer = setInterval(schedulerTick, 80);
  schedulerTick();
  setStatus(styleId, "播放中");
  updateButtons();
  updateTimeline();
}

function stop(message = "") {
  clearInterval(state.timer);
  cancelAnimationFrame(state.raf);
  const finishedId = state.styleId;
  if (state.style?.teardown) state.style.teardown();
  for (const instrument of Object.values(state.instruments)) instrument.stop();
  for (const node of state.voices) {
    try {
      node.stop();
    } catch {}
  }
  state.voices.clear();
  state.playing = false;
  state.loading = false;
  state.style = null;
  state.styleId = null;
  if (state.buses) resetBuses();
  if (finishedId) setStatus(finishedId, message);
  updateButtons();
  updateTimeline();
}

function updateButtons() {
  for (const [id, card] of cards) {
    card.button.textContent = state.playing && state.styleId === id ? "停止" : state.styleId === id ? "准备中…" : "试听 60 秒";
    card.button.classList.toggle("playing", state.playing && state.styleId === id);
    card.root.classList.toggle("active", state.styleId === id);
  }
}

function updateTimeline() {
  const elapsed = state.playing ? Math.max(0, state.ctx.currentTime - state.startTime) : 0;
  const total = TOTAL_BARS * 4 * BEAT;
  for (const [id, card] of cards) {
    const progress = state.playing && state.styleId === id ? Math.min(1, elapsed / total) : 0;
    card.fill.style.width = `${(progress * 100).toFixed(1)}%`;
    const phaseIndex = state.playing && state.styleId === id ? Math.min(2, Math.floor(elapsed / (BARS_PER_PHASE * 4 * BEAT))) : -1;
    card.phases.forEach((el, index) => el.classList.toggle("current", index === phaseIndex));
  }
  if (state.playing) {
    // 放完之后等混响尾巴散掉再收尾
    if (elapsed > total + 4) stop("听完了，可以再听一次");
    else state.raf = requestAnimationFrame(updateTimeline);
  }
}

// ---------- 界面 ----------
function buildCards() {
  const container = document.getElementById("styles");
  for (const [id, style] of Object.entries(STYLES)) {
    const root = document.createElement("article");
    root.className = "card";
    root.innerHTML = `
      <h2>${style.title}</h2>
      <p class="en">${style.en}</p>
      <p class="desc">${style.desc}</p>
      <div class="timeline">${PHASES.map((p) => `<div class="phase"><b>${p.name}</b><span>${p.desc}</span></div>`).join("")}<i class="fill"></i></div>
      <div class="row"><button type="button">试听 60 秒</button><span class="status"></span></div>
    `;
    container.appendChild(root);
    const card = {
      root,
      button: root.querySelector("button"),
      status: root.querySelector(".status"),
      fill: root.querySelector(".fill"),
      phases: [...root.querySelectorAll(".phase")],
    };
    card.button.addEventListener("click", () => play(id));
    cards.set(id, card);
  }
  const slider = document.getElementById("volume");
  slider.addEventListener("input", () => setVolume(slider.value / 100));
}

Object.assign(STYLES.neoclassical, { title: "A · 钢琴与弦乐的新古典", en: "NEOCLASSICAL", desc: "真实钢琴分解和弦配弦乐长音，动机清楚，有旋律感。最「像配乐」的一种。" });
Object.assign(STYLES.electronic, { title: "B · 氛围电子", en: "AMBIENT ELECTRONIC", desc: "合成器铺底加零星钢琴，带回声和滤波。冷、空、现代，适合极地。" });
Object.assign(STYLES.minimal, { title: "C · 极简氛围", en: "MINIMAL AMBIENT", desc: "长音垫子、稀疏的钢琴单音、钢片琴应答。留白最多，最安静。" });

buildCards();
// 调试和自动化检查用
window.__audition = {
  state,
  measure(seconds = 1) {
    // 用分析器量一下主输出的响度，确认真的在响
    const analyser = state.ctx.createAnalyser();
    analyser.fftSize = 2048;
    state.buses.master.connect(analyser);
    return new Promise((resolve) => {
      const data = new Float32Array(analyser.fftSize);
      let peak = 0;
      let sum = 0;
      let count = 0;
      const started = performance.now();
      const sample = () => {
        analyser.getFloatTimeDomainData(data);
        for (const v of data) peak = Math.max(peak, Math.abs(v));
        sum += data.reduce((a, b) => a + b * b, 0) / data.length;
        count++;
        if (performance.now() - started < seconds * 1000) requestAnimationFrame(sample);
        else {
          state.buses.master.disconnect(analyser);
          resolve({ peak: +peak.toFixed(3), rms: +Math.sqrt(sum / count).toFixed(4) });
        }
      };
      sample();
    });
  },
};
