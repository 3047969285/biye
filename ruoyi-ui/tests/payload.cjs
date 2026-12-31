const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {gunzipSync}=require('node:zlib')
const Blocks=require('../build/scene-payloads')

test('按需资源分块可无损还原，生产单块体积不超过原预算',()=>{
  const files={
    'cad/step/occt-import-js.wasm':'node_modules/occt-import-js/dist/occt-import-js.wasm',
    'cad/dwg/wasm/libredwg-web.wasm':'node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm',
    'atlas/control-panel.glb':'public/atlas/control-panel.glb',
    'atlas/pasture_6144.webp':'public/atlas/pasture_6144.webp'
  }
  const assets={}
  for(const [url,file] of Object.entries(files))
    assets[url]={source:()=>readFileSync(resolve(__dirname,'..',file))}
  new Blocks().apply({hooks:{emit:{tap(_,emit){emit({assets})}}}})
  for(const [url,file] of Object.entries(files)){
    assert.ok(!assets[url])
    const {parts,gzip,size}=JSON.parse(assets[url+'.json'].source())
    const blocks=parts.map(key=>assets[url+'.'+key+'.bin'].source())
    assert.ok(blocks.every(b=>b.length<=600000))
    const data=Buffer.concat(blocks)
    const raw=gzip ? gunzipSync(data) : data
    assert.equal(raw.length,size)
    assert.ok(raw.equals(readFileSync(resolve(__dirname,'..',file))))
  }
})
