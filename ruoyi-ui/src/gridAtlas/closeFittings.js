import { fitButton } from './siteAssets'
import * as T from 'three'
import { assembly, silver, enamel, iron, dark, copper, X, Z } from './kit'
import { batchGroup } from './yardBatch'
import { idle } from './idle'

// All dimensions here use the transformer's own coordinates, before slot fitting.
function serviceHardware({box,cyl,tube}) {
  // Riveted plate with etched ruling only. No invented manufacturer ratings.
  for(const s of [-1,1]) {
    const x=s*1.866
    box(dark,[x,.43,.558],[.025,.376,.396],0)
    box(silver,[x+s*.016,.43,.558],[.009,.346,.374],0)
    box(iron,[x+s*.023,.55,.558],[.008,.048,.314],0)
    for(let i=0;i<5;i++) box(iron,[x+s*.023,.305+.042*i,.558],[.006,.008,.312],0)
    for(const z of [.39,.726]) for(const y of [.28,.58])
      cyl(iron,[x+s*.025,y,z],.012,.016,X,.012,6)
    for(const z of [-.64,.64]) {
      box(silver,[s*1.782,0,z],[.014,1.88,.018],0)
      box(dark,[s*1.783,-.92,z],[.018,.019,.112],0)
    }
    // Earth strap from the lug down to the support rail.
    const u=s*1.34
    tube(0x42644b,[[u,-1.1,1.27],[u+s*.08,-1.21,1.283],
      [u,-1.36,1.38],[s*1.22,-1.51,1.38]],.022)
    box(copper,[s*1.22,-1.523,1.38],[.137,.024,.086],0)
    cyl(silver,[s*1.22,-1.496,1.38],.028,.038,undefined,.028,6)
  }
  for(const x of [1.19,1.41,1.63]) {
    cyl(dark,[x,-.65,1.18],.036,.04)
    cyl(silver,[x,-.681,1.18],.039,.029,undefined,.039,6)
    tube(dark,[[x,-.69,1.18],[x,-.86,1.18],[x,-1.02,1.08],[x,-1.11,.89]],.021)
  }
}

export function fasteners(kit) {
  const {box,cyl,tube}=kit
  serviceHardware(kit)
  for (const s of [-1,1]) {
    for (let i=0;i<11;i++) {
      const z = i*.18-.9
      cyl(dark,[1.862*s,1.17,z],.038,.012,undefined,.038,12)
      cyl(silver,[1.862*s,1.2,z],.029,.049,undefined,.029,6)
    }
    for (const z of [-.75,.75]) {
      box(iron,[s*1.786,.015,z],[.046,1.91,.035],0)
      for (let i=0;i<7;i++) cyl(silver,[s*1.814,.84-i*.28,z],.022,.028,X,.022,6)
    }
    for (const y of [-.61,.61]) {
      box(enamel,[-.3,y,s*1.581],[2.56,.048,.032],0)
      for (let i=0;i<8;i++) cyl(iron,[-1.48+.336*i,y,s*1.606],.019,.026,Z,.019,6)
    }
    // Return pipes, clamped to the end panels, and bolted flange pairs.
    const x = s<0 ? -1.46 : .88
    tube(enamel,[[x,-.78,.89],[x,-.78,1.04],[x,-.92,1.12],[x,-.92,1.33],[x,-.77,1.28]],.047)
    for (const z of [1.17,1.207]) cyl(iron,[x,-.92,z],.093,.03,Z,.093,16)
    for (let j=0;j<6;j++) {
      const a=j*Math.PI/3
      cyl(silver,[x+.073*Math.cos(a),-.92+.073*Math.sin(a),1.19],.013,.104,Z,.013,6)
    }
  }
  for (const z of [-.34,.34]) {
    for (let j=0;j<8;j++) cyl(iron,[-2,-.85+j*.25,z],.04,.045,Z)
    for (const y of [-.83,.91]) cyl(silver,[-2.03,y,z],.041,.03,X,.041,6)
  }
}

export function fanHardware({ box, cyl, put, tube }) {
  for (const x of [-.96,.29]) {
    for (const z of [1.592,1.783]) {
      put('band',()=>new T.TorusGeometry(.48,.014,5,48),silver,[x,0,z])
    }
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6
      cyl(iron,[x+.481*Math.cos(a),.481*Math.sin(a),1.79],.014,.027,Z,.014,6)
    }
    box(iron,[x+.23,-.424,1.69],[.115,.12,.155],0)
    tube(dark,[[x+.23,-.425,1.69],[x+.23,-.562,1.68],[x+.32,-.67,1.62],[x+.43,-.726,1.58]],.018)
  }
  for (let i=0;i<2;i++) {
    const y=-.74-i*.05
    tube(dark,[[i*1.25-.53,-.726,1.58],[i*1.25-.32,y,1.59],[.86,y,1.59],[1.19,y,1.25],[1.28+i*.16,-.6,1.18]],.015)
  }
  for (const x of [-.36,.26,.84]) box(enamel,[x,-.755,1.59],[.035,.134,.065],0)
  for (const x of [1.19,1.41,1.63]) {
    cyl(copper,[x,-.606,1.18],.046,.057,undefined,.046,6)
  }
}

// Build a single shared set after arrival. A wider exit threshold prevents
// repeated switching as the observer crosses the detail boundary.
export function nearEquipment(view) {
  if (!view.yard || view.tween || view.arriving) return
  if (!view.mounts) {
    view.mounts = view.root.children.filter(g=>g.userData.fittingPose).map(group=>{
      const local = new T.Matrix4().fromArray(group.userData.fittingPose)
      const center = new T.Vector3().setFromMatrixPosition(local).add(group.position)
      return {group,local,center}
    })
  }
  for (const item of view.mounts) {
    const radius = (view.ratio < 1 ? 4.6 : 6.4) + (item.mesh?.visible ? .8 : 0)
    const near = item.group.visible && item.center.distanceToSquared(view.camera.position)<radius*radius
    if (near && !item.mesh && !view.fittings && !view.cancelFittings) {
      prepareFittings(view)
    }
    if (near && !item.mesh && view.fittings) {
      item.mesh = view.fittings.clone()
      item.mesh.applyMatrix4(item.local)
      item.mesh.traverse(m=>{ if (m.isMesh) m.receiveShadow=true })
      item.group.add(item.mesh)
    }
    if (item.mesh) item.mesh.visible = near
  }
}

// Spread assembly and vertex-buffer merging over separate idle slots. The
// shared model is published only once all batches are complete.
function prepareFittings(view) {
  let prototype, jobs
  function step() {
    view.cancelFittings=null
    if (view.stopped || !view.yard) return
    if (!jobs) {
      prototype=assembly(kit=>{
        kit.part('散热器及箱体附件','',[0,0,0])
        fasteners(kit)
        fanHardware(kit)
      },true).children[0]
      jobs=batchGroup(prototype)
    }
    const end=performance.now()+2
    do {
      if (jobs.next().done) {
        view.fittings=prototype
        if (view.assets) fitButton(view)
        view.invalidate()
        return
      }
    } while (performance.now()<end)
    view.cancelFittings=idle(step)
  }
  view.cancelFittings=idle(step)
}
