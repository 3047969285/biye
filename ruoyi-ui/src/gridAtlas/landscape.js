import { litter } from './litter'
import { copse } from './copse'
import { meadow } from './meadow'
import { siteLighting } from './siteLighting'
import { approach } from './approach'
import { valley, elevation, canopy, serviceZ } from './valley'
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
    add(trunks, 0x59463a, x, h * 0.25 + elevation(x,z)-.024, z, 0.065, h * 0.5, 0.065)
    const diameter = h*(.78+.31*random())
    add(trees,0x96a386,x,elevation(x,z)-.024,z,diameter,h*1.38,diameter,random()*6)
  }
  // Keep the pasture open. Cluster the taller stems by the two bends,
  // leaving clear sightlines between the yard and the real foothills.
  for (const side of [-1,1]) {
    for (const [x,z,h] of [[11,-5,2.4],[13,-4,1.4],[10.8,-1.4,1.65],[12.7,2,2.78],
      [14,2.6,1.42],[11,3.8,1.7],[15.7,3.3,2.52],[17.5,3.8,1.97],
      [14.8,9.8,2.2],[16.1,10.3,1.76],[18.1,9.45,2.5],[17.7,11.65,1.55]]) {
      tree(side*(x+random()*.76),z+random()*.63,h*(.88+.21*random()))
    }
    for (let i=0;i<7;i++) tree(side*(4.4+i*.91),-8.46+random()*.35,1.12+random()*.63)
  }
  // A few full branch models at the edge break up the distant silhouettes.
  // Preserve the seed sequence used for the rest of the valley.
  const savedSeed=seed
  tree(-10.54,4.7,2.74)
  tree(10.31,3.06,2.21)
  for (const [x,z,h] of [[-18.9,-2.8,2.6],[19.7,1.1,2.5],[18.3,-4.4,2.74],[-20.9,10.4,1.96]]) {
    tree(x,z,h)
  }
  seed=savedSeed
  if (economy) {
    // Drop the same alternating stems from geometry, fallback and ground shading.
    for (let i=trunks.length-1;i>=0;i--) if (i%2) {
      trunks.splice(i,1)
      trees.splice(i,1)
    }
  }
  shrubs(trees, add, random)
  batch(root, blocks, new T.BoxGeometry(), paving()).name='站外路面'
  batch(root,trunks,new T.CylinderGeometry(.65,1,1,6)).name='树干'
  const wind=root.userData.wind={value:0}
  const leaves = canopy(wind)
  const belt=batch(root,trees,grove(3),leaves)
  belt.name = '近景植被'
  belt.castShadow = false
  siteLighting(root)
  contact(root)
  woodland(root, random, leaves, economy)
  verge(root, random, economy, elevation)
  meadow(root,random,economy)
  litter(root,random,economy)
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
  const pockets=[
    [-23,4,5],[-28,1,7],[-24,-5,6],[23,4,4],[28,1,6],[24,-5,5],
    [-16,-16,6],[12,-21,6],[-27,-28,9],[24,-31,8],
    [-25,12,3],[29,12,5],[-35,17,4],[37,14,4]
  ]
  for(const [cx,cz,radius] of pockets) {
    for(let j=0;j<radius*3;j++) {
      const angle=random()*Math.PI*2,distance=radius*Math.sqrt(random())
      const x=cx+Math.cos(angle)*distance,z=cz+Math.sin(angle)*distance*.65
      if (Math.abs(z-serviceZ(x))<1.18 || (z<0 && Math.abs(x+1)<4)) continue
      const core=1-distance/radius
      const h=(1.22+random()*2.74)*(.52+core*.8)
      const width=h*(.78+random()*.8)
      const color=[0x798351,0x4d644b,0x495847,0x93855a][j%4]
      if(economy && j%2) continue
      const y=elevation(x,z)-h*.066
      rows.push({x,z,h,y,w:width,d:width*.79,color,turn:angle})
      // Short, broad coppice growth hides the identical stems at the forest edge.
      if (economy && j%4) continue
      const u=x+.52*Math.sin(angle),v=z+.47*Math.cos(angle)
      if (Math.abs(v-serviceZ(u))<1.22 || (v<0 && Math.abs(u+1)<4)) continue
      const height=.39+h*(.24+.17*Math.sin(j*13))
      rows.push({x:u,z:v,y:elevation(u,v)-height*.23,h:height,w:height*2.13,
        d:height*1.46,color:0x656438,turn:angle+1.25})
    }
  }
  const forest=batch(root,rows,copse(economy),leaves)
  forest.castShadow=forest.receiveShadow=false
  forest.name='远景林带'
}
