import * as T from 'three'
import { flange } from './fittings'
import { silver, blue, iron, copper, dark, ice, gold, teal, X, Z, tau } from './kit'

export function cabinet({ part, box, cyl, tube }) {
  part('柜架与背板', '承载各安装层和内部元件，背板形成柜体的背面防护。', [0, 0, -1.9])
  box(iron, [0, 0, -0.73], [2.12, 4.25, 0.09])
  for (const s of [-1, 1]) {
    box(silver, [s * 1.035, 0, 0], [0.08, 4.25, 1.56])
    box(blue, [0, s * 2.09, 0], [2.16, 0.12, 1.58])
    for (let i = 0; i < 25; i++) box(dark, [s * 1.08, 1.2 - i * 0.104, 0], [0.01, 0.042, 0.84], 0)
  }
  part('仪表门与指示灯', '仪表窗口和状态指示灯提供柜前读数与信号。', [0, 1.4, 1])
  box(blue, [0, 1.45, 0.79], [2.04, 1.11, 0.1])
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.58
    box(dark, [x, 1.59, 0.87], [0.46, 0.39, 0.09])
    box(ice, [x, 1.59, 0.925], [0.38, 0.31, 0.028])
    for (let j = -3; j <= 3; j++) {
      const a = j * 0.32
      box(dark, [x + 0.135 * Math.sin(a), 1.56 + 0.135 * Math.cos(a), 0.948], [0.008, 0.03, 0.012], 0, [0, 0, -a])
    }
    box(iron, [x, 1.57, 0.95], [0.018, 0.22, 0.014], 0, [0, 0, 0.35 * i])
    cyl([teal, gold, 0xe95454][i + 1], [x, 1.13, 0.87], 0.077, 0.09, Z)
  }
  part('防护门与百叶窗', '柜门隔离内部带电组件，底部设通风百叶。', [-2.45, 0, 1])
  box(silver, [0, -0.58, 0.79], [2.04, 2.89, 0.1])
  box(iron, [0, 0.27, 0.862], [0.99, 0.6, 0.06])
  box(dark, [0, 0.25, 0.94], [0.38, 0.18, 0.18])
  box(iron, [0.83, -0.57, 0.89], [0.076, 0.43, 0.12])
  for (let i = 0; i < 7; i++) box(iron, [0, -1.28 - i * 0.092, 0.84], [1.52, 0.036, 0.045], 0.008)
  part('三相母排', '三根铜排将主回路电能分配至进出线单元。', [0, 1.55, -0.8])
  for (let i = -1; i <= 1; i++) {
    box(copper, [0, 1.39 + i * 0.31, -0.48], [1.93, 0.16, 0.09])
    box(copper, [i * 0.5, 0.97 + i * 0.155, -0.32], [0.13, 0.85 + i * 0.31, 0.14])
    for (const s of [-1, 1]) cyl(gold, [s * 0.8, 1.39 + i * 0.31, -0.4], 0.055, 0.08, Z, 0.055, 6)
  }
  part('主断路器', '主回路的分合与保护单元，面板上布置操作及状态窗口。', [1.86, 0.65, 0.74])
  box(dark, [0, 0.26, 0.02], [1.45, 0.84, 0.93])
  box(iron, [0, 0.26, 0.5], [1.28, 0.68, 0.11])
  for (let i = -1; i <= 1; i++) box([teal, ice, gold][i + 1], [0.32 * i, 0.32, 0.57], [0.2, 0.19, 0.04])
  branches({ part, box, tube })
}

function branches({ part, box, tube }) {
  part('分支开关与导轨', '并排安装的支路开关连接各出线回路。', [1.97, -0.58, 0.43])
  box(silver, [0, -0.65, -0.04], [1.88, 0.21, 0.08])
  for (let i = -4; i <= 4; i++) {
    box(ice, [i * 0.19, -0.65, 0.17], [0.17, 0.6, 0.35])
    box(blue, [i * 0.19, -0.62, 0.39], [0.146, 0.13, 0.1])
  }
  part('出线电缆与端子', '各支路的电缆经端子排向柜底汇集。', [0, -1.16, 0.8])
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.19
    tube(
      [teal, gold, blue][(i + 6) % 3],
      [
        [x, -0.94, 0.2],
        [x, -1.33, 0.22],
        [x * 0.45, -1.76, 0],
        [x * 0.45, -2, 0]
      ],
      0.044
    )
    box(copper, [x, -1, 0.2], [0.11, 0.13, 0.12])
  }
}

export function generator({ part, box, cyl, put }) {
  part('机座与散热筋', '外圆机座固定定子，轴向散热筋增加与空气接触的面积。', [0, -2.6, 0])
  cyl(blue, [0, 0, 0], 1.04, 3, X)
  for (let i = 0; i < 40; i++) {
    const a = (i * tau) / 40
    box(blue, [0, 1.08 * Math.cos(a), 1.08 * Math.sin(a)], [2.85, 0.14, 0.041], 0.014, [a, 0, 0])
  }
  for (const s of [-1, 1]) box(iron, [0, -1.04, s * 0.68], [3.31, 0.21, 0.41])
  part('接线盒', '定子绕组引线通过绝缘端子引至机外。', [0, 1.32, 0])
  box(blue, [0, 1.22, 0], [1.29, 0.51, 1.12])
  box(silver, [0, 1.5, 0], [1.35, 0.065, 1.2])
  for (const x of [-0.4, 0, 0.4]) cyl(iron, [x, 1.25, 0.64], 0.114, 0.16, Z, 0.114, 6)
  part('定子与端部绕组', '定子铁芯环绕转子，槽内导体与端部绕组构成电枢。', [-0.8, 0, 0])
  put('stator', () => new T.TorusGeometry(0.79, 0.11, 16, 64), iron, [-1.21, 0, 0], [0, Math.PI / 2, 0])
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    box(iron, [0, 0.85 * Math.cos(a), 0.85 * Math.sin(a)], [2.36, 0.18, 0.14], 0.018, [a, 0, 0])
    for (const s of [-1, 1]) box(copper, [s * 1.31, 0.79 * Math.cos(a), 0.79 * Math.sin(a)], [0.34, 0.17, 0.126], 0.06, [a, 0, 0])
  }
  part('转轴与转子磁极', '转轴传递转矩，转子磁极在气隙中建立旋转磁场。', [1.78, 0, 1.48])
  cyl(silver, [0.22, 0, 0], 0.175, 4.52, X)
  cyl(iron, [0, 0, 0], 0.39, 2.33, X)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    box(copper, [0, 0.47 * Math.cos(a), 0.47 * Math.sin(a)], [2.11, 0.28, 0.37], 0.08, [a, 0, 0])
    box(iron, [0, 0.62 * Math.cos(a), 0.62 * Math.sin(a)], [2.17, 0.09, 0.47], 0.025, [a, 0, 0])
  }
  endCaps({ part, cyl, box, put })
}

function endCaps({ part, cyl, box, put }) {
  for (const s of [-1, 1]) {
    part(s === 1 ? '驱动端端盖' : '非驱动端端盖', '法兰连接机座，周向螺栓固定端盖及轴承座。', [s * 2.55, 0, 0])
    cyl(blue, [s * 1.58, 0, 0], 1.09, 0.16, X)
    cyl(silver, [s * 1.69, 0, 0], 0.83, 0.07, X)
    for (let i = 0; i < 16; i++) {
      const a = (i * tau) / 16
      cyl(silver, [s * 1.7, 0.958 * Math.cos(a), 0.958 * Math.sin(a)], 0.054, 0.08, X, 0.054, 6)
      box(iron, [s * 1.74, 0.64 * Math.cos(a), 0.64 * Math.sin(a)], [0.04, 0.28, 0.06], 0.02, [a, 0, 0])
    }
    part(s === 1 ? '驱动端轴承座' : '尾端轴承座', '支承转轴并保持轴系中心位置。', [s * 1.58, 1.22, 0])
    put('bearing-mount', () => flange(0.48, 0.326, 0.15, 8), iron, [s * 1.81, 0, 0], X, '轴承座法兰')
    for (const radius of [0.202, 0.31]) {
      put(
        'race' + radius,
        () => new T.TorusGeometry(radius, 0.023, 12, 56),
        gold,
        [s * 1.89, 0, 0],
        [0, Math.PI / 2, 0],
        '轴承滚道'
      )
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * tau) / 16
      put(
        'ball',
        () => new T.SphereGeometry(0.038, 20, 14),
        silver,
        [s * 1.89, 0.256 * Math.cos(a), 0.256 * Math.sin(a)],
        undefined,
        '滚动体'
      )
    }
  }
}

function blade() {
  const shape = new T.Shape()
  shape.moveTo(-0.085, 0)
  shape.bezierCurveTo(-0.087, 0.29, -0.21, 0.46, -0.16, 0.96)
  shape.quadraticCurveTo(-0.11, 1.82, 0.035, 2.53)
  shape.quadraticCurveTo(0.07, 2.65, 0.08, 2.48)
  shape.lineTo(0.085, 0)
  shape.closePath()
  const geometry = new T.ExtrudeGeometry(shape, { depth: 0.053, bevelSize: 0.018, bevelThickness: 0.022, bevelSegments: 4 })
  const attr = geometry.attributes.position
  for (let i = 0; i < attr.count; i++) {
    const y = attr.getY(i)
    attr.setZ(i, attr.getZ(i) * (1 - 0.32 * y) + attr.getX(i) * (0.65 - 0.24 * y))
  }
  geometry.computeVertexNormals()
  return geometry
}

export function wind({ part, box, cyl, put }) {
  part('塔筒和法兰', '锥形塔筒支撑机舱，分段法兰连接上下筒体。', [0, -1, 0])
  cyl(ice, [0, -0.75, 0], 0.23, 3.96, undefined, 0.12)
  for (let i = 0; i < 3; i++) cyl(silver, [0, -2.69 + i * 1.32, 0], 0.245 - i * 0.036, 0.056)
  box(iron, [0, -2.42, 0.212], [0.19, 0.45, 0.05], 0.024)
  part('偏航支承', '塔顶回转支承承托机舱，允许其围绕塔筒轴线转动。', [0, -0.43, 0])
  cyl(iron, [0, 1.23, 0], 0.26, 0.16)
  part('机舱罩', '保护内部传动与发电组件，背部设通风格栅。', [-1.65, 1, -0.6])
  box(ice, [0, 1.58, -0.24], [0.74, 0.61, 1.68], 0.16)
  for (let i = 0; i < 7; i++) box(blue, [0.37, 1.57, -0.88 + i * 0.06], [0.03, 0.24, 0.025], 0.008)
  part('主轴与轴承', '将轮毂转矩传至齿轮箱并支承旋转部件。', [0, 0.28, 0.3])
  cyl(silver, [0, 1.58, 0.36], 0.08, 0.82, Z)
  cyl(iron, [0, 1.58, 0.34], 0.224, 0.16, Z)
  part('增速齿轮箱', '典型齿轮传动机组中，齿轮传动使发电机侧转速提高。', [1, 0.26, 0])
  cyl(blue, [0, 1.58, -0.02], 0.25, 0.44, Z)
  for (let i = 0; i < 6; i++) cyl(silver, [0, 1.58, -0.19 + i * 0.065], 0.268, 0.024, Z)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    cyl(gold, [0.203 * Math.cos(a), 1.58 + 0.203 * Math.sin(a), 0.215], 0.018, 0.044, Z, 0.018, 6)
  }
  part('机舱发电机', '由传动系统驱动，将机械能转换为电能。', [1.86, 0.26, -0.6])
  cyl(iron, [0, 1.58, -0.62], 0.226, 0.68, Z)
  for (let i = 0; i < 10; i++) cyl(copper, [0, 1.58, -0.87 + i * 0.052], 0.235, 0.026, Z)
  part('轮毂与整流罩', '连接三片叶片与主轴，前部罩壳形成流线外形。', [0, 0.3, 1.34])
  cyl(blue, [0, 1.58, 0.75], 0.306, 0.36, Z)
  put('spinner', () => new T.SphereGeometry(0.294, 40, 28), ice, [0, 1.58, 0.92])
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    part('叶片 ' + (i + 1) + ' 与变桨轴承', '扭转翼型叶片获取风能，根部轴承允许改变桨距角。', [
      -Math.sin(a),
      Math.cos(a) + 0.4,
      1.44
    ])
    put('blade', blade, ice, [-0.27 * Math.sin(a), 1.58 + 0.27 * Math.cos(a), 0.78], [0, 0, a])
    put(
      'pitch',
      () => flange(0.154, 0.092, 0.11, 16),
      silver,
      [-0.31 * Math.sin(a), 1.58 + 0.31 * Math.cos(a), 0.8],
      [0, 0, a],
      '叶根连接法兰'
    )
  }
}
