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
 float r=length(p*vec2(.92,.78));
 float front=r-8.8*age;
 return smoothstep(0.,.17,age)*exp(-age*.65)*scaleFX*(
  1.78*exp(-front*front*.32)+.54*sin(front*2.73)*exp(-abs(front+3.)*.33));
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
uniform float seconds,age,scaleFX;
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
 col+=vec3(.6,.46,.79)*(glint+.17*pow(max(0.,1.-n.y),1.1)+flash*.83*scud);
 float white=.47*smoothstep(.728,.92,rough+.39*(1.-n.y));
 if(age>0.){
  float r=length((p-vec2(0.,min(age*1.85,5.)))*vec2(1.,.78));
  float froth=fnoise(p*.013+wind*4.);
  float rim=r+3.6*(rough-.5)+2.8*(froth-.5)-age*8.8;
  float fade=smoothstep(0.,.15,age)*(1.-smoothstep(1.,3.36,age))*scaleFX;
  float corona=exp(-.31*abs(rim))+.61*exp(-.4*abs(rim+4.));
  float lace=smoothstep(.28,.73,froth+.22*cos(rim*3.));
  white+=fade*clamp(corona*lace+.51*(1.-smoothstep(-3.,1.,rim))*smoothstep(.23,.66,froth),0.,1.);
 }
 col=mix(col,vec3(.72,.67,.91),clamp(white,0.,1.));
 col=mix(col,skyLight(vec3(-v.x,.008,-v.z)),smoothstep(42.,205.,dist));
 gl_FragColor=vec4(col,1.-smoothstep(150.,350.,dist));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const sheetVertex = `
uniform float age,scaleFX;
varying vec2 v;varying vec3 world;varying float life;
void main(){
 float a=uv.x*6.2831853;
 float k=uv.y;
 float lobe=.46+.14*sin(7.*a+1.4)+.14*sin(3.*a+1.)+.11*sin(16.*a)+.067*cos(32.*a)+.046*sin(69.*a);
 float t=max(0.,age-.086*lobe);
 float speed=(7.7+10.5*lobe)*scaleFX;
 float rise=max(0.,speed*t-7.25*t*t);
 float r=1.2+(.77+.29*lobe)*t*(6.7+3.7*k)+k*k*(1.9+lobe)*sin(2.45*t);
 r+=sin(22.*a+3.*k+4.*t)*.21+sin(9.*a-3.*k)*.44;
 float overhang=t*t*k*k;
 vec3 p=vec3(r*cos(a)+overhang*1.16,rise*k-.41,1.18*r*sin(a)+3.46*t+overhang*2.15);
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
 float breakup=fnoise(vec2(v.x*.74,v.y*.061-age*.033));
 float k=v.y;
 float edge=smoothstep(0.,.14,1.-k+.34*(breakup-.65));
 float coverage=smoothstep(.14,.49,breakup-.25*k*k-.21*age+.21);
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 float edgeLight=1.-abs(dot(n,normalize(cameraPosition-world)));
 vec3 col=mix(vec3(.151,.122,.239),vec3(1.06,1.03,1.35),.18+.49*breakup+.37*edgeLight+.28*k);
 gl_FragColor=vec4(col,life*edge*coverage*(.58+.38*breakup));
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
 float size=.028+.083*seed.w*seed.y;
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
 float edge=1.-smoothstep(.23,1.,d);
 vec3 col=mix(vec3(.67,.61,.9),vec3(1.26,1.24,1.54),key.y);
 #ifdef MIST
 float n=fnoise(key.xy+v*.022+vec2(age*.003,0.));
 edge=(1.-smoothstep(.04,1.,d))*smoothstep(.16,.72,n);
 col=vec3(.76,.68,.92)*(.44+n);
 #endif
 gl_FragColor=vec4(col,edge*alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export function Ocean({ quality, frame, time, impact }: OceanProps) {
  const group = useRef<T.Group>(null);
  const low = quality === "LOW",
    high = quality === "HIGH";
  const detail = low ? 100 : high ? 320 : 196;
  const drops = useMemo(() => pool(low ? 980 : high ? 8600 : 4200), [low, high]);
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
    uniforms.seconds.value = frame.still ? 0 : frame.seconds;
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
        <mesh renderOrder={3} frustumCulled={false}>
          <planeGeometry args={[1, 1, low ? 128 : high ? 420 : 270, high ? 54 : 32]} />
          <shaderMaterial
            transparent
            forceSinglePass
            depthWrite={false}
            side={T.DoubleSide}
            uniforms={uniforms}
            vertexShader={sheetVertex}
            fragmentShader={sheetFragment}
          />
        </mesh>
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
