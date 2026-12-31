import * as T from 'three'

// A single transparent pass. The station sensor selects the effect, not a simulated rain gauge.
export function precipitation(view,mode) {
  const snowy = /雪|snow/i.test(mode.weather)
  const wet = snowy || mode.wet
  if (!wet || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (view.drops) view.drops.visible = false
    view.falling = null
    return
  }
  if (!view.drops) {
    const geometry = new T.BufferGeometry()
    const count = view.ratio < 1 ? 420 : 1250
    const xyz = new Float32Array(count*6)
    for (let i=0;i<count;i++) {
      const x = Math.random()*26-13, y = Math.random()*11, z = Math.random()*24-12
      xyz.set([x,y,z,x,y,z],i*6)
    }
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
    const material = new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{seconds:{value:0},snow:{value:0}},
      vertexShader:`
        uniform float seconds,snow;
        void main(){
          vec3 p=position;
          float end=mod(float(gl_VertexID),2.);
          p.y=mod(p.y-seconds*mix(6.,.75,snow),11.)+end*mix(.17,.045,snow);
          p.x+=snow*.3*sin(seconds+position.z)-p.y*.1;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float snow;
        void main(){gl_FragColor=vec4(.79,.88,.96,.22+.35*snow);}
      `
    })
    view.drops = new T.LineSegments(geometry,material)
    view.drops.frustumCulled = false
    view.scene.add(view.drops)
  }
  view.drops.visible = true
  const uniforms = view.drops.material.uniforms
  uniforms.snow.value = snowy ? 1 : 0
  view.falling = time => { uniforms.seconds.value = (time/1000)%440 }
}
