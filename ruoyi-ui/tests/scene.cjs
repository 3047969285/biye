const { test } = require('node:test')
const assert = require('node:assert/strict')
const T = require('three')

test('两路三相从塔端到主变连续，分路不混用终点', async () => {
  const { bays, phases, span } = await import('../src/gridAtlas/routes.js')
  const ends = new Set()
  for (const x of bays) for (const p of phases) {
    const [feed, line, drop] = span(x, p)
    assert.deepEqual(feed.at(-1), line[0])
    assert.deepEqual(line.at(-1), drop[0])
    ends.add(drop.at(-1).join())
  }
  assert.equal(ends.size, 6)
})

test('透视不污染共用材质，退出剖切恢复原面和裁剪状态', async () => {
  const { section, clearSection } = await import('../src/gridAtlas/section.js')
  const view = { root: new T.Group(), renderer: {}, invalidate() {} }
  const base = new T.MeshStandardMaterial()
  const [outer, core] = [false, true].map(internal => {
    const group = new T.Group()
    group.userData.internal = internal
    const mesh = new T.Mesh(new T.BoxGeometry(2, 2, 2), base)
    group.add(mesh)
    view.root.add(group)
    return mesh
  })
  section(view, 'glass', 12)
  assert.equal(core.material, base)
  assert.equal(outer.material.opacity, 0.12)
  clearSection(view)
  assert.equal(outer.material, base)
  section(view, 'cut', 25)
  assert.equal(view.plane.constant, -0.5)
  section(view, 'cut', 75)
  assert.equal(view.plane.constant, 0.5)
  clearSection(view)
  assert.deepEqual(view.renderer.clippingPlanes, [])
  assert.equal(base.side, T.FrontSide)
})

test('单路仿真只驱动对应风扇，停止后精确复原缩放与位置', async () => {
  const { fans } = await import('../src/gridAtlas/fans.js')
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2)
  mesh.name = '轴流风扇叶片'
  mesh.userData.branches = [1, 2]
  const start = new T.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(1, 2, 3)
  mesh.setMatrixAt(0, start)
  mesh.setMatrixAt(1, start)
  const spin = fans(mesh)
  const actual = new T.Matrix4()
  spin(1, 2)
  mesh.getMatrixAt(0, actual)
  assert.ok(actual.equals(start))
  mesh.getMatrixAt(1, actual)
  assert.ok(!actual.equals(start))
  spin(0)
  mesh.getMatrixAt(1, actual)
  assert.ok(actual.equals(start))
})

test('预览轮播只累计可见播放时间，手动控制、减少动态和详情页均暂停', async (t) => {
  const { showcase } = await import('../src/gridAtlas/showcase.js')
  const media = new EventTarget()
  const doc = new EventTarget()
  const controls = new EventTarget()
  global.window = { matchMedia: () => media }
  global.document = doc
  t.after(() => {
    delete global.window
    delete global.document
  })
  const view = { controls, invalidate() {} }
  const tour = showcase(view)
  let changes = 0
  let time = 0
  const advance = (frames) => {
    for (let i = 0; i < frames; i++) view.turn(time += 50)
  }
  tour.present(true, () => changes++)
  advance(240)
  assert.equal(controls.autoRotate, true)
  assert.equal(changes, 0)
  advance(1)
  assert.equal(changes, 1)
  for (const [target, key, event] of [[media, 'matches', 'change'], [doc, 'hidden', 'visibilitychange']]) {
    target[key] = true
    target.dispatchEvent(new Event(event))
    advance(300)
    assert.equal(controls.autoRotate, false)
    target[key] = false
    target.dispatchEvent(new Event(event))
  }
  tour.present(false, () => changes++)
  advance(300)
  assert.equal(controls.autoRotate, false)
  tour.present(true, null)
  advance(300)
  assert.equal(controls.autoRotate, true)
  controls.dispatchEvent(new Event('start'))
  advance(300)
  assert.equal(controls.autoRotate, false)
  assert.equal(changes, 1)
  tour.dispose()
})
