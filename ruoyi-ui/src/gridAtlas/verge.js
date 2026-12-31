import { breeze } from './breeze'
import * as T from 'three'
import { localModel, surfaceImage } from './siteAssets'
import { idle } from './idle'

// Fixed world-space foliage. Leaf bunches retain baked depth and orientation;
// the camera only affects haze, never the positions of vertices.
function vegetation(sky, map, blade) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{windTime:sky.windTime,grade:sky.grade,sunDir:sky.sunDir,cloud:sky.cloud,atlas:{value:map}},
    vertexShader:`
      ${breeze}
      attribute vec3 color;
      uniform vec3 sunDir;
      varying vec2 st;
      varying vec3 tint;
      varying float mist;
      varying float light;
      void main() {
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 root=instanceMatrix[3].xyz;
        ${blade ? 'world=bend(world,root,smoothstep(.0,.104,position.y),.033*instanceMatrix[1].y,.51);'
          : 'world=bend(world,root,smoothstep(1.25,4.65,position.y),.124*instanceMatrix[1].y,.46);'}
        st=uv;
        tint=color*instanceColor;
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        light=.68+.42*abs(dot(n,sunDir));
        mist=1.-exp(-.0028*max(0.,distance(world,cameraPosition)-7.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      uniform vec3 grade;
      uniform float cloud;
      varying vec2 st;
      varying vec3 tint;
      varying float mist;
      varying float light;
      void main(){
        vec4 leaf=texture2D(atlas,st);
        if (leaf.a<${blade ? '.24' : '.22'}) discard;
        vec3 pigment=leaf.rgb/max(.85,leaf.a);
        float y=dot(pigment,vec3(.21,.72,.07));
        vec3 c=mix(pigment,vec3(y),.26)*tint*mix(light,.83,cloud);
        ${blade ? 'c=.66*c+vec3(.061,.079,.022)*tint;' : 'c+=vec3(.008,.011,.008);'}
        gl_FragColor=vec4(mix(c,vec3(.44,.54,.65),mist)*grade,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function plantVerge(garden,model,crownMap,grassMap) {
  const sky=garden.getObjectByName('自然天光').material.uniforms
  const stand=garden.getObjectByName('近景植被')
  const oldWood=garden.getObjectByName('树干')
  const roots=garden.getObjectByName('路肩草丛')
  const make=(name,material,count,label)=>{
    const source=model.getObjectByName(name)
    source.material.dispose()
    const mesh=new T.InstancedMesh(source.geometry,material,count)
    mesh.name=label
    garden.add(mesh)
    return mesh
  }
  const count=oldWood.count
  const wood=make('wood',new T.MeshLambertMaterial({color:0x92765c,emissive:0x29231e,side:T.DoubleSide}),count,'实景枝干')
  const crown=make('crown',vegetation(sky,crownMap,false),count,'实景树冠')
  const grass=make('grass',vegetation(sky,grassMap,true),roots.count,'实景草簇')
  const pose=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<count;i++) {
    stand.getMatrixAt(i,pose)
    pose.scale(scale.set(.29,.21,.253))
    wood.setMatrixAt(i,pose)
    crown.setMatrixAt(i,pose)
    crown.setColorAt(i,tint.setRGB(.51,.58,.45).multiplyScalar(.88+.19*Math.sin(37*i)))
  }
  for(let i=0;i<grass.count;i++) {
    roots.getMatrixAt(i,pose)
    pose.scale(scale.set(18,9,18))
    grass.setMatrixAt(i,pose)
    grass.setColorAt(i,tint.setRGB(1.25,1.16,.76).multiplyScalar(1.12+.23*Math.sin(i*11)))
  }
  wood.receiveShadow=true
  stand.visible=roots.visible=oldWood.visible=false
}

export function loadVerge(view,garden) {
  const jobs=[localModel('verge'),surfaceImage(view,'crown.webp',false,1024),surfaceImage(view,'bermuda.webp',false)]
  Promise.allSettled(jobs).then(results=>{
    const [asset,tree,grass]=results.map(r=>r.value)
    function install() {
      if(view.stopped || !asset || !tree || !grass) {
        asset?.dispose()
        for(const t of [tree,grass]) { t?.image?.close?.(); t?.dispose() }
        return
      }
      if (view.stride || view.turning || view.walk!=null || view.vx || view.vz) {
        setTimeout(install,120)
        return
      }
      for (const t of [tree,grass]) {
        t.colorSpace=T.SRGBColorSpace
        view.assets.push(t)
      }
      plantVerge(garden,asset.root,tree,grass)
      view.invalidate()
    }
    idle(install)
  })
}
