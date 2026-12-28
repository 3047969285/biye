const { features } = require('./china.json')
const short = (name) => name.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|省$|市$/, '')
const regions = features.filter((f) => f.properties.name).map((f) => f.properties.name)

const rules = regions.map((name) => ({ name, pattern: new RegExp('^' + short(name) + '(?:$|[\\s/·-])') }))

function province(location) {
  const value = String(location || '')
    .trim()
    .replace(/^中国[\s/·-]*/, '')
  const matches = rules.filter(({ name, pattern }) => value.startsWith(name) || pattern.test(value))
  return matches.length === 1 ? matches[0].name : ''
}

// Conic projection with the same transform for borders, islands and label centroids.
function project([lon, lat]) {
  const rad = Math.PI / 180
  const n = 0.57
  const angle = (lon - 105) * rad * n
  const radius = (820 * Math.sqrt(1.28 - 2 * n * Math.sin(lat * rad))) / n
  return [+(420 + radius * Math.sin(angle)).toFixed(2), +((radius * Math.cos(angle) - 735) * 0.76).toFixed(2)]
}

function outline({ geometry, properties: p }) {
  const groups = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  const path = groups
    .flat()
    .map((ring) => {
      const xy = ring.map(project).map((pt) => pt.join(','))
      return 'M' + xy.filter((v, i) => v !== xy[i - 1]).join('L') + 'Z'
    })
    .join('')
  return { path, name: p.name, label: short(p.name || ''), point: project(p.centroid || p.center || [105, 30]) }
}

module.exports = { province, project, shapes: features.map(outline) }
