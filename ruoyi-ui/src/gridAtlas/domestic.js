import * as T from 'three'
import { idle } from './idle'
import { checkTerrain, localTerrain } from './terrainStore'
import { radialGeometry } from './skyline'

const base=(process.env.BASE_URL || '/')+'atlas/'
let registry

export function regionProfile(index,{region,city}) {
  const code=index[region+'/'+city]
  const parent=index[region+'/']
  if(!code && !parent) return null
  return {code:code || parent,place:code && city ? city : region}
}

async function profile(place) {
  if(place.key) {
    const data=await localTerrain(place.key).catch(()=>null)
    if(data) return {data,caption:'站址地形 · 本机',coarse:false}
  }
  if(!registry) registry=fetch(base+'regions/index.json').then(res=>res.json())
    .catch(err=>{registry=null;throw err})
  const area=regionProfile(await registry,place)
  if(!area) throw Error('无区域数据')
  const coarse=area.code!=='370200'
  const response=await fetch(base+(coarse ? 'regions/'+area.code+'.dem' : 'qingdao.dem'))
  if(!response.ok) throw Error('缺少高程文件')
  return {data:await response.arrayBuffer(),coarse,cover:!coarse,caption:area.place+' · 区域参考'}
}

export function domesticGeometry(data,coarse,low) {
  const values=checkTerrain(data,coarse)
  return radialGeometry(values.subarray(1),low,{
    sectors:coarse?96:384,rings:coarse?48:144,range:coarse?48000:24000,
    base:values[0],unit:1,skirt:true
  })
}

const reliefShaders={
  vertexShader:`
    varying vec3 pt;
    void main(){
      pt=position;
      vec4 clip=projectionMatrix*viewMatrix*vec4(position,1.);
      gl_Position=clip.xyww;
    }`,
  fragmentShader:`
    varying vec3 pt;
    uniform vec3 grade,sunDir;
    uniform float cloud,ready;
    uniform sampler2D albedo,landCover;
    uniform float mapped;
    void main(){
      vec3 n=normalize(cross(dFdx(pt),dFdy(pt)));
      if(n.y<0.) n=-n;
      float range=distance(pt,cameraPosition);
      float light=.53+.65*max(0.,dot(n,sunDir));
      float crag=smoothstep(.16,.58,1.-n.y)*(1.-smoothstep(.98,1.,1.-n.y));
      // A broad vegetation mask and a separate canopy scale survive minification.
      vec2 uv=(pt.xz+pt.y*vec2(1.8,3.1))*.00054;
      float cover=texture2D(albedo,uv).g+texture2D(albedo,uv.yx*5.3).r;
      float woodland=smoothstep(.21,.49,cover+.18*(1.-n.y));
      vec3 canopy=mix(vec3(.109,.158,.061),vec3(.026,.071,.049),woodland);
      vec3 land=mix(canopy,vec3(.239,.222,.193),crag);
      land*=mix(light,.82,cloud)*mix(1.,clamp(.71+cover,.75,1.36),ready);
      vec3 fractions=texture2D(landCover,pt.xz/26400.+.5).rgb;
      vec3 mappedLand=mix(land,vec3(.031,.081,.045)*light,fractions.r);
      mappedLand=mix(mappedLand,vec3(.225,.212,.185)*light,fractions.b);
      mappedLand=mix(mappedLand,vec3(.056,.15,.208),fractions.g);
      land=mix(land,mappedLand,mapped);
      vec3 air=mix(vec3(.49,.61,.74),vec3(.54,.58,.61),cloud);
      float haze=1.-exp(-range*mix(.00014,.00031,cloud));
      float backlight=max(0.,dot(normalize(pt-cameraPosition),sunDir));
      air+=vec3(.13,.09,.05)*pow(backlight,6.)*(1.-cloud);
      gl_FragColor=vec4(mix(land,air,.18+.79*haze)*grade,1.);
      #include <colorspace_fragment>
    }`
}

export async function selectTerrain(view,place,report) {
  const garden=view.garden
  if(!garden || !view.yard) return
  const ticket=view.reliefTicket={}
  const sky=garden.getObjectByName('自然天光').material.uniforms
  const alps=garden.getObjectByName('阿尔卑斯高程地形')
  const current=garden.getObjectByName('国内高程地形')
  if(current) {
    current.removeFromParent()
    current.geometry.dispose()
    current.material.dispose()
  }
  const domestic=Boolean(place?.region || place?.site)
  sky.domestic.value=domestic ? 1 : 0
  if(alps) alps.visible=!domestic
  report(domestic ? '地形加载中' : '')
  view.invalidate()
  if(!domestic) return view.loadAlps?.()
  const valid=()=>!view.stopped && view.reliefTicket===ticket && view.garden===garden
  try {
    const {data,caption,coarse,cover}=await profile(place)
    if(!valid()) return
    const heights=checkTerrain(data,coarse)
    idle(()=>{
      if(!valid()) return
      const geo=domesticGeometry(heights.buffer,coarse,view.ratio<1)
      const {albedo,ready}=garden.getObjectByName('山谷地形').material.uniforms
      const material=new T.ShaderMaterial({
        ...reliefShaders,side:T.DoubleSide,depthWrite:false,uniforms:{...sky,albedo,ready,landCover:{value:null},mapped:{value:0}}
      })
      const mesh=new T.Mesh(geo,material)
      mesh.name='国内高程地形'
      mesh.frustumCulled=false
      mesh.renderOrder=11
      garden.add(mesh)
      if(cover) new T.TextureLoader().load(base+'qingdao-cover.png',texture=>{
        if(!valid()) return texture.dispose()
        texture.flipY=false
        texture.needsUpdate=true
        material.uniforms.landCover.value=texture
        material.uniforms.mapped.value=1
        material.addEventListener('dispose',()=>texture.dispose())
        view.invalidate()
      })
      report(caption)
      view.invalidate()
    })
  } catch {
    if(valid()) report('区域高程缺失')
  }
}
