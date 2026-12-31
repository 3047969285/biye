// Offline only. See public/atlas/SOURCES.md for source files and tools.
const fs = require('node:fs')
const path = require('node:path')
const T = require('three')
const sharp = require('sharp')
const {MeshoptSimplifier} = require('meshoptimizer')
const {GLTFExporter} = require('three/examples/jsm/exporters/GLTFExporter.js')
const input = name => fs.readFileSync(path.join(process.argv[2],name))
const output = name => path.join('public/atlas',name)
const detail=process.argv.includes("--detail")
const distant=process.argv.includes('--distant')
const size=distant ? 1024 : detail ? 3072 : 2048, tile=detail ? 96 : 64, cell=distant ? .92 : .4, span=distant ? 1.1 : .56
const pixels=Buffer.alloc(size*size*4)
const scene=new T.Scene()

function source(name) {
  const doc=JSON.parse(input(name+'.gltf'))
  const raw=input(name+'.bin')
  function array(id) {
    const attr=doc.accessors[id],v=doc.bufferViews[attr.bufferView]
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[attr.componentType]
    return new Type(raw.buffer,raw.byteOffset+(v.byteOffset||0),v.byteLength/Type.BYTES_PER_ELEMENT)
  }
  return (mesh,part=0)=>{
    const p=doc.meshes[mesh].primitives[part]
    return {xyz:array(p.attributes.POSITION),uv:array(p.attributes.TEXCOORD_0),index:array(p.indices)}
  }
}

function mesh(name,points,indices,tex,colors) {
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  if(tex) geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  if(colors) geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const item=new T.Mesh(geo,new T.MeshStandardMaterial())
  item.name=name
  scene.add(item)
}

function timber(tree) {
  const pos=[],indices=[]
  for(const part of distant ? [2] : [2,0]) {
    const {xyz,index}=tree(0,part)
    const remap=new Map(),welded=new Uint32Array(index.length)
    const local=[]
    index.forEach((id,i)=>{
      const point=xyz.subarray(id*3,id*3+3)
      const key=point.join('/')
      if(!remap.has(key)) { remap.set(key,local.length/3);local.push(...point) }
      welded[i]=remap.get(key)
    })
    const target=distant ? 480 : (part===2 ? 3600 : 2100)*(detail ? 3 : 1)
    const [small]=MeshoptSimplifier.simplify(welded,new Float32Array(local),3,target,distant ? .25 : .06,['Prune'])
    remap.clear()
    for(const id of small) {
      if(!remap.has(id)) {
        remap.set(id,pos.length/3)
        pos.push(...local.slice(id*3,id*3+3))
      }
      indices.push(remap.get(id))
    }
  }
  mesh('wood',pos,indices)
}

// Bin leaf triangles by position and dominant normal. Project each small
// group independently, retaining the measured depth of its foliage.
function clusters({xyz,index}) {
  const groups=new Map()
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),mid=a.clone()
  for(let i=0;i<index.length;i+=3) {
    a.fromArray(xyz,index[i]*3)
    b.fromArray(xyz,index[i+1]*3)
    c.fromArray(xyz,index[i+2]*3)
    mid.copy(a).add(b).add(c).multiplyScalar(1/3)
    n.crossVectors(b.sub(a),c.sub(a))
    let axis=Math.abs(n.y)>Math.abs(n.x) ? 1 : 0
    if(Math.abs(n.z)>Math.abs(n.getComponent(axis))) axis=2
    const x=Math.floor(mid.x/cell),y=Math.floor(mid.y/cell),z=Math.floor(mid.z/cell)
    const key=axis+3*(x+32*y+1024*z)
    if(!groups.has(key)) groups.set(key,{axis,base:[x,y,z].map(v=>(v+.5)*cell),faces:[],depth:0})
    const group=groups.get(key)
    group.faces.push(i)
    group.depth+=mid.getComponent(axis)
  }
  return [...groups.values()].filter(g=>g.faces.length>12)
}

function project(g,leaves,rgb,ox,oy) {
  const {xyz,uv,index}=leaves
  const u=(g.axis+1)%3,v=(g.axis+2)%3
  const x=[],y=[],s=[],t=[]
  for(const face of g.faces) {
    for(let i=0;i<3;i++) {
      const id=index[face+i]
      x[i]=(xyz[3*id+u]-g.base[u])*tile/span+tile/2
      y[i]=(xyz[3*id+v]-g.base[v])*tile/span+tile/2
      s[i]=uv[2*id]*1024
      t[i]=uv[2*id+1]*1024
    }
    const dx=x[1]-x[0],dy=y[1]-y[0],ex=x[2]-x[0],ey=y[2]-y[0]
    const det=dx*ey-dy*ex
    if(Math.abs(det)<1e-7) continue
    const endX=Math.min(tile-2,Math.max(...x)),endY=Math.min(tile-2,Math.max(...y))
    for(let j=Math.max(1,Math.ceil(Math.min(...y)));j<=endY;j++) {
      for(let i=Math.max(1,Math.ceil(Math.min(...x)));i<=endX;i++) {
        const b=((i-x[0])*ey-(j-y[0])*ex)/det
        const c=(dx*(j-y[0])-dy*(i-x[0]))/det
        if(b<0 || c<0 || b+c>1) continue
        const tx=Math.floor(s[0]*(1-b-c)+s[1]*b+s[2]*c)&1023
        const ty=Math.floor(t[0]*(1-b-c)+t[1]*b+t[2]*c)&1023
        const p=(ty*1024+tx)*3,q=((oy+j)*size+ox+i)*4
        if(rgb[p+1]<18) continue
        pixels[q]=rgb[p];pixels[q+1]=rgb[p+1];pixels[q+2]=rgb[p+2];pixels[q+3]=255
      }
    }
  }
}

// Fit a curved surface through the source triangles within each leaf cluster.
// Gaussian weights preserve depth at the tips without pulling in distant twigs.
function leafDepth(g,leaves,point) {
  const {xyz,index}=leaves
  const u=(g.axis+1)%3,v=(g.axis+2)%3
  let depth=0,total=0
  for(const face of g.faces) {
    const k=index[face]*3
    const w=Math.exp(-58*((xyz[k+u]-point[u])**2+(xyz[k+v]-point[v])**2))
    depth+=xyz[k+g.axis]*w
    total+=w
  }
  return (depth+.02*g.depth/g.faces.length)/(total+.02)
}

// Negative U marks folded leaf blades. Anchor the midrib on a source face,
// following its longest edge and retaining the original leaf plane.
function blade(g,leaves,pos,tex,colors,indices,i) {
  const face=g.faces[(i*137)%g.faces.length]
  const points=[0,1,2].map(j=>new T.Vector3().fromArray(leaves.xyz,leaves.index[face+j]*3))
  const edges=points.map((p,j)=>points[(j+1)%3].clone().sub(p))
  const normal=edges[0].clone().cross(edges[1]).normalize()
  if(normal.lengthSq()<.5) return
  const center=points[0].add(points[1]).add(points[2]).multiplyScalar(1/3)
  const along=edges.sort((a,b)=>b.lengthSq()-a.lengthSq())[0].normalize()
  const across=normal.clone().cross(along)
  const length=.098+.026*Math.sin(i*17)
  const k=pos.length/3
  for(const [u,v,h] of [[0,0,0],[-1,.36,0],[-.77,.68,-.02],[0,1,-.13],[1,.43,0],[0,.45,.089]]) {
    const p=center.clone().addScaledVector(along,(v-.45)*length)
      .addScaledVector(across,u*.246*length).addScaledVector(normal,h*length)
    pos.push(p.x,p.y,p.z)
    tex.push(u-2,v)
    const gain=(.49+.35*(p.y-1.45))*(.92+.19*Math.sin(i))
    colors.push(gain,gain,gain)
  }
  for(let j=0;j<5;j++) indices.push(k+j,k+(j+1)%5,k+5)
}

async function foliage(tree) {
  const leaves=tree(0,1)
  const rgb=await sharp(input('tree_small_02_leaves_diff_1k.jpg')).raw().toBuffer()
  const pos=[],indices=[],tex=[],colors=[]
  for(const [i,g] of clusters(leaves).entries()) {
    const columns=size/tile,ox=i%columns*tile,oy=Math.floor(i/columns)*tile
    if(oy>=size) throw Error('Atlas full')
    project(g,leaves,rgb,ox,oy)
    if(detail && i%2===0) blade(g,leaves,pos,tex,colors,indices,i)
    const start=pos.length/3
    const n=detail ? 2 : 1
    for(let y=0;y<=n;y++) for(let x=0;x<=n;x++) {
      const u=x/n,v=y/n
      const point=g.base.slice()
      point[g.axis]=g.depth/g.faces.length
      point[(g.axis+1)%3]+=(u-.5)*span
      point[(g.axis+2)%3]+=(v-.5)*span
      if(detail) point[g.axis]=leafDepth(g,leaves,point)
      pos.push(...point)
      tex.push((ox+u*tile)/size,(oy+v*tile)/size)
      const value=.49+.35*(point[1]-1.45)
      colors.push(value,value,value)
    }
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const k=start+y*(n+1)+x
      indices.push(k,k+1,k+n+2,k,k+n+2,k+n+1)
    }
  }
  mesh('crown',pos,indices,tex,colors)
  await sharp(pixels,{raw:{width:size,height:size,channels:4}}).webp({quality:detail ? 83 : 87}).toFile(output(distant ? 'copse.webp' : detail ? 'canopy.webp' : 'crown.webp'))
}

async function grass() {
  const read=source('grass_bermuda_01')
  const pos=[],indices=[],tex=[],colors=[]
  for(const [i,id] of [3,5,6,7,8].entries()) {
    const {xyz,uv,index}=read(id)
    const start=pos.length/3,a=i*2.4
    for(let j=0;j<xyz.length;j+=3) {
      pos.push(xyz[j]+.033*Math.cos(a),xyz[j+1],xyz[j+2]+.033*Math.sin(a))
      const c=.38+Math.min(1,xyz[j+1]*13)
      colors.push(c,c,c)
    }
    tex.push(...uv)
    for(const v of index) indices.push(start+v)
  }
  mesh('grass',pos,indices,tex,colors)
  const rgba=await sharp(input('grass_bermuda_01_diff_1k.jpg')).ensureAlpha().raw().toBuffer()
  for(let i=0;i<rgba.length;i+=4) rgba[i+3]=Math.min(255,Math.max(0,(Math.max(rgba[i],rgba[i+1])-10)*9))
  await sharp(rgba,{raw:{width:1024,height:1024,channels:4}}).resize(512).webp({quality:90}).toFile(output('bermuda.webp'))
}

async function main() {
  await MeshoptSimplifier.ready
  const tree=source('tree_small_02')
  if (process.argv.includes("--forest-only")) return require("./forest-atlas.cjs")(tree,input,output)
  timber(tree)
  await foliage(tree)
  if(!detail && !distant) await grass()
  global.FileReader=class {
    async readAsArrayBuffer(blob) { this.result=await blob.arrayBuffer();this.onloadend() }
  }
  console.log(scene.children.map(m=>[m.name,m.geometry.index.count/3]))
  const bytes=await new GLTFExporter().parseAsync(scene,{binary:true})
  fs.writeFileSync(output(distant ? 'copse.glb' : detail ? 'canopy.glb' : 'verge.glb'),Buffer.from(bytes))
}
main().catch(e=>{console.error(e);process.exitCode=1})
