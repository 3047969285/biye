// One mask for the hillside and the gravel. Project three height bands
// back toward the sun, then filter the gaps with real canopy alpha.
export const leafShade = `
  uniform sampler2D groundShade,leafMask;
  uniform vec3 sunDir;
  uniform float leafReady;
  float crownShadow(vec2 p,float sway,float footprint) {
    vec2 ray=sunDir.xz/max(.35,sunDir.y);
    vec2 offset=vec2(.89,.44)*sway;
    vec2 uv=p/144.+.5;
    vec2 slope=(ray-offset*.037)/144.;
    float low=textureLod(groundShade,uv+slope*.72,0.).g;
    float mid=textureLod(groundShade,uv+slope*1.46,0.).b;
    float high=textureLod(groundShade,uv+slope*2.23,0.).a;
    float shadow=max(low,max(mid,high));
    if(shadow<.005 || leafReady<.5 || footprint>.16) return shadow;
    vec2 q=p+ray*1.72-offset*.072;
    vec2 fold=abs(fract(mat2(.42,.27,-.27,.42)*q)-.5);
    float lod=max(0.,log2(max(.001,footprint)*138.));
    float leaves=textureLod(leafMask,vec2(.167,.743)+fold*vec2(.33,.37),lod).a;
    float gaps=mix(.19,1.21,smoothstep(.33,.93,leaves));
    return min(1.,shadow*mix(gaps,1.,smoothstep(.035,.16,footprint)));
  }
`

// A yard can compile before the terrain exists. Keep its uniforms live
// across the first upload without recompiling materials during inspection.
export function shadeLinks(data) {
  const read=(key,fallback)=>({get value(){return data.canopy?.[key].value ?? fallback}})
  return {
    sunDir:read('sunDir',{x:0,y:1,z:0}),groundShade:read('groundShade',null),
    leafDepth:read('leafDepth',0),leafMask:read('leafMask',null),leafReady:read('leafReady',0),
    windTime:read('windTime',0),cloud:read('cloud',1)
  }
}
