import * as T from 'three'
import { idle } from './idle'

export function fitToSlot(asset,group) {
  const box = new T.Box3().setFromObject(group)
  const size = box.getSize(new T.Vector3())
  const extent = asset.bounds.getSize(new T.Vector3())
  if (Math.min(extent.x,extent.y,extent.z) <= extent.length()*1e-6 || asset.root.userData.skipped)
    throw Error('不完整的机位资产')
  const scale = Math.min(size.x/extent.x,size.y/extent.y,size.z/extent.z)
  const center = box.getCenter(new T.Vector3())
  center.y = box.min.y + extent.y*scale/2
  asset.root.position.sub(asset.bounds.getCenter(new T.Vector3())).multiplyScalar(scale).add(center)
  asset.root.scale.multiplyScalar(scale)
  asset.root.traverse(m => {
    if (m.isMesh) m.castShadow = m.receiveShadow = true
  })
}

export function clearStation(view) {
  const job = view.replacements
  if (!job) return
  job.cancel?.()
  for (const [group,asset] of job.loaded) {
    group.visible = true
    view.scene.remove(asset.root)
    asset.dispose()
  }
  view.replacements = null
  view.key.shadow.needsUpdate = true
  view.invalidate()
}

// Decode one file at a time, only after the entry camera has settled.
export function replaceSlots(view,signature,load,failed) {
  if (!view.yard || signature === view.replacements?.signature) return
  clearStation(view)
  const queue = JSON.parse(signature)
  if (!queue.length) return
  const job = view.replacements = {signature,loaded:new Map()}
  async function next() {
    if (view.replacements !== job) return
    if (view.tween || view.arriving || document.hidden) {
      const timer = setTimeout(next,150)
      job.cancel = () => clearTimeout(timer)
      return
    }
    const row = queue.shift()
    const group = view.root.children.find(g => g.userData.slot === row.slot)
    let asset
    try {
      if (!group) throw Error('机位不存在')
      asset = await load(row)
      if (view.replacements !== job) return asset.dispose()
      fitToSlot(asset,group)
      job.loaded.set(group,asset)
      group.visible = false
      view.scene.add(asset.root)
      view.key.shadow.needsUpdate = true
      view.invalidate()
    } catch {
      asset?.dispose()
      if (view.replacements === job) failed(row)
    }
    if (queue.length && view.replacements === job) job.cancel = idle(next)
  }
  job.cancel = idle(next)
}

export function stationHit(view,ray) {
  let nearest
  if (view.yard && view.replacements) for (const [group,asset] of view.replacements.loaded) {
    const hit = ray.intersectObject(asset.root)[0]
    if (hit && (!nearest || hit.distance < nearest.distance)) nearest = {group,distance:hit.distance}
  }
  return nearest
}
