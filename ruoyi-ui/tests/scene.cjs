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
