import * as T from 'three'
import { sleeve } from './fittings'
import { silver, iron, ice, copper, blue, dark, gold, teal, X, Z, tau } from './kit'

const poles = [-1.22, 0, 1.22]
function frame({ part, box, cyl }, disconnect) {
  part('支架', '热镀锌支架与横梁。', [0, -1.28, 0])
  for (const x of [-1.22, 1.22]) {
    box(silver, [x, 0.37, 0], [0.14, 0.74, 0.19], 0)
    box(iron, [x, 0.03, 0], [0.42, 0.06, 0.46], 0)
    for (const dx of [-0.15, 0.15])
      for (const z of [-0.17, 0.17]) cyl(silver, [x + dx, 0.075, z], 0.034, 0.056, undefined, 0.034, 6)
    for (const s of [-1, 1]) box(silver, [x + s * 0.2, 0.52, 0], [0.054, 0.57, 0.074], 0, [0, 0, -s * 0.79])
  }
  for (const z of [-0.16, 0.16]) box(iron, [0, 0.76, z], [3.06, 0.14, 0.082], 0.01)
  for (const x of poles) box(silver, [x, 0.85, 0], [0.42, 0.08, disconnect ? 1.45 : 0.44], 0.01)
}

function drive({ part, box, cyl, tube, put, compact }) {
  part('操动机构与连杆', '操动箱、传动轴和各相拐臂。', [0, -0.45, 1.4])
  box(0xa2b4bd, [0, 0.46, 0.26], [0.76, 0.76, 0.41])
  box(iron, [0, 0.46, 0.478], [0.692, 0.67, 0.031])
  box(ice, [0, 0.46, 0.503], [0.65, 0.64, 0.028])
  box(dark, [0, 0.58, 0.522], [0.34, 0.15, 0.03])
  for (const x of [-0.086, 0.086]) cyl(x > 0 ? teal : 0xd65031, [x, 0.58, 0.547], 0.039, 0.028, Z)
  if (!compact) {
    box(iron, [0, 0.328, 0.53], [0.39, 0.16, 0.042])
    for (const x of [-0.157, 0.157]) cyl(silver, [x, 0.328, 0.559], 0.018, 0.02, Z, 0.018, 6)
    put('flag', () => new T.BoxGeometry(0.204, 0.042, 0.026), ice, [0, 0.328, 0.568], [0, 0, 0], '机械分合指示')
    for (const x of poles) {
      put(
        'crank',
        () => new T.BoxGeometry(0.055, 0.23, 0.064).translate(0, 0.104, 0),
        gold,
        [x + 0.077, 0.53, -0.21],
        [0, 0, 0],
        '传动拐臂'
      )
    }
  }
  cyl(silver, [0, 0.53, -0.21], 0.037, 2.66, X)
  for (const x of poles) {
    cyl(blue, [x, 0.52, -0.21], 0.081, 0.15, X)
    tube(
      iron,
      [
        [x, 0.52, -0.21],
        [x, 0.66, 0],
        [x, 0.94, 0]
      ],
      0.037
    )
  }
}

function insulator({ put, cyl, compact }, x, y, z, n, shade) {
  if (compact) {
    cyl(shade, [x, y + n * 0.05, z], 0.103, n * 0.1)
    for (let i = 0; i < n; i++) cyl(shade, [x, y + 0.05 + i * 0.1, z], 0.164, 0.059, undefined, 0.106)
  } else put('ceramic' + n, () => sleeve(n), shade, [x, y, z], undefined, '绝缘套筒')
  for (const h of [y, y + n * 0.1]) cyl(iron, [x, h, z], 0.176, 0.078)
}

function switching(kit, disconnect) {
  const { part, cyl, box } = kit
  part('绝缘支柱', '支柱瓷套及端部连接法兰。', [0, 0, -1.42])
  for (const x of poles)
    for (const z of disconnect ? [-0.56, 0.56] : [0]) insulator(kit, x, 0.93, z, disconnect ? 7 : 9, 0x735245)
  if (disconnect) {
    part('隔离刀闸', '左右刀臂在中间触头处接合。', [0, 0.98, 0])
    for (const x of poles)
      for (const s of [-1, 1]) {
        cyl(silver, [x, 1.743, s * 0.56], 0.097, 0.18)
        box(copper, [x, 1.815, s * 0.32], [0.096, 0.07, 0.7])
        box(silver, [x, 1.82, s * 0.72], [0.24, 0.049, 0.23])
        box(gold, [x + s * 0.046, 1.83, s * 0.04], [0.04, 0.1, 0.2])
      }
    return
  }
  part('灭弧室外套', '单断口灭弧室的外绝缘与上下端盖。', [0, 1.24, 0])
  for (const x of poles) {
    insulator(kit, x, 1.96, 0, 7, 0x826152)
    cyl(silver, [x, 2.716, 0], 0.173, 0.083)
    cyl(silver, [x, 1.9, 0], 0.18, 0.087)
    for (const y of [1.9, 2.71]) box(silver, [x, y, 0.192], [0.21, 0.063, 0.35])
  }
}

function contacts({ part, cyl }) {
  part('动静触头与喷口', '导电触头、弧触头及绝缘喷口的分层示意。', [0, 0.25, 1.35])
  for (const x of poles) {
    cyl(silver, [x, 1.54, 0], 0.032, 1.24)
    cyl(copper, [x, 2.108, 0], 0.079, 0.24)
    cyl(ice, [x, 2.25, 0], 0.094, 0.156, undefined, 0.052)
    cyl(gold, [x, 2.38, 0], 0.021, 0.22)
    cyl(copper, [x, 2.59, 0], 0.087, 0.19)
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10
      cyl(gold, [x + 0.063 * Math.cos(a), 2.46, 0.063 * Math.sin(a)], 0.015, 0.119)
    }
  }
}

export function outdoor(kit, disconnect) {
  frame(kit, disconnect)
  drive(kit)
  switching(kit, disconnect)
  if (!disconnect && !kit.compact) {
    kit.internals(true)
    contacts(kit)
    kit.internals(false)
  }
}
