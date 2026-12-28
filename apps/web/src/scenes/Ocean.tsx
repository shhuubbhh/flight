import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { GraphicsPreset, TimeOfDay } from "@flight404/game-types";
import { noise, skyFunctions } from "./Atmosphere";
import { type Frame, random } from "./timeline";

type OceanProps = { frame: Frame; quality: GraphicsPreset; time: TimeOfDay; impact: boolean };
const waves = `
uniform float seconds,age,scaleFX;
float ring(vec2 p){
 float r=length(p*vec2(.92,.78))+.41*sin(p.x*.82)+.29*sin(p.y*1.33);
 float front=r-8.8*age;
 return smoothstep(0.,.17,age)*exp(-age*.65)*scaleFX*(
  1.78*exp(-front*front*.32)+.58*sin(front*2.13)*exp(-abs(front+3.)*.31)+.42*exp(-pow(abs(front+7.),2.)*.64));
}
vec3 swell(vec2 p,vec2 direction,float k,float amp){
 float a=k*dot(p,direction)+seconds*sqrt(4.9*k);
 return amp*vec3(direction.x*.58*cos(a),sin(a),direction.y*.58*cos(a));
}
vec3 wave(vec2 p){
 vec3 w=swell(p,vec2(.8,.6),.71,.187)+swell(p,vec2(-.24,.97),1.34,.103);
 #ifndef SIMPLE
 w+=swell(p,vec2(-.89,-.45),2.42,.048)+swell(p,vec2(.3,-.954),.31,.23);
 #endif
 w.y+=ring(p);
 return w;
}`;
const surfaceVertex =
  waves +
  `
varying vec3 world;
varying vec3 normalWave;
varying vec2 local;
void main(){
 // Pack most of the grid under the lens, with increasingly coarse cells offshore.
 vec2 p=position.xy*(54.+910.*pow(abs(position.xy),vec2(5.)));
 vec3 w=wave(p);
 local=p+w.xz;
 world=(modelMatrix*vec4(p.x+w.x,w.y,p.y+w.z,1.)).xyz;
 normalWave=normalize(vec3(w.y-wave(p+vec2(.12,0.)).y,.12,w.y-wave(p+vec2(0.,.12)).y));
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const surfaceFragment =
  skyFunctions +
  `
uniform float seconds,age,scaleFX,visibility; uniform vec3 burst;
varying vec3 world,normalWave;varying vec2 local;
vec2 ripple(vec2 p){
 vec2 a=texture2D(tile,p).rg;
 return a-texture2D(tile,p+.0035).rg;
}
void main(){
 vec3 v=cameraPosition-world;
 float dist=length(v);v/=dist;
 vec2 p=local;
 vec2 wind=vec2(.0024,-.0031)*seconds;
 float rough=fnoise(p*.002+wind);
 vec2 fine=ripple(p*vec2(.011,.021)+wind*2.)+ripple(p.yx*.063-wind*4.)*.38;
 #ifndef SIMPLE
 fine+=ripple(p*.104-wind*7.)*.19;
 #endif
 vec3 n=normalize(normalWave+vec3(fine.x,0.,fine.y)*(.059+.135*rough)*(1.-smoothstep(22.,120.,dist)));
 vec3 refl=reflect(-v,n);
 float fresnel=.04+.96*pow(1.-max(dot(n,v),0.),4.);
 vec3 sky=skyLight(refl);
 float scud=fnoise(refl.xz*.09+wind);
 sky+=vec3(.125,.067,.215)*scud;
 float glint=pow(max(dot(refl,normalize(vec3(-.51,.28,-.81))),0.),mix(44.,150.,rough));
 vec3 col=mix(vec3(.008,.012,.048)+vec3(.028,.024,.062)*rough,sky,.16+.82*fresnel);
 col+=vec3(.6,.46,.79)*(glint+.17*pow(max(0.,1.-n.y),1.1)+flash*scud*2.8*pow(max(dot(refl,normalize(burst-world)),0.),11.));
 float white=.56*smoothstep(.685,.94,rough+.52*(1.-n.y));
 if(age>0.){
  float r=length((p-vec2(0.,min(age*1.85,5.)))*vec2(1.,.78));
  float froth=fnoise(p*.013+wind*4.);
  float rim=r+3.6*(rough-.5)+2.8*(froth-.5)-age*8.8;
  float fade=smoothstep(0.,.15,age)*(1.-smoothstep(1.,3.36,age))*scaleFX;
  float corona=exp(-.31*abs(rim))+.61*exp(-.4*abs(rim+4.));
  float grain=fnoise(p*.046-wind*3.);float lace=smoothstep(.24,.77,.6*froth+.4*grain+.17*cos(rim*2.37+grain*6.));
  white+=fade*clamp(corona*lace+.68*(1.-smoothstep(-3.,1.,rim))*smoothstep(.23,.66,froth),0.,1.);
 }
 col=mix(col,vec3(.72,.67,.91),clamp(white,0.,1.));
 col=mix(col,skyLight(vec3(-v.x,.008,-v.z)),smoothstep(42.,205.,dist));
 gl_FragColor=vec4(col,visibility*(1.-smoothstep(148.,290.,dist)));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const sheetVertex = `
uniform float age,scaleFX;
varying vec2 v;varying vec3 world;varying float life;
void main(){
 float a=uv.x*6.2831853;
 float k=uv.y;
 float lobe=.52+.12*sin(5.*a+1.4)+.14*sin(3.*a+1.)+.081*sin(13.*a)+.049*cos(23.*a)+.013*sin(46.*a);
 #ifdef SECONDARY
 a+=.62;
 lobe=.38+.18*cos(8.*a)+.099*sin(17.*a-.4);
 #endif
 float t=max(0.,age-.086*lobe);
 float speed=(8.9+10.8*lobe)*scaleFX;
 #ifdef SECONDARY
 t=max(0.,t-.23);
 speed*=.91;
 #endif
 float rise=max(0.,speed*t-7.25*t*t);
 float r=1.2+(.77+.29*lobe)*t*(6.7+3.7*k)+k*k*(1.9+lobe)*sin(2.45*t);
 r+=sin(22.*a+3.*k+4.*t)*.21+sin(9.*a-3.*k)*.44;
 r+=k*k*(1.62*sin(4.*a+t)+.76*sin(11.*a-3.*t))*t;
 #ifdef SECONDARY
 r=r*.74+1.31+3.*t;
 #endif
 float overhang=t*t*k*k;
 vec3 p=vec3(r*cos(a)+overhang*1.16,rise*(k+.094*sin(k*3.14159))-.58,1.18*r*sin(a)+3.46*t+overhang*2.15);
 world=(modelMatrix*vec4(p,1.)).xyz;
 life=smoothstep(.01,.12,t)*smoothstep(0.,1.5,rise)*(1.-smoothstep(.65,1.76,t));
 v=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const sheetFragment =
  `
uniform float age;
varying vec2 v;varying vec3 world;varying float life;
` +
  skyFunctions +
  `
void main(){
 vec2 polar=vec2(sin(v.x*6.283),cos(v.x*6.283));
 vec2 flow=polar*(.052+v.y*.016)+vec2(v.y*.006,-age*.013);
 float breakup=.64*fnoise(flow)+.36*fnoise(flow*3.2+world.xy*.001);
 float strands=fnoise(vec2(polar.x*.22+polar.y*.11,v.y*.026-age*.024));
 float k=v.y;
 float edge=smoothstep(.015,.28,1.-k+.54*(breakup-.57)+.21*(strands-.5))*smoothstep(0.,.17,k);
 float coverage=smoothstep(.16,.56,breakup-.28*k*k-.17*age+.3*strands);
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 float edgeLight=1.-abs(dot(n,normalize(cameraPosition-world)));
 float light=abs(dot(n,normalize(vec3(-.42,.72,.5))));
 vec3 col=mix(vec3(.092,.062,.16),vec3(.94,.91,1.23),.12+.36*strands+.24*light+.21*edgeLight+.22*k);
 gl_FragColor=vec4(col,life*edge*coverage*(.4+.37*breakup));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
// Reuse a quad pool. Per-instance seeds drive launch, ballistic travel and breakup entirely on the GPU.
function pool(count: number) {
  const geo = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.attributes = quad.attributes;
  const rand = random(22404 + Number(count < 500));
  geo.setAttribute(
    "seed",
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: 4 * count }, () => rand()),
      4,
    ),
  );
  geo.instanceCount = count;
  return geo;
}
const sprayVertex =
  waves +
  `
attribute vec4 seed;
varying vec2 v;
varying vec3 key;
varying float alpha;
void main(){
 float a=seed.x*6.2831853;
 float t=max(0.,age-.54*seed.w*seed.w);
 float speed=(4.4+15.2*seed.y*seed.y)*(.88+.22*sin(7.*a)+.095*cos(18.*a))*scaleFX;
 float r=seed.w*2.7+(2.9+11.1*seed.z)*t;
 float h=speed*t-7.36*t*t;
 float size=.052+.113*seed.w*seed.y;
 float life=smoothstep(0.,.09,t)*(1.-smoothstep(.75,1.,t/(.22+speed*.121)));
 #ifdef MIST
 r*=.88;
 h=(.25+seed.z*3.2)*t+sin(t*2.)*seed.y*2.;
 size=(2.6+5.42*seed.z)*(.6+t*.72);
 life=smoothstep(0.,.32,t)*(1.-smoothstep(.72,2.95,t))*.31;
 #endif
 vec3 p=vec3(cos(a)*r,h,1.29*sin(a)*r+4.*t);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 vec2 offset=position.xy*size;
 #ifndef MIST
 offset.y*=1.+.068*abs(speed-14.72*t);
 offset.x+=offset.y*cos(a)*.41;
 #endif
 mv.xy+=offset;
 // Analytic soft intersection against the same displaced surface, including the impact ring.
 float depth=h+offset.y-wave(p.xz).y;
 alpha=life*smoothstep(-.06,.19+.25*size,depth)*smoothstep(.3,4.,-mv.z);
 key=seed.xyz;v=uv;
 gl_Position=projectionMatrix*mv;
}`;
const sprayFragment =
  skyFunctions +
  `
uniform float age;
varying vec2 v;
varying vec3 key;
varying float alpha;
void main(){
 float d=length(v-.5)*2.;
 float edge=exp(-4.67*d*d)*(1.-smoothstep(.69,.99,d));
 vec3 col=mix(vec3(.46,.42,.7),vec3(1.12,1.09,1.31),key.y);
 #ifdef MIST
 float n=fnoise(key.xy+v*.022+vec2(age*.003,0.));
 edge=(1.-smoothstep(.04,1.,d))*smoothstep(.16,.72,n);
 col=vec3(.66,.61,.86)*(.32+n);
 #endif
 gl_FragColor=vec4(col,edge*alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export function Ocean({ quality, frame, time, impact }: OceanProps) {
  const group = useRef<T.Group>(null);
  const low = quality === "LOW",
    high = quality === "HIGH";
  const detail = low ? 144 : high ? 384 : 264;
  const drops = useMemo(() => pool(low ? 980 : high ? 17000 : 7800), [low, high]);
  const mist = useMemo(() => pool(low ? 45 : high ? 178 : 108), [low, high]);
  useEffect(
    () => () => {
      drops.dispose();
      mist.dispose();
    },
    [drops, mist],
  );
  const uniforms = useMemo(
    () => ({
      seconds: { value: 0 },
      visibility: { value: 0 },
      burst: { value: new T.Vector3() },
      age: { value: -1 },
      scaleFX: { value: 1 },
      tile: { value: noise },
      storm: { value: 1 },
      flash: { value: 0 },
      night: { value: Number(time === "night") },
      day: { value: Number(time === "day") },
    }),
    [time],
  );
  useFrame(() => {
    uniforms.seconds.value = frame.still ? 0 : frame.clock;
    uniforms.visibility.value = frame.terrain;
    uniforms.burst.value.set(frame.impact !== -1 ? -29 : frame.seconds < 2.75 ? 4 : -9, 18, 3);
    uniforms.age.value = impact ? frame.impact : -1;
    uniforms.scaleFX.value = frame.gentle ? 0.44 : 1;
    uniforms.flash.value = frame.flash;
    uniforms.storm.value = frame.storm;
    group.current!.visible = impact && frame.impact > 0 && frame.impact < 3.6;
  });
  return (
    <>
      <mesh renderOrder={-5} frustumCulled={false}>
        <planeGeometry args={[2, 2, detail, detail]} />
        <shaderMaterial
          transparent
          forceSinglePass
          key={quality}
          side={T.DoubleSide}
          uniforms={uniforms}
          defines={low ? { SIMPLE: 1 } : {}}
          vertexShader={surfaceVertex}
          fragmentShader={surfaceFragment}
        />
      </mesh>
      <group ref={group}>
        {[false, true].map((secondary) => (
          <mesh key={Number(secondary)} renderOrder={secondary ? 2 : 3} frustumCulled={false}>
            <planeGeometry args={[1, 1, low ? 224 : high ? 720 : 480, high ? 48 : 28]} />
            <shaderMaterial
              transparent
              forceSinglePass
              depthWrite={false}
              side={T.DoubleSide}
              uniforms={uniforms}
              defines={secondary ? { SECONDARY: 1 } : {}}
              vertexShader={sheetVertex}
              fragmentShader={sheetFragment}
            />
          </mesh>
        ))}
        <mesh geometry={mist} renderOrder={4} frustumCulled={false}>
          <shaderMaterial
            transparent
            depthWrite={false}
            uniforms={uniforms}
            defines={{ MIST: 1 }}
            vertexShader={sprayVertex}
            fragmentShader={sprayFragment}
          />
        </mesh>
        <mesh geometry={drops} renderOrder={5} frustumCulled={false}>
          <shaderMaterial
            transparent
            depthWrite={false}
            uniforms={uniforms}
            vertexShader={sprayVertex}
            fragmentShader={sprayFragment}
          />
        </mesh>
      </group>
    </>
  );
}
