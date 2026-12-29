const { features } = require('./china.json')
const { project } = require('./region')

const tilt = 0.56
const cosine = Math.cos(tilt)
const standalone = new Set([110000, 120000, 310000, 500000, 710000, 810000, 820000])

function polygons(geometry) {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
}

function fit(list) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const area of list) {
    for (const rings of polygons(area.geometry)) {
      for (const point of rings[0]) {
        const [x, y] = project(point)
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
  }
  const scale = Math.min(702 / (right - left), 522 / ((bottom - top) * cosine))
  const xy = (point) => {
    const [x, y] = project(point)
    return [
      +(380 + (x - (left + right) / 2) * scale).toFixed(2),
      +(318 + (y - (top + bottom) / 2) * scale * cosine).toFixed(2)
    ]
  }
  xy.projection = { scale, x: (left + right) / 2, y: (top + bottom) / 2 }
  return xy
}

// Use the same projection for hit targets, label anchors and the solid top faces.
function layers(list) {
  const xy = fit(list)
  return Object.freeze(
    list.map(({ geometry, properties: p }) => {
      const rings = polygons(geometry).map((poly) => poly.map((r) => r.map(xy)))
      const path = rings
        .flat()
        .map((r) => 'M' + r.join('L') + 'Z')
        .join('')
      const point = xy(p.centroid || p.center || [105, 30])
      const name = p.name || ''
      const label = name.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|省$|市$/, '')
      return { projection: xy.projection, rings, path, name, label, point, code: p.adcode }
    })
  )
}

const national = layers(features)

function division(name) {
  return name && features.find((f) => f.properties.name === name)
}

module.exports = { tilt, national, layers, division, standalone }
