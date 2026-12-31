import * as T from 'three'

export const sun = new T.Vector3(-9, 8, 4).normalize()

// A low-resolution HDR sky for reflections only. Reuse one filtered environment
// for the yard and its equipment, without a per-frame reflection capture.
export function daylight(renderer) {
  const sky = new T.Scene()
  const dome = new T.Mesh(new T.SphereGeometry(8, 16, 8), new T.ShaderMaterial({
    side: T.BackSide, uniforms: { sunDir: { value: sun } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform vec3 sunDir;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        vec3 sky=mix(vec3(1.65,1.85,2.05),vec3(.27,.52,.94),sqrt(h));
        vec3 ground=mix(vec3(.105,.135,.15),vec3(.5,.52,.44),pow(1.-abs(d.y),5.));
        // Broad broken cloud reflections and a darker distant tree line.
        float bank=sin(8.*d.x+2.*sin(d.z*4.))+sin(14.*d.y-3.*d.z);
        sky+=vec3(.77,.79,.82)*smoothstep(.62,1.9,bank)*smoothstep(.05,.23,h);
        float ridge=.026+.013*sin(d.x*38.)+.008*cos(d.z*51.);
        vec3 light=mix(ground,sky,smoothstep(ridge-.014,ridge+.014,d.y));
        float sun=max(dot(d,sunDir),0.);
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
