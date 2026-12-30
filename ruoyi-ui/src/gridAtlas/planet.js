import * as T from 'three'
import land from './coast.json'
import { features } from './china.json'

// Natural Earth 1:110m land (public domain), geographic degrees, rounded to 0.01°.
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.setTransform(2048 / 360, 0, 0, -1024 / 180, 1024, 512)
  function draw(polygon, color, edge) {
    ctx.beginPath()
    for (const ring of polygon) {
      ctx.moveTo(...ring[0])
      for (const p of ring) ctx.lineTo(...p)
      ctx.closePath()
    }
    ctx.fillStyle = color
    ctx.fill('evenodd')
    ctx.strokeStyle = edge
    ctx.lineWidth = 0.21
    ctx.stroke()
  }
  for (const part of land) draw(part, '#144fa1', '#60c8ff')
  for (const { geometry } of features) {
    const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const part of parts) draw(part, '#00a8cb', '#96ffff')
  }
  return new T.CanvasTexture(canvas)
}

// Orthographic ray/sphere intersection. Project the visible hemisphere onto geographic UVs.
const fragmentShader = `
  varying vec2 point;
  uniform sampler2D earth;
  uniform float turn;
  void main(){
    vec2 p = point * 1.24;
    float r = length(p);
    if (r > 1.) {
      gl_FragColor=vec4(.12,.66,1.,1.)*(.84*exp(-24.*(r-1.)));
      return;
    }
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    float tilt=mix(.30,.615,turn);
    float lat=asin(clamp(n.y*cos(tilt)+n.z*sin(tilt),-1.,1.));
    float lon=atan(n.x,n.z*cos(tilt)-n.y*sin(tilt))+mix(2.94,1.82,turn);
    vec2 uv=vec2(fract(.5+lon/6.283185),.5+lat/3.141593);
    vec2 grid=abs(fract(uv*vec2(36.,18.)+.5)-.5);
    float line=1.-smoothstep(.0,.016,min(grid.x,grid.y));
    vec3 sea=vec3(.008,.09,.205);
    vec3 tone=max(sea,texture2D(earth,uv).rgb);
    float light=.44+.66*max(0.,dot(n,normalize(vec3(-.68,.65,.63))));
    vec3 cyan=vec3(.24,.86,1.);
    float rim=pow(1.-n.z,3.);
    gl_FragColor=vec4(tone*light+cyan*(rim*1.55+.14*line+.09*(1.-n.z)),1.);
  }`

export function orbit(canvas, done, approach) {
  const earth = atlas()
  const renderer = new T.WebGLRenderer({ canvas, alpha: true })
  const size = Math.min(1280, Math.ceil(canvas.clientWidth * devicePixelRatio))
  renderer.setSize(size, size, false)
  const scene = new T.Scene()
  const camera = new T.Camera()
  const turn = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { earth: { value: earth }, turn }, fragmentShader,
    vertexShader: 'varying vec2 point; void main(){point=position.xy;gl_Position=vec4(point,0.,1.);}'
  })
  const shape = new T.PlaneGeometry(2, 2)
  const planet = new T.Mesh(shape, material)
  planet.frustumCulled = false
  scene.add(planet)
  let start, frame, center
  function render(t) {
    if (!start) start = t
    const age = t - start
    if (age >= 2550) return done()
    turn.value = T.MathUtils.smootherstep(age, 0, 1990)
    const push = T.MathUtils.smootherstep(age, 1400, 2600)
    if (age >= 1760 && !center) {
      const target = canvas.closest('.atlas')?.querySelector('.grid-map canvas')?.getBoundingClientRect()
      center = target ? [target.left + target.width/2 - innerWidth/2, target.top + target.height/2 - innerHeight*.46] : [0,0]
      approach()
    }
    const blend = T.MathUtils.smootherstep(age,1760,2550)
    const move = center ? 'translate('+center[0]*blend+'px,'+center[1]*blend+'px) ' : ''
    canvas.style.transform = move + 'scale(' + (.82 + .18 * turn.value + 1.96 * push) + ')'
    canvas.parentElement.parentElement.style.opacity = 1 - T.MathUtils.smoothstep(age, 1860, 2550)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(render)
  }
  frame = requestAnimationFrame(render)
  return () => {
    cancelAnimationFrame(frame)
    shape.dispose()
    material.dispose()
    earth.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
