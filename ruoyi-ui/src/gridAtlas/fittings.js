import * as T from 'three'

// Flanges are pierced plates. The holes, bore and beveled edge stay visible in close-up.
export function flange(radius, bore, depth, count) {
  const plate = new T.Shape()
  plate.absarc(0, 0, radius, 0, Math.PI * 2, false)
  function drill(x, y, r) {
    const hole = new T.Path()
    hole.absarc(x, y, r, 0, Math.PI * 2, true)
    plate.holes.push(hole)
  }
  drill(0, 0, bore)
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count
    drill(radius * 0.79 * Math.cos(a), radius * 0.79 * Math.sin(a), radius * 0.072)
  }
  return new T.ExtrudeGeometry(plate, {
    depth,
    bevelSegments: 2,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    curveSegments: 18
  })
    .translate(0, 0, -depth / 2)
    .rotateX(-Math.PI / 2)
}

export function sleeve(n, segments = 56) {
  const profile = [new T.Vector2(0.054, 0), new T.Vector2(0.095, 0)]
  for (let i = 0; i < n; i++) {
    const y = i * 0.1,
      edge = i % 2 ? 0.153 : 0.178
    for (const [r, h] of [
      [0.101, 0.013],
      [edge - 0.008, 0.005],
      [edge, 0.011],
      [edge, 0.019],
      [edge - 0.008, 0.028],
      [0.11, 0.058],
      [0.093, 0.072],
      [0.093, 0.099]
    ]) {
      profile.push(new T.Vector2(r, y + h))
    }
  }
  profile.push(new T.Vector2(0.054, n * 0.1), profile[0])
  return new T.LatheGeometry(profile, segments)
}

export function winding() {
  const profile = [
    [0.339, -0.017],
    [0.419, -0.017],
    [0.426, -0.013],
    [0.426, 0.013],
    [0.419, 0.017],
    [0.339, 0.017],
    [0.339, -0.017]
  ]
  return new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    56
  )
}
