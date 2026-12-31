import { leafShade, shadeLinks } from './leafShade'
import { breeze } from './breeze'

// World-scale projection keeps adjacent strips of concrete continuous. All
// three maps are optional so the first frame can draw before image decode.
export function pavingMaterial(material, family) {
  const surface = material.userData.surface = {
    wet:{value:0}, albedo:{value:null}, ready:{value:0},
    reliefMap:{value:null}, packedMap:{value:null}, reliefReady:{value:0}, packedReady:{value:0}
  }
  material.userData.family = family
  material.roughness = .89
  material.metalness = 0
  const wall = family === 'concrete_wall_004'
  const pit = family === 'sump'
  const road = family === 'asphalt_02'
  const gravel = family === 'gravel_stones'
  material.customProgramCacheKey = () => 'yard-' + family
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,surface)
    if (gravel) Object.assign(shader.uniforms,shadeLinks(material.userData))
    shader.vertexShader = 'varying vec3 sitePoint; varying vec3 faceAxis;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
       sitePoint=(instanceMatrix*vec4(position,1.)).xyz;
       faceAxis=abs(normalize(mat3(instanceMatrix)*normal));`)
    shader.fragmentShader = `
      ${gravel ? breeze+leafShade+'uniform float cloud,leafDepth;' : ''}
      varying vec3 sitePoint; varying vec3 faceAxis;
      uniform sampler2D albedo,reliefMap,packedMap;
      uniform float ready,wet,reliefReady,packedReady;
    ` + shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 yardUv=sitePoint.xz;
      vec2 tileUv=${wall ? '(faceAxis.y>.5 ? yardUv : faceAxis.x>.5 ? sitePoint.zy : sitePoint.xy)*.49' :
        'yardUv*'+(road ? '.38' : pit ? '.94' : '.81')};
      vec3 orm=mix(vec3(1.,.9,0.),texture2D(packedMap,tileUv).rgb,packedReady);
      vec3 texel=texture2D(albedo,tileUv).rgb;
      float lum=dot(texel,vec3(.24,.65,.11));
      diffuseColor.rgb*=mix(vec3(1.),clamp(.35+texel*${road ? '6.' : wall ? '2.6' : '9.5'},.32,1.9),ready);
      diffuseColor.rgb*=mix(.22,1.,orm.r);
      ${wear(wall,pit,road)}
      ${gravel ? vergeShadow : ''}
      float damp=wet*smoothstep(-1.,.65,variation+.34*(1.-orm.g)+.18*lum);
      diffuseColor.rgb*=1.-.38*damp;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(orm.g,.45,.98),.17,damp*.89);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=orm.b;`)
      .replace('#include <normal_fragment_maps>',bump)
  }
}

const bump = `#include <normal_fragment_maps>
  vec3 nTile=texture2D(reliefMap,tileUv).xyz*2.-1.;
  vec3 dxp=dFdx(-vViewPosition),dyp=dFdy(-vViewPosition);
  vec2 dxuv=dFdx(tileUv),dyuv=dFdy(tileUv);
  vec3 a=cross(dyp,normal),b=cross(normal,dxp);
  vec3 t=a*dxuv.x+b*dyuv.x;
  vec3 bit=a*dxuv.y+b*dyuv.y;
  float gain=inversesqrt(max(1.e-16,max(dot(t,t),dot(bit,bit))));
  normal=normalize(normal+(t*nTile.x+bit*nTile.y)*gain*reliefReady*(.56-.36*damp));`

function wear(wall,pit,road) {
  const wash = `float variation=sin(yardUv.x*3.+sin(yardUv.y*7.))*sin(yardUv.y*2.+yardUv.x);`
  if (wall) return wash+`
    float stain=sin(tileUv.x*65.+sin(tileUv.x*119.));
    diffuseColor.rgb*=mix(vec3(.44,.39,.31),vec3(1.),smoothstep(.015,.26+.046*stain,sitePoint.y));
    diffuseColor.rgb*=.94+.06*stain;`
  if (road) return wash+`
    float lane=min(abs(abs(yardUv.x+.795)-5.455),min(abs(yardUv.y-4.91),abs(yardUv.y+5.48)));
    float tire=1.-smoothstep(.035,.16,abs(lane-.39));
    diffuseColor.rgb*=.93-.18*tire*(.75+.25*variation)+.083*variation;`
  const bay = 'vec2 bay=vec2(abs(abs(yardUv.x+1.)-2.3),yardUv.y);'
  if (pit) return wash+bay+`
    float edge=min(abs(bay.x-.866)-.16,1.36-abs(bay.y-2.55));
    float wheel=length(vec2(abs(bay.x-.866),abs(abs(bay.y-2.55)-.625)));
    diffuseColor.rgb*=mix(.23,1.,smoothstep(0.,.24,edge)*smoothstep(.06,.31,wheel))
      *(.5+.5*smoothstep(.77,1.47,length((bay-vec2(0.,2.55))*vec2(.82,1.12))));`
  return wash+bay+`
    vec2 pad=max(abs(bay-vec2(0.,2.55))-vec2(1.845,1.38),0.);
    vec2 wall=max(abs(yardUv-vec2(7.01,-3.45))-vec2(1.4,2.065),0.);
    vec2 aisle=max(abs(bay-vec2(0.,-3.))-vec2(1.55,.645),0.);
    vec2 base=max(abs(bay-vec2(0.,-1.27))-vec2(1.55,.335),0.);
    float edge=min(min(length(pad),length(wall)),min(length(aisle),length(base)));
    vec2 border=vec2(8.78,6.11)-abs(yardUv);
    if (yardUv.y>0. && yardUv.x>3.76 && yardUv.x<5.63) border.y=1.;
    float lamp=max(abs(yardUv.x+7.48),min(abs(yardUv.y+4.17),min(abs(yardUv.y+.18),abs(yardUv.y-3.72))))-.14;
    vec2 hydrant=abs(yardUv-vec2(-7.93,2.12))-vec2(.455,.27);
    float foot=min(min(border.x,border.y),min(lamp,max(hydrant.x,hydrant.y)));
    foot=min(foot,abs(yardUv.x+7.17)-.075);
    diffuseColor.rgb*=mix(vec3(.29,.26,.21),vec3(1.),smoothstep(-.015,.16+.045*variation,foot));
    diffuseColor.rgb*=(.88+.08*variation)*mix(.31,1.,smoothstep(0.,.32,edge));`
}

const vergeShadow = `
  float footprint=length(fwidth(yardUv));
  if (leafDepth<.5 && leafReady>.5 && (abs(yardUv.x)>5. || yardUv.y< -3.5)) {
    float sway=gust(yardUv)*smoothstep(0.,.8,windTime);
    float cover=crownShadow(yardUv,sway,footprint);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.36,.43,.53),cover*(1.-.78*cloud));
  }`
