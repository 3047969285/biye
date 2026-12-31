import * as T from 'three'

// World coordinates shared with the service lane, gate and building geometry.
export function siteLighting(garden) {
  const rig = new T.Group()
  rig.name = '场站照明'
  const bulbs = [
    ...[-4.17,-.18,3.72].map(z => [-6.98,2.644,z,.296,.047,.214]),
    ...[-5.71,5.75].map(z => [8.37,3.304,z,.45,.084,.226]),
    ...[3.76,5.63].map(x => [x,.96,6.17,.15,.112,.15])
  ]
  const material = new T.MeshBasicMaterial({color:0xffeac0})
  const lamps = new T.InstancedMesh(new T.BoxGeometry(),material,bulbs.length)
  const pose = new T.Matrix4()
  bulbs.forEach(([x,y,z,w,h,d],i) => lamps.setMatrixAt(i,pose.makeScale(w,h,d).setPosition(x,y,z)))
  rig.add(lamps)
  const halos = new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{level:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 pos=modelViewMatrix*instanceMatrix[3];
        pos.xy+=position.xy*instanceMatrix[0].x;
        pos.z+=.16;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`varying vec2 v;uniform float level;
      void main(){
        float d=dot(v,v);
        float glow=exp(-d*7.)*.31+exp(-d*54.)*.64;
        gl_FragColor=vec4(1.,.84,.58,glow*level);
      }`
  }),bulbs.length)
  bulbs.forEach(([x,y,z,w],i) => halos.setMatrixAt(i,pose.makeScale(w*5,1,1).setPosition(x,y,z)))
  rig.add(halos)
  // Pool adjacent lamps to bound the number of unshadowed lights per fragment.
  for (const [x,y,z,power] of [[-6.74,2.43,3.68,9],[-6.74,2.43,-2.65,8],[7.97,3.08,5.38,11],[4.66,1.18,6.26,1.7]]) {
    const light = new T.PointLight(0xffdc9f,0,6.5)
    light.position.set(x,y,z)
    light.userData.power = power
    rig.add(light)
  }
  rig.setLevel = value => {
    rig.level = value
    lamps.visible = halos.visible = value > .01
    halos.material.uniforms.level.value = value
    material.color.setHex(0xffebbd).multiplyScalar(.28+value*1.35)
    for (const light of rig.children) if (light.isPointLight) light.intensity = value*light.userData.power
  }
  rig.setLevel(0)
  garden.add(rig)
}
