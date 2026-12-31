// One time source shared by all plant materials, including the preloaded yard.
// Advance only on visible frames. Clamp the first delta after a hidden tab.
export function stepWind(view,time,still) {
  const wind=view.yard && view.garden?.userData.wind
  if (!wind || still) {
    view.windFrame=null
    if (wind) wind.value=0
    return false
  }
  const dt=time-(view.windFrame ?? time)
  view.windFrame=time
  wind.value+=Math.min(.08,Math.max(0,dt*.001))
  return true
}

// World-space gusts travel diagonally across the valley. No camera input.
// Polynomial tip weights keep roots fixed. The high-frequency component
// varies within a crown instead of rotating the whole tree as one piece.
export const breeze=`
  uniform float windTime;
  float gust(vec2 p) {
    float phase=dot(p,vec2(.76,.34))-windTime*1.62;
    return (.59+.26*sin(phase*.41)+.15*sin(phase*.83+p.y*.52))
      *(.63+.37*sin(phase));
  }
  vec3 bend(vec3 p,vec3 root,float weight,float flex,float flutter) {
    float t=windTime;
    float wave=gust(root.xz);
    float sway=sin(t*2.34-dot(root.xz,vec2(1.07,.64)));
    float ripple=sin(dot(p,vec3(5.8,9.4,4.1))-t*5.1);
    float amount=(wave*(1.+flutter*ripple)+.19*sway)*weight*flex*smoothstep(0.,.8,t);
    return p+vec3(.89,-.11,.44+.16*sway)*amount;
  }
`

export function shrubWind(material,wind) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.windTime=wind
    shader.vertexShader=breeze+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      vec3 point=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 shift=bend(point,root,smoothstep(.04,1.,position.y),.052,.39)-point;
      mat3 basis=mat3(instanceMatrix);
      transformed+=transpose(basis)*shift/dot(basis[0],basis[0]);`)
  }
}
