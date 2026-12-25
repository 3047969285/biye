import * as T from 'three'

export function play(view, type) {
  cancelAnimationFrame(view.playId)
  view.playId = 0
  if (view.restore) view.restore()
  view.restore = null
  if (!type) return
  if (view.tween) {
    for (const step of view.tween.groups) step.g.position.copy(step.to)
    view.tween = null
  }
  const groups = view.root.children
  const rotor = groups.filter((g) => /^(轮毂|叶片|转轴与转子)/.test(g.name))
  const markers = []
  if (type === 'transformer') {
    for (const z of [-1.64, 1.64])
      for (let x = -1.4; x < 1; x += 0.34) {
        const marker = new T.ArrowHelper(new T.Vector3(0, 1, 0), new T.Vector3(x, 0, z), 0.28, 0x53ffe2, 0.13, 0.088)
        view.scene.add(marker)
        markers.push(marker)
      }
  }
  const center = new T.Vector3(0, 1.58, 0)
  const start = performance.now()
  function draw(time) {
    const elapsed = (time - start) / 1000
    if (!document.hidden) {
      rotor.forEach((group) => {
        if (type === 'wind') {
          group.rotation.z = -elapsed * 1.12
          group.position.copy(center).sub(center.clone().applyQuaternion(group.quaternion))
        } else group.rotation.x = elapsed * 2.3
      })
      markers.forEach((arrow, i) => {
        arrow.position.y = ((elapsed * 0.73 + i * 0.37) % 1.65) - 0.94
      })
      view.renderer.render(view.scene, view.camera)
    }
    view.playId = requestAnimationFrame(draw)
  }
  view.restore = () => {
    rotor.forEach((g) => {
      g.rotation.set(0, 0, 0)
      g.position.set(0, 0, 0)
    })
    markers.forEach((arrow) => {
      view.scene.remove(arrow)
      arrow.dispose()
    })
  }
  view.playId = requestAnimationFrame(draw)
}
