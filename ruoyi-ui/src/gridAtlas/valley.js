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
  return -.124 + corridor * (.54 + .46*clearing) * (near * (1.25 + .45*ridge + .13*crag) + far * (6.3 + 2.23*ridge + .64*crag + .36*Math.sin(x*.85+ridge*3.)))
}

function hills(economy) {
  const divisions = economy ? 96 : 160
  const geo = new T.PlaneGeometry(216,216,divisions,divisions).rotateX(-Math.PI/2)
  const p = geo.attributes.position
  for (let i=0; i<p.count; i++) p.setY(i,elevation(p.getX(i),p.getZ(i)))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo,new T.ShaderMaterial({
    uniforms:{ sunDir:{value:sun.clone()}, grade:{value:new T.Color(0xffffff)}, albedo:{value:null}, ready:{value:0} },
    vertexShader:`
      varying vec3 world;
      varying float light;
      uniform vec3 sunDir;
      void main(){
        world=position;
        light=max(0.,dot(normal,sunDir));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 grade;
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
        float px=length(fwidth(p));
        float m=.46*sin(p.x*.43+sin(p.y*.54))*cos(p.y*.76+p.x*.18)
          +.36*sin(dot(p,vec2(.18,.39)))+.18*cos(dot(p,vec2(.87,-.55)));
        float grain=(hash(floor(p*19.))-.5)*(1.-smoothstep(.02,.12,px));
        float grove=(hash(floor(p*4.7+grain))-.5)*(1.-smoothstep(.15,.42,px));
        vec3 meadow=mix(vec3(.087,.135,.052),vec3(.245,.257,.104),.5+.45*m);
        vec3 forest=mix(vec3(.021,.068,.043),vec3(.092,.16,.082),.5+m*.4+grove*.45);
        vec3 land=mix(meadow,forest,smoothstep(14.,27.,d+4.*m));
        land*=(.54+.78*light)*(1.+.49*grain+.38*grove);
        vec3 rock=texture2D(albedo,p*.125).rgb;
        vec3 moss=texture2D(albedo,vec2(p.y,-p.x)*.047).rgb;
        float variation=dot(mix(rock,moss,.45+.26*m),vec3(.24,.65,.11));
        land*=mix(1.,clamp(.55+3.5*variation,.54,1.65),ready*(1.-smoothstep(22.,52.,d)));
        float road=abs(p.y-7.22);
        float shoulder=road-.76+.055*m+.05*grain;
        vec3 soil=vec3(.22,.184,.127)*(.95+.4*grain+.13*m);
        land=mix(soil,land,smoothstep(.025,.38,shoulder));
        float stripe=1.-smoothstep(.015,.015+px,road);
        vec3 asphalt=vec3(.063,.078,.09)*(1.+.32*grain);
        asphalt+=.41*stripe*step(.5,fract(p.x/.8+.25))*(1.-smoothstep(.05,.24,px));
        land=mix(asphalt,land,smoothstep(.65,.76+px,road));
        float escarpment=smoothstep(44.,84.,d)*smoothstep(.25,.76,1.-light+.24*m);
        land=mix(land,vec3(.18,.17,.14)*(.55+2.*variation),escarpment*.54);
        land=mix(land,vec3(.56,.67,.74),pow(smoothstep(10.,104.,d),.62)*.91);
        gl_FragColor=vec4(land*grade,1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name='山谷地形'
  return mesh
}

function atmosphere() {
  const sky = new T.Mesh(new T.SphereGeometry(1,24,12),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{sunDir:{value:sun.clone()}, grade:{value:new T.Color(0xffffff)}, cloud:{value:0}, radiance:{value:null}, ready:{value:0}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      uniform vec3 grade;
      varying vec3 ray;
      uniform vec3 sunDir;
      uniform sampler2D radiance;
      uniform float cloud;
      uniform float ready;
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
        vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(h)*.63661977);
        vec3 hdr=texture2D(radiance,uv).rgb;
        color=mix(color,hdr/(hdr+.53),.91*ready*smoothstep(.015,.09,h));
        color+=vec3(1.,.86,.64)*(.38*pow(glow,10.)+pow(glow,400.));
        color=mix(color,vec3(.72,.75,.78)*(.72+.34*n-.28*h),cloud);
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
  root.add(hills(economy),atmosphere())
}

// Apply the same distance haze as the hillside and soften the tree line at its base.
export function canopy() {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{sunDir:{value:sun.clone()},grade:{value:new T.Color(0xffffff)},leaves:{value:null},ready:{value:0}},
    vertexShader:`
      uniform vec3 sunDir;
      varying vec2 st;
      varying vec3 tint;
      varying float haze;
      void main(){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        float d=length(world.xz);
        haze=pow(smoothstep(10.,104.,d),.62)*.91;
        float fir=step(.55,fract(instanceMatrix[3].x*12.35+instanceMatrix[3].z*7.4));
        st=vec2((clamp(uv.x,.005,.995)+fir)*.5,uv.y);
        float light=.45+.6*uv.y+.23*dot(normalize(instanceMatrix[0].xyz),sunDir)*(uv.x-.5);
        tint=(vec3(.56,.69,.66)+instanceColor)*light;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform vec3 grade;
      uniform sampler2D leaves;
      uniform float ready;
      varying vec2 st;
      varying vec3 tint;
      varying float haze;
      void main(){
        vec4 texel=texture2D(leaves,st);
        if(ready<.5 || texel.a<.32) discard;
        float fringe=smoothstep(.48,.95,st.y);
        vec3 color=texel.rgb*tint*mix(.46,1.,texel.a);
        color*=mix(vec3(.65,.73,.77),vec3(1.23,1.14,.91),fringe);
        gl_FragColor=vec4(grade*mix(color,vec3(.56,.67,.74),haze),1.);
        #include <colorspace_fragment>
      }`
  })
}
