import { bufferRatio } from './resolution'
import { terrain, heights } from './terrain'
import * as T from 'three'
import { tilt } from './geography'
import { outline } from './mapBounds'
import { mapCamera } from './mapCamera'

function solid(area) {
  const positions = [],
    triangles = [],
    edges = []
  for (const poly of area.rings) {
    const rings = poly.map((r) => r.slice(0, -1).map(([x, y]) => new T.Vector2(x - 380, (318 - y) / Math.cos(tilt))))
    if (rings[0].length < 3) continue
    // Thin islands retain their complete outline without tall vertical spikes.
    const thickness = Math.min(24, Math.max(1, Math.sqrt(Math.abs(T.ShapeUtils.area(rings[0]))) * .65))
    const start = positions.length / 3
    const faces = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
    for (const [a, b, c] of faces) triangles.push(start + 2 * a, start + 2 * b, start + 2 * c)
    for (const ring of rings) {
      const first = positions.length / 3
      ring.forEach(({ x, y }, i) => {
        const j = first + i * 2,
          k = first + ((i + 1) % ring.length) * 2
        positions.push(x, y, 0, x, y, -thickness)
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

const borderColor = 0x93dfff

function plate(area) {
  const { body, lines } = solid(area)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { accent: { value: 0 } },
    vertexShader: `
      varying vec3 coord;
      varying vec3 eye;
      void main(){
        coord=position;
        eye=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float accent;
      varying vec3 coord;
      varying vec3 eye;
      void main(){
        float h=clamp((coord.y+300.)/600.,0.,1.);
        vec3 ocean=mix(vec3(.014,.038,.15),vec3(.115,.39,.84),h);
        float light=clamp(.6+coord.y*.0014-coord.x*.0006,0.,1.);
        vec3 water=mix(vec3(.025,.32,.58),vec3(.06,.85,.88),light);
        vec3 color=mix(ocean,water,accent);
        // Satin highlight moves with the camera. Keep the grid fixed to map space.
        vec3 normalView=normalize(cross(dFdx(coord),dFdy(coord)));
        vec3 reflected=reflect(-eye,normalView);
        float band=dot(coord.xy,vec2(.0032,.0018))+.8*reflected.x-.5*reflected.y;
        float sheen=exp(-12.*band*band);
        float grain=fract(52.982*fract(dot(floor(coord.xy*1.5),vec2(.06711,.00584))));
        color+=vec3(.07,.17,.22)*sheen+(.026*(grain-.5));
        vec2 uv=coord.xy/17.;
        vec2 pixel=max(fwidth(uv),vec2(.0001));
        vec2 grid=abs(fract(uv+.5)-.5)/pixel;
        color+=vec3(.055,.135,.19)*(1.-smoothstep(0.,.76,length(grid)));

        if(coord.z>.01){
          vec3 n=normalView;
          float slope=dot(n,normalize(vec3(-.67,.55,.49)));
          float height=smoothstep(.1,21.,coord.z);
          color+=vec3(.17,.44,.47)*height;
          // Derivative-filtered contour lines follow the sampled relief.
          float level=coord.z*.42;
          float footprint=max(.001,fwidth(level));
          float contour=1.-smoothstep(.0,footprint,abs(fract(level+.5)-.5));
          color+=vec3(.13,.29,.34)*contour*height*(1.-smoothstep(.25,.65,footprint));
          color*=1.+.52*(slope-.49)*smoothstep(.1,3.,coord.z);
        }
        if(coord.z<-.01){
          float depth=-coord.z/24.;
          vec3 normal=normalView;
          float facet=.55+.45*abs(dot(normal,vec3(.85,.52,0.)));
          color=mix(vec3(.025,.38,.67),vec3(.006,.049,.17),sqrt(depth))*facet;
          color+=vec3(.01,.16,.24)*accent;
          color+=vec3(.04,.63,.84)*(1.-smoothstep(.0,.075,depth));
          color+=vec3(.02,.28,.5)*smoothstep(.87,.99,depth);
          color+=vec3(.02,.18,.32)*exp(-180.*(depth-.31)*(depth-.31));
        }
        gl_FragColor=vec4(color,1.);
      }`
  })
  const mesh = new T.Mesh(body, material)
  mesh.material.polygonOffset = true
  mesh.material.polygonOffsetFactor = 1
  mesh.material.polygonOffsetUnits = 1
  mesh.name = area.name
  mesh.userData = { point: area.point, lift: 0 }
  mesh.add(
    new T.LineSegments(
      lines,
      new T.LineBasicMaterial({ color: borderColor, transparent: true, opacity: 0.96, depthWrite: false })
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

function highlightRegions(group, counts, selected) {
  for (const m of group.children) {
    const chosen = m.name && m.name === selected
    m.userData.lift = chosen ? 26 : 0
    m.material.uniforms.accent.value =
      group.children.length === 1 ? 0.68 : chosen ? 0.97 : counts[m.name] ? 0.54 : 0
    m.children[0].material.color.set(chosen ? 0xa8fff6 : borderColor)
  }
}

// Build the incoming district while the previous camera is still in motion.
function staging() {
  let next, job
  const clear = () => {
    cancelAnimationFrame(job)
    if (next) release(next.group)
    next = null
  }
  return {
    clear,
    prepare(areas, elevation) {
      clear()
      next = {areas, group:new T.Group()}
      function slice() {
        const end = performance.now() + 4
        const ready = next.group.children
        while (ready.length < areas.length && performance.now() < end) next.group.add(plate(areas[ready.length]))
        if (ready.length < areas.length) job = requestAnimationFrame(slice)
        else job = requestAnimationFrame(() => {
          outline(areas,Math.cos(tilt))
          if (elevation) job = requestAnimationFrame(() => {
            terrain(next.group, areas, elevation)
            next.raised = true
          })
        })
      }
      job = requestAnimationFrame(slice)
    },
    take(group, areas, elevation) {
      release(group)
      const hit = next?.areas === areas
      if (hit && next.group.children.length) group.add(...next.group.children.slice())
      const raised = hit && next.raised
      clear()
      for (let i=group.children.length; i<areas.length; i++) group.add(plate(areas[i]))
      if (elevation && !raised) terrain(group,areas,elevation)
    }
  }
}

export function relief(canvas, svg) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  const camera = new T.OrthographicCamera(-380, 380, 318, -332, 1, 2000)
  camera.position.z = 1000
  const group = new T.Group()
  const scene = new T.Scene()
  scene.add(group)
  const view = { group, camera, svg, draw: () => renderer.render(scene, camera) }
  const motion = mapCamera(view)
  const stage = staging()
  let current
  let elevation
  heights()
    .then((values) => {
      elevation = values
      if (current) {
        terrain(group, current, values)
        motion.schedule()
      }
    })
    .catch(() => {
      /* 高程文件不可用时保留行政区底板。 */
    })
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const width = Math.min(canvas.clientWidth, (canvas.clientHeight * 760) / 650)
    const height = width * 650 / 760
    renderer.setDrawingBufferSize(width, height, bufferRatio(width, height, Math.min(devicePixelRatio, 2)))
    if (view.goal) motion.schedule()
  })
  observer.observe(canvas)
  return {
    prepare: areas => stage.prepare(areas,elevation),
    draw: view.draw,
    approach: motion.approach,
    rotate: motion.rotate,
    refresh: motion.schedule,
    reset: motion.reset,
    orientation: motion.orientation,
    show(areas, pose) {
      stage.take(group,areas,elevation)
      current = areas
      motion.enter(areas, pose)
    },
    mark(counts, selected) {
      highlightRegions(group, counts, selected)
      motion.schedule()
    },
    dispose() {
      stage.clear()
      current = null
      cancelAnimationFrame(view.frame)
      observer.disconnect()
      release(group)
      renderer.dispose()
    }
  }
}
