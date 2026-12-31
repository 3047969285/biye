import { payload } from '../../public/cad/payload.js'
import { shrubWind } from './breeze'
import * as T from 'three'
import { idle } from './idle'

const base = (process.env.BASE_URL || '/')+'atlas/'

export async function localModel(name) {
  if(name==='control-panel') {
    const [module,bytes]=await Promise.all([import('./assetPreview'),payload(base+name+'.glb')])
    return module.preview(bytes)
  }
  const [module,response] = await Promise.all([import('./assetPreview'),fetch(base+name+'.glb')])
  if (!response.ok) throw Error('模型加载失败')
  return module.preview(await response.arrayBuffer())
}

// Share one set of shader uniforms across both main transformer bays.
export function steelFinish(material, finish) {
  const maps = material.userData.steel = {
    cavity:{value:null}, cavityReady:{value:0},
    plate:{value:null}, plateReady:{value:0}, satin:{value:null}, satinReady:{value:0}
  }
  material.customProgramCacheKey = () => 'outdoor-steel-v2'
  material.onBeforeCompile = shader => {
    finish(shader)
    Object.assign(shader.uniforms,maps)
    shader.fragmentShader = `
      uniform highp sampler3D cavity;
      uniform sampler2D plate,satin;
      uniform float cavityReady,plateReady,satinReady;
    ` + shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      vec3 nWorld=inverseTransformDirection(normalize(vNormal),viewMatrix);
      vec3 along=abs(nWorld);
      vec2 uvSteel=along.y>.7 ? plant.xz : along.x>.7 ? plant.zy : plant.xy;
      uvSteel*=.72;
      float rolled=texture2D(satin,uvSteel).r;
      vec3 sheet=texture2D(plate,uvSteel).rgb;
      float coat=mix(.25,.68,smoothstep(.22,.65,metalness));
      diffuseColor.rgb*=mix(vec3(1.),clamp(.62+1.15*sheet,.56,1.38),plateReady*coat);
      roughnessFactor=clamp(roughnessFactor+satinReady*(rolled-.48)*coat,.23,.86);
      // Water follows the vertical casing. Use a second aspect ratio of the
      // existing satin map for runoff, with no extra material or file.
      vec2 drainUV=vec2(plant.x+plant.z,plant.y)*vec2(2.61,.24);
      float residue=texture2D(satin,drainUV).r;
      float streak=smoothstep(.41,.72,residue)*vertical*satinReady;
      float dull=streak*(.18+.47*foot+.33*run);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.76,.68,.54),dull);
      roughnessFactor=min(.94,roughnessFactor+.12*streak);
      vec3 localTank=plant-vec3(plant.x < -1. ? -3.3 : 1.3,1.41485,2.55);
      vec3 samplePos=(localTank/.71+vec3(2.65,1.84,2.65)+nWorld*.108)/5.3;
      float access=texture(cavity,samplePos).r;
      float shade=mix(1.,smoothstep(.06,.95,access),cavityReady);`)
      .replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse*=.29+.71*shade;
      reflectedLight.indirectSpecular*=.35+.65*shade;`)
  }
}

export function loadSteel(view,attach) {
  const surfaces = new Set()
  view.root.traverse(m=>{
    if (m.material?.userData.steel) surfaces.add(m.material.userData.steel)
  })
  if (!surfaces.size) return []
  const rows = [...surfaces]
  new T.FileLoader().setResponseType('arraybuffer').load(base+'transformer.ao',bytes=>{
    if (view.stopped || bytes.byteLength!==64**3) return
    const tex = new T.Data3DTexture(new Uint8Array(bytes),64,64,64)
    tex.format=T.RedFormat
    tex.minFilter=tex.magFilter=T.LinearFilter
    tex.needsUpdate=true
    attach(tex,rows,'cavity')
  })
  if (view.ratio<1) return []
  return [['metal_plate_02_diff_1k.jpg',rows,'plate'],['metal_plate_02_rough_1k.jpg',rows,'satin']]
}

export function fitButton(view) {
  if (view.stopped) return
  if (view.yard && view.fittings && !view.buttonLoading) {
    view.buttonLoading=true
    localModel('pushbutton').then(asset=>{
      if (view.stopped) return asset.dispose()
      const key = asset.root.children[0]
      key.scale.setScalar(.0033)
      key.position.set(1.25,.21,1.433)
      view.fittings.add(key)
      for (const item of view.mounts) item.mesh?.add(key.clone())
      view.invalidate()
    }).catch(()=>{ view.buttonLoading=false })
  }
}

export function loadDetails(view,garden) {
  if (view.stopped || garden.userData.planting) return
  garden.userData.planting = true
  const jobs = [localModel('shrub'),surfaceImage(view,'shrub_02_diff_1k.jpg',false),surfaceImage(view,'shrub_02_alpha_1k.jpg',false)]
  Promise.allSettled(jobs).then(results=>{
    const [plants,map,alphaMap] = results.map(x=>x.value)
    if (view.stopped || !plants || !map || !alphaMap) {
      plants?.dispose()
      for (const t of [map,alphaMap]) { t?.image?.close?.(); t?.dispose() }
      return
    }
    map.colorSpace=T.SRGBColorSpace
    map.flipY=alphaMap.flipY=false
    view.assets.push(map,alphaMap)
    idle(()=>{
      if (view.stopped) return plants.dispose()
      plantBorder(garden,plants.root,map,alphaMap,view.ratio<1)
      view.invalidate()
    })
  })
}

function plantBorder(garden,root,map,alphaMap,economy) {
  const material=new T.MeshLambertMaterial({map,alphaMap,side:T.DoubleSide,alphaTest:.56,emissiveMap:map,emissive:0x696d59})
  shrubWind(material,garden.userData.wind)
  const pose=new T.Object3D()
  root.children.forEach((source,index)=>{
    source.material.dispose()
    const count=economy ? 3 : 10
    const mesh=new T.InstancedMesh(source.geometry,material,count)
    mesh.name='实景灌木'
    const side=index ? 1 : -1
    for (let i=0;i<count;i++) {
      const h=.41+.29*Math.sin(i*4+index)**2
      pose.position.set(side*(9.5+.24*Math.sin(i*13)),-.15,-5.5+i*11/(count-1))
      pose.rotation.y=i*2.4+side
      pose.scale.setScalar(h)
      pose.updateMatrix()
      mesh.setMatrixAt(i,pose.matrix)
      mesh.setColorAt(i,new T.Color().setHSL(.22+.055*Math.sin(i),.22,.58+.14*Math.sin(3*i)))
    }
    mesh.receiveShadow=!economy
    garden.add(mesh)
  })
}

// Decode outside the render loop. At half resolution a 1K RGBA map uses a
// quarter of the texture storage, with its mip chain reduced proportionally.
export async function surfaceImage(view,name,flip=true,width=512) {
  const url = base+name
  if (view.ratio<1 && typeof createImageBitmap==='function') {
    try {
      const response=await fetch(url)
      if (!response.ok) throw Error('贴图不可用')
      const bitmap=await createImageBitmap(await response.blob(),{
        resizeWidth:width,resizeHeight:width,resizeQuality:'medium',
        imageOrientation:flip ? 'flipY' : 'none',premultiplyAlpha:'none',colorSpaceConversion:'none'
      })
      const texture=new T.Texture(bitmap)
      texture.flipY=false
      texture.needsUpdate=true
      return texture
    } catch {
      // Older browsers without bitmap resizing can still load the original.
    }
  }
  const texture=await new T.TextureLoader().loadAsync(url)
  texture.flipY=flip
  if (texture.image.decode) await texture.image.decode().catch(()=>{})
  return texture
}
