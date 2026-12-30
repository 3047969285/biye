// Exercise a full day of animation time without sleeping or issuing GPU calls.
const assert = require('node:assert/strict')
const { registerHooks } = require('node:module')
const hooks = registerHooks({
  resolve(name, context, next) {
    if (
      context.parentURL?.includes('/src/gridAtlas/') &&
      name.startsWith('./') &&
      !require('node:path').extname(name)
    ) {
      name += '.js'
    }
    return next(name, context)
  },
})
const { yard } = require('../src/gridAtlas/yard.js')
const { yardMotion } = require('../src/gridAtlas/yardMotion.js')
hooks.deregister()
const root = yard()
const circuits = [1, 2].map(() => ({ material: { uniforms: { energized: { value: 1 } } } }))
function snapshot() {
  const values = []
  root.updateMatrixWorld()
  root.traverse((mesh) => {
    values.push(...mesh.matrixWorld.elements)
    if (mesh.isInstancedMesh) values.push(...mesh.instanceMatrix.array)
  })
  assert.ok(values.every(Number.isFinite))
  return values
}
const initial = snapshot()
const fps = 20
for (let hour = 0; hour < 24; hour++) {
  const motion = yardMotion(root, circuits, false)
  for (let frame = 1; frame <= 3600 * fps; frame++) {
    if (frame % 600 === 1) motion.select(Math.floor(frame / 600) % 3)
    motion.advance(frame / fps)
    if (frame % 600 === 0) {
      const mode = Math.floor((frame - 1) / 600) % 3
      assert.deepEqual(
        circuits.map((c) => c.material.uniforms.energized.value),
        [Number(mode !== 2), Number(mode !== 1)]
      )
      snapshot()
    }
  }
  motion.restore()
  const restored = snapshot()
  assert.equal(restored.length, initial.length)
  // Matrix rotations can produce signed zero, which represents the same pose.
  assert.ok(restored.every((value, index) => value === initial[index]))
  console.log('Simulated hours', hour + 1)
}
