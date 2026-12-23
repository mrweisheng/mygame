// 分片表：按拼接顺序列出所有分片。
// - 原版分片：每片对应原版脚本 IIFE 内一段连续的顶层语句，带 from/to（语句编号来自 `npm run analyze`）。范围不要改，内容也不要手改。
// - 新增分片：没有 from/to。要在启动时「包装」老函数的，必须放在 220 之前（220 的最后一条语句就启动游戏），
//   编号用 211–219；其余加在数组末尾。
// - vendor：第三方库。tools/rename.js 只把其中游戏代码用到的顶层名字换成官方名字，其余不动。
// - game：游戏自己的代码。
// - new：后来加的功能。
const list = [
  { file: '010-three-core.js', from: 0, to: 266, kind: 'vendor', title: 'Three.js r169 核心' },
  { file: '020-buffer-geometry-utils.js', from: 266, to: 268, kind: 'vendor', title: 'Three.js 插件 BufferGeometryUtils' },
  { file: '030-rounded-box-geometry.js', from: 268, to: 271, kind: 'vendor', title: 'Three.js 插件 RoundedBoxGeometry' },
  { file: '040-utils-and-mesh-builder.js', from: 271, to: 284, kind: 'game', title: '数学与随机数工具、Canvas 贴图工具、MeshBuilder' },
  { file: '050-config-and-terrain.js', from: 284, to: 292, kind: 'game', title: '资源配置、全局配置、冻河公式、地标表、地形' },
  { file: '060-rgbe-loader.js', from: 292, to: 293, kind: 'vendor', title: 'Three.js 插件 RGBELoader' },
  { file: '070-sky-loader.js', from: 293, to: 294, kind: 'game', title: 'HDR 天空加载' },
  { file: '080-postprocessing.js', from: 294, to: 306, kind: 'vendor', title: 'Three.js 后期处理插件' },
  { file: '090-post-pipeline.js', from: 306, to: 307, kind: 'game', title: '胶片着色器与后期管线' },
  { file: '100-materials-and-decals.js', from: 307, to: 316, kind: 'game', title: '常量、材质、Canvas 贴纸与车贴' },
  { file: '110-vehicle-model.js', from: 316, to: 317, kind: 'game', title: '车辆建模' },
  { file: '120-vehicle-physics.js', from: 317, to: 318, kind: 'game', title: '车辆物理' },
  { file: '130-camera.js', from: 318, to: 319, kind: 'game', title: '相机' },
  { file: '140-particles.js', from: 319, to: 320, kind: 'game', title: '飘雪与扬雪粒子' },
  { file: '150-world-and-landmarks.js', from: 320, to: 346, kind: 'game', title: '地标与世界组装' },
  { file: '160-horizon.js', from: 346, to: 348, kind: 'game', title: '地平线远山' },
  { file: '170-audio.js', from: 348, to: 349, kind: 'game', title: '程序化音频' },
  { file: '180-night-and-aurora.js', from: 349, to: 354, kind: 'game', title: '夜空与极光' },
  { file: '190-renderer-and-boot.js', from: 354, to: 368, kind: 'game', title: '渲染器初始化与启动加载' },
  { file: '200-ui-and-input.js', from: 368, to: 398, kind: 'game', title: '界面、输入、结算与触屏' },
  { file: '210-hud-draw.js', from: 398, to: 402, kind: 'game', title: '罗盘、小地图与速度表绘制' },
  { file: '211-progression.js', kind: 'new', title: '进度规则：打卡、信标、金币、配件、成就' },
  { file: '212-save-system.js', kind: 'new', title: '进度与存档：数据、本地服务对接、自动保存' },
  { file: '213-map-data.js', kind: 'new', title: '地图数据：区域、道路、障碍、点位摆放' },
  { file: '214-pathfinding.js', kind: 'new', title: '可通行网格与 A* 寻路' },
  { file: '215-exploration.js', kind: 'new', title: '探索：信标、新打卡点、电线杆、障碍、打卡触发、点亮仪式' },
  { file: '216-map-ui.js', kind: 'new', title: '地图与导航界面：全屏地图、雷达、目标卡、金币' },
  { file: '217-save-menu.js', kind: 'new', title: '存档菜单：三个存档位、导入导出、重新开始' },
  { file: '220-main-loop-and-debug.js', from: 402, to: 407, kind: 'game', title: '主循环、镜头光晕、调试接口、启动' },
];

// 原版分片：带语句范围的那些。只有它们参与「和原版逐字节等价」的校验。
list.isOriginal = (f) => f.from !== undefined;
module.exports = list;
