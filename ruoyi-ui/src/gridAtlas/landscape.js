import * as T from 'three'

// 围栏外的场地独立于设备拾取与取景包围盒。树冠避开进线走廊和站门。
export function landscape() {
  const root = new T.Group()
  const blocks = [],
    crowns = [],
    trunks = []
  const add = (list, color, x, y, z, w, h, d, turn = 0) => list.push({ color, x, y, z, w, h, d, turn })
  add(blocks, 0x4b6550, 0, -0.39, -0.8, 21.6, 0.56, 17.3)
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
  // 树干、枝团使用固定种子，不随重新进站改变。
  let seed = 97
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function tree(x, z, h) {
    add(trunks, 0x59463a, x, h * 0.25 - 0.11, z, 0.065, h * 0.5, 0.065)
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4
      const r = j === 0 ? 0 : h * 0.19
      const size = (0.16 + random() * 0.11) * h
      add(
        crowns,
        [0x336151, 0x517744, 0x79964c, 0x386a44][j % 4],
        x + r * Math.cos(a),
        h * (j === 0 ? 0.84 : 0.44 + random() * 0.26),
        z + r * Math.sin(a),
        size,
        size * 1.27,
        size,
        a
      )
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) tree(side * (9.9 + random() * 0.26), i * 1.12 - 7, 0.66 + random() * 0.77)
    for (let i = 0; i < 7; i++) tree(side * (4.4 + i * 0.91), -8.46 + random() * 0.35, 1.12 + random() * 0.63)
  }
  function batch(rows, geometry) {
    const mesh = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({ roughness: 0.92 }), rows.length)
    const m = new T.Matrix4()
    rows.forEach(({ x, y, z, w, h, d, turn, color }, i) => {
      m.makeRotationY(turn).scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new T.Color(color))
    })
    mesh.receiveShadow = mesh.castShadow = true
    root.add(mesh)
  }
  batch(blocks, new T.BoxGeometry())
  batch(trunks, new T.CylinderGeometry(0.65, 1, 1, 6))
  batch(crowns, new T.IcosahedronGeometry(1, 1))
  return root
}
