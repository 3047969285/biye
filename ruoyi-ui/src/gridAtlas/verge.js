import { poses, treeBands } from './treeDetail'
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
      uniform float cloud;
      varying vec2 st;
      varying vec3 tint;
      varying float mist;
      varying float light;
      void main() {
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 root=instanceMatrix[3].xyz;
        ${blade ? 'world=bend(world,root,smoothstep(.0,.104,position.y),.033*instanceMatrix[1].y,.51);'
          : crownBend}
        st=uv;
        tint=color*instanceColor;
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        ${blade ? 'light=.68+.42*abs(dot(n,sunDir));' : canopyLight}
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
      ${blade ? "" : bladeSurface}
      void main(){
        vec4 leaf=texture2D(atlas,st);
        ${blade ? '' : 'if(st.x<0.) leaf=leafSurface(st);'}
        if (leaf.a<${blade ? '.24' : '.22'}) discard;
        vec3 pigment=leaf.rgb/max(${blade ? ".85" : ".44"},leaf.a);
        float y=dot(pigment,vec3(.21,.72,.07));
        vec3 c=mix(pigment,vec3(y),.26)*tint*mix(light,.83,cloud);
        ${blade ? 'c=.66*c+vec3(.061,.079,.022)*tint;' : 'c+=vec3(.003,.005,.004);'}
        gl_FragColor=vec4(mix(c,vec3(.44,.54,.65),mist)*grade,1.);
        #include <colorspace_fragment>
      }`
  })
}

const canopyLight=`
  vec3 outward=normalize(mat3(instanceMatrix)*(position-vec3(.12,3.,.68)));
  float rim=dot(outward,sunDir);
  float sun=smoothstep(-.34,.83,rim+.27*sin(dot(position,vec3(8.,6.,11.))));
  float sky=.5+.5*outward.y;
  float transmission=max(0.,dot(normalize(world-cameraPosition),sunDir));
  light=.31+.37*sky+sun*(.74+.37*abs(dot(n,sunDir))+.56*transmission);
  tint*=mix(vec3(.83,.94,1.),vec3(1.12,1.03,.79),sun*(1.-cloud));
`

// The decimated branches have welded UV seams. Project in the tree's
// local space so bark follows each instance through rotation and wind.
function timber(map) {
  const mat=new T.MeshLambertMaterial({color:0x817668,emissive:0x161614,side:T.DoubleSide})
  if (!map) return mat
  mat.onBeforeCompile=shader=>{
    shader.uniforms.bark={value:map}
    shader.vertexShader='varying vec3 trunk; varying float axisMix;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ntrunk=position; axisMix=normal.x*normal.x;')
    shader.fragmentShader='uniform sampler2D bark; varying vec3 trunk; varying float axisMix;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        vec3 p=trunk*vec3(2.6,.81,2.6);
        vec3 fibre=mix(texture2D(bark,p.xy).rgb,texture2D(bark,p.zy).rgb,axisMix);
        diffuseColor.rgb*=clamp(fibre*5.,.19,1.72)*mix(.36,1.,smoothstep(0.,.6,trunk.y));`)
  }
  return mat
}

// The visible crown and the depth pass share the exact wind deformation.
const bladeSurface=`
  vec4 leafSurface(vec2 uv) {
    float w=abs(uv.x+2.);
    float mid=1.-smoothstep(.025,.10,w);
    float veins=pow(max(0.,cos(40.*uv.y-9.*w)),6.);
    vec3 c=mix(vec3(.102,.179,.028),vec3(.187,.27,.045),uv.y);
    return vec4(c*(1.-.27*w+.47*mid+.11*veins),1.);
  }`

const crownBend=`
  world=bend(world,root,smoothstep(1.25,4.65,position.y),.124*instanceMatrix[1].y,.46);
  if(uv.x<0.) {
    float pulse=sin(9.6*windTime+dot(world,vec3(12.,8.,15.)));
    world.y+=pulse*.012*instanceMatrix[1].y*uv.y*uv.y*smoothstep(0.,.8,windTime);
  }`

function depthLeaves(crown,wood) {
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  depth.onBeforeCompile=shader=>{
    const {windTime,atlas}=crown.material.uniforms
    Object.assign(shader.uniforms,{windTime,atlas})
    shader.vertexShader=breeze+'varying vec2 leafUV;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 root=instanceMatrix[3].xyz;
        ${crownBend}
        leafUV=uv;
        vec4 mvPosition=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader='uniform sampler2D atlas; varying vec2 leafUV;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>','if(leafUV.x>=0. && texture2D(atlas,leafUV).a<.22) discard;')
  }
  crown.customDepthMaterial=depth
  crown.castShadow=wood.castShadow=true
  crown.material.addEventListener('dispose',()=>depth.dispose())
}

function trees(garden,model,poses,materials,shadows,label) {
  const wood=instances(garden,model,'wood',materials.wood,poses.length,label+'枝干')
  const crown=instances(garden,model,'crown',materials.crown,poses.length,label+'树冠')
  const scale=new T.Vector3(),tint=new T.Color()
  poses.forEach((pose,i)=>{
    const variation=.09*Math.sin(i*8.31)
    pose.scale(scale.set(.29+variation*.35,.21,.253-variation*.28))
    wood.setMatrixAt(i,pose)
    crown.setMatrixAt(i,pose)
    const gain=label==='林带' ? .54 : .91
    crown.setColorAt(i,tint.setRGB(.51+variation,.56,.46).multiplyScalar(gain*(.92+.17*Math.sin(37*i))))
  })
  if(shadows) depthLeaves(crown,wood)
  wood.receiveShadow=true
}

function instances(garden,model,name,material,count,label) {
  const source=model.getObjectByName(name)
  if(source.material) {
    source.material.dispose()
    source.material=null
  }
  const mesh=new T.InstancedMesh(source.geometry,material,count)
  mesh.name=label
  garden.add(mesh)
  return mesh
}

export function plantVerge(garden,model,crownMap,grassMap,options={}) {
  const {bark,shadows,detail,copse,copseMap}=options
  const sky=garden.getObjectByName('自然天光').material.uniforms
  const stand=garden.getObjectByName('近景植被')
  const oldWood=garden.getObjectByName('树干')
  const roots=garden.getObjectByName('路肩草丛')
  const forest=garden.getObjectByName('远景林带')
  const bands=treeBands(stand,oldWood.count,forest,!!detail)
  const materials={wood:timber(bark),crown:vegetation(sky,crownMap,false)}
  trees(garden,model,bands.near,materials,shadows && !detail,'实景')
  if(detail) trees(garden,detail,bands.detail,materials,shadows,'近距')
  if(copse && copseMap) {
    const distant=poses(forest)
    for(const m of distant) {
      // Preserve the buried roots of the smaller shrubs.
      if(m.elements[5]>1.4) m.elements[13]+=.034*m.elements[5]
    }
    const brush={wood:materials.wood,crown:vegetation(sky,copseMap,false)}
    trees(garden,copse,distant,brush,false,'林带')
    const scrub=garden.getObjectByName('林缘灌丛')
    if(detail && scrub) {
      // Reuse the loaded branch mesh and leaf atlas at the open meadow edge.
      trees(garden,copse,poses(scrub),brush,false,'林缘')
      scrub.visible=false
    }
    forest.visible=false
  }
  const grass=instances(garden,model,'grass',vegetation(sky,grassMap,true),roots.count,'实景草簇')
  const pose=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<grass.count;i++) {
    roots.getMatrixAt(i,pose)
    pose.scale(scale.set(18,9,18))
    grass.setMatrixAt(i,pose)
    grass.setColorAt(i,tint.setRGB(1.25,1.16,.76).multiplyScalar(1.12+.23*Math.sin(i*11)))
  }
  stand.visible=roots.visible=oldWood.visible=false
}

export function loadVerge(view,garden) {
  const fine=view.ratio>=1 && view.renderer.capabilities.maxTextureSize>=3072
  const standard=()=>surfaceImage(view,'crown.webp',false,1024)
  const foliage=fine ? surfaceImage(view,'canopy.webp',false).catch(standard) : standard()
  const jobs=[localModel('verge'),foliage,surfaceImage(view,'bermuda.webp',false)]
  jobs.push(surfaceImage(view,'tree_small_02_diff_1k.jpg'))
  jobs.push(localModel('copse'),surfaceImage(view,'copse.webp',false))
  if(fine) jobs.push(localModel('canopy'))
  Promise.allSettled(jobs).then(results=>{
    const [asset,tree,grass,bark,copse,copseMap,detail]=results.map(r=>r.value)
    function install() {
      if(view.stopped || !asset || !tree || !grass) {
        copse?.dispose()
        detail?.dispose()
        asset?.dispose()
        for(const t of [tree,grass,bark,copseMap]) { t?.image?.close?.(); t?.dispose() }
        return
      }
      if (view.stride || view.turning || view.walk!=null || view.vx || view.vz) {
        setTimeout(install,120)
        return
      }
      if (bark) bark.wrapS=bark.wrapT=T.RepeatWrapping
      for (const t of [tree,grass,bark,copseMap]) {
        if (!t) continue
        t.colorSpace=T.SRGBColorSpace
        view.assets.push(t)
      }
      if(!copseMap) copse?.dispose()
      const shadows=view.key.castShadow && view.ratio>=1
      plantVerge(garden,asset.root,tree,grass,{bark,shadows,detail:detail?.root,copse:copse?.root,copseMap})
      if(shadows) {
        view.key.shadow.needsUpdate=true
        garden.getObjectByName('山谷地形').material.uniforms.leafDepth.value=1
      }
      view.invalidate()
    }
    idle(install)
  })
}
