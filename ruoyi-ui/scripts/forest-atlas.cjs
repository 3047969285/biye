// Offline orthographic projections from the Tree Small 02 mesh. The four
// silhouettes share one texture. No browser-side tree generation or readback.
const sharp = require('sharp')
const side = 1024

function timber(triangles,vertices,buffer,depth) {
  for(let k=0;k<triangles.length;k+=3) {
    const a=triangles[k]*3,b=triangles[k+1]*3,c=triangles[k+2]*3
    const x=vertices[a],y=vertices[a+1]
    const dx=vertices[b]-x,dy=vertices[b+1]-y,ex=vertices[c]-x,ey=vertices[c+1]-y
    const det=dx*ey-dy*ex
    if(Math.abs(det)<1e-6) continue
    const right=x+Math.max(0,dx,ex),end=y+Math.max(0,dy,ey)
    for(let j=Math.ceil(y+Math.min(0,dy,ey));j<=end;j++){
      for(let i=Math.ceil(x+Math.min(0,dx,ex));i<=right;i++){
        const u=((i-x)*ey-(j-y)*ex)/det,v=(dx*(j-y)-dy*(i-x))/det
        if(u<0 || v<0 || u+v>1) continue
        const z=vertices[a+2]*(1-u-v)+vertices[b+2]*u+vertices[c+2]*v
        const id=j*side*2+i
        if(z<depth[id]) continue
        depth[id]=z
        const l=.84+.16*Math.sin(i*.71+z*5)
        buffer.set([109*l,91*l,74*l,255],id*4)
      }
    }
  }
}

function project(geometry, rgb, angle, variety, buffer, depth) {
  const { xyz, uv } = geometry
  const vertices=rgb ? null : new Float32Array(xyz.length)
  const ca=Math.cos(angle), sa=Math.sin(angle)
  const baseX=variety%2*side, baseY=Math.floor(variety/2)*side
  const scale=[.94,1.05,.94,1.16][variety]
  for (let i=0,k=0;i<xyz.length;i+=3,k+=2) {
    const x=xyz[i], y=xyz[i+1], z=xyz[i+2]
    const lateral=x*ca+z*sa, forward=z*ca-x*sa
    const h=Math.max(0,y/4.58)
    const bend=Math.sin(h*5+angle)*h*.16
    const u=Math.round(512+(lateral*scale+bend)*168)
    const v=Math.round(1019-990*(variety%2 ? h**1.22 : h))
    if (vertices) {
      vertices[i]=u+baseX
      vertices[i+1]=v+baseY
      vertices[i+2]=forward
      continue
    }
    if (u<5 || u>1018 || v<5 || v>1018) continue
    const p=3*((Math.floor(uv[k+1]*1024)&1023)*1024+(Math.floor(uv[k]*1024)&1023))
    if (rgb[p+1]<18) continue
    const light=(.54+.66*h+.13*lateral+.05*forward)*(1+.13*Math.sin(7*x+13*y+9*z))
    const radius=2
    for (let j=-radius;j<=radius;j++) {
      for (let a=-radius;a<=radius;a++) {
        if (a*a+j*j>radius*radius || v+j>=side) continue
        const id=(baseY+v+j)*side*2+baseX+u+a
        if (forward<depth[id]) continue
        depth[id]=forward
        buffer[id*4]=rgb[p]*light
        buffer[id*4+1]=rgb[p+1]*light
        buffer[id*4+2]=rgb[p+2]*light
        buffer[id*4+3]=255
      }
    }
  }
  if(vertices) timber(geometry.index,vertices,buffer,depth)
}

module.exports=async function forestAtlas(tree,input,output) {
  const rgba=new Uint8ClampedArray(side*side*16)
  const depth=new Float32Array(side*side*4).fill(-Infinity)
  const rgb=await sharp(input('tree_small_02_leaves_diff_1k.jpg')).raw().toBuffer()
  const wood=tree(0,2),twigs=tree(0,0),leaves=tree(0,1)
  for (const [i,angle] of [.06,-.4,2.88,3.47].entries()) {
    for (const part of [wood,twigs,leaves]) project(part,part===leaves ? rgb : null,angle,i,rgba,depth)
  }
  await sharp(Buffer.from(rgba.buffer),{raw:{width:side*2,height:side*2,channels:4}})
    .resize(side).webp({quality:89}).toFile(output('woodland.webp'))
}
