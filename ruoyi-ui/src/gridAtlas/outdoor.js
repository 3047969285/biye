import { installAlps } from './skyline'
import { mountainMaterial } from './valley'
import { payload } from '../../public/cad/payload.js'
import { loadVerge } from './verge'
import { loadSteel, loadDetails, surfaceImage } from './siteAssets'
import { idle } from './idle'
import * as T from 'three'

// Load once for this viewer. The procedural surface remains usable offline or on a failed request.
export function outdoor(view) {
  if (view.assets) {
    clearTimeout(view.mapTimer)
    return view.loadMaps?.()
  }
  const assets = view.assets = []
  const base = process.env.BASE_URL + 'atlas/'
  const garden = view.garden
  loadVerge(view,garden)
  const queue = []
  function upload() {
    if (view.stopped) return
    const {texture,target,field} = queue.shift()
    view.renderer.initTexture(texture)
    for (const uniforms of Array.isArray(target) ? target : [target]) {
      uniforms[field].value = texture
      if (field==='panorama') {
        fadeHorizon(view,uniforms)
        continue
      }
      const flag = ['rockMap','reliefMap','packedMap','cavity','plate','satin'].includes(field)
        ? field.replace('Map','')+'Ready' : 'ready'
      uniforms[flag].value = 1
    }
    view.invalidate()
    if (queue.length) requestAnimationFrame(() => idle(upload))
  }
  function attach(texture, target, field) {
    if (view.stopped) { texture.image?.close?.(); return texture.dispose() }
    assets.push(texture)
    queue.push({texture,target,field})
    if (queue.length === 1) idle(upload)
  }
  function tile(url, uniforms, field='albedo') {
    surfaceImage(view,url).then(texture => {
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      if (view.ratio>=1 && field==='albedo') texture.anisotropy=4
      if (field === 'albedo' || field === 'plate') texture.colorSpace = T.SRGBColorSpace
      attach(texture,uniforms,field)
    }).catch(()=>{ /* Procedural fallback remains active. */ })
  }
  new T.TextureLoader().load(base+'woodland.webp', texture => {
    texture.colorSpace = T.SRGBColorSpace
    attach(texture,garden.getObjectByName('远景林带').material.uniforms,'leaves')
  })
  tile('leafy_grass.webp', garden.getObjectByName('山谷地形').material.uniforms)
  tile('rock-3.webp',garden.getObjectByName('坡地岩群').material.uniforms,'rockMap')
  loadPaving(view,tile,loadSteel(view,attach),garden)
  const sky=garden.getObjectByName('自然天光').material.uniforms
  view.loadAlps=()=>{
    view.loadAlps=null
    installAlps(view,garden,()=>mountainMaterial(sky)).catch(()=>{view.loadAlps=retry})
  }
  const retry=view.loadAlps
  async function loadPanorama(width) {
    let objectUrl
    try {
      const url=base+'pasture_'+width+'.webp'
      if(width>2048) {
        const data=await payload(url)
        if(view.stopped) return
        objectUrl=URL.createObjectURL(new Blob([data],{type:'image/webp'}))
      }
      const texture=await new T.TextureLoader().loadAsync(objectUrl || url)
      texture.colorSpace=T.SRGBColorSpace
      texture.wrapS=T.RepeatWrapping
      attach(texture,sky,'panorama')
    } catch {
      if(width>2048 && !view.stopped) loadPanorama(2048)
    } finally {
      if(objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }
  loadPanorama(view.domestic || view.ratio<1 || view.renderer.capabilities.maxTextureSize<6144 ? 2048 : 6144)
}

function loadPaving(view,tile,pending,garden) {
  const groups = new Map()
  view.root.traverse(mesh => {
    const data = mesh.material?.userData
    if (!data?.family) return
    if (data.family==='gravel_stones') data.canopy=garden.getObjectByName('山谷地形').material.uniforms
    const name = data.family === 'sump' ? 'gravel_stones' : data.family
    if (!groups.has(name)) groups.set(name,new Set())
    groups.get(name).add(data.surface)
  })
  for (const [name,set] of groups) {
    const destinations=[...set]
    if (name==='gravel_stones') destinations.push(garden.getObjectByName('坡地岩群').material.uniforms)
    if (name==='asphalt_02') destinations.push(garden.getObjectByName('站外路面').material.userData.road)
    tile(name+'_diff_1k.jpg',destinations)
  }
  if (view.ratio >= 1) for (const [name,set] of groups) {
    pending.push([name+'_nor_gl_1k.jpg',[...set],'reliefMap'],[name+'_arm_1k.jpg',[...set],'packedMap'])
  }
  const next = () => {
    if (view.stopped || !view.yard) return
    if (!view.tween && !view.arriving && !view.stride && !view.turning) {
      if (!pending.length) return loadDetails(view,garden)
      tile(...pending.shift())
    }
    view.mapTimer=setTimeout(next,180)
  }
  view.loadMaps = next
  view.mapTimer=setTimeout(next,500)
}


// Both materials reference the same uniform. A late image should not pop into view.
function fadeHorizon(view,sky) {
  const start=performance.now()
  function frame(now) {
    if (view.stopped) return
    sky.photoReady.value=view.yard ? T.MathUtils.smootherstep(now-start,0,480) : 1
    view.invalidate()
    if (sky.photoReady.value<1) requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
