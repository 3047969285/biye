import { meadow } from './meadow'
import { siteLighting } from './siteLighting'
import { approach } from './approach'
import { valley, elevation, canopy } from './valley'
import { contact, paving, grove, verge } from './habitat'
import * as T from 'three'

// 围栏外的场地独立于设备拾取与取景包围盒。树冠避开进线走廊和站门。
export function landscape(terrain = true, economy = false) {
  const root = new T.Group()
  const blocks = [],
    trees = [], trunks = []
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
    const diameter = h*(.78+.31*random())
    add(trees,0x96a386,x,-.118,z,diameter,h*1.38,diameter,random()*6)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) tree(side * (10.15 + random() * 2.41), i * 1.08 - 7 + .51 * random(), 1.24 + random() * 1.12)
    for (let i = 0; i < 7; i++) tree(side * (4.4 + i * 0.91), -8.46 + random() * 0.35, 1.12 + random() * 0.63)
  }
  if (economy) {
    // Drop the same alternating stems from geometry, fallback and ground shading.
    for (let i=trunks.length-1;i>=0;i--) if (i%2) {
      trunks.splice(i,1)
      trees.splice(i,1)
    }
  }
  shrubs(trees, add, random)
  batch(root, blocks, new T.BoxGeometry(), paving())
  batch(root,trunks,new T.CylinderGeometry(.65,1,1,6)).name='树干'
  const wind=root.userData.wind={value:0}
  const leaves = canopy(wind)
  const belt=batch(root,trees,grove(3),leaves)
  belt.name = '近景植被'
  belt.castShadow = false
  siteLighting(root)
  contact(root)
  woodland(root, random, leaves, economy)
  verge(root, random, economy)
  meadow(root,random,economy)
  approach(root)
  if (terrain) valley(root,economy)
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
  return mesh
}

function shrubs(crowns, add, random) {
  // Low vegetation beside the fence leaves the gate and equipment access clear.
  for (const side of [-1,1]) {
    for (let i=0; i<44; i++) {
      const size = .12 + random()*.11
      const color = [0x879046,0x536635,0x335636][i%3]
      add(crowns,color,side*(9.57+random()*.38),-.148,5.97-i*.31,size*2.65,size*1.91,size*2.56,i)
    }
    for (let i=0; i<28; i++) {
      const size = .1 + random()*.13
      const x = side*(6.51 + i*.149)
      add(crowns,0x547233,x,-.14,6.41+random()*.085,size*1.87,size*1.6,size*1.88,i)
    }
  }
}

function roadside(blocks, add) {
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
function woodland(root, random, leaves, economy) {
  const rows = []
  // Broken woodland edges and small clearings leave sightlines into the valley.
  for (let i=0; i<102; i++) {
    const angle=random()*Math.PI*2
    const radius=14+random()**1.14*38
    const maturity=.84+random()*.72
    const spread=2.1+random()*3.7
    for (let j=0; j<14; j++) {
      const offset=random()*6.28, distance=spread*Math.sqrt(random())
      const x=Math.cos(angle)*radius+Math.cos(offset)*distance
      const z=Math.sin(angle)*radius+Math.sin(offset)*distance*.7
      const range=Math.hypot(x,z)
      if (range<12.9 || Math.abs(z-7.22)<2.3 || (z<0 && Math.abs(x+1)<4)) continue
      if (z>9 && Math.abs(x+3)<6+.26*z && z<29+6*Math.sin(.42*x)) continue
      const h=maturity*(1.35+random()*1.53)*(1-.32*distance/spread)
      const width=h*(.92+random()*.61)
      const color=[0x606537,0x526033,0x415644,0x74704b][j%4]
      if (economy && j%2) continue
      rows.push({x,z,h,y:elevation(x,z)-h*.055,w:width,d:width,color,turn:offset})
    }
  }
  const forest=batch(root,rows,grove(economy ? 2 : 3),leaves)
  forest.castShadow=forest.receiveShadow=false
  forest.name='远景林带'
}
