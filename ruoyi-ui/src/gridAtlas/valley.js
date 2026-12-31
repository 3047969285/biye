import { scannedTrees } from './scannedTrees'
import { foothills } from './foothills'
import { leafShade } from './leafShade'
import { breeze } from './breeze'
import * as T from 'three'
import { sun } from './daylight'

// A level approach continues beyond both kerbs and curves behind the trees.
const bendStart=12, bendDepth=12, bendLength=30
export function serviceZ(x) {
  return 7.22-bendDepth*T.MathUtils.smoothstep(Math.abs(x),bendStart,bendStart+bendLength)
}

// Seeded relief in station coordinates. Keep the switchyard and road level.
export function elevation(x, z) {
  const d = Math.hypot(x, z)
  const ridge = Math.sin(.074*x + .036*z) + .55*Math.cos(.094*z - .06*x)
  const crag = Math.sin(.44*x + .38*z) * Math.cos(.73*z) + .34*Math.sin(1.8*x - z)
  const near = T.MathUtils.smoothstep(d, 14, 31)
  const far = T.MathUtils.smoothstep(d, 31, 82)
  const corridor = T.MathUtils.smoothstep(Math.abs(z - serviceZ(x)), 1, 6)
  const clearing = z < 0 ? T.MathUtils.smoothstep(Math.abs(x+1), 3.8, 12) : 1
  // Uneven banks rise outside the perimeter, with a shallow drainage swale
  // beside the road. Keep the central approach to the towers unobstructed.
  const edge = Math.max(Math.abs(x)-10,Math.abs(z)-9)
  const bank = T.MathUtils.smoothstep(edge,0,4.8)*(1-T.MathUtils.smoothstep(d,24,44))
  const roll = Math.sin(.49*x+.28*z+.88*Math.cos(.65*z))+.63*Math.cos(.87*z-.14*x)
  const turf = bank*(.21+.118*roll+.058*crag)
  const hills = near*(.58+.31*ridge+.12*crag) + far*(1.1+.73*ridge+.18*crag)
  return -.124 + corridor*(.54+.46*clearing)*(turf+hills)
}

// Sample the same photographed horizon on the terrain perimeter and at infinity.
// The top two thirds of the equirectangular image include 30 degrees below level.
const haze = `float aerial(float range){ return 1.-exp(-.0028*max(0.,range-7.)); }`
const horizon = `
  uniform sampler2D panorama;
  uniform float photoReady,cloud,domestic;
  uniform vec3 grade;
  vec3 backdrop(vec3 rayDir) {
    vec3 d=normalize(rayDir);
    float u=atan(-d.x,d.z)*.159154943+.5;
    float v=(.25+asin(clamp(d.y,-1.,1.))*.47746483);
    // Wrap the horizontal derivatives at the longitude seam.
    vec2 uv=vec2(u,v);
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    vec3 rgb=textureGrad(panorama,uv,dx,dy).rgb;
    float luma=dot(rgb,vec3(.2126,.7152,.0722));
    vec3 overcast=mix(vec3(luma),rgb,.34);
    float night=1.-smoothstep(.20,.53,grade.g);
    vec3 scene=mix(rgb,overcast,cloud);
    return mix(scene,vec3(luma)*.19,night);
  }
  vec3 glare(vec3 dir,vec3 sun) {
    float glow=max(dot(dir,sun),0.);
    return vec3(1.,.86,.64)*(.13*pow(glow,10.)+.36*pow(glow,400.))
      *(1.-cloud)*smoothstep(.2,.53,grade.g);
  }
  ${haze}
`

// Integrate light through the first metres of tree shadow along the view ray.
const scattering=`
  vec3 scatter(vec3 ray,vec3 sun,float cloud){
    float mu=dot(ray,sun);
    float phase=.28/pow(max(.09,1.49-1.4*mu),1.5);
    return mix(vec3(.22,.39,.68)*(1.+mu*mu),vec3(.64),cloud)
      +vec3(1.,.82,.58)*phase*(1.-cloud);
  }`

const groundFragment = `
      ${scattering}
      ${horizon}
      ${breeze}
      ${leafShade}
      varying vec3 world;
      varying float light;
      uniform sampler2D albedo;
      uniform float ready;
      float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);}
      void main(){
        vec2 p=world.xz;
        float d=length(p);
        float range=distance(cameraPosition,world);
        float px=length(fwidth(p));
        // Project the photographic foreground onto fixed world coordinates.
        // Only the far perimeter converges to the sky ray. Walking does not
        // translate the grass or move the road markings with the viewer.
        float edge=smoothstep(24.,66.,d);
        float height=mix(1.86,1.48,smoothstep(8.,35.,d));
        vec3 rim=normalize(world-cameraPosition);
        vec3 field=backdrop(mix(normalize(vec3(p.x,-height,p.y)),rim,edge));
        vec3 turf=texture2D(albedo,p*.18).rgb;
        vec3 mulch=texture2D(albedo,mat2(.055,.039,-.039,.055)*p).rgb;
        float fleck=dot(turf,vec3(.23,.68,.09))-.19;
        float grain=(hash(floor(p*37.))-.5)*(1.-smoothstep(.019,.09,px));
        float sweep=gust(p)*smoothstep(0.,.8,windTime);
        float detail=1.-smoothstep(12.,39.,d);
        vec3 base=mix(vec3(.14,.18,.064),mulch*vec3(.73,1.,.55),ready);
        float aerialView=smoothstep(2.,13.,cameraPosition.y);
        float meadowMix=(1.-domestic)*photoReady*(1.-.56*aerialView)*mix(.085,1.,smoothstep(12.,33.,d));
        base=mix(base,turf*vec3(.63,.93,.42),.62*ready);
        vec3 land=mix(base,field,meadowMix);
        float grassTone=dot(mulch,vec3(.24,.65,.11));
        float bare=(1.-smoothstep(.09,.16,grassTone+.43*fleck))
          *(1.-smoothstep(11.,24.,d))*ready;
        land=mix(land,vec3(.138,.096,.052)*(.8+1.9*grassTone),bare*.74);
        float slope=mix(.54+.73*light,.94,cloud);
        land*=mix(1.,slope,detail);
        land*=mix(vec3(1.),mix(vec3(.83,.89,.84),vec3(1.12,1.03,.89),
          smoothstep(.11,.33,grassTone)),ready*detail);
        land*=1.+detail*(.94*fleck*ready+.13*grain+.085*sweep);
        vec2 patchUV=mat2(.012,.009,-.009,.012)*p;
        float cover=texture2D(albedo,patchUV).g+.42*grassTone;
        float dry=smoothstep(.18,.39,cover+.063*sin(p.y*.52+p.x*.18));
        float pasture=smoothstep(9.,22.,d)*ready*(1.-meadowMix);
        vec3 sward=mix(vec3(.42,.64,.61),vec3(1.09,.96,.81),dry);
        land*=mix(vec3(1.),sward*(.72+.38*slope),pasture);
        float curve=smoothstep(${bendStart}.0,${bendStart+bendLength}.0,abs(p.x));
        float road=abs(p.y-7.22+${bendDepth}.0*curve);
        float aa=min(.08,.53*fwidth(road));
        float shoulder=road-.72+.08*fleck;
        vec3 soil=vec3(.15,.125,.09)*(.92+.5*grain+fleck);
        land=mix(soil,land,smoothstep(.015,.24,shoulder));
        vec3 asphalt=vec3(.063,.078,.09)*(1.+.38*grain+.47*fleck);
        float paint=1.-smoothstep(.009,.016+aa,road);
        float stripe=abs(fract((p.x+curve*2.8)/.8+.5)-.5);
        asphalt+=.42*paint*(1.-smoothstep(.2,.27,stripe))*(1.-smoothstep(.045,.21,px));
        land=mix(asphalt,land,smoothstep(.65-aa,.7+aa,road));
        float contact=texture2D(groundShade,p/144.+.5).r;
        float shadow=crownShadow(p,sweep,px);
        land*=1.-.58*contact;
        land*=mix(vec3(1.),vec3(.32,.39,.51),shadow*(1.-.78*cloud));
        land=mix(land,vec3(.44,.54,.65),aerial(range)*(1.-.9*meadowMix));
        land=mix(land,field,photoReady*edge*(1.-domestic));
        land=mix(land,vec3(.19,.255,.24),.36*domestic*edge);
        #ifdef VOLUME
        if(range>5. && cloud<.94 && sunDir.y>.08){
          float segment=min(range,28.);
          float lit=0.;
          for(int i=0;i<5;i++){
            vec3 pos=cameraPosition+rim*segment*((float(i)+.5)*.2);
            vec2 projectedUV=pos.xz+sunDir.xz*max(0.,2.23-pos.y)/max(.24,sunDir.y);
            vec3 shade=textureLod(groundShade,projectedUV/144.+.5,0.).gba;
            float block=max(shade.b,max(shade.r,shade.g))*(1.-smoothstep(.8,3.4,pos.y));
            lit+=.2*(1.-block);
          }
          land+=scatter(rim,sunDir,cloud)*lit*(1.-exp(-.0018*segment))*(1.-cloud);
        }
        #endif
        gl_FragColor=vec4(land*grade,1.);
        #include <colorspace_fragment>
      }`

function hills(economy, shared, shade) {
  const divisions = economy ? 96 : 160
  const geo = new T.PlaneGeometry(216,216,divisions,divisions).rotateX(-Math.PI/2)
  const p = geo.attributes.position
  // Concentrate the existing triangles around the inspection path.
  const axis=v=>v*(.35+.65*(v/108)**2)
  for (let i=0; i<p.count; i++) {
    const x=axis(p.getX(i)),z=axis(p.getZ(i))
    p.setXYZ(i,x,elevation(x,z),z)
  }
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo,new T.ShaderMaterial({
    defines:economy?{}:{VOLUME:1},
    uniforms:{ ...shared, groundShade:{value:shade}, sunDir:{value:sun.clone()}, grade:{value:new T.Color(0xffffff)}, albedo:{value:null}, ready:{value:0} },
    vertexShader:`
      varying vec3 world;
      varying float light;
      uniform vec3 sunDir;
      void main(){
        world=position;
        light=max(0.,dot(normal,sunDir));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:groundFragment
  }))
  mesh.name='山谷地形'
  return mesh
}

function atmosphere(shared) {
  const sky = new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{sunDir:{value:sun.clone()}, grade:{value:new T.Color(0xffffff)}, ...shared},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      ${scattering}
      uniform vec3 sunDir;
      ${horizon}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 h=fract(52.982*fract(dot(i,vec2(.06711,.00584))+vec4(0.,.06711,.00584,.07295)));
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        vec3 color=mix(vec3(.68,.8,.86),vec3(.065,.31,.66),smoothstep(0.,.27,h));
        vec2 p=d.xz*2.4/(h+.12);
        float n=.56*noise(p)+.26*noise(p*2.3)+.12*noise(p*5.8)+.06*noise(p*12.);
        color=mix(color,vec3(.96,.97,.96),smoothstep(.5,.76,n)*smoothstep(.01,.14,h));
        color=mix(color,vec3(.72,.75,.78)*(.72+.34*n-.28*h),cloud);
        vec3 skyRay=normalize(vec3(d.x,max(.64,d.y+.64*(1.-h)),d.z));
        vec3 localSky=mix(vec3(.53,.65,.76),backdrop(skyRay),smoothstep(0.,.22,h));
        color=mix(color,mix(backdrop(d),localSky,domestic),photoReady);
        color+=scatter(d,sunDir,cloud)*(.015+.061*exp(-h*6.))*smoothstep(.12,.65,grade.g);
        color+=glare(d,sunDir);
        gl_FragColor=vec4(color*grade,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=10
  sky.name='自然天光'
  return sky
}

export function valley(root,economy = false) {
  const shared={domestic:{value:0},windTime:root.userData.wind,panorama:{value:null},photoReady:{value:0},cloud:{value:0}}
  const foliage=root.getObjectByName('远景林带').material.uniforms
  const ground=hills(economy,{...shared,leafDepth:{value:0},leafMask:foliage.leaves,leafReady:foliage.ready},null)
  foothills(root,economy,ground.material.uniforms,elevation,serviceZ)
  scannedTrees(root,economy,elevation)
  const shade=forestShade(root,economy ? 512 : 1024)
  ground.material.uniforms.groundShade.value=shade
  ground.material.addEventListener('dispose',()=>shade.dispose())
  root.add(ground,atmosphere(shared))
}

// Apply the same distance haze as the hillside and soften the tree line at its base.
export function canopy(windTime) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{windTime,sunDir:{value:sun.clone()},grade:{value:new T.Color(0xffffff)},leaves:{value:null},ready:{value:0}},
    vertexShader:`
      uniform vec3 sunDir;
      ${haze}
      ${breeze}
      varying vec2 st;
      varying float tip;
      varying vec3 tint;
      varying float haze;
      void main(){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 root=instanceMatrix[3].xyz;
        tip=position.y;
        world=bend(world,root,tip*tip,.046*instanceMatrix[1].y,.25);
        float range=distance(world,cameraPosition);
        haze=aerial(range)+.086*smoothstep(27.,68.,range);
        float seed=fract(root.x*12.35+root.z*7.4);
        float variant=floor(4.*seed);
        st=(clamp(uv,.006,.994)+vec2(mod(variant,2.),floor(variant*.5)))*.5;
        if(uv.x<0.) st.x=-1.;
        vec3 radial=world-root;
        radial.y=(tip-.63)*instanceMatrix[1].y;
        float facing=dot(normalize(radial+vec3(.001)),sunDir);
        float light=.43+.43*tip+.54*max(0.,facing);
        light*=.87+.26*fract(seed*31.);
        tint=(vec3(.54,.57,.55)+instanceColor)*light;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform vec3 grade;
      uniform sampler2D leaves;
      varying float tip;
      uniform float ready;
      varying vec2 st;
      varying vec3 tint;
      varying float haze;
      void main(){
        vec4 texel=texture2D(leaves,st);
        bool wood=st.x<0.;
        // Suppress atlas bleed on edge-on folds with very coarse mip levels.
        if(ready<.5 || (!wood && (texel.a<.48 || tip>.992))) discard;
        float fringe=smoothstep(.48,.95,tip);
        vec3 color=texel.rgb*tint/max(.74,texel.a);
        color*=mix(vec3(.65,.73,.77),vec3(1.23,1.14,.91),fringe);
        color=mix(color,vec3(dot(color,vec3(.21,.72,.07))),.31);
        if(wood) color=vec3(.089,.062,.042)*tint;
        gl_FragColor=vec4(grade*mix(color,vec3(.44,.54,.65),haze),1.);
        #include <colorspace_fragment>
      }`
  })
}


// Rasterize soft footprints once. Sampling in world XZ keeps them on the slope.
function forestShade(root,size) {
  const pixels=new Uint8Array(size*size*4)
  const scale=size/144
  function stamp(x,z,w,h,contactOnly) {
    const cx=x*scale+size/2,cy=z*scale+size/2
    const radius=Math.max(1,.63*w*scale)
    const radius2=radius*radius
    for (let j=Math.max(0,Math.floor(cy-radius));j<Math.min(size,cy+radius);j++) {
      for (let i=Math.max(0,Math.floor(cx-radius));i<Math.min(size,cx+radius);i++) {
        const r2=((i+.5-cx)**2+(j+.5-cy)**2)/radius2
        if (r2>=1) continue
        const k=4*(j*size+i)
        pixels[k]=Math.max(pixels[k],255*(1-r2)**3)
        if(contactOnly) continue
        const leaves=.91+.07*Math.sin(2.82*i+.23*j)+.02*Math.cos(3.7*j)
        for(let layer=1;layer<4;layer++){
          const y=layer*.74/h
          const density=1-r2*1.31-((y-.71)/.41)**2
          if(density>0) pixels[k+layer]=Math.max(pixels[k+layer],255*leaves*Math.min(1,density*2.8))
        }
      }
    }
  }
  const matrix=new T.Matrix4()
  for (const name of ['近景植被','远景林带','山麓林丛','林缘灌丛','坡地岩群','夏栎','槭树','榛树']) {
    const mesh=root.getObjectByName(name)
    for (let i=0;i<(mesh?.count || 0);i++) {
      mesh.getMatrixAt(i,matrix)
      const m=matrix.elements
      stamp(m[12],m[14],Math.hypot(m[0],m[2])*(name==='坡地岩群'?2:1),m[5],name==='坡地岩群' || Math.hypot(m[12],m[14])>36)
    }
  }
  const map=new T.DataTexture(pixels,size,size,T.RGBAFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}


// Project the same calibrated photograph from its capture point onto the DSM.
// Small slope-dependent light changes follow the live sun without relighting the sky.
export function mountainMaterial(uniforms) {
  return new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,depthWrite:false,
    vertexShader:`
      attribute float ridgeSlope;
      varying vec3 localRay;
      varying float crest;
      void main(){
        crest=ridgeSlope;
        localRay=position-vec3(0.,1.,0.);
        vec4 clip=projectionMatrix*viewMatrix*vec4(position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      ${horizon}
      uniform vec3 sunDir;
      varying vec3 localRay;
      varying float crest;
      void main(){
        if(photoReady<.999) discard;
        vec3 sight=localRay+vec3(0.,1.,0.)-cameraPosition;
        float below=crest-localRay.y/max(.001,length(localRay.xz));
        float blend=smoothstep(.008,.067,below)*smoothstep(-.01,.04,localRay.y/length(localRay));
        vec3 d=normalize(mix(sight,localRay,blend));
        vec3 n=normalize(cross(dFdx(localRay),dFdy(localRay)));
        if(n.y<0.) n=-n;
        float face=max(0.,dot(n,sunDir));
        float weight=blend*(1.-cloud)*smoothstep(.015,.12,d.y)*(1.-smoothstep(4500.,9500.,length(localRay)));
        vec3 color=backdrop(d)*mix(1.,.94+.136*face,weight)+glare(normalize(sight),sunDir);
        gl_FragColor=vec4(color*grade,1.);
        #include <colorspace_fragment>
      }`
  })
}
