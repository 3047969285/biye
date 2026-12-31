import { approach } from './approach'
import { valley, elevation, canopy } from './valley'
import { contact, foliage, paving, firCrown } from './habitat'
import * as T from 'three'

// 围栏外的场地独立于设备拾取与取景包围盒。树冠避开进线走廊和站门。
export function landscape(terrain = true) {
  const root = new T.Group()
  const blocks = [],
    crowns = [],
    firs = [], trunks = []
  const add = (list, color, x, y, z, w, h, d, turn = 0) => list.push({ color, x, y, z, w, h, d, turn })
  roadside(blocks, add)
  // 树干、枝团使用固定种子，不随重新进站改变。
  let seed = 97
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function tree(x, z, h) {
    add(trunks, 0x59463a, x, h * 0.25 - 0.11, z, 0.065, h * 0.5, 0.065)
    if (random() < .34) {
      add(firs,0x376450,x,-.11,z,h*1.16,h*1.46,h*1.16,random()*6)
      return
    }
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4
      const r = j === 0 ? 0 : h * 0.19
      const size = (0.16 + random() * 0.11) * h
      add(
        crowns,
        [0x214638, 0x4f6739, 0x76894b, 0x385837][(j + Math.floor(x*z)) & 3],
        x + r * Math.cos(a),
        h * (j === 0 ? 0.84 : 0.44 + random() * 0.26),
        z + r * Math.sin(a),
        size,
        size * (1.03 + random() * .45),
        size,
        a
      )
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) tree(side * (9.9 + random() * 0.26), i * 1.12 - 7 + .16 * random(), 0.66 + random() * 0.77)
    for (let i = 0; i < 7; i++) tree(side * (4.4 + i * 0.91), -8.46 + random() * 0.35, 1.12 + random() * 0.63)
  }
  shrubs(crowns, add, random)
  batch(root, blocks, new T.BoxGeometry(), paving())
  batch(root, trunks, new T.CylinderGeometry(0.65, 1, 1, 6))
  const leaves = foliage()
  batch(root, crowns, leaves.geometry, leaves.material)
  batch(root,firs,firCrown(),leaves.material)
  contact(root,trunks)
  woodland(root, random)
  approach(root)
  if (terrain) valley(root)
  return root
}

function batch(root, rows, geometry, material = new T.MeshStandardMaterial({ roughness: 0.92 })) {
  const mesh = new T.InstancedMesh(geometry, material, rows.length)
  const m = new T.Matrix4()
  rows.forEach(({ x, y, z, w, h, d, turn, color }, i) => {
    m.makeRotationY(turn).scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, new T.Color(color))
  })
  mesh.receiveShadow = mesh.castShadow = true
  root.add(mesh)
}

function shrubs(crowns, add, random) {
  // Low vegetation beside the fence leaves the gate and equipment access clear.
  for (const side of [-1,1]) {
    for (let i=0; i<44; i++) {
      const size = .12 + random()*.11
      const color = [0x879046,0x536635,0x335636][i%3]
      add(crowns,color,side*(9.57+random()*.38),.04,5.97-i*.31,size*1.35,size,size*1.46,i)
    }
    for (let i=0; i<28; i++) {
      const size = .1 + random()*.13
      const x = side*(6.51 + i*.149)
      add(crowns,0x547233,x,-.03,6.41+random()*.085,size,size*.93,size*.86,i)
    }
  }
}

function roadside(blocks, add) {
  add(blocks, 0x526244, 0, -0.39, -0.8, 21.6, 0.56, 17.3)
  add(blocks, 0x414c54, 0, -0.085, 7.22, 21.64, 0.065, 1.32)
  add(blocks, 0x414c54, 4.66, -0.064, 6.49, 1.52, 0.091, 0.62)
  for (let i = -13; i <= 13; i++) add(blocks, 0xe9e4d1, i * 0.8, -0.048, 7.22, 0.38, 0.009, 0.034)
  for (const x of [-9.19, 9.19]) {
    add(blocks, 0xb9c3ba, x, -0.065, 0, 0.4, 0.11, 12.6)
    for (let i = -20; i <= 20; i++) add(blocks, 0x596363, x, -0.007, i * 0.3, 0.38, 0.008, 0.014)
  }
  for (const x of [3.64, 5.73]) {
    add(blocks, 0x364654, x, 0.14, 6.43, 0.09, 0.5, 0.09)
    add(blocks, 0xffb431, x, 0.3, 6.43, 0.1, 0.12, 0.1)
  }
  for (const z of [6.63,7.81]) {
    add(blocks,0xc8c4ad,0,-.048,z,21.61,.009,.024)
    for (let i=-22; i<=22; i++) {
      if (z < 7 && Math.abs(i*.48-4.66)<1.05) continue
      add(blocks,0x97988a,i*.48,-.041,z+.044,.466,.082,.061)
    }
  }
  // Flush catch basins along the kerb, with grates in the same instance batch.
  for (const x of [-8.8,-3.8,1.2,7.6]) {
    add(blocks,0x1c2529,x,-.048,6.775,.44,.014,.12)
    for (let i=-4;i<=4;i++) add(blocks,0x778187,x+i*.046,-.037,6.775,.021,.009,.12)
  }
  for (const z of [6.94,7.51]) add(blocks,0x364049,0,-.051,z,21.61,.002,.17)
}

// Distant copses share a single draw. The entrance, road and line approach stay clear.
function woodland(root, random) {
  const rows = []
  for (let i=0; i<135; i++) {
    const angle=random()*Math.PI*2
    const radius=17+random()*28
    for (let j=0; j<19; j++) {
      const x=Math.cos(angle)*radius+random()*6-3
      const z=Math.sin(angle)*radius+random()*6-3
      if (Math.abs(z-7.22)<2.3 || (z<0 && Math.abs(x+1)<4)) continue
      const h=.75+random()*1.45
      const color=[0x435f41,0x435c37,0x385444,0x577047][j%4]
      rows.push({x,z,h,y:elevation(x,z)-h*.22,w:h*1.36,d:h*1.42,color,turn:angle})
    }
  }
  batch(root,rows,firCrown(),canopy())
  const forest=root.children[root.children.length-1]
  forest.castShadow=forest.receiveShadow=false
  forest.name='远景林带'
}
