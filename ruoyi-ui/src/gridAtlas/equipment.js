import { dial, lamp } from './indicators'
import * as T from 'three'
import { silver, blue, iron, copper, dark, ice, gold, teal, X, Z, tau } from './kit'
import { flange, sleeve } from './fittings'

function post({ cyl, put, compact }, x, z, y, n) {
  if (compact) {
    cyl(ice, [x, y + n * 0.05, z], 0.11, n * 0.1)
    for (let i = 0; i < n; i++) cyl(ice, [x, y + i * 0.1, z], 0.178, 0.066, undefined, 0.105)
    return
  }
  put('post' + n, () => sleeve(n), ice, [x, y, z], undefined, '绝缘伞裙')
  for (const h of [y, y + n * 0.1]) cyl(iron, [x, h, z], 0.17, 0.09)
  cyl(copper, [x, y + n * 0.05, z], 0.05, n * 0.1 + 0.18)
}

export function tower({ part, box, cyl, compact }) {
  function beam(a, b, w = 0.055) {
    const u = new T.Vector3(...a),
      v = new T.Vector3(...b)
    const length = u.distanceTo(v)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().sub(u).normalize())
    const r = new T.Euler().setFromQuaternion(q)
    box(silver, u.lerp(v, 0.5).toArray(), [w, length, w], 0, [r.x, r.y, r.z])
  }
  part('塔脚基础', '四角承台支撑塔身。', [0, -1, 0])
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(iron, [x, -2.57, z], [0.46, 0.25, 0.46])
  part('格构塔身', '斜腹杆与主材组成空间桁架。', [0, 0, 0])
  const widths = [1, 0.77, 0.54, 0.34, 0.28, 0.24, 0.2, 0.11]
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const y = -2.48 + i * 0.72,
          a = widths[i],
          b = widths[i + 1]
        const p = [s * a, y, t * a]
        beam(p, [s * b, y + 0.72, t * b], 0.09)
        beam(p, [-s * b, y + 0.72, t * b])
        beam(p, [s * b, y + 0.72, -t * b])
        beam(p, [s * a, y, -t * a])
      }
  part('横担', '向两侧延伸，承托悬垂绝缘子串。', [0, 1.6, 0])
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const y = 0.34 + i * 0.95
      for (const z of [-0.15, 0.15]) {
        beam([0, y, z], [s * 1.55, y, z], 0.075)
        beam([s * 0.18, y + 0.35, z], [s * 1.55, y, z])
        beam([s * 0.8, y, z], [s * 0.8, y + 0.19, z])
      }
      beam([s * 1.55, y, -0.15], [s * 1.55, y, 0.15], 0.08)
    }
  part('悬垂绝缘子串', '连接导线与横担，同时保持电气绝缘。', [0, 0, 1.7])
  for (const x of [-1.47, 1.47])
    for (let i = 0; i < 3; i++) {
      cyl(iron, [x, i * 0.95, 0], 0.034, 0.72)
      if (!compact) {
        box(silver, [x, i * 0.95 - 0.36, 0], [0.125, 0.115, 0.22])
        cyl(iron, [x, i * 0.95 - 0.377, 0], 0.03, 1.72, Z)
      }
      for (let j = 0; j < 8; j++) cyl(teal, [x, i * 0.95 - 0.25 + j * 0.071, 0], 0.104, 0.048, undefined, 0.056)
    }
}

function conductors({ part, cyl, put, internals }) {
  internals(true)
  part('主导体与插接触头', '同轴导体以插接触头连接。', [0, -0.65, 1.17])
  for (const z of [-0.85, 0, 0.85]) {
    cyl(copper, [0, -0.31, z], 0.078, 3.29, X)
    for (const s of [-1, 1]) {
      cyl(copper, [s * 1.15, 0.16, z], 0.066, 0.94)
      cyl(silver, [s * 0.7, -0.31, z], 0.128, 0.32, X)
      for (let j = 0; j < 14; j++) {
        const a = (tau * j) / 14
        cyl(gold, [s * 0.49, -0.31 + 0.103 * Math.cos(a), z + 0.103 * Math.sin(a)], 0.019, 0.22, X)
      }
    }
  }
  part('盆式绝缘子', '绝缘支撑件将中心导体固定在外壳内。', [2.16, 0.12, 0])
  for (const z of [-0.85, 0, 0.85])
    for (const x of [-1.4, 1.4]) {
      put(
        'spacer',
        () =>
          new T.LatheGeometry(
            [
              [0.082, -0.038],
              [0.135, -0.038],
              [0.342, 0.051],
              [0.377, 0.051],
              [0.377, 0.105],
              [0.315, 0.105],
              [0.128, 0.021],
              [0.082, 0.021],
              [0.082, -0.038]
            ].map(([x, y]) => new T.Vector2(x, y)),
            56
          ),
        0xc4824d,
        [x, -0.31, z],
        X,
        '绝缘支撑盘'
      )
      cyl(iron, [x, -0.31, z], 0.108, 0.14, X)
    }
  internals(false)
}

export function gis(kit) {
  const { part, box, cyl, put } = kit
  if (!kit.compact) conductors(kit)
  part('支撑底架', '承托各气室与操作机构。', [0, -1, 0])
  for (const x of [-1, 1]) box(iron, [x, -0.89, 0], [0.25, 0.28, 2.7])
  for (const z of [-0.85, 0, 0.85]) {
    part(['前', '中', '后'][Math.round(z / 0.85) + 1] + '相气室', '分段金属壳体封闭主回路。', [0, 0.3, z * 1.5])
    put('shell', () => new T.CylinderGeometry(0.39, 0.39, 3.34, 48, 1, true), silver, [0, -0.31, z], X, '铝合金外壳')
    for (const x of [-1.65, 1.65]) {
      cyl(iron, [x, -0.31, z], 0.404, 0.064, X)
      cyl(silver, [x * 1.028, -0.31, z], 0.335, 0.061, X)
      for (let j = 0; j < 12; j++)
        cyl(
          silver,
          [x * 1.022, -0.31 + 0.367 * Math.cos((j * tau) / 12), z + 0.367 * Math.sin((j * tau) / 12)],
          0.024,
          0.052,
          X,
          0.024,
          6
        )
    }
    for (const x of [-1.56, -0.68, 0.68, 1.56]) {
      put('gisFlange', () => flange(0.427, 0.21, 0.09, 12), blue, [x, -0.31, z], X, '气室法兰')
      for (let i = 0; i < 12; i++)
        cyl(
          iron,
          [x, -0.31 + 0.337 * Math.cos((i * tau) / 12), z + 0.337 * Math.sin((i * tau) / 12)],
          0.035,
          0.14,
          X,
          0.035,
          6
        )
    }
    for (const x of [-1.15, 1.15]) cyl(silver, [x, 0.15, z], 0.28, 0.93)
  }
  part('出线套管', '连接气室与外部回路。', [0, 1.65, 0])
  for (const z of [-0.85, 0, 0.85]) for (const x of [-1.15, 1.15]) post(kit, x, z, 0.62, 9)
  part('操作机构箱', '集中安装驱动和控制元件。', [1.5, 0, 1.25])
  box(blue, [0, 0.13, 1.36], [1.05, 1.52, 0.42])
  if (kit.compact) {
    for (let i = 0; i < 3; i++) cyl([teal, gold, ice][i], [i * 0.24 - 0.24, 0.49, 1.59], 0.06, 0.09, Z)
  } else {
    dial(kit, 0, 0.415, 1.59, 0.235)
    box(dark, [0, -0.127, 1.59], [0.76, 0.27, 0.05])
    lamp(put, [-0.237, -0.127, 1.622], 0.058)
    for (const x of [0, 0.237]) cyl(x ? gold : ice, [x, -0.127, 1.62], 0.053, 0.027, Z)
  }
}

export function instrument(kit) {
  const { part, cyl, box, put } = kit
  part('底座与二次端子箱', '二次侧信号由端子箱引出。', [0, -1, 0])
  box(iron, [0, -1.36, 0], [1.44, 0.19, 1.15])
  box(blue, [0, -1.12, 0.49], [0.73, 0.48, 0.32])
  if (!kit.compact) {
    dial(kit, 0, -1.115, 0.672, 0.197)
    for (const x of [-0.27, 0.27]) cyl(gold, [x, -1.09, 0.68], 0.052, 0.08, Z)
  }
  part('绝缘支柱', '在一次导体与底座之间提供绝缘。', [-1, 0, 0])
  post(kit, 0, 0, -1.22, 17)
  part('顶部金属罩', '包覆电流互感器的测量组件。', [0, 1.25, 0])
  cyl(silver, [0, 0.98, 0], 0.56, 0.81, Z)
  cyl(blue, [0, 0.98, 0.42], 0.58, 0.08, Z)
  cyl(silver, [0, 0.98, 0.47], 0.454, 0.04, Z)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    cyl(silver, [0.519 * Math.cos(a), 0.98 + 0.519 * Math.sin(a), 0.476], 0.029, 0.054, Z, 0.029, 6)
  }
  part('一次导杆', '一次电流经导杆穿过环形铁芯。', [1, 0, 0])
  cyl(copper, [0, 0.98, 0], 0.11, 2.08, X)
  for (const x of [-0.9, 0.9]) box(gold, [x, 1.12, 0], [0.3, 0.27, 0.22])
  part('测量铁芯与绕组', '环形测量组件耦合一次电流。', [0, 0, 1.22])
  put('core', () => new T.TorusGeometry(0.27, 0.083, 16, 56), iron, [0, 0.98, 0], [0, Math.PI / 2, 0])
  for (let j = 0; j < 28; j++) {
    const a = (j * tau) / 28
    put(
      'coil',
      () => new T.TorusGeometry(0.1, 0.018, 10, 24),
      copper,
      [0, 0.98 + 0.27 * Math.cos(a), 0.27 * Math.sin(a)],
      [a, 0, 0]
    )
  }
}

export function arrester({ part, box, put, cyl, compact }) {
  part('安装底座', '支撑避雷器本体。', [0, -1, 0])
  box(iron, [0, -1.37, 0], [0.91, 0.14, 0.91])
  if (!compact) {
    for (const x of [-0.35, 0.35])
      for (const z of [-0.35, 0.35]) cyl(silver, [x, -1.277, z], 0.04, 0.062, undefined, 0.04, 6)
    part('泄漏电流监测器', '表针示意正常运行时的微小泄漏电流变化，不代表实测值。', [0.72, 0, 0.64])
    box(iron, [0, -1.09, 0.353], [0.39, 0.43, 0.118])
    dial({ box, cyl, put }, 0, -1.09, 0.428, 0.182)
  }
  part('复合外套', '伞裙增加表面绝缘路径。', [-0.8, 0, 0])
  if (compact) {
    cyl(iron, [0, 0, 0], 0.104, 2.5)
    for (let i = 0; i < 25; i++) cyl(0x745948, [0, i * 0.1 - 1.2, 0], 0.171, 0.055, undefined, 0.12)
    cyl(silver, [0, 1.32, 0], 0.069, 0.31)
    return
  }
  put('housing', () => sleeve(25), ice, [0, -1.25, 0])
  part('氧化锌阀片组', '叠装的非线性电阻片构成限压元件。', [0.8, 0, 0])
  for (let i = 0; i < 25; i++) cyl(blue, [0, -1.2 + i * 0.1, 0], 0.05, 0.093)
  part('端部金具', '金属接头连接器身与外部回路。', [0, 0.72, 0])
  for (const y of [-1.27, 1.27]) cyl(silver, [0, y, 0], 0.2, 0.13)
  cyl(copper, [0, 1.41, 0], 0.069, 0.2)
  put('ring', () => new T.TorusGeometry(0.41, 0.035, 16, 48), silver, [0, 1.34, 0], Z)
  cyl(silver, [0, 1.34, 0], 0.025, 0.82, X)
}

export function solar({ part, box, tube, compact }) {
  part('铝合金边框', '支撑并保护层压组件。', [0, 0.66, 0])
  for (const s of [-1, 1]) {
    box(silver, [s * 1.57, 0, 0], [0.06, 0.15, 2.13])
    box(silver, [0, 0, s * 1.04], [3.16, 0.15, 0.06])
  }
  part('光伏电池串', '电池片将光能转换为电能。', [0, 0.1, 0])
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 6; j++) {
      const x = (i - 4) * 0.34,
        z = (j - 2.5) * 0.334
      box(0x144590, [x, 0.02, z], [0.328, 0.039, 0.32], 0.012)
      if (!compact) for (let k = -5; k <= 5; k++) box(0x5683b8, [x, 0.04, z + k * 0.028], [0.315, 0.002, 0.002], 0)
      for (const dx of [-0.09, 0, 0.09]) box(0x9ec8f5, [x + dx, 0.042, z], [0.004, 0.004, 0.32], 0)
    }
  part('绝缘背板', '保护背面并隔离导电部件。', [0, -0.48, 0])
  box(ice, [0, -0.039, 0], [3.1, 0.053, 2.02])
  part('接线盒与引线', '汇集组件输出并连接外部电缆。', [0, -1, 0.4])
  box(dark, [0, -0.15, 0], [0.76, 0.17, 0.46])
  for (const s of [-1, 1])
    tube(
      iron,
      [
        [s * 0.3, -0.16, 0],
        [s * 0.57, -0.18, 0],
        [s * 0.76, -0.19, 0.59]
      ],
      0.032
    )
}

export function storage({ part, box, cyl, put, compact }) {
  part('机架与底座', '为电池模组提供分层安装位置。', [0, 0, -1.7])
  box(iron, [0, 0, -0.62], [2.6, 3, 0.12])
  for (const s of [-1, 1]) {
    box(silver, [s * 1.26, 0, 0], [0.12, 3, 1.42])
    box(blue, [0, s * 1.49, 0], [2.66, 0.11, 1.46])
  }
  for (const s of [-1, 1]) {
    part(s === 1 ? '右侧电池簇' : '左侧电池簇', '多层电池模组与状态接口组成电池簇。', [s * 0.91, 0, 0.67])
    for (let i = 0; i < 7; i++) {
      const y = i * 0.33 - 1.18
      box(iron, [s * 0.59, y, 0], [1.1, 0.306, 1.07])
      box(blue, [s * 0.59, y, 0.55], [1.06, 0.28, 0.048])
      for (let j = 0; j < 8; j++) box(dark, [s * 0.59 - 0.28 + j * 0.06, y, 0.58], [0.029, 0.14, 0.01], 0)
      if (compact) cyl(teal, [s * 0.59 + 0.38, y, 0.59], 0.04, 0.04, Z)
      else {
        lamp(put, [s * 0.59 + 0.38, y, 0.59], 0.04)
        for (const dx of [-0.43, 0.255]) box(silver, [s * 0.59 + dx, y, 0.616], [0.045, 0.197, 0.088])
      }
    }
  }
  part('电池管理单元', '监视模组状态并汇集管理信号。', [0, 0.96, 0])
  box(ice, [0, 1.17, 0.09], [2.33, 0.44, 1.08])
  box(dark, [0, 1.17, 0.65], [0.76, 0.3, 0.05])
  for (let i = 0; i < 6; i++) box(teal, [i * 0.105 - 0.2625, 1.17, 0.69], [0.083, 0.17, 0.024])
}

export { outdoor } from './interrupter'
