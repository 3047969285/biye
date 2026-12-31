import * as T from 'three'

// A low-resolution HDR sky for reflections only. Reuse one filtered environment
// for the yard and its equipment, without a per-frame reflection capture.
export function daylight(renderer) {
  const sky = new T.Scene()
  const dome = new T.Mesh(new T.SphereGeometry(8, 16, 8), new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        vec3 sky=mix(vec3(1.95,2.16,2.38),vec3(.32,.62,1.16),sqrt(h));
        vec3 ground=mix(vec3(.18,.21,.22),vec3(.65,.66,.59),pow(1.-abs(d.y),5.));
        vec3 light=mix(ground,sky,smoothstep(-.04,.07,d.y));
        float sun=max(dot(d,normalize(vec3(-9.,8.,4.))),0.);
        light+=vec3(1.,.88,.68)*(4.*pow(sun,18.)+32.*pow(sun,380.));
        gl_FragColor=vec4(light,1.);
      }`
  }))
  sky.add(dome)
  const pm = new T.PMREMGenerator(renderer)
  try {
    return pm.fromScene(sky, 0, .1, 20)
  } finally {
    pm.dispose()
    dome.geometry.dispose()
    dome.material.dispose()
  }
}
