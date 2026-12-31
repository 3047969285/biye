import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { assembly } from './kit'
import { builders } from './yard'

// Rebuild the neutral pose without camera, plant records, selection or temporary cut planes.
export async function downloadModel(kind) {
  const model = assembly(builders[kind])
  const resources = new Set()
  model.traverse(item => {
    item.userData = {}
    if (item.isMesh) {
      resources.add(item.geometry)
      resources.add(item.material)
      if (item.isInstancedMesh) resources.add(item)
    }
  })
  try {
    const data = await new GLTFExporter().parseAsync(model, {binary:true})
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], {type:'model/gltf-binary'}))
    link.download = kind+'.glb'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href),30000)
  } finally {
    resources.forEach(item => item.dispose())
  }
}
