import { breeze } from './breeze'
import * as T from 'three'
import { sun } from './daylight'

// Seeded relief in station coordinates. Keep the switchyard and road level.
export function elevation(x, z) {
  const d = Math.hypot(x, z)
  const ridge = Math.sin(.074*x + .036*z) + .55*Math.cos(.094*z - .06*x)
  const crag = Math.sin(.44*x + .38*z) * Math.cos(.73*z) + .34*Math.sin(1.8*x - z)
  const near = T.MathUtils.smoothstep(d, 16, 37)
  const far = T.MathUtils.smoothstep(d, 31, 82)
  const corridor = T.MathUtils.smoothstep(Math.abs(z - 7.22), 1, 6)
  const clearing = z < 0 ? T.MathUtils.smoothstep(Math.abs(x+1), 3.8, 12) : 1
  return -.124 + corridor * (.54 + .46*clearing) * (near * (.45 + .25*ridge + .09*crag) + far * (1.1 + .73*ridge + .18*crag))
}

// Sample the same photographed horizon on the terrain perimeter and at infinity.
// The top 9/16 of the equirectangular image includes 11.25 degrees below level.
const haze = `float aerial(float range){ return 1.-exp(-.0028*max(0.,range-7.)); }`
const horizon = `
  uniform sampler2D panorama;
  uniform float photoReady,cloud;
  uniform vec3 grade;
  vec3 backdrop(vec3 rayDir) {
    vec3 d=normalize(rayDir);
    float u=atan(-d.x,d.z)*.159154943+.5;
    float v=(1.+asin(clamp(d.y,-1.,1.))*5.09295818)/9.;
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
  ${haze}
`

const groundFragment = `
      ${horizon}
      ${breeze}
      uniform sampler2D groundShade;
      uniform vec3 sunDir;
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
        float m=.46*sin(p.x*.43+sin(p.y*.54))*cos(p.y*.76+p.x*.18)
          +.36*sin(dot(p,vec2(.18,.39)))+.18*cos(dot(p,vec2(.87,-.55)));
        float grain=(hash(floor(p*19.))-.5)*(1.-smoothstep(.02,.12,px));
        float grove=(texture2D(albedo,p*.026).g-.2)*ready;
        vec3 meadow=mix(vec3(.064,.094,.022),vec3(.189,.204,.074),.5+.45*m);
        vec3 forest=mix(vec3(.021,.068,.043),vec3(.092,.16,.082),.5+m*.4+grove*.45);
        vec3 land=mix(meadow,forest,.16*smoothstep(14.,27.,d+4.*m));
        land*=(.54+.78*light)*(1.+.28*grain+.14*grove);
        vec3 turf=texture2D(albedo,p*.28).rgb;
        vec3 moss=texture2D(albedo,vec2(p.y,-p.x)*.093).rgb;
        vec3 variation=mix(turf,moss,.41+.21*m);
        vec3 mulch=variation*vec3(.65,.94,.51)*(.58+.65*light);
        land=mix(land,mulch,.58*ready*(1.-smoothstep(16.,40.,d)));
        // Project the photographed meadow onto the ground in station space.
        // At the perimeter converge to the sky ray so no horizon seam opens.
        float edge=smoothstep(42.,92.,d);
        vec3 field=backdrop(mix(vec3(p.x,-1.72,p.y),world-cameraPosition,edge));
        float meadowMix=smoothstep(10.,29.,d+1.3*m)*photoReady;
        meadowMix*=1.-.72*smoothstep(3.,12.,cameraPosition.y);
        land=mix(land,field*(.97+.095*m+.11*grain),.87*meadowMix);
        // Keep the albedo fixed; passing gusts change blade highlights only.
        float sweep=gust(p)*smoothstep(0.,.8,windTime)*(1.-smoothstep(28.,54.,d));
        float tuftMix=dot(variation,vec3(.9,1.7,.4))-.5;
        land*=1.+.13*tuftMix+.13*grove+.21*grain+.13*sweep;
        float road=abs(p.y-7.22);
        float shoulder=road-.76+.055*m+.05*grain;
        vec3 soil=vec3(.22,.184,.127)*(.95+.4*grain+.13*m);
        land=mix(soil,land,smoothstep(.025,.38,shoulder));
        float stripe=1.-smoothstep(.015,.015+px,road);
        vec3 asphalt=vec3(.063,.078,.09)*(1.+.32*grain);
        asphalt+=.41*stripe*step(.5,fract(p.x/.8+.25))*(1.-smoothstep(.05,.24,px));
        land=mix(asphalt,land,smoothstep(.65,.76+min(.14,px),road));
        float contact=texture2D(groundShade,p/144.+.5).r;
        float penumbra=texture2D(groundShade,(p+sunDir.xz*.93)/144.+.5).r;
        land*=1.-.33*penumbra;
        land*=1.-.64*contact;
        land=mix(land,vec3(.44,.54,.65),aerial(range)*(1.-.9*meadowMix));
        land=mix(land,field,photoReady*edge);
        gl_FragColor=vec4(land*grade,1.);
        #include <colorspace_fragment>
      }`

function hills(economy, shared, shade) {
  const divisions = economy ? 96 : 160
  const geo = new T.PlaneGeometry(216,216,divisions,divisions).rotateX(-Math.PI/2)
  const p = geo.attributes.position
  for (let i=0; i<p.count; i++) p.setY(i,elevation(p.getX(i),p.getZ(i)))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo,new T.ShaderMaterial({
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
  const sky = new T.Mesh(new T.SphereGeometry(1,24,12),new T.ShaderMaterial({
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
        float glow=max(dot(d,sunDir),0.);
        vec3 color=mix(vec3(.68,.8,.86),vec3(.065,.31,.66),smoothstep(0.,.27,h));
        vec2 p=d.xz*2.4/(h+.12);
        float n=.56*noise(p)+.26*noise(p*2.3)+.12*noise(p*5.8)+.06*noise(p*12.);
        color=mix(color,vec3(.96,.97,.96),smoothstep(.5,.76,n)*smoothstep(.01,.14,h));
        color=mix(color,vec3(.72,.75,.78)*(.72+.34*n-.28*h),cloud);
        color=mix(color,backdrop(d),photoReady);
        color+=vec3(1.,.86,.64)*(.13*pow(glow,10.)+.36*pow(glow,400.))*(1.-cloud)*smoothstep(.2,.53,grade.g);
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
  const shared={windTime:root.userData.wind,panorama:{value:null},photoReady:{value:0},cloud:{value:0}}
  const shade=forestShade(root,economy ? 512 : 1024)
  const ground=hills(economy,shared,shade)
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
        tip=uv.y;
        world=bend(world,root,tip*tip,.046*instanceMatrix[1].y,.25);
        haze=aerial(distance(world,cameraPosition));
        float variant=floor(4.*fract(root.x*12.35+root.z*7.4));
        st=(clamp(uv,.006,.994)+vec2(mod(variant,2.),floor(variant*.5)))*.5;
        float light=.54+.63*tip+.22*dot(normalize(instanceMatrix[0].xyz),sunDir)*(uv.x-.5);
        tint=(vec3(.49,.52,.56)+instanceColor)*light;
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
        if(ready<.5 || texel.a<.39) discard;
        float fringe=smoothstep(.48,.95,tip);
        vec3 color=texel.rgb*tint*mix(.46,1.,texel.a);
        color*=mix(vec3(.65,.73,.77),vec3(1.23,1.14,.91),fringe);
        color=mix(color,vec3(dot(color,vec3(.21,.72,.07))),.24);
        gl_FragColor=vec4(grade*mix(color,vec3(.44,.54,.65),haze),1.);
        #include <colorspace_fragment>
      }`
  })
}


// Rasterize soft footprints once. Sampling in world XZ keeps them on the slope.
function forestShade(root,size) {
  const pixels=new Uint8Array(size*size)
  const scale=size/144
  function stamp(x,z,w,h) {
    const cx=x*scale+size/2,cy=z*scale+size/2
    const radius=Math.max(1,(.48*w+.28*h)*scale)
    const radius2=radius*radius
    for (let j=Math.max(0,Math.floor(cy-radius));j<Math.min(size,cy+radius);j++) {
      for (let i=Math.max(0,Math.floor(cx-radius));i<Math.min(size,cx+radius);i++) {
        const weight=1.-((i+.5-cx)**2+(j+.5-cy)**2)/radius2
        if (weight>0) pixels[j*size+i]=Math.max(pixels[j*size+i],255*weight*weight)
      }
    }
  }
  const matrix=new T.Matrix4()
  for (const name of ['近景植被','远景林带']) {
    const mesh=root.getObjectByName(name)
    for (let i=0;i<(mesh?.count || 0);i++) {
      mesh.getMatrixAt(i,matrix)
      const m=matrix.elements
      stamp(m[12],m[14],Math.hypot(m[0],m[2]),m[5])
    }
  }
  const map=new T.DataTexture(pixels,size,size,T.RedFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
