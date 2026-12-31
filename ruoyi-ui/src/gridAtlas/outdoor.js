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
  const queue = []
  function upload() {
    if (view.stopped) return
    const {texture,target,field} = queue.shift()
    view.renderer.initTexture(texture)
    for (const uniforms of Array.isArray(target) ? target : [target]) {
      uniforms[field].value = texture
      const flag = ['reliefMap','packedMap','cavity','plate','satin'].includes(field)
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
      if (field === 'albedo' || field === 'plate') texture.colorSpace = T.SRGBColorSpace
      attach(texture,uniforms,field)
    }).catch(()=>{ /* Procedural fallback remains active. */ })
  }
  new T.TextureLoader().load(base+'treeline.webp', texture => {
    texture.colorSpace = T.SRGBColorSpace
    attach(texture,garden.getObjectByName('远景林带').material.uniforms,'leaves')
  })
  tile('aerial_grass_rock_diff_1k.jpg', garden.getObjectByName('山谷地形').material.uniforms)
  loadPaving(view,tile,loadSteel(view,attach),garden)
  new T.FileLoader().setResponseType('arraybuffer').load(base+'kloppenheim_06.rgb9e5', bytes => {
    if (view.stopped || bytes.byteLength !== 1024*256*4) return
    const texture = new T.DataTexture(new Uint32Array(bytes),1024,256,T.RGBFormat,T.UnsignedInt5999Type)
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.needsUpdate = true
    texture.wrapS = T.RepeatWrapping
    attach(texture,garden.getObjectByName('自然天光').material.uniforms,'radiance')
  })
}

function loadPaving(view,tile,pending,garden) {
  const groups = new Map()
  view.root.traverse(mesh => {
    const data = mesh.material?.userData
    if (!data?.family) return
    const name = data.family === 'sump' ? 'gravel_road' : data.family
    if (!groups.has(name)) groups.set(name,new Set())
    groups.get(name).add(data.surface)
  })
  for (const [name,set] of groups) tile(name+'_diff_1k.jpg',[...set])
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
