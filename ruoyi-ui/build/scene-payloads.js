// These optional assets are never part of app startup. Content-addressed
// blocks can be retried independently, even on plain static file hosting.
const { gzipSync } = require('zlib')
const { createHash } = require('crypto')
const { RawSource } = require('webpack-sources')
const paths = [
  'cad/step/occt-import-js.wasm', 'cad/dwg/wasm/libredwg-web.wasm',
  'atlas/control-panel.glb', 'atlas/pasture_6144.webp'
]
module.exports = class ScenePayloads {
  apply(compiler) {
    compiler.hooks.emit.tap({ name:'ScenePayloads', stage:900 }, compilation=>{
      const assets=compilation.assets
      for (const path of paths) {
        const raw=Buffer.from(assets[path].source())
        const gzip=!path.endsWith('.webp')
        const bytes=gzip ? gzipSync(raw,{level:9}) : raw
        const parts=[]
        for(let i=0;i<bytes.length;i+=600000) {
          const block=bytes.subarray(i,i+600000)
          const key=createHash('sha256').update(block).digest('hex').slice(0,20)
          assets[path+'.'+key+'.bin']=new RawSource(block)
          parts.push(key)
        }
        assets[path+'.json']=new RawSource(JSON.stringify({size:raw.length,gzip,parts}))
        delete assets[path]
      }
    })
  }
}
