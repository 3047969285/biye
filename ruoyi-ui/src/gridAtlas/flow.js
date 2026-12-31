import { yardMotion } from './yardMotion'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bays, phases, wires } from './routes'
import { reduced } from './motion'

// Distance coordinates keep the pulses continuous across successive spans.
export function conductor(x) {
  const tubes = []
  for (const p of phases) {
    let distance = 0
    for (const points of wires(x, p)) {
      const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)))
      const tube = new T.TubeGeometry(path, points.length * 2, 0.023, 6)
      const uv = tube.attributes.uv
      const length = path.getLength()
      for (let i = 0; i < uv.count; i++) uv.setX(i, distance + uv.getX(i) * length)
      distance += length
      tubes.push(tube)
    }
  }
  const merged = mergeGeometries(tubes)
  tubes.forEach((tube) => tube.dispose())
  return merged
}

export function flow(view) {
  const time = { value: 0 }
  const circuits = bays.map((x, i) => {
    const material = new T.ShaderMaterial({
      uniforms: { time, warning: { value: (view.warning & (i + 1)) !== 0 ? 1 : 0 }, energized: { value: 1 } },
      vertexShader: `
        varying float distanceAlong;
        void main(){
          distanceAlong = uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float time,energized,warning;
        varying float distanceAlong;
        void main(){
          float wave = fract((distanceAlong - time*1.9)/2.65);
          float peak = smoothstep(.42,.94,wave)*(1.-smoothstep(.94,1.,wave));
          vec3 cable = mix(vec3(.28,.34,.35),vec3(.48,.34,.23),warning);
          vec3 tracer = mix(vec3(.40,.76,.75),vec3(1.,.64,.12),warning);
          vec3 live = mix(cable,tracer,peak*.56);
          gl_FragColor=vec4(mix(vec3(.33,.39,.48),live,energized),1.);
        }`
    })
    const mesh = new T.Mesh(view.lines?.[i] || conductor(x), material)
    view.scene.add(mesh)
    return mesh
  })
  const fixed = reduced()
  const devices = yardMotion(view.root, circuits, fixed)
  view.indicate = (branch) => {
    circuits.forEach((mesh, i) => {
      mesh.material.uniforms.warning.value = (branch & (i + 1)) !== 0 ? 1 : 0
    })
    view.invalidate()
  }
  view.feed = (mode) => {
    devices.select(mode)
    view.invalidate()
  }
  view.feed(0)
  view.restore = () => {
    for (const mesh of circuits) {
      view.scene.remove(mesh)
      if (!view.lines) mesh.geometry.dispose()
      mesh.material.dispose()
    }
    devices.restore()
    view.indicate = null
    view.feed = null
  }
  return fixed
    ? null
    : (elapsed) => {
        time.value = devices.advance(elapsed)
      }
}
