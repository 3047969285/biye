import * as T from 'three'

// Load once for this viewer. The procedural surface remains usable offline or on a failed request.
export function outdoor(view) {
  if (view.assets) return
  const assets = view.assets = []
  const base = process.env.BASE_URL + 'atlas/'
  const garden = view.garden
  function attach(texture, target, field) {
    if (view.stopped) return texture.dispose()
    assets.push(texture)
    target[field].value = texture
    target.ready.value = 1
    view.invalidate()
  }
  function tile(url, uniforms) {
    new T.TextureLoader().load(base+url, texture => {
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      texture.colorSpace = T.SRGBColorSpace
      attach(texture,uniforms,'albedo')
    })
  }
  tile('aerial_grass_rock_diff_1k.jpg', garden.getObjectByName('山谷地形').material.uniforms)
  const gravel = view.root.getObjectByName('站坪碎石')
  if (gravel) tile('gravel_road_diff_1k.jpg', gravel.material.userData.surface)
  new T.FileLoader().setResponseType('arraybuffer').load(base+'kloppenheim_06.rgb9e5', bytes => {
    if (view.stopped || bytes.byteLength !== 1024*256*4) return
    const texture = new T.DataTexture(new Uint32Array(bytes),1024,256,T.RGBFormat,T.UnsignedInt5999Type)
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.needsUpdate = true
    texture.wrapS = T.RepeatWrapping
    attach(texture,garden.getObjectByName('自然天光').material.uniforms,'radiance')
  })
}
