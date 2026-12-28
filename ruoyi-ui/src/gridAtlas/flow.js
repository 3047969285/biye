import { fans } from './fans'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bays, phases, span } from './routes'
import { reduced } from './motion'

// Distance coordinates keep the pulses continuous across successive spans.
function conductor(x) {
  const tubes = []
  for (const p of phases) {
    let distance = 0
    for (const points of span(x, p)) {
      const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)))
      const tube = new T.TubeGeometry(path, 24, 0.061, 6)
      const uv = tube.attributes.uv
      const length = path.getLength()
      for (let i = 0; i < uv.count; i++) uv.setX(i, distance + uv.getX(i) * length)
      distance += length
      tubes.push(tube)
    }
  }
  return mergeGeometries(tubes)
}

export function flow(view) {
  const time = { value: 0 }
  const circuits = bays.map((x) => {
    const material = new T.ShaderMaterial({
      uniforms: { time, energized: { value: 1 } },
      vertexShader: `
        varying float distanceAlong;
        void main(){
          distanceAlong = uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float time,energized;
        varying float distanceAlong;
        void main(){
          float wave = fract((distanceAlong - time*1.9)/2.65);
          float peak = smoothstep(.42,.94,wave)*(1.-smoothstep(.94,1.,wave));
          vec3 live = mix(vec3(.02,.79,.8),vec3(.95,1.,1.),peak);
          gl_FragColor=vec4(mix(vec3(.33,.39,.48),live,energized),1.);
        }`
    })
    const mesh = new T.Mesh(conductor(x), material)
    view.scene.add(mesh)
    return mesh
  })
  const spin = fans(view.root)
  let selected = 0
  view.feed = (mode) => {
    selected = mode
    circuits.forEach((mesh, i) => {
      mesh.material.uniforms.energized.value = Number(mode === 0 || mode === i + 1)
    })
    view.invalidate()
  }
  view.restore = () => {
    for (const mesh of circuits) {
      view.scene.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    spin(0)
    view.feed = null
  }
  return reduced()
    ? null
    : (elapsed) => {
        time.value = elapsed
        spin(elapsed * 3.1, selected)
      }
}
