import * as T from 'three'
import { dark, silver, ice, iron, Z } from './kit'

export function dial({ cyl, put, box }, x, y, z, radius) {
  cyl(iron, [x, y, z], radius, 0.092, Z)
  cyl(silver, [x, y, z + 0.045], radius * 0.94, 0.021, Z)
  cyl(ice, [x, y, z + 0.058], radius * 0.86, 0.009, Z)
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.38
    box(
      dark,
      [x + radius * 0.68 * Math.sin(a), y + radius * 0.68 * Math.cos(a), z + 0.064],
      [0.009, radius * (i % 2 ? 0.105 : 0.18), 0.007],
      0,
      [0, 0, -a]
    )
  }
  pointer(put, [x, y, z + 0.073], radius * 0.61, 0.36)
  cyl(iron, [x, y, z + 0.084], radius * 0.115, 0.019, Z)
}

export function pointer(put, point, length, angle) {
  put(
    'pointer' + length,
    () => new T.BoxGeometry(0.013, length, 0.009).translate(0, length / 2, 0),
    0xaf3926,
    point,
    [0, 0, angle],
    '表针'
  )
}

export function lamp(put, point, radius) {
  put(
    'led' + radius,
    () => new T.SphereGeometry(radius, 20, 12).scale(1, 1, 0.53),
    0x0a7058,
    point,
    undefined,
    '通信指示灯'
  )
}
