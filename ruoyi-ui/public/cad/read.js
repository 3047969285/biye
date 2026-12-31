// One worker per import. No external file references or scripts from the drawing are resolved.
async function step(bytes) {
  importScripts('./step/occt-import-js.js')
  const {payload}=await import('./payload.js')
  const reader = await occtimportjs({wasmBinary:await payload('./step/occt-import-js.wasm')})
  const result = reader.ReadStepFile(new Uint8Array(bytes), null)
  if (!result.success) throw Error('无法解析 STEP')
  const parts = []
  function visit(node,path) {
    const names = node.name ? path.concat(node.name) : path
    for (const index of node.meshes) {
      const m = result.meshes[index]
      parts.push({
        name:names.join(' / ') || m.name || '实体 '+(index+1),
        position:new Float32Array(m.attributes.position.array),
        normal:m.attributes.normal && new Float32Array(m.attributes.normal.array),
        index:new Uint32Array(m.index.array), color:m.color
      })
    }
    node.children.forEach(child => visit(child,names))
  }
  visit(result.root,[])
  return {parts, skipped:0}
}

async function drawing(bytes,dwg) {
  if (!dwg && !new TextDecoder().decode(bytes.slice(0,20)).startsWith('AutoCAD Binary')) {
    importScripts('./dxf/dxf-parser.js')
    const doc = new DxfParser().parseSync(new TextDecoder().decode(bytes))
    const result = extract(doc.entities,new Map(Object.entries(doc.blocks || {})),false)
    // The ASCII parser silently discards ACIS and proxy bodies. Never install a partial drawing.
    const unsupported = new TextDecoder().decode(bytes).match(/^\s*(3DSOLID|BODY|REGION|SURFACE|ACAD_PROXY_ENTITY|MESH)\s*$/gim)
    result.skipped += unsupported?.length || 0
    return result
  }
  const {LibreDwg,Dwg_File_Type,createModule} = await import('./dwg/dist/libredwg-web.js')
  const {payload}=await import('./payload.js')
  const wasmBinary=await payload('./dwg/wasm/libredwg-web.wasm')
  const reader=LibreDwg.createByWasmInstance(await createModule({wasmBinary}))
  const ptr = reader.dwg_read_data(bytes,dwg ? Dwg_File_Type.DWG : Dwg_File_Type.DXF)
  if (!ptr) throw Error('无法解析工程图')
  const db = reader.convert(ptr)
  return extract(db.entities,new Map(db.tables.BLOCK_RECORD.entries.map(b => [b.name,b])),true)
}

const identity = p => [p.x,p.y,p.z ?? 0]
function blockTransform(parent,entity,block,binary) {
  const origin = entity.position || entity.insertionPoint
  const base = block.position || block.basePoint || {}
  const a = (entity.rotation || 0)*(binary ? 1 : Math.PI/180)
  return p => {
    const x = (p.x-(base.x || 0))*(entity.xScale ?? 1)
    const y = (p.y-(base.y || 0))*(entity.yScale ?? 1)
    return parent({x:origin.x+x*Math.cos(a)-y*Math.sin(a),y:origin.y+x*Math.sin(a)+y*Math.cos(a),
      z:(origin.z || 0)+((p.z || 0)-(base.z || 0))*(entity.zScale ?? 1)})
  }
}

function geometry(e,transform,part) {
  const face = pts => {
    const vertices = pts.map(transform)
    for (let i=2;i<vertices.length;i++) part.faces.push(...vertices[0],...vertices[i-1],...vertices[i])
  }
  if (e.isPolyfaceMesh) {
    const vertices = e.vertices.filter(v => !v.faceA)
    for (const v of e.vertices) {
      if (!v.faceA) continue
      const polygon = [v.faceA,v.faceB,v.faceC,v.faceD].filter(Boolean).map(i => vertices[Math.abs(i)-1])
      if (polygon.length < 3 || polygon.some(p => !p)) return false
      face(polygon)
    }
    return true
  }
  if (e.type === '3DFACE' || e.type === 'SOLID') {
    const pts = (e.vertices || e.points || [e.corner1,e.corner2,e.corner3,e.corner4]).filter(p => p?.x != null)
    if (pts.length < 3) return false
    face(pts)
    return true
  }
  if (e.type === 'MESH' && e.faces) {
    for (let i=0;i<e.faces.length;) {
      const n = e.faces[i++]
      if (n<3 || i+n>e.faces.length) return false
      const polygon = []
      for (let j=0;j<n;j++) {
        const k = e.faces[i++]*3
        polygon.push({x:e.vertices[k],y:e.vertices[k+1],z:e.vertices[k+2]})
      }
      face(polygon)
    }
    return true
  }
  let points
  if (['LINE','LWPOLYLINE','POLYLINE','POLYLINE3D','POLYLINE2D'].includes(e.type)) {
    points = (e.vertices || [e.startPoint,e.endPoint]).map(p => p.position || {...p,z:p.z ?? e.elevation})
    if (e.shape || (e.flag & 1)) points.push(points[0])
  } else if (['ARC','CIRCLE'].includes(e.type)) {
    const start = e.startAngle || 0
    let end = e.endAngle ?? Math.PI*2
    if (end <= start) end += Math.PI*2
    points = Array.from({length:65},(_,i) => {
      const a = start+(end-start)*i/64
      return {x:e.center.x+e.radius*Math.cos(a),y:e.center.y+e.radius*Math.sin(a),z:e.center.z}
    })
  } else return false
  for (let i=1;i<points.length;i++) part.lines.push(...transform(points[i-1]),...transform(points[i]))
  return true
}

function extract(entities,blocks,binary) {
  const layers = new Map()
  let skipped = 0, count = 0, size = 0
  function visit(list,transform,prefix,depth) {
    if (depth>16) throw Error('块引用嵌套过深')
    for (const e of list) {
      if (++count>100000 || size>4500000) throw Error('图纸过于复杂')
      const block = e.type === 'INSERT' && blocks.get(e.name)
      if (block) {
        visit(block.entities || [],blockTransform(transform,e,block,binary),prefix+e.name+' #'+count+' / ',depth+1)
        continue
      }
      const name = prefix+(e.layer || '0')
      if (!layers.has(name)) layers.set(name,{faces:[],lines:[]})
      const part = layers.get(name)
      const before = part.faces.length+part.lines.length
      if (!geometry(e,transform,part)) skipped++
      size += part.faces.length+part.lines.length-before
    }
  }
  visit(entities,identity,'',0)
  const parts = []
  for (const [name,p] of layers) {
    for (const key of ['faces','lines']) if (p[key].length)
      parts.push({name,lines:key==='lines',position:new Float32Array(p[key])})
  }
  return {parts,skipped}
}

self.onmessage = async ({data:{bytes,ext}}) => {
  try {
    const result = /^(step|stp)$/.test(ext) ? await step(bytes) : await drawing(bytes,ext==='dwg')
    if (!result.parts.length) throw Error('没有受支持的几何体')
    const buffers = result.parts.flatMap(p => [p.position,p.index,p.normal].filter(Boolean).map(a => a.buffer))
    if (result.parts.length>2000 || buffers.reduce((n,b)=>n+b.byteLength,0)>96000000)
      throw Error('请简化模型后重试')
    self.postMessage(result,buffers)
  } catch (error) { self.postMessage({error:String(error.message || '工程文件读取失败').slice(0,80)}) }
}
