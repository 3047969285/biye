import * as T from 'three'
import { idle } from './idle'

// Polar samples from Copernicus GLO-30. North is aligned to the source photo.
// Preserve horizontal and vertical scale (0.55 scene units per metre).
export function alpsGeometry(buffer,low) {
  const samples=new Uint16Array(buffer)
  const sectors=384,rings=144,step=low ? 2 : 1
  if(samples.length!==sectors*(rings+1)) throw Error('高程网格不完整')
  const cols=sectors/step,rows=rings/step
  const xyz=new Float32Array((rows+1)*cols*3)
  const crest=new Float32Array((rows+1)*cols)
  const index=new Uint16Array(rows*cols*6)
  let k=0
  for(let x=0;x<cols;x++){
    let peak=0
    const theta=x*2*Math.PI/cols
    const dx=Math.sin(theta),dz=-Math.cos(theta)
    for(let y=rows;y>=0;y--){
      const radius=.55*450*(24000/450)**(y/rows)
      const i=y*cols+x
      xyz[i*3]=radius*dx
      xyz[i*3+1]=1+.55*(samples[(y*sectors+x)*step]*.1-980)
      xyz[i*3+2]=radius*dz
      peak=Math.max(peak,(xyz[i*3+1]-1)/radius)
    }
    for(let y=0;y<=rows;y++) crest[y*cols+x]=peak
  }
  // Draw the distant rings first. They occupy the sky depth behind the
  // foreground so extending the inspection camera's far plane isn't needed.
  for(let y=rows-1;y>=0;y--) for(let x=0;x<cols;x++){
    const a=y*cols+x,b=y*cols+(x+1)%cols
    index[k++]=a; index[k++]=a+cols; index[k++]=b
    index[k++]=b; index[k++]=a+cols; index[k++]=b+cols
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(xyz,3))
  geo.setAttribute('ridgeSlope',new T.BufferAttribute(crest,1))
  geo.setIndex(new T.BufferAttribute(index,1))
  return geo
}

export async function installAlps(view,garden,material) {
  const result=await fetch((process.env.BASE_URL || '/')+'atlas/alps.dem')
  if(!result.ok) throw Error('高程数据不可用')
  const bytes=await result.arrayBuffer()
  if(bytes.byteLength!==111360) throw Error('高程数据长度异常')
  idle(()=>{
    if(view.stopped) return
    const relief=new T.Mesh(alpsGeometry(bytes,view.ratio<1),material())
    relief.name='阿尔卑斯高程地形'
    relief.frustumCulled=false
    relief.renderOrder=11
    garden.add(relief)
    view.invalidate()
  })
}
