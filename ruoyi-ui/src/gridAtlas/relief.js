import * as T from 'three'
import { tilt } from './geography'
import { reduced } from './motion'

function solid(area) {
  const positions = [],
    triangles = [],
    edges = []
  for (const poly of area.rings) {
    const rings = poly.map((r) => r.slice(0, -1).map(([x, y]) => new T.Vector2(x - 380, (318 - y) / Math.cos(tilt))))
    if (rings[0].length < 3) continue
    const start = positions.length / 3
    const faces = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
    for (const [a, b, c] of faces) triangles.push(start + 2 * a, start + 2 * b, start + 2 * c)
    for (const ring of rings) {
      const first = positions.length / 3
      ring.forEach(({ x, y }, i) => {
        const j = first + i * 2,
          k = first + ((i + 1) % ring.length) * 2
        positions.push(x, y, 0, x, y, -32)
        triangles.push(j, j + 1, k, k, k + 1, j + 1)
        edges.push(j, k, j + 1, k + 1)
      })
    }
  }
  const position = new T.Float32BufferAttribute(positions, 3)
  function geometry(index) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', position)
    g.setIndex(index)
    return g
  }
  return { body: geometry(triangles), lines: geometry(edges) }
}

function plate(area) {
  const { body, lines } = solid(area)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { accent: { value: 0 } },
    vertexShader: `
      varying vec3 coord;
      void main(){
        coord=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float accent;
      varying vec3 coord;
      void main(){
        float h=clamp((coord.y+300.)/600.,0.,1.);
        vec3 ocean=mix(vec3(.032,.135,.305),vec3(.095,.39,.68),h);
        float light=clamp(.6+coord.y*.0014-coord.x*.0006,0.,1.);
        vec3 water=mix(vec3(.025,.32,.58),vec3(.06,.85,.88),light);
        vec3 color=mix(ocean,water,accent);
        vec2 cell=fract(coord.xy/5.)-.5;
        color+=.085*(1.-smoothstep(.06,.19,length(cell)));
        if(coord.z<-.01){
          float depth=-coord.z/32.;
          color=mix(vec3(.035,.35,.57),vec3(.008,.052,.16),sqrt(depth));
          color+=vec3(0.,.21,.33)*smoothstep(.86,1.,depth);
        }
        gl_FragColor=vec4(color,1.);
      }`
  })
  const mesh = new T.Mesh(body, material)
  mesh.material.polygonOffset = true
  mesh.material.polygonOffsetFactor = 1
  mesh.material.polygonOffsetUnits = 1
  mesh.name = area.name
  mesh.add(
    new T.LineSegments(
      lines,
      new T.LineBasicMaterial({ color: 0x7fceff, transparent: true, opacity: 0.82, depthWrite: false })
    )
  )
  return mesh
}

function release(group) {
  group.traverse((item) => {
    if (!item.geometry) return
    item.geometry.dispose()
    item.material.dispose()
  })
  group.clear()
}

function cameraMove(view) {
  const start = performance.now()
  cancelAnimationFrame(view.frame)
  function draw(time) {
    const t = reduced() ? 1 : T.MathUtils.clamp((time - start) / 650, 0, 1)
    const remaining = (1 - t) ** 3 * (1 + 3 * t)
    view.group.position.set(0, 0, 0)
    view.group.rotation.x = -tilt - 0.32 * remaining
    view.camera.zoom = 1 - 0.32 * remaining
    view.camera.updateProjectionMatrix()
    view.draw()
    if (t < 1) view.frame = requestAnimationFrame(draw)
  }
  draw(start)
}

function approach(view, [x, y]) {
  cancelAnimationFrame(view.frame)
  const start = performance.now()
  const zoom = view.camera.zoom
  const angle = view.group.rotation.x
  function move(time) {
    const t = T.MathUtils.clamp((time - start) / 255, 0, 1)
    const k = t * t * (3 - 2 * t)
    view.group.position.set((380 - x) * k, (y - 318) * k, 0)
    view.group.rotation.x = angle + 0.14 * k
    view.camera.zoom = zoom + 0.65 * k
    view.camera.updateProjectionMatrix()
    view.draw()
    if (t < 1) view.frame = requestAnimationFrame(move)
  }
  view.frame = requestAnimationFrame(move)
}

export function relief(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const camera = new T.OrthographicCamera(-380, 380, 318, -332, 1, 2000)
  camera.position.z = 1000
  const group = new T.Group()
  const scene = new T.Scene()
  scene.add(group)
  const view = { group, camera, draw: () => renderer.render(scene, camera) }
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    const width = Math.min(canvas.clientWidth, (canvas.clientHeight * 760) / 650)
    renderer.setSize(width, (width * 650) / 760, false)
    view.draw()
  })
  observer.observe(canvas)
  return {
    approach(point) {
      approach(view, point)
    },
    show(areas) {
      release(group)
      for (const area of areas) group.add(plate(area))
      cameraMove(view)
    },
    mark(counts, selected) {
      for (const m of group.children) {
        const chosen = m.name && m.name === selected
        m.material.uniforms.accent.value = group.children.length === 1 ? 0.68 : chosen ? 0.97 : counts[m.name] ? 0.54 : 0
        m.children[0].material.color.set(chosen ? 0xa8fff6 : 0x7fceff)
      }
      view.draw()
    },
    dispose() {
      cancelAnimationFrame(view.frame)
      observer.disconnect()
      release(group)
      renderer.dispose()
    }
  }
}
