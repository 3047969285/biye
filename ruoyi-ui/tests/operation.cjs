const { test } = require('node:test')
const assert = require('node:assert/strict')
const { registerHooks } = require('node:module')

function state(root) {
  root.updateMatrixWorld()
  const result = []
  root.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return
    const { emissive, color, roughness } = mesh.material
    result.push(...mesh.matrixWorld.elements, ...mesh.instanceMatrix.array, emissive.getHex(), color.getHex(), roughness)
    result.push(...(mesh.instanceColor ? mesh.instanceColor.array : Array(mesh.count * 3).fill(1)))
  })
  assert.ok(result.every(Number.isFinite))
  return result
}

function checkHub(root) {
  const blades = root.children.filter((group) => group.name.startsWith('叶片'))
  assert.equal(blades.length, 3)
  for (const blade of blades) {
    const m = blade.matrixWorld.elements
    assert.ok(Math.abs(m[4] * 1.58 + m[12]) < 1e-6)
    assert.ok(Math.abs(m[5] * 1.58 + m[13] - 1.58) < 1e-6)
    assert.notEqual(blade.rotation.z, 0)
  }
}

function resolveScene(t) {
  // Node 原生加载 Vue 工程中省略扩展名的局部依赖。
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (context.parentURL?.includes('/src/gridAtlas/') && name.startsWith('./') && !require('node:path').extname(name)) {
        name += '.js'
      }
      return next(name, context)
    }
  })
  t.after(() => hooks.deregister())
}

test('各设备预览可重复运行并精确复位，叶片旋转不偏心', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const { builders } = require('../src/gridAtlas/yard.js')
  const { assembly } = require('../src/gridAtlas/kit.js')
  const { preview, stopPreview } = require('../src/gridAtlas/dynamics.js')
  for (const [previewKind, make] of Object.entries(builders)) {
    const root = assembly(make)
    const view = { root, previewKind }
    const initial = state(root)
    for (let i = 0; i < 3; i++) {
      preview(view, 0.37)
      preview(view, 2.42)
      assert.notDeepEqual(state(root), initial, previewKind)
      if (previewKind === 'wind') checkHub(root)
      stopPreview(view)
      const result = state(root)
      assert.equal(result.length, initial.length)
      assert.ok(result.every((v, j) => Math.abs(v - initial[j]) < 1e-6), previewKind)
    }
  }
})

test('整站分路切换保持独立，半程反选可恢复，静态模式直接到指定位置', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const { yard } = require('../src/gridAtlas/yard.js')
  const { yardMotion } = require('../src/gridAtlas/yardMotion.js')
  const root = yard()
  const initial = state(root)
  const supply = [{ value: 1 }, { value: 1 }]
  const circuits = supply.map((energized) => ({ material: { uniforms: { energized } } }))
  const motion = yardMotion(root, circuits, false)
  const blades = root.children.filter((g) => g.userData.type === 'disconnect')
  const arm = blades.map((g) => g.getObjectByName('隔离刀闸').children[1])
  const pose = (i) => Array.from(arm[i].instanceMatrix.array)
  const closed = pose(0)
  let elapsed = 0
  function advance(count) {
    for (let i = 0; i < count; i++) {
      elapsed += 0.05
      motion.advance(elapsed)
    }
  }
  motion.select(1)
  advance(12)
  assert.deepEqual(supply.map((s) => s.value), [1, 0])
  assert.deepEqual(pose(1), closed)
  advance(11)
  assert.notDeepEqual(pose(1), closed)
  assert.deepEqual(pose(0), closed)
  motion.select(2)
  advance(46)
  assert.deepEqual(supply.map((s) => s.value), [0, 1])
  assert.deepEqual(pose(1), closed)
  assert.notDeepEqual(pose(0), closed)
  motion.restore()
  assert.ok(state(root).every((value, i) => value === initial[i]))
  const still = yardMotion(root, circuits, true)
  still.select(1)
  assert.deepEqual(supply.map((s) => s.value), [1, 0])
  assert.notDeepEqual(pose(1), closed)
  still.restore()
  assert.ok(state(root).every((value, i) => value === initial[i]))
})

test('三维地图转动、俯仰和复位后标记仍对齐抬升的省份', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const T = require('three')
  const { mapCamera } = require('../src/gridAtlas/mapCamera.js')
  const { national, tilt } = require('../src/gridAtlas/geography')
  const index = national.findIndex((area) => area.name === '山东省')
  let tick, marker
  global.window = { matchMedia: () => ({ matches: true }) }
  global.requestAnimationFrame = (callback) => {
    tick = callback
    return 1
  }
  t.after(() => {
    delete global.window
    delete global.requestAnimationFrame
  })
  const group = new T.Group()
  for (const area of national) {
    const plate = new T.Group()
    plate.userData = { point: area.point, lift: area === national[index] ? 26 : 0 }
    group.add(plate)
  }
  const camera = new T.OrthographicCamera(-380, 380, 318, -332, 1, 2000)
  camera.position.z = 1000
  camera.updateMatrixWorld()
  const svg = {
    querySelector: () => ({ setAttribute() {} }),
    querySelectorAll: () => [{ dataset: { index }, setAttribute(key, value) {
      marker = value.slice(10, -1).split(' ').map(Number)
    } }]
  }
  const motion = mapCamera({ group, camera, svg, draw: () => group.updateMatrixWorld() })
  motion.enter(national)
  function check() {
    tick(performance.now())
    const [x, y] = national[index].point
    const pin = new T.Vector3(x - 380, (318 - y) / Math.cos(tilt), 0)
    pin.applyMatrix4(group.children[index].matrixWorld).project(camera)
    assert.ok(Math.abs(marker[0] - (pin.x + 1) * 380) < 1e-6)
    assert.ok(Math.abs(marker[1] - (1 - pin.y) * 325) < 1e-6)
  }
  check()
  const initial = marker
  for (let i = 0; i < 15; i++) {
    motion.rotate(0.072, i < 6 ? 0.08 : -0.076)
    check()
  }
  const before = marker
  const pose = motion.orientation()
  motion.enter(national, pose)
  check()
  assert.ok(Math.hypot(marker[0] - before[0], marker[1] - before[1]) < 1e-6)
  motion.reset()
  check()
  assert.ok(Math.hypot(marker[0] - initial[0], marker[1] - initial[1]) < 1e-6)
  group.children[index].userData.altitude = 12
  motion.rotate(.14, -.08)
  tick(performance.now())
  motion.approach(national[index].point)
  tick(performance.now())
  assert.ok(Math.hypot(marker[0] - 380, marker[1] - 325) < 1e-6, '镜头以地形上的抬升标记为中心')
})

test('三维地图缓存的取景轮廓与全国完整边界在各方向的极值一致', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const { outline } = require('../src/gridAtlas/mapBounds.js')
  const { national, tilt } = require('../src/gridAtlas/geography')
  const cosine = Math.cos(tilt)
  const hull = outline(national, cosine)
  const full = []
  for (const area of national) {
    for (const [ring] of area.rings) {
      for (const [x, y] of ring) full.push(x - 380, (318 - y) / cosine)
    }
  }
  assert.strictEqual(outline(national, cosine), hull)
  assert.ok(hull.length > 0 && hull.length < full.length)
  function extreme(points, angle) {
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    let max = -Infinity
    for (let i = 0; i < points.length; i += 2) {
      max = Math.max(max, points[i] * dx + points[i + 1] * dy)
    }
    return max
  }
  for (let degree = 0; degree < 360; degree += 10) {
    const angle = degree * Math.PI / 180
    assert.ok(Math.abs(extreme(hull, angle) - extreme(full, angle)) < 1e-6)
  }
})

test('高程采样的反投影与所有省级中心点的经纬度一致', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { national, tilt, division } = require('../src/gridAtlas/geography')
  const { pixel } = require('../src/gridAtlas/terrain.js')
  for (const {name, point, projection} of national) {
    if (!name) continue
    const p = division(name).properties
    const [lon,lat] = p.centroid || p.center
    const [u,v] = pixel(projection,point[0]-380,(318-point[1])/Math.cos(tilt))
    const x = (lon+180)/360*8192-22*256
    const y = (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*4096-10*256
    assert.ok(Math.hypot(u-x,v-y)<.1,name)
  }
})

test('线路演示只连接有设备的区域，告警只点亮目标入线', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { corridors } = require('../src/gridAtlas/network.js')
  const areas = ['甲','乙','丙','丁'].map((name,index)=>({name,point:[index*10,1]}))
  const totals = {甲:1,丙:2,丁:1}
  for(const target of ['甲','丙','丁','乙','']){
    const lines = corridors(areas,totals,target)
    assert.equal(lines.length,2)
    assert.equal(lines.filter(l=>l.alarm).length,totals[target]?1:0)
    for(const line of lines){
      assert.ok(line.from!==1 && line.to!==1 && line.from!==line.to)
      assert.equal(line.alarm,areas[line.to].name===target)
    }
  }
  assert.deepEqual(corridors(areas,{甲:1},'甲'),[])
})

test('连续慢帧触发降档，后台暂停不计入，稳定后缓慢恢复分辨率', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { quality } = require('../src/gridAtlas/resolution.js')
  const sample=quality(2)
  let now=0
  sample(now)
  function run(count,ms){
    const levels=[]
    for(let i=0;i<count;i++){
      now+=ms
      const ratio=sample(now)
      if(ratio) levels.push(ratio)
    }
    return levels
  }
  assert.deepEqual(run(90,1000),[])
  assert.deepEqual(run(45,32),[1.6])
  assert.deepEqual(run(179,16),[])
  assert.deepEqual(run(1,16),[1.75])
  assert.equal(run(900,32).at(-1),.8)
})

test('站内仿真只响应告警中明确的单路标识', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { circuitOf } = require('../src/gridAtlas/network.js')
  assert.equal(circuitOf(null),0)
  assert.equal(circuitOf({alertType:'主变压器 01'}),0)
  assert.equal(circuitOf({alertType:'Ⅰ路过流'}),1)
  assert.equal(circuitOf({alertType:'Ⅱ路过流'}),2)
  assert.equal(circuitOf({alertType:'Ⅰ路与Ⅱ路告警'}),0)
})

test('降档保留部件编号和几何原件，恢复时释放轻量网格', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { detail } = require('../src/gridAtlas/detail.js')
  const { assembly } = require('../src/gridAtlas/kit.js')
  const { builders } = require('../src/gridAtlas/yard.js')
  const root = assembly(builders.transformer)
  const meshes = root.children.flatMap(g => g.children)
  const before = meshes.map(m => m.geometry)
  detail(root, true)
  const reduced = new Set(meshes.filter((m,i) => m.geometry !== before[i]).map(m => m.geometry))
  assert.ok(reduced.size)
  let freed = 0
  for (const geo of reduced) geo.addEventListener('dispose', () => freed++)
  detail(root, false)
  assert.equal(freed, reduced.size)
  assert.ok(root.children.flatMap(g => g.children).every((m,i) => m === meshes[i] && m.geometry === before[i]))
})

test('空闲时分批装配场站，中途进入与同步装配保持一致', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { prepareYard, yard } = require('../src/gridAtlas/yard.js')
  const previous = global.window
  const tasks = new Set()
  global.window = {
    requestIdleCallback(fn) { tasks.add(fn); return fn },
    cancelIdleCallback(fn) { tasks.delete(fn) }
  }
  t.after(() => { global.window = previous })
  const prep = prepareYard()
  for (let i=0;i<4;i++) {
    const job = Array.from(tasks)[0]
    tasks.delete(job)
    job({timeRemaining:()=>12})
  }
  const station = prep.take()
  assert.equal(tasks.size,0)
  assert.deepEqual(state(station), state(yard()))
})

test('地图下钻的设备预装配与同步装配几何、拾取顺序一致，提前进入可接管', {skip:!registerHooks},t=>{
  resolveScene(t)
  const { assembly, prepareAssembly } = require('../src/gridAtlas/kit.js')
  const { builders } = require('../src/gridAtlas/yard.js')
  const frames = new Set()
  global.requestAnimationFrame = fn => { frames.add(fn); return fn }
  global.cancelAnimationFrame = fn => frames.delete(fn)
  t.after(()=>{ delete global.requestAnimationFrame; delete global.cancelAnimationFrame })
  const faces = root => root.children.map(g=>[g.name,g.children.map(m=>{
    m.geometry.computeBoundingBox()
    return [m.name,m.count,m.geometry.attributes.position.count,m.geometry.boundingBox]
  })])
  for (const build of Object.values(builders)) {
    const pending = prepareAssembly(build)
    const job = [...frames][0]
    frames.delete(job)
    job()
    const model = pending.take()
    const expected = assembly(build)
    assert.deepEqual(faces(model),faces(expected))
    assert.deepEqual(state(model),state(expected))
    assert.equal(frames.size,0)
  }
})

test('无空闲回调时仍可逐帧预热场站并取消预加载', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {prepareYard}=require('../src/gridAtlas/yard.js')
  const old=global.window
  const tasks=new Set()
  global.window={requestAnimationFrame(fn){tasks.add(fn);return fn},cancelAnimationFrame(fn){tasks.delete(fn)}}
  t.after(()=>{global.window=old})
  const cancelled=prepareYard()
  cancelled.cancel()
  assert.equal(tasks.size,0)
  let completed
  const pending=prepareYard(root=>{completed=root})
  for(let i=0;i<100 && tasks.size;i++){
    const step=Array.from(tasks)[0]
    tasks.delete(step)
    step()
  }
  assert.ok(completed)
  assert.equal(pending.take(),completed)
  assert.equal(tasks.size,0)
})

test('尺寸变化只在绘制帧清空缓冲，下一帧不重复清空', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {draw}=require('../src/gridAtlas/motion.js')
  const calls=[]
  const view={ratio:1,resize:{w:1040,h:733},renderer:{
    setDrawingBufferSize:(...args)=>calls.push(args),render:()=>calls.push('paint')
  }}
  draw(view)
  draw(view)
  assert.deepEqual(calls,[[1040,733,1],'paint','paint'])
})

test('4K 场站限制像素量，小窗口保留原始密度，降档后继续减负', () => {
  const { bufferRatio } = require('../src/gridAtlas/resolution.js')
  assert.equal(bufferRatio(1040, 733, 2), 2)
  const max = bufferRatio(2765, 1971, 1)
  assert.ok(Math.floor(2765*max)*Math.floor(1971*max) <= 4000000)
  assert.ok(bufferRatio(2765, 1971, .8) < max)
  assert.equal(bufferRatio(922, 573, .8), .8)
})

test('开场隐藏和显示通知同批送达时，画布继续绘制', {skip: !registerHooks}, t => {
  resolveScene(t)
  const { navigation } = require('../src/gridAtlas/motion.js')
  const saved = {}
  let notify, frames = 0
  const target = { addEventListener() {}, removeEventListener() {} }
  const mocks = {
    window: {matchMedia: () => ({matches:false})},
    document: target,
    requestAnimationFrame() { return ++frames },
    cancelAnimationFrame() {},
    IntersectionObserver: class {
      constructor(fn) { notify = fn }
      observe() {}
      disconnect() {}
    }
  }
  for (const name of Object.keys(mocks)) {
    saved[name] = global[name]
    global[name] = mocks[name]
  }
  t.after(() => {
    for (const name of Object.keys(saved)) {
      if (saved[name] === undefined) delete global[name]
      else global[name] = saved[name]
    }
  })
  const view = {canvas:target, controls:{...target}, renderer:{getPixelRatio:()=>1}}
  navigation(view)
  notify([{isIntersecting:false},{isIntersecting:true}])
  view.invalidate()
  assert.equal(frames,1)
  view.stop()
})

test('分批构建场地保留同步版的构件、矩阵、材质和拾取顺序', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { compactParts, assembly } = require('../src/gridAtlas/kit.js')
  const { grounds } = require('../src/gridAtlas/grounds.js')
  const parts = compactParts(grounds)
  let item = parts.next(), slices = 0
  while (!item.done) {
    slices++
    item = parts.next()
  }
  const expected = assembly(grounds, true)
  const labels = root => root.children.flatMap(group => group.children.map(mesh => mesh.name))
  assert.ok(slices > 1)
  assert.deepEqual(labels(item.value), labels(expected))
  assert.deepEqual(state(item.value), state(expected))
})

test('场站重入复用潮流几何，退出仿真只释放临时材质', {skip: !registerHooks}, t => {
  resolveScene(t)
  const T = require('three')
  const { flow, conductor } = require('../src/gridAtlas/flow.js')
  const { bays } = require('../src/gridAtlas/routes.js')
  const { yard } = require('../src/gridAtlas/yard.js')
  const old = global.window
  global.window = {matchMedia: () => ({matches:false})}
  t.after(() => { global.window = old })
  const view = {root:yard(), scene:new T.Scene(), lines:bays.map(conductor), invalidate() {}}
  let disposed = 0
  for (const line of view.lines) line.addEventListener('dispose', () => disposed++)
  for (let i=0; i<4; i++) {
    const advance = flow(view)
    advance(.1)
    assert.equal(view.scene.children.length, bays.length)
    view.scene.children.forEach((mesh,j) => assert.equal(mesh.geometry,view.lines[j]))
    view.restore()
    assert.equal(view.scene.children.length, 0)
    assert.equal(disposed, 0)
  }
  view.lines.forEach(line => line.dispose())
  assert.equal(disposed,bays.length)
})

test('镜头在掉帧、后台恢复和早到帧时连续推进，正常刷新率下按时到达', {skip: !registerHooks}, t => {
  resolveScene(t)
  const { progress } = require('../src/gridAtlas/motion.js')
  const camera = {time:100, duration:800}
  assert.equal(progress(camera, 95), 0)
  assert.equal(progress(camera, 116), .02)
  const resumed = progress(camera, 60116)
  assert.ok(resumed > .02 && resumed < .063)
  assert.equal(progress(camera, 60116), resumed)
  for (const hz of [60, 90, 120]) {
    const tween = {time:0}
    for (let frame = 1; frame / hz < .72; frame++) {
      const time = frame * 1000 / hz
      assert.ok(Math.abs(progress(tween, time) - time / 720) < 1e-8)
    }
    assert.equal(progress(tween, 721), 1)
  }
})

test('瓷釉、烤漆和金属使用独立材质，简化场景跳过微纹理', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const { assembly, enamel, porcelain, silver, ice } = require('../src/gridAtlas/kit.js')
  const { industrialFinish } = require('../src/gridAtlas/surface.js')
  for (const compact of [false, true]) {
    const root = assembly(({ part, box }) => {
      part('试样', '', [0, 0, 0])
      ;[enamel, porcelain, silver, ice].forEach((c, i) => box(c, [i, 0, 0], [1, 1, 1]))
    }, compact)
    const materials = new Map()
    root.traverse(m => {
      if (m.isMesh) materials.set(m.material.color.getHex(), m.material)
    })
    assert.ok(materials.get(porcelain).clearcoat > 0)
    assert.ok(materials.get(silver).metalness > materials.get(enamel).metalness)
    assert.ok(materials.get(ice).roughness > materials.get(porcelain).roughness)
    for (const color of [silver, enamel]) assert.equal(materials.get(color).onBeforeCompile === industrialFinish, !compact)
  }
})

test('同型设备按回路定位，回路不明或三相歧义时保留场站视角', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { stationAnchor } = require('../src/gridAtlas/yard.js')
  const { bays } = require('../src/gridAtlas/routes.js')
  for (const type of ['transformer', 'breaker', 'disconnect']) {
    assert.equal(stationAnchor(type, 0), null)
    assert.equal(stationAnchor(type, 1).x, bays[0])
    assert.equal(stationAnchor(type, 2).x, bays[1])
  }
  assert.equal(stationAnchor('arrester', 1), null)
  assert.equal(stationAnchor('solar', 0), null)
  assert.equal(stationAnchor('unknown', 0), null)
})

test('室外地形保持站坪平整，双回三相进线与场站接线点吻合', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { landscape } = require('../src/gridAtlas/landscape.js')
  const { elevation } = require('../src/gridAtlas/valley.js')
  const { bays, phases, span } = require('../src/gridAtlas/routes.js')
  const root = landscape()
  assert.ok(root.getObjectByName('远景林带').isInstancedMesh)
  assert.ok(root.getObjectByName('进线走廊').isInstancedMesh)
  assert.ok(root.getObjectByName('山谷地形').geometry.attributes.position.count < 30000)
  for (const x of [-10,0,10]) for (const z of [-9,0,7]) assert.equal(elevation(x,z), -.124)
  const lines = root.children.find(m => m.isLineSegments).geometry.attributes.position
  let index = 0
  for (const x of bays) for (const phase of phases) {
    const start = span(x,phase)[0][0]
    assert.ok(Math.abs(lines.getX(index)-start[0]) < .00001)
    assert.ok(Math.abs(lines.getY(index)-start[1]) < .00001)
    assert.ok(Math.abs(lines.getZ(index)-start[2]) < .00001)
    index += lines.count/6
  }
})

test('站内绑定按设备类型、回路和相别唯一匹配，过滤失效或重复的本机数据', {skip:!registerHooks}, t=>{
  resolveScene(t)
  const { slots, nearest, assigned } = require('../src/gridAtlas/placements.js')
  const { stationAnchor } = require('../src/gridAtlas/yard.js')
  assert.equal(new Set(slots.map(s=>s.id)).size, slots.length)
  for (const s of slots) {
    const p = stationAnchor(s.type,0,s.id)
    assert.equal(nearest(s.type,p),s.id)
  }
  const [one,two]=slots.filter(s=>s.type==='transformer')
  const devices=['a','b','c'].map(deviceId=>({deviceId,kind:deviceId==='c'?'breaker':'transformer'}))
  const map=assigned(devices,[null,['missing',two.id],['a',two.id],['a',one.id],['b',two.id],['c',one.id]],d=>d.kind)
  assert.deepEqual([...map],[['a',two.id]])
  assert.equal(stationAnchor('breaker',1,one.id),null)
  assert.equal(stationAnchor('transformer',1,two.id).x,two.x)
})

test('采样新鲜度与设备运行标识独立于告警、仿真和零转速', async () => {
  const { sampleState } = await import('../src/gridAtlas/sampleState.js')
  const row = { observed:1000, status:1, age:120, rpm:0 }
  assert.equal(sampleState(row).rpm,0)
  assert.equal(sampleState(row).active,true)
  assert.equal(sampleState({...row,age:121}).label,'历史采样')
  assert.equal(sampleState({...row,age:-1}).label,'历史采样')
  assert.equal(sampleState({...row,status:4}).active,false)
  assert.equal(sampleState({...row,status:2}).label,'警告')
  assert.equal(sampleState({...row,status:3}).label,'故障')
  assert.equal(sampleState(row,true).label,'连接中断')
  assert.equal(sampleState({}).label,'无采样')
})

test('三维机位状态用同一批次渲染并释放失效位置', async t => {
  resolveScene(t)
  const { signals } = await import('../src/gridAtlas/atmosphere.js')
  const { Scene } = await import('three')
  const view = {yard:true,root:{},scene:new Scene(),invalidate(){}}
  const first = {slot:'transformer/2//',color:0xff0011}
  signals(view,[first,{...first,slot:'missing'}])
  const mesh = view.lights
  assert.equal(mesh.count,1)
  assert.ok(Math.abs(mesh.instanceMatrix.array[12]-1.3)<1e-6)
  signals(view,[])
  assert.equal(mesh.count,0)
  signals(view,[first])
  assert.equal(view.lights,mesh)
})

test('机位可独立替换，坐标按台座底面居中且不改变邻机', {skip:!registerHooks},t => {
  resolveScene(t)
  const T = require('three')
  const { yard } = require('../src/gridAtlas/yard.js')
  const { fitToSlot } = require('../src/gridAtlas/stationAssets.js')
  const { slots } = require('../src/gridAtlas/placements.js')
  const station = yard()
  const models = new Map(station.children.map(g => [g.userData.slot,g]))
  for (const slot of slots) assert.ok(models.has(slot.id))
  const original = models.get('transformer/2//')
  const adjacent = models.get('transformer/1//')
  const box = object => new T.Box3().setFromObject(object)
  const before = box(adjacent)
  const root = new T.Mesh(new T.BoxGeometry(45,13,20))
  root.position.set(100,90,-20)
  fitToSlot({root,bounds:box(root)},original)
  assert.ok(Math.abs(box(root).min.y-box(original).min.y)<1e-6)
  assert.ok(Math.abs(box(root).getCenter(new T.Vector3()).x-box(original).getCenter(new T.Vector3()).x)<1e-6)
  assert.ok(before.equals(box(adjacent)))
  assert.throws(()=>fitToSlot({root,bounds:box(new T.Mesh(new T.PlaneGeometry()))},original))
})

test('工程模型可按实体独显，反复拆装不累积位移', {skip:!registerHooks},t => {
  resolveScene(t)
  const {geometry,expansion} = require('../src/gridAtlas/cad.js')
  const parts = [0,2].map(z => ({position:new Float32Array([0,0,z,1,0,z,1,1,z]),name:'层'+z}))
  const root = geometry({parts,skipped:0})
  const update = expansion(root)
  update(1,-1)
  const [first,second] = root.children
  assert.ok(first.position.z < 0 && second.position.z > 0)
  const offset = first.position.clone()
  update(1,1)
  assert.ok(first.position.equals(offset))
  assert.ok(!first.visible && second.visible)
  update(0,-1)
  assert.ok(first.visible && first.position.length()<1e-8 && second.position.length()<1e-8)
})

test('按中国标准时间切换，天气仅采用本场站新鲜且未超前的最近记录',async () => {
  const {conditions} = await import('../src/gridAtlas/climate.js')
  const rows = [{clock:0,weather:'小雨',weatherAge:240},{weather:'晴天',weatherAge:500},{weather:'雪',weatherAge:-1}]
  const result = conditions(rows,false,0)
  assert.equal(result.minute,480)
  assert.equal(result.weather,'小雨')
  assert.equal(result.wet,true)
  assert.equal(conditions(rows,true).weather,'')
  assert.equal(conditions([{weather:'大雨',weatherAge:3601}]).weather,'')
  assert.equal(conditions([{weather:'多云',weatherAge:0}]).cloud,.55)
})

test('场站夜灯随环境淡入，白天熄灭，植被使用共享纹理与批量几何', {skip:!registerHooks},t => {
  resolveScene(t)
  const { landscape } = require('../src/gridAtlas/landscape.js')
  const scene = landscape()
  const lamps = scene.getObjectByName('场站照明')
  const lights = lamps.children.filter(m => m.isPointLight)
  assert.equal(lights.length,4)
  assert.ok(lights.every(l => l.intensity === 0))
  lamps.setLevel(.5)
  assert.ok(lights.every(l => l.intensity === l.userData.power*.5))
  lamps.setLevel(0)
  assert.ok(lights.every(l => l.intensity === 0))
  assert.equal(scene.getObjectByName('近景植被').material,scene.getObjectByName('远景林带').material)
  assert.ok(scene.getObjectByName('路肩草丛').isInstancedMesh)
})

test('巡检沿检修路平移，保留视线并在退出时清除惯性', { skip: !registerHooks }, (t) => {
  resolveScene(t)
  const {roadPose, roadMode, stepRoad, bindRoad} = require('../src/gridAtlas/roadView.js')
  const pose = roadPose(1)
  const position = pose.center.clone().addScaledVector(pose.dir,pose.distance)
  const view = {yard:true, camera:{position}, controls:{target:pose.center}, canvas:new EventTarget(), invalidate() {}}
  const stop = bindRoad(view)
  roadMode(view,true)
  assert.equal(view.controls.enabled,false)
  const wheel = deltaY => view.canvas.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}),{deltaY}))
  assert.equal(wheel(100000),false)
  const direction = position.clone().sub(view.controls.target)
  for (let i=0;i<120;i++) stepRoad(view,i*16,()=>false)
  assert.equal(view.walk,null)
  assert.ok(position.x>3.32 && position.x<=3.46, "打开的门扇应阻挡横向移动")
  assert.ok(position.clone().sub(view.controls.target).distanceTo(direction)<1e-10)
  wheel(-100000)
  stepRoad(view,2000,()=>true)
  assert.ok(position.x>=-8.18 && position.x< -8.08, "不能穿过围栏转角摄像杆")
  assert.ok(Math.abs(position.z-5.4)<1e-10)
  wheel(120)
  roadMode(view,false)
  assert.equal(view.controls.enabled,true)
  assert.equal(view.walk,null)
  assert.equal(wheel(120),true)
  stop()
  roadMode(view,true)
  assert.equal(wheel(120),true)
})

test('自由巡检按镜头朝向移动，碰到围堰贴边滑行，失焦停止', { skip: !registerHooks }, t => {
  resolveScene(t)
  const { Vector3 } = require('three')
  const { bindRoad, roadMode, stepRoad } = require('../src/gridAtlas/roadView.js')
  const { slide, clearPath } = require('../src/gridAtlas/walk.js')
  const p = new Vector3(-3.3,.96,5.4)
  const view = {yard:true,canvas:new EventTarget(),camera:{position:p},
    controls:{target:new Vector3(-3.3,1.5,2.5)},invalidate(){}}
  const stop = bindRoad(view)
  roadMode(view,true)
  const press = code => view.canvas.dispatchEvent(Object.assign(new Event('keydown'),{code}))
  press('KeyW')
  for (let i=0;i<100;i++) stepRoad(view,i*16,()=>false)
  assert.ok(p.z>=4.23 && p.z<4.27)
  press('KeyA')
  for (let i=100;i<190;i++) stepRoad(view,i*16,()=>false)
  assert.ok(p.x< -4.5 && clearPath(p.x,p.z))
  view.canvas.dispatchEvent(new Event('blur'))
  assert.equal(stepRoad(view,4000,()=>false),false)
  slide(view,-1.6,0)
  slide(view,0,-30)
  assert.ok(p.z< -5.7 && p.z>=-5.8)
  assert.ok(Math.abs(view.controls.target.z-p.z+2.9)<1e-10)
  assert.equal(p.y,.96)
  assert.equal(clearPath(7,-3),false)
  assert.equal(clearPath(3.76,5.55),false)
  for (const [dx,dz] of [[10.7,0],[0,10.5],[-10.7,0]]) {
    slide(view,dx,dz)
    assert.ok(clearPath(p.x,p.z))
  }
  assert.ok(p.x< -5.6 && p.z>4.6)
  stop()
})

test('巡检远近切换保留主变机位，复用附件，隐藏被替换的模型', {skip:!registerHooks}, t=>{
  resolveScene(t)
  const {yard} = require('../src/gridAtlas/yard.js')
  const {nearEquipment} = require('../src/gridAtlas/closeFittings.js')
  const {Vector3} = require('three')
  const jobs = []
  const before = global.window
  global.window={requestAnimationFrame:fn=>jobs.push(fn)}
  t.after(()=>{global.window=before})
  const view={yard:true,root:yard(),camera:{position:new Vector3(-1,1,5)},ratio:1,invalidate(){}}
  nearEquipment(view)
  assert.equal(jobs.length,1)
  while (jobs.length) jobs.shift()()
  nearEquipment(view)
  const [a,b]=view.mounts
  assert.ok(a.mesh.visible && b.mesh.visible)
  assert.equal(a.mesh.children[0].geometry,b.mesh.children[0].geometry)
  a.group.visible=false
  nearEquipment(view)
  assert.ok(!a.mesh.visible && b.mesh.visible)
  view.camera.position.y=18
  nearEquipment(view)
  assert.equal(b.mesh.visible,false)
  assert.equal(jobs.length,0)
})

test('实景植被与控制箱模型可离线装载、拆解和复位，主变遮蔽场含明暗变化', {skip:!registerHooks},async t=>{
  resolveScene(t)
  const {readFileSync}=require('node:fs')
  const {join}=require('node:path')
  const {preview}=require('../src/gridAtlas/assetPreview.js')
  const read=name=>readFileSync(join(__dirname,'../public/atlas',name))
  for (const [name,count] of [['control-panel',31],['pushbutton',1],['shrub',2]]) {
    const asset=await preview(Uint8Array.from(read(name+'.glb')).buffer)
    assert.equal(asset.components.length,count)
    assert.ok(!asset.bounds.isEmpty())
    const positions=asset.root.children.map(n=>n.position.clone())
    asset.expand(.78,-1)
    if (count===31) {
      assert.ok(asset.root.children.some((n,i)=>!n.position.equals(positions[i])))
      assert.equal(asset.components.filter(n=>n.startsWith('微型断路器')).length,10)
    }
    asset.expand(0,0)
    assert.equal(asset.root.children.filter(n=>n.visible).length,1)
    asset.expand(0,-1)
    assert.ok(asset.root.children.every((n,i)=>n.visible&&n.position.equals(positions[i])))
    asset.dispose()
  }
  const field=read('transformer.ao')
  assert.equal(field.length,64**3)
  assert.ok(field.some(n=>n<80) && field.some(n=>n>240))
})

test('静态合批保留实例坐标、非等比缩放后的法线、颜色和三角形索引', { skip: !registerHooks }, t => {
  resolveScene(t)
  const T = require('three')
  const { combineStatic } = require('../src/gridAtlas/yardBatch.js')
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([1,0,0, 0,1,0, 0,0,1], 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(Array(9).fill(1 / Math.sqrt(3)), 3))
  geometry.setIndex([2,0,1])
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({ color: 0xff0000 }), 2)
  mesh.setMatrixAt(1, new T.Matrix4().makeScale(2,1,1).setPosition(5,0,0))
  const merged = combineStatic([mesh]).next().value
  assert.deepEqual([...merged.index.array], [2,0,1,5,3,4])
  const { position, normal, color } = merged.attributes
  assert.equal(position.getX(0), 1)
  assert.equal(position.getX(3), 7)
  assert.ok(Math.abs(normal.getX(3) - 1 / 3) < 1e-6)
  assert.equal(color.getX(3), 1)
  assert.equal(color.getY(3), 0)
})

test('直接进站和预加载共用天际线贴图，林下阴影与树根对齐', {skip:!registerHooks},t=>{
  resolveScene(t)
  const { landscape }=require('../src/gridAtlas/landscape.js')
  const { valley }=require('../src/gridAtlas/valley.js')
  const { Matrix4 }=require('three')
  for (const low of [false,true]) {
    const root=landscape(!low,low)
    if (low) valley(root,low)
    const ground=root.getObjectByName('山谷地形').material
    const sky=root.getObjectByName('自然天光').material
    for (const key of ['panorama','photoReady','cloud']) {
      assert.ok(ground.uniforms[key])
      assert.equal(ground.uniforms[key],sky.uniforms[key])
    }
    const shade=ground.uniforms.groundShade.value
    const { width,data }=shade.image
    assert.equal(width,low ? 512 : 1024)
    const trees=root.getObjectByName('远景林带')
    const pose=new Matrix4()
    trees.getMatrixAt(0,pose)
    const pixel=axis=>Math.floor((pose.elements[axis]/144+.5)*width)
    assert.ok(data[4*(pixel(14)*width+pixel(12))]>0)
    assert.equal(data[4*(width*width/2+width/2)],0)
    let released=false
    shade.addEventListener('dispose',()=>{released=true})
    ground.dispose()
    assert.ok(released)
  }
})

test('实景植被和树根共用世界坐标，昼夜变换只影响光照', {skip:!registerHooks},async t=>{
  resolveScene(t)
  const { readFileSync }=require('node:fs')
  const { join }=require('node:path')
  const { Texture }=require('three')
  const { preview }=require('../src/gridAtlas/assetPreview.js')
  const { landscape }=require('../src/gridAtlas/landscape.js')
  const { plantVerge }=require('../src/gridAtlas/verge.js')
  const bytes=readFileSync(join(__dirname,'../public/atlas/verge.glb'))
  for (const economy of [false,true]) {
    const scene=landscape(true,economy)
    const asset=await preview(Uint8Array.from(bytes).buffer)
    plantVerge(scene,asset.root,new Texture(),new Texture(),{shadows:!economy})
    const wood=scene.getObjectByName('实景枝干')
    const leaves=scene.getObjectByName('实景树冠')
    const grass=scene.getObjectByName('实景草簇')
    const fallback=scene.getObjectByName('近景植被')
    const sky=scene.getObjectByName('自然天光').material.uniforms
    assert.equal(leaves.castShadow,!economy)
    assert.equal(wood.castShadow,!economy)
    assert.equal(Boolean(leaves.customDepthMaterial),!economy)
    if(!economy){
      const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <alphatest_fragment>'}
      leaves.customDepthMaterial.onBeforeCompile(shader)
      assert.equal(shader.uniforms.windTime,leaves.material.uniforms.windTime)
      assert.equal(shader.uniforms.atlas,leaves.material.uniforms.atlas)
      let released=false
      leaves.customDepthMaterial.addEventListener('dispose',()=>{released=true})
      leaves.material.dispose()
      assert.ok(released)
    }
    assert.equal(fallback.visible,false)
    assert.equal(scene.getObjectByName('路肩草丛').visible,false)
    assert.deepEqual(wood.instanceMatrix.array,leaves.instanceMatrix.array)
    assert.equal(wood.count,scene.getObjectByName('树干').count)
    assert.equal(grass.count,scene.getObjectByName('路肩草丛').count)
    for (let i=0;i<wood.count;i++) {
      const k=i*16
      assert.deepEqual(wood.instanceMatrix.array.slice(i*16+12,i*16+15),fallback.instanceMatrix.array.slice(k+12,k+15))
    }
    for (const mesh of [leaves,grass]) {
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
      assert.equal(mesh.material.uniforms.grade,sky.grade)
      assert.equal(mesh.material.uniforms.sunDir,sky.sunDir)
      assert.ok(mesh.geometry.attributes.uv && mesh.geometry.attributes.color)
    }
    asset.dispose()
  }
})

test('林带、草坡和路肩共用阵风时钟，切出场站和减少动态时暂停', {skip:!registerHooks},t=>{
  resolveScene(t)
  const { landscape }=require('../src/gridAtlas/landscape.js')
  const { stepWind }=require('../src/gridAtlas/breeze.js')
  for (const low of [false,true]) {
    const garden=landscape(true,low)
    const view={garden,yard:true}
    const wind=garden.userData.wind
    for (const name of ['山谷地形','自然天光','远景林带','坡地草甸']) {
      assert.equal(garden.getObjectByName(name).material.uniforms.windTime,wind)
    }
    const meadow=garden.getObjectByName('坡地草甸')
    const origin=meadow.instanceMatrix.array.slice()
    assert.equal(meadow.count,low ? 770 : 2400)
    assert.ok(stepWind(view,100,false))
    stepWind(view,133,false)
    assert.equal(wind.value,.033)
    stepWind(view,50133,false)
    assert.ok(wind.value<.12)
    const paused=wind.value
    view.yard=false
    assert.equal(stepWind(view,80000,false),false)
    view.yard=true
    stepWind(view,90000,false)
    assert.equal(wind.value,paused)
    assert.equal(stepWind(view,91000,true),false)
    assert.equal(wind.value,0)
    assert.deepEqual(meadow.instanceMatrix.array,origin)
  }
})

test('巡检快速转身经过方位角接缝时保持视距和水平视线', {skip:!registerHooks},t=>{
  resolveScene(t)
  const { Vector3 }=require('three')
  const { bindRoad,roadMode,stepRoad }=require('../src/gridAtlas/roadView.js')
  const canvas=Object.assign(new EventTarget(),{clientHeight:500,focus(){},setPointerCapture(){}})
  const position=new Vector3(-6,.96,5)
  const target=position.clone().add(new Vector3(0,0,-4))
  const view={yard:true,canvas,camera:{position},controls:{target},invalidate(){}}
  const stop=bindRoad(view)
  roadMode(view,true)
  const drag=(type,x)=>canvas.dispatchEvent(Object.assign(new Event(type),{
    isPrimary:true,button:0,pointerId:1,clientX:x,clientY:0
  }))
  drag('pointerdown',0)
  drag('pointermove',Math.PI*500/1.35)
  for(let i=0;i<25;i++) {
    stepRoad(view,16*i,()=>false)
    assert.ok(Math.abs(target.distanceTo(position)-4)<1e-6)
    assert.ok(Math.abs(target.y-position.y)<1e-6)
    if (!i) assert.ok(Math.abs(target.x-position.x)>1)
  }
  assert.ok(target.z>8.99)
  stop()
})

test('站外道路两端连续转弯，林带让开道路和草甸主视野', {skip:!registerHooks},t=>{
  resolveScene(t)
  const { landscape }=require('../src/gridAtlas/landscape.js')
  const { serviceZ,elevation }=require('../src/gridAtlas/valley.js')
  const { Matrix4 }=require('three')
  assert.equal(serviceZ(10.82),7.22)
  assert.ok(serviceZ(30)<serviceZ(20))
  for(let x=-45;x<=45;x+=.5) {
    assert.equal(serviceZ(x),serviceZ(-x))
    assert.equal(elevation(x,serviceZ(x)),-.124)
  }
  for(const low of [false,true]) {
    const root=landscape(true,low)
    const matrix=new Matrix4()
    for(const name of ['远景林带','树干']) {
      const group=root.getObjectByName(name)
      assert.ok(group.count)
      for(let i=0;i<group.count;i++) {
        group.getMatrixAt(i,matrix)
        const x=matrix.elements[12],z=matrix.elements[14]
        assert.ok(Math.abs(z-serviceZ(x))>1.17)
        assert.ok(z<9 || Math.abs(x)>12)
      }
    }
    const map=root.getObjectByName('山谷地形').material.uniforms.groundShade.value.image
    assert.equal(map.data.length,map.width*map.height*4)
    for(const layer of [1,2,3]) assert.ok(map.data.some((a,i)=>i%4===layer && a>0))
  }
})

test('场站网片保留车辆入口，允许透网点选且不投射实墙阴影', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {yard,prepareShadow}=require('../src/gridAtlas/yard.js')
  const {Raycaster,Vector3,Mesh}=require('three')
  const root=yard()
  root.traverse(prepareShadow)
  const panel=root.getObjectByName('焊接钢丝网')
  assert.equal(panel.receiveShadow,true)
  assert.equal(panel.castShadow,false)
  const ray=new Raycaster(new Vector3(4.66,.34,7),new Vector3(0,0,-1),0,2)
  const solid=new Mesh(panel.geometry,panel.material)
  assert.equal(ray.intersectObject(solid).length,0)
  ray.ray.origin.x=2
  assert.ok(ray.intersectObject(solid).length>0)
  assert.equal(ray.intersectObject(panel).length,0)
  assert.equal(root.getObjectByName('站坪碎石').material.userData.family,'gravel_stones')
})

test('坡地随草根同步起伏，两档地形保留道路平面和原网格预算', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const {elevation,serviceZ}=require('../src/gridAtlas/valley.js')
  for(const low of [true,false]){
    const scene=landscape(true,low)
    const geo=scene.getObjectByName('山谷地形').geometry
    const positions=geo.attributes.position
    assert.equal(positions.count,low ? 97**2 : 161**2)
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),z=positions.getZ(i)
      if(Math.abs(z-serviceZ(x))<.9 || (Math.abs(x)<9.1 && Math.abs(z)<6.4))
        assert.ok(Math.abs(positions.getY(i)+.124)<1e-5)
    }
    let highest=-Infinity
    for(const [name,sink] of [['路肩草丛',.007],['坡地草甸',.018]]){
      const m=scene.getObjectByName(name).instanceMatrix.array
      for(let i=12;i<m.length;i+=16){
        assert.ok(Math.abs(m[i+1]+sink-elevation(m[i],m[i+2]))<1e-5)
        highest=Math.max(highest,m[i+1])
      }
    }
    assert.ok(highest>.2)
  }
})

test('碎石和草坡共享树冠遮罩及太阳、云量和风的实时状态', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const {shadeLinks}=require('../src/gridAtlas/leafShade.js')
  const scene=landscape()
  const data={},links=shadeLinks(data)
  assert.equal(links.leafReady.value,0)
  data.canopy=scene.getObjectByName('山谷地形').material.uniforms
  const trees=scene.getObjectByName('远景林带').material.uniforms
  assert.equal(data.canopy.leafMask,trees.leaves)
  trees.ready.value=1
  scene.userData.wind.value=12
  data.canopy.cloud.value=.4
  assert.equal(links.leafReady.value,1)
  assert.equal(links.windTime.value,12)
  assert.equal(links.cloud.value,.4)
  assert.equal(links.sunDir.value,data.canopy.sunDir.value)
  assert.equal(links.groundShade.value,data.canopy.groundShade.value)
})

test('阿尔卑斯高程网格方位闭合，低配沿用相同的实测采样点', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {alpsGeometry}=require('../src/gridAtlas/skyline.js')
  const file=require('node:path').join(__dirname,'../public/atlas/alps.dem')
  const data=Uint8Array.from(require('node:fs').readFileSync(file)).buffer
  assert.throws(()=>alpsGeometry(data.slice(2),false))
  const heights=new Uint16Array(data)
  assert.equal(Math.max(...heights),32641)
  assert.equal(Math.min(...heights),5861)
  for(const step of [1,2]){
    const mesh=alpsGeometry(data,step===2)
    const cols=384/step,rows=144/step,p=mesh.attributes.position
    assert.equal(p.count,cols*(rows+1))
    assert.equal(mesh.index.count,6*cols*rows)
    assert.ok(p.array.every(Number.isFinite))
    for(let row=0;row<=rows;row++){
      for(const col of [0,cols/2,cols-1]){
        const altitude=heights[(row*384+col)*step]/10
        assert.ok(Math.abs(p.getY(row*cols+col)-(1+.55*(altitude-980)))<.001)
      }
    }
    assert.equal(mesh.index.array.at(-1),cols)
    mesh.dispose()
  }
})

test('近距树冠和远林使用独立网格，替换后树木总数保持不变', {skip:!registerHooks},async t=>{
  resolveScene(t)
  const {preview}=require('../src/gridAtlas/assetPreview.js')
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const {plantVerge}=require('../src/gridAtlas/verge.js')
  const {Texture}=require('three')
  const load=name=>preview(Uint8Array.from(require('node:fs').readFileSync(
    require('node:path').join(__dirname,'../public/atlas/'+name+'.glb'))).buffer)
  const [model,detail,copse]=await Promise.all(['verge','canopy','copse'].map(load))
  const root=landscape(),get=name=>root.getObjectByName(name)
  const count=get('树干').count+get('远景林带').count
  plantVerge(root,model.root,new Texture(),new Texture(),{
    detail:detail.root,copse:copse.root,copseMap:new Texture(),shadows:true
  })
  assert.equal(get('近距树冠').count,12)
  assert.ok(get('近距树冠').geometry.attributes.uv.array.some(v=>v<0))
  assert.ok(get('实景树冠').geometry.attributes.uv.array.every(v=>v>=0))
  assert.equal(get('近距树冠').count+get('实景树冠').count+get('林带树冠').count,count)
  assert.ok(get('近距树冠').geometry.index.count>get('实景树冠').geometry.index.count)
  assert.ok(get('林带树冠').geometry.index.count<get('实景树冠').geometry.index.count)
  assert.equal(get('远景林带').visible,false)
  assert.equal(get('林缘灌丛').visible,false)
  assert.equal(get('林缘树冠').geometry,get('林带树冠').geometry)
  assert.equal(get('林缘树冠').material,get('林带树冠').material)
  assert.equal(get('林缘树冠').count,get('林缘灌丛').count)
  assert.ok(get('近距树冠').customDepthMaterial)
  for(const name of ['近距','实景','林带']) {
    assert.deepEqual(get(name+'树冠').instanceMatrix.array,get(name+'枝干').instanceMatrix.array)
  }
})

test('林带含独立枝干及立体叶簇，林下碎石和落叶避让车道', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const {serviceZ}=require('../src/gridAtlas/valley.js')
  for(const low of [true,false]){
    const root=landscape(true,low)
    const forest=root.getObjectByName('远景林带')
    const {uv,position}=forest.geometry.attributes
    assert.ok(uv.array.some(n=>n<0))
    assert.ok(uv.array.some(n=>n>0))
    assert.ok(position.array.every(Number.isFinite))
    const ground=root.getObjectByName('林下落叶与碎石').geometry
    const points=ground.attributes.position
    assert.ok(points.count>0 && points.count<=(low ? 2436 : 6678))
    for(let i=0;i<points.count;i++)
      assert.ok(Math.abs(points.getZ(i)-serviceZ(points.getX(i)))>.74)
  }
})

test('区域地形按省市匹配，缺市回退到本省，所有地形文件校验完整', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {regionProfile,domesticGeometry}=require('../src/gridAtlas/domestic.js')
  const {checkTerrain}=require('../src/gridAtlas/terrainStore.js')
  const read=name=>Uint8Array.from(require('node:fs').readFileSync(
    require('node:path').join(__dirname,'../public/atlas/'+name+'.dem'))).buffer
  const index=require('../public/atlas/regions/index.json')
  assert.equal(Object.keys(index).length,397)
  for(const [key,code] of Object.entries(index)){
    const [region,city]=key.split('/')
    assert.deepEqual(regionProfile(index,{region,city}),{code,place:city || region})
    checkTerrain(read('regions/'+code),true)
  }
  assert.equal(regionProfile(index,{region:'unknown'}),null)
  assert.equal(regionProfile(index,{region:'山东省',city:'缺失'}).place,'山东省')
  const data=read('qingdao')
  assert.throws(()=>checkTerrain(data.slice(2)))
  assert.throws(()=>checkTerrain(data,true))
  assert.equal(checkTerrain(data)[0],33)
  for(const low of [false,true]){
    const mesh=domesticGeometry(data,false,low)
    assert.equal(mesh.index.count,low ? 84096 : 334080)
    assert.ok(mesh.attributes.position.array.every(Number.isFinite))
    mesh.dispose()
  }
  new Int16Array(data)[1]=32767
  assert.throws(()=>checkTerrain(data))
})

test('山麓林丛、灌丛及岩群贴坡避让通道，低配减少实例并保留风场', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const {elevation,serviceZ}=require('../src/gridAtlas/valley.js')
  const {Matrix4}=require('three')
  const full=landscape(),light=landscape(true,true)
  const pose=new Matrix4()
  for(const [name,burial] of [['山麓林丛',.06],['林缘灌丛',.26],['坡地岩群',.14]]){
    assert.ok(full.getObjectByName(name).count>light.getObjectByName(name).count)
    for(const root of [full,light]){
      const mesh=root.getObjectByName(name)
      assert.ok(mesh.isInstancedMesh && mesh.count>0 && !mesh.castShadow)
      if(name!=='坡地岩群') assert.equal(mesh.material.uniforms.windTime,root.userData.wind)
      else assert.equal(mesh.material.uniforms.cloud,root.getObjectByName('自然天光').material.uniforms.cloud)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,pose)
        const m=pose.elements,x=m[12],z=m[14]
        assert.ok(Math.abs(z-serviceZ(x))>1.31 && (z>=0 || Math.abs(x+1)>4.39))
        assert.ok(Math.abs(m[13]+m[5]*burial-elevation(x,z))<.0001)
      }
    }
  }
})

test('三种激光扫描树按档位简化，枝叶保持共用风场，青岛覆盖有独立纹理', {skip:!registerHooks},t=>{
  resolveScene(t)
  const {landscape}=require('../src/gridAtlas/landscape.js')
  const hi=landscape(),lo=landscape(true,true)
  for(const name of ['夏栎','槭树','榛树']){
    const a=hi.getObjectByName(name),b=lo.getObjectByName(name)
    assert.ok(a.count>b.count && a.geometry.index.count>b.geometry.index.count)
    assert.equal(a.material.uniforms.windTime,hi.userData.wind)
    assert.ok(a.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(a.geometry.attributes.uv.array.some(u=>u<0))
    assert.ok(a.geometry.attributes.uv.array.some(u=>u>0))
  }
  const map=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/atlas/qingdao-cover.png'))
  assert.deepEqual([map.readUInt32BE(16),map.readUInt32BE(20)],[512,512])
})
