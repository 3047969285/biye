// Convert Poly Haven's equirectangular 1K Radiance file to a WebGL2 RGB9_E5 upper hemisphere.
// Run from ruoyi-ui with node scripts/pack-sky.mjs /path/to/kloppenheim_06_1k.hdr.
import { readFile, writeFile } from 'node:fs/promises'
import { FloatType } from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'

const bytes = await readFile(process.argv[2])
const {data,width,height} = new RGBELoader().setDataType(FloatType)
  .parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
if (width !== 1024 || height !== 512) throw Error('Expected a 1024 × 512 sky')
const out = Buffer.alloc(width*height*2)
for (let y=0; y<height/2; y++) {
  for (let x=0; x<width; x++) {
    const i=4*((height/2-1-y)*width+x)
    const peak=Math.max(data[i],data[i+1],data[i+2])
    let exponent=Math.max(0,Math.min(31,Math.floor(Math.log2(peak))+16))
    if (exponent<31 && Math.round(peak*2**(24-exponent))===512) exponent++
    const scale=2**(24-exponent)
    const channel=n=>Math.min(511,Math.round(data[i+n]*scale))
    const word=channel(0) | channel(1)<<9 | channel(2)<<18 | exponent<<27
    out.writeUInt32LE(word>>>0,4*(y*width+x))
  }
}
await writeFile('public/atlas/kloppenheim_06.rgb9e5',out)
