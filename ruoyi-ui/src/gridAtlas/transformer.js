import * as T from 'three'
import { fasteners, fanHardware } from './closeFittings'
import { activePart } from './activePart'
import { flange, sleeve } from './fittings'
import { silver, blue, iron, copper, dark, ice, porcelain, enamel, gold, teal, X, Z } from './kit'

function lidHardware({ box, cyl, put, compact }) {
  for (const x of [-1.61,1.61]) {
    for (const z of [-.7,.7]) {
      box(iron, [x,1.19,z],[.28,.055,.165],.012)
      put('liftingEye', () => new T.TorusGeometry(.091,.029,compact ? 5 : 10,compact ? 12 : 32),
        silver, [x,1.29,z], undefined, '吊环')
    }
  }
  // Bolted inspection hatch with a recessed gasket and raised handle.
  for (const [r,h,y,paint] of [[.257,.043,1.186,iron],[.245,.022,1.216,dark],[.248,.037,1.245,silver]]) {
    cyl(paint,[-.64,y,-.6],r,h)
  }
  for (let i=0; i<8; i++) {
    const a=i*Math.PI/4
    cyl(iron,[-.64+.21*Math.cos(a),1.28,-.6+.21*Math.sin(a)],.019,.034,undefined,.019,6)
  }
  for (const x of [-.73,-.55]) box(iron,[x,1.301,-.6],[.019,.08,.024],0)
  box(iron,[-.64,1.34,-.6],[.2,.022,.024],0)
}

// Braided earth bonds bridge the painted enclosure and the bolted skid lugs.
function bonds({ box, cyl, tube, compact }) {
  for (const side of [-1,1]) {
    const x=side*1.51
    box(iron,[x,-.85,.948],[.17,.156,.058],.008)
    box(iron,[side*1.34,-1.1,1.228],[.14,.12,.05],.008)
    for (const [a,b,c] of [[x,-.85,.995],[side*1.34,-1.1,1.271]]) {
      cyl(copper,[a,b,c],.061,.028,Z)
      cyl(silver,[a,b,c+.023],.034,.036,Z,.034,6)
    }
    for (let i=compact ? 0 : -2; i<=(compact ? 0 : 2); i++) {
      const dx=i*.012
      tube(copper,[[x+dx,-.85,.995],[x+dx,-.925,1.08],[side*1.4+dx,-.97,1.25],
        [side*1.34+dx,-1.1,1.27]],compact ? .025 : .007)
    }
  }
}

function tank({ part, box, cyl, tube, compact }) {
  part('油箱与底架', '容纳器身和绝缘油。两侧加强筋与底部承重梁构成外壳支撑。', [0, -2.65, 0])
  box(0x81949e, [0, -0.986, 0], [3.56, 0.062, 1.76])
  for (const s of [-1, 1]) {
    box(enamel, [0, 0, 0.856 * s], [3.56, 2, 0.048])
    box(enamel, [1.756 * s, 0, 0], [0.048, 2, 1.69])
    for (const z of [-0.61, -0.3, 0, 0.3, 0.61]) box(silver, [1.805 * s, 0, z], [0.09, 1.91, 0.048], 0.006)
  }
  for (const sign of [-1, 1]) {
    box(iron, [sign * 1.22, -1.13, 0], [0.34, 0.23, 2.46])
    for (const z of [-0.88, 0.88]) {
      cyl(iron, [sign * 1.22, -1.33, z], 0.205, 0.23, X)
      cyl(silver, [sign * 1.22, -1.33, z], 0.085, 0.27, X)
    }
    for (const z of [-.88,.88]) {
      for (const side of [-1,1]) {
        const x = sign*1.22 + side*.137
        box(enamel,[x,-1.254,z],[.03,.235,.28])
        cyl(silver,[x,-1.33,z],.086,.055,X,.086,16)
        cyl(iron,[x+side*.034,-1.33,z],.054,.034,X,.054,6)
      }
    }
    for (let i = -3; i <= 3; i++) box(silver, [i * 0.53, 0, sign * 0.89], [0.063, 1.92, 0.09], 0.008)
    for (const y of [-0.96, 0.98]) box(iron, [0, y, sign * 0.9], [3.61, 0.09, 0.1])
  }
  // Raised inspection cover and bolted collar on each end of the tank.
  for (const s of [-1,1]) {
    const x = s*1.855
    cyl(iron, [x,.14,0],.274,.077,X)
    cyl(silver, [x+s*.052,.14,0],.249,.032,X)
    for (let j=0; j<10; j++) {
      const a = j*Math.PI/5
      cyl(dark,[x+s*.081,.14+.211*Math.sin(a),.211*Math.cos(a)],.024,.037,X,.024,6)
    }
  }
  bonds({box,cyl,tube,compact})
  part('箱盖与密封法兰', '盖板、密封面和周边紧固件连接油箱与上部附件。', [0, 1.3, 0])
  box(iron, [0, 1.04, 0], [3.85, 0.14, 2.04])
  box(silver, [0, 1.13, 0], [3.82, 0.07, 2.02])
  for (let i = -8; i <= 8; i++)
    for (const z of [-0.95, 0.95]) {
      cyl(dark, [i * 0.22, 1.17, z], 0.049, 0.012, undefined, 0.049, 16)
      cyl(iron, [i * 0.22, 1.2, z], 0.037, 0.05, undefined, 0.037, 6)
    }
}

function conservator({ part, box, cyl, tube, compact }) {
  part('储油柜与连管', '横置圆筒为油体积变化预留空间，端面设油位指示。', [1.7, 1.9, -1.5])
  cyl(silver, [1.38, 1.99, -0.99], 0.36, 1.9, X)
  for (const x of [0.67, 2.08]) {
    cyl(iron, [x, 1.99, -0.99], 0.38, 0.06, X)
    box(blue, [x, 1.48, -0.99], [0.09, 0.85, 0.15])
  }
  // Top filler neck, sealing washer, hex cap and an external level indicator bezel.
  cyl(enamel,[1.35,2.355,-.99],.072,.118)
  cyl(dark,[1.35,2.415,-.99],.091,.014)
  cyl(iron,[1.35,2.447,-.99],.093,.056,undefined,.093,6)
  if (!compact) {
    for (const x of [.54,2.235]) cyl(enamel,[x,1.99,-.99],.369,.022,X)
    for (let i=0; i<6; i++) {
      const a=i*Math.PI/3
      cyl(iron,[2.413,1.99+.154*Math.cos(a),-.99+.154*Math.sin(a)],.011,.022,X,.011,6)
    }
  }
  cyl(iron, [2.35, 1.99, -0.99], 0.19, 0.065, X)
  cyl(silver, [2.39, 1.99, -0.99], 0.162, 0.025, X)
  cyl(ice, [2.405, 1.99, -0.99], 0.142, 0.014, X)
  for (let i = -5; i <= 5; i++) {
    const a = i * Math.PI / 7
    box(Math.abs(i) === 5 ? 0xb23926 : dark,
      [2.415, 1.99 + .114*Math.cos(a), -.99 + .114*Math.sin(a)], [.009,.032,.009], 0, [a,0,0])
  }
  box(dark, [2.425, 2.033, -1.02], [.01,.118,.012], 0, [-.61,0,0])
  cyl(copper, [2.435,1.99,-.99], .019,.018,X)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    cyl(blue, [2.34, 1.99 + 0.3 * Math.cos(a), -0.99 + 0.3 * Math.sin(a)], 0.023, 0.038, X, 0.023, 6)
  }
  tube(
    silver,
    [
      [0.45, 2, -0.99],
      [0.13, 2, -0.99],
      [0, 1.86, -0.99],
      [0, 1.23, -0.72]
    ],
    0.055
  )
}

function fanBlade() {
  const outline = new T.Shape()
  outline.moveTo(0.088, -0.034)
  outline.bezierCurveTo(0.21, -0.094, 0.355, -0.076, 0.435, -0.016)
  outline.quadraticCurveTo(0.461, 0.045, 0.414, 0.121)
  outline.bezierCurveTo(0.286, 0.068, 0.18, 0.033, 0.088, 0.041)
  outline.closePath()
  const shape = new T.ExtrudeGeometry(outline, { depth: 0.014, bevelEnabled: false, curveSegments: 7 })
  const points = shape.attributes.position
  for (let i = 0; i < points.count; i++) {
    points.setZ(i, points.getZ(i) + points.getY(i) * (0.75 - points.getX(i)))
  }
  shape.computeVertexNormals()
  return shape
}

function fan({ cyl, box, put, compact }, x, s) {
  const z = 1.69 * s
  put('fanCowl', () => new T.CylinderGeometry(.472,.487,.229,compact ? 32 : 56,1,true),
    enamel,[x,0,z],Z,'风扇导流罩')
  put('fanLiner', () => new T.CylinderGeometry(.471,.486,.229,compact ? 32 : 56,1,true).scale(-1,1,1),
    iron,[x,0,z],Z,'风扇导流罩')
  cyl(iron, [x, 0, z], 0.116, 0.23, Z)
  cyl(silver, [x, 0, z + s * 0.13], 0.075, 0.043, Z)
  for (const r of [.155,.2,.245,.29,.335,.38,.425,.47]) {
    put(
      'guard' + r,
      () => new T.TorusGeometry(r, r === 0.47 ? 0.022 : 0.007, 6, compact ? 32 : 56),
      silver,
      [x, 0, z + 0.118 * s],
      undefined,
      '风扇防护网'
    )
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const dx = Math.cos(a),
      dy = Math.sin(a)
    box(iron, [x + dx * 0.29, dy * 0.29, z + 0.12 * s], [0.39, 0.015, 0.019], 0, [0, 0, a])
    if (i % 2) {
      cyl(iron, [x + dx * 0.47, dy * 0.47, z], 0.029, 0.28, Z, 0.029, 8)
      cyl(silver, [x + dx * 0.47, dy * 0.47, z + s * 0.15], 0.036, 0.026, Z, 0.036, 6)
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    put(
      'rotor',
      fanBlade,
      0x566569,
      [x, 0, z],
      [0, 0, a],
      '轴流风扇叶片'
    )
  }
}

// Shut-off valves sit on the top and bottom return pipes, facing the service aisle.
function radiatorValves({cyl, box, put, compact}, s) {
  for (const y of [-.77,.73]) {
    const x = 1.04
    cyl(iron,[x,y,s*1.28],.076,.24,X)
    for (const end of [.98,1.095]) cyl(enamel,[end,y,s*1.28],.115,.027,X)
    cyl(silver,[x,y,s*1.46],.027,.28,Z)
    put('radiatorWheel', () => new T.TorusGeometry(.093,.014,compact ? 4 : 8,compact ? 12 : 28),
      0xb7432b,[x,y,s*1.61],undefined,'散热器阀门手轮')
    for (let j=0; j<3; j++) box(iron,[x,y,s*1.61],[.18,.013,.013],0,[0,0,j*Math.PI/3])
    cyl(gold,[x,y,s*1.62],.026,.026,Z,.026,6)
  }
}

function cooling(kit) {
  const { part, box, cyl, tube, put, compact } = kit
  for (const s of [-1, 1]) {
    part((s < 0 ? '后' : '前') + '侧散热器', '成排薄片扩大散热面积，上下集管与油箱相连。', [0, 0, s * 2])
    if (s>0 && !kit.compact) fanHardware(kit)
    radiatorValves(kit,s)
    for (const x of [-0.96, 0.29]) fan(kit, x, s)
    for (const y of [-0.77, 0.73]) {
      cyl(silver, [-0.29, y, s * 1.28], 0.079, 2.64, X)
      for (const x of [-1.46, 0.88]) cyl(iron, [x, y, s * 1.05], 0.083, 0.51, Z)
    }
    for (let i = 0; i < 32; i++) {
      const x = -1.55 + i * 0.08
      if (compact) put('coolingFin',()=>new T.BoxGeometry(.038,1.67,.53),silver,[x,0,s*1.3],undefined,'散热片')
      else box(silver, [x, 0, s * 1.3], [0.038, 1.67, 0.53], 0.016)
      for (const y of [-0.58, 0.58]) box(blue, [x, y, s * 1.563], [0.04, 0.03, 0.02], 0)
    }
  }
  part('就地控制箱', '集中布置辅助设备控制与信号接口，电缆从箱底接入。', [1.6, -0.5, 1.7])
  box(ice, [1.41, 0, 1.16], [0.68, 1.15, 0.46])
  box(iron, [1.41,.579,1.17],[.742,.045,.55])
  for (const y of [-.418,.414]) box(iron,[1.083,y,1.39],[.034,.107,.066])
  // Stamped panel lip, latch and an electrical warning triangle.
  for (const side of [-1,1]) {
    box(enamel,[1.41+side*.315,0,1.395],[.013,1.09,.018],0)
    box(enamel,[1.41,side*.54,1.395],[.64,.013,.018],0)
  }
  cyl(dark,[1.41,-.155,1.405],.097,.013,[-Math.PI/2,0,0],.097,3)
  cyl(0xffc427,[1.41,-.155,1.414],.082,.01,[-Math.PI/2,0,0],.082,3)
  for (const side of [-1,1]) box(dark,[1.41,-.151+side*.018,1.424],[.012,.046,.009],0,[0,0,-.52])
  box(dark,[1.41,-.151,1.424],[.036,.012,.009],0)
  for (let i=0; i<5; i++) box(0x4b6272,[1.41,-.376+i*.044,1.398],[.416,.014,.029],.003)
  box(dark,[1.696,-.039,1.421],[.026,.16,.041],.006)
  box(blue, [1.41, 0.14, 1.4], [0.49, 0.44, 0.04])
  for (let i = 0; i < 3; i++) {
    const x = 1.25 + i * 0.16
    cyl(silver,[x,-.593,1.18],.058,.07,undefined,.058,6)
    cyl([teal, gold, ice][i], [x, 0.21, 1.44], 0.04, 0.05, Z)
    tube(
      iron,
      [
        [x, -0.55, 1.18],
        [x, -0.79, 1.18],
        [x, -0.9, 0.81]
      ],
      0.033
    )
  }
}

function bushings({ part, cyl, put, compact, box }) {
  for (const high of [true, false]) {
    part(high ? '高压套管组' : '低压套管组', '中心导杆穿过箱盖引出绕组，伞裙延长绝缘表面路径。', [
      0,
      2.35,
      high ? -1 : 1
    ])
    for (const x of [-1.03, 0, 1.03]) {
      const z = high ? -0.32 : 0.51,
        n = high ? 11 : 6
      if (compact) {
        cyl(iron, [x, 1.23, z], 0.215, 0.13)
        cyl(copper, [x, 1.32 + n * 0.05, z], 0.06, n * 0.1 + 0.19)
        put('skirts' + n, () => sleeve(n, 14), high ? 0x704432 : porcelain, [x,1.282,z])
        cyl(gold, [x, 1.32+n*.1,z],.093,.064,undefined,.093,6)
        box(silver,[x,1.41+n*.1,z],[.214,.05,.108])
        continue
      }
      put('mount', () => flange(0.22, 0.086, 0.102, 8), iron, [x, 1.225, z], undefined, '套管安装法兰')
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * i) / 4
        cyl(silver, [x + 0.174 * Math.cos(a), 1.293, z + 0.174 * Math.sin(a)], 0.022, 0.033, undefined, 0.022, 6)
      }
      put('sleeve' + n, () => sleeve(n), high ? 0x704432 : porcelain, [x, 1.282, z], undefined, '绝缘套与伞裙')
      cyl(copper, [x, 1.23 + n * 0.05, z], 0.05, n * 0.1 + 0.37)
      cyl(gold, [x, 1.31 + n * 0.1, z], 0.091, 0.054, undefined, 0.091, 6)
      const top = 1.354 + n * 0.1
      cyl(silver, [x, top, z], 0.066, 0.028)
      cyl(dark, [x, 1.282, z], 0.127, 0.016)
      cyl(copper, [x, top + 0.061, z], 0.042, 0.104)
      box(silver, [x, top + 0.097, z], [0.204, 0.038, 0.098], 0.008)
      for (const dx of [-0.069, 0.069]) {
        cyl(iron, [x + dx, top + 0.126, z], 0.02, 0.026, undefined, 0.02, 6)
        cyl(gold, [x + dx, top + 0.119, z], 0.028, 0.008)
      }
    }
  }
}

function fittings({ part, cyl, box, tube }) {
  part('呼吸器与油管', '膨胀油柜的呼吸管与吸湿器。', [2.28, 0.38, 0.22])
  tube(
    iron,
    [
      [2.08, 1.89, -0.99],
      [2.15, 1.64, -0.77],
      [2.15, 1.61, 0.23],
      [2.15, 0.38, 0.31]
    ],
    0.037
  )
  // Tie rods clamp the breather cartridge between its end plates.
  for (let i=0; i<4; i++) {
    const a = (i+.5)*Math.PI/2
    const x = 2.15+.126*Math.cos(a), z = .31+.126*Math.sin(a)
    cyl(silver,[x,.1,z],.009,.61,undefined,.009,8)
    for (const y of [-.25,.45]) cyl(iron,[x,y,z],.017,.03,undefined,.017,6)
  }
  cyl(0xcb9359, [2.15, 0.1, 0.31], 0.108, 0.53)
  for (const y of [-0.19, 0.39]) cyl(silver, [2.15, y, 0.31], 0.144, 0.093)
  cyl(iron, [2.15, -0.3, 0.31], 0.091, 0.128)
  box(iron, [1.98, 0.36, 0.31], [0.32, 0.055, 0.07])
  part('油温表与检修梯', '油箱侧面的仪表和固定梯。', [-1.22, -0.42, 1.12])
  for (const z of [-0.34, 0.34]) {
    cyl(iron, [-2, 0, z], 0.027, 2.24)
    for (const y of [-0.83, 0.91]) cyl(iron, [-1.9, y, z], 0.026, 0.27, X)
  }
  for (let i = 0; i < 8; i++) cyl(silver, [-2, i * 0.25 - 0.85, 0], 0.026, 0.68, Z)
  cyl(iron, [1.4, 0.795, 1.015], 0.155, 0.24, Z)
  cyl(ice, [1.4, 0.795, 1.14], 0.132, 0.018, Z)
  box(dark, [1.433, 0.825, 1.155], [0.018, 0.118, 0.014], 0, [0, 0, -0.84])
  for (let i = -4; i <= 4; i++)
    box(dark, [1.4 + 0.103 * Math.sin(i * 0.47), 0.795 + 0.103 * Math.cos(i * 0.47), 1.157], [0.011, 0.024, 0.01], 0, [
      0,
      0,
      -i * 0.47
    ])
}

export function transformer(kit) {
  if (!kit.compact) {
    kit.internals(true)
    activePart(kit)
    kit.internals(false)
  }
  tank(kit)
  if (!kit.compact) fasteners(kit)
  lidHardware(kit)
  conservator(kit)
  cooling(kit)
  bushings(kit)
  fittings(kit)
}
