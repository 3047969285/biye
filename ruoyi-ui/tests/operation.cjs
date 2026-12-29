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
      if (context.parentURL?.includes('/src/gridAtlas/') && name.startsWith('./') && !name.endsWith('.js')) {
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
