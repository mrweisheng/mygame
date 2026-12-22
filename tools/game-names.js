// 游戏自己的顶层标识符：压缩后的短名字 → 有意义的名字。
// 每条都按实际代码确认过用途。只改顶层声明和它们的引用，函数内部的局部变量暂不改。
// 改名由 tools/rename.js 用语法树完成，改完后跑 `npm run verify` 和浏览器比对。
module.exports = {
  // 040 工具与 MeshBuilder
  je: 'TAU',
  Se: 'clamp',
  bt: 'lerp',
  Cn: 'smoothstep',
  kr: 'smootherstep',
  ke: 'damp',
  _h: 'wrapAngle',
  zt: 'makeRng', // xorshift32，带种子
  kd: 'formatTime', // 秒数 → mm:ss
  jt: 'makeCanvas',
  qt: 'canvasTexture',
  po: 'radialGradientTexture',
  Hd: 'softFlakeTexture', // 雪花粒子的贴图
  Gd: 'rutTexture', // 车辙的胎面贴图
  Od: 'tmpMatrix',
  Ps: 'tmpQuat',
  Bd: 'tmpEuler',
  zd: 'tmpPos',
  Fd: 'tmpScale',
  J0: 'UP',
  uo: 'tmpDir',
  Bt: 'MeshBuilder',
  Vd: 'extrudeProfile', // 二维轮廓挤出并倒角
  ni: 'glowSprite',

  // 050 配置与地形
  wi: 'resolveAsset', // ./assets/... → 内嵌的 data URI
  Bn: 'assetUrl',
  Hr: 'heightmapConfig',
  Gr: 'worldConfig',
  He: 'gameConfig',
  K0: 'channelCenter', // 冻河中心线
  Wd: 'channelWidth',
  fo: 'iceFactor', // 某点是冰还是雪
  Ft: 'landmarks',
  mo: 'cameraPresets',
  C1: 'gpsOrigin', // 界面上显示的假坐标原点
  Xd: 'nextLandmark',
  jd: 'loadHeightmap',
  go: 'Terrain',

  // 070 天空
  qd: 'loadSky', // 加载 HDR，返回带太阳光和阴影跟随的对象

  // 090 后期
  em: 'IceFilmShader',
  So: 'PostPipeline',

  // 100 材质与车贴
  gn: 'TAU_DECALS',
  tm: 'WHEEL_RADIUS',
  Ki: 'WHEEL_Y',
  nm: 'WHEEL_TRACK_RATIO',
  Jd: 'AXLE_Z', // 前、中、后三根车轴的纵向位置
  ii: 'CABIN_WIDTH',
  wo: 'BOX_WIDTH',
  im: 'createMaterials',
  Ls: 'drawSpacedText',
  rm: 'makeSideStripeTexture',
  sm: 'makeDoorBadgeTexture',
  am: 'makePlateTexture',
  om: 'makeWordmarkTexture',
  lm: 'buildWheelTemplate',
  cm: 'makeWheelPivots',

  // 110–140 车辆、相机、粒子
  Eo: 'VehicleModel',
  To: 'Vehicle',
  Xr: 'camTmpA',
  Ds: 'camTmpB',
  Mh: 'camTmpC',
  Ao: 'CameraRig',
  hm: 'SNOW_POINTS_VERT',
  um: 'SNOW_POINTS_FRAG',
  Ro: 'PointCloud',
  Co: 'SnowSystem', // 环境飘雪 + 轮胎扬雪
  Po: 'TrackBuffer', // 车辙的环形缓冲
  Io: 'Ruts',

  // 150 地标与世界
  dm: 'createWorldMaterials',
  Nv: 'worldTmpVec',
  pm: 'offsetByYaw',
  kt: 'addSnowDrift',
  fm: 'poleGeometry',
  mm: 'rockGeometry',
  Ov: 'crateGeometry',
  ft: 'addPole',
  Ti: 'addRock',
  Lo: 'makePennantGeometry',
  Do: 'pennantGeometries',
  vn: 'addFlagpole',
  Us: 'addRockCluster',
  gm: 'makeIcePoolAlphaTexture',
  Sh: 'addIcePool',
  vm: 'buildWindRidge',
  xm: 'buildBlueIce',
  _m: 'addTent',
  ym: 'buildWreck',
  bh: 'makeHullPlateTexture',
  Mm: 'makeShipNameTexture',
  bm: 'drawSpacedTextCentered',
  Kd: 'smoothstep01',
  $i: 'hullWidthAt', // 船体沿纵向的宽度系数
  Sm: 'buildIcebreaker',
  wm: 'buildWeatherStation',
  Em: 'buildIceArch',
  Tm: 'buildOpeningDecor',

  // 160 地平线
  $d: 'buildWorld', // 材质、光晕、各地标、碰撞体
  Qd: 'buildHorizon',

  // 170 音频
  Uo: 'AudioEngine',

  // 180 夜空与极光
  wh: 'TAU_NIGHT',
  Am: 'makeNightSkyTexture',
  Rm: 'AURORA_VERT',
  Cm: 'AURORA_FRAG',
  Pm: 'buildAurora',
  ep: 'createNightKit',

  // 190 渲染器与启动
  Te: 'byId',
  Ri: 'canvas',
  hp: 'searchParams',
  Im: 'debugLog',
  Lm: 'loaderFill',
  Dm: 'loaderPct',
  zo: 'loaderStatus',
  No: 'progress',
  Qi: 'setProgress',
  tn: 'renderer',
  Oo: 'glContext',
  tp: 'debugRendererInfo',
  up: 'rendererName',
  jr: 'isSoftware',
  Ih: 'isCoarsePointer',
  dp: 'maxPixelRatio',
  Bo: 'pixelRatio',
  St: 'scene',
  nt: 'camera',
  xn: 'terrain',
  tr: 'sunRig', // loadSky 的返回值：太阳光、太阳方向、阴影跟随
  Yt: 'vehicleModel',
  st: 'post',
  le: 'vehicle',
  Xe: 'cameraRig',
  si: 'snow',
  Fo: 'ruts',
  Yr: 'world',
  Ah: 'horizon',
  Jt: 'audio',
  Zt: 'nightKit',
  ze: 'gameState', // loading | intro | transition | drive
  pe: 'dom',
  pp: 'transitionStart',
  Lh: 'driveStartedAt',
  Rh: 'lastFrameTime',
  Pn: 'elapsedTime',
  In: 'discovered',
  zn: 'targetLandmark',
  Ch: 'drivingClassAdded',
  np: 'hintTimer',
  Dh: 'helpOpen',
  Os: 'finaleOpen',
  ip: 'finaleScheduled',
  rp: 'discoveryTimer',
  Um: 'discoveryTimerUnused', // 只被 clearTimeout 过，从未赋值
  sp: 'finaleTimer',
  Ns: 'muted',
  qr: 'lightsOn',
  fp: 'nightUnlocked',
  ai: 'isNight',
  Dt: 'nightFade',
  ri: 'freeView',
  ap: 'lastSurface',
  Eh: 'hudAccumulator',
  Nm: 'toastMessage',
  op: 'toastTimer',
  Om: 'boot',

  // 200 界面与输入
  Bm: 'resetClock',
  zm: 'initUi',
  Fm: 'buildGaugeTicks',
  km: 'buildPips',
  mp: 'updateLightsChip',
  Uh: 'updateObjective',
  Nh: 'enterGame',
  gp: 'teleportTo',
  Oh: 'snapCamera',
  vp: 'skipIntro',
  Hm: 'finishTransition',
  xp: 'scheduleHintHide',
  Gm: 'onKeyDown',
  Vm: 'onKeyUp',
  Bh: 'cycleCamera',
  _p: 'toggleLights',
  yp: 'toggleMute',
  er: 'toggleHelp',
  Mp: 'resetToLandmark',
  Wm: 'checkDiscovery',
  Ph: 'discover',
  bp: 'showFinale',
  nr: 'closeFinale',
  zh: 'enterNight',
  Sp: 'applyNight',
  Xm: 'updateNight',
  Fh: 'capturePhoto',
  jm: 'setupTouchControls',
  Ci: 'showToast',
  Th: 'onResize',

  // 210 罗盘与小地图
  lp: 'compassCtx',
  cp: 'minimapCtx',
  qm: 'drawCompass',
  Ym: 'drawMinimap',
  Zm: 'updateHud',

  // 220 主循环与调试
  wp: 'mainLoop',
  Ai: 'flareTmpVec',
  Jm: 'updateLensFlare',
  Km: 'createDebugApi',
};
