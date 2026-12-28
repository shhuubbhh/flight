import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { GraphicsPreset, TimeOfDay } from "@flight404/game-types";
import * as T from "three";
import { random, type Frame } from "./timeline";

const rng = random(404);
const field = Uint8Array.from({ length: 256 * 256 }, () => rng() * 256);
const data = new Uint8Array(256 * 256 * 4);
for (let i = 0; i < field.length; i++) {
  data[i * 4] = field[i];
  data[i * 4 + 1] = field[(((i >> 8) + 17) % 256) * 256 + ((i + 37) % 256)];
  data[i * 4 + 2] = field[(i + 27) % field.length];
  data[i * 4 + 3] = 255;
}
export const noise = new T.DataTexture(data, 256, 256);
noise.magFilter = T.LinearFilter;
noise.minFilter = T.LinearMipmapLinearFilter;
noise.wrapS = noise.wrapT = T.RepeatWrapping;
noise.generateMipmaps = true;
noise.needsUpdate = true;

export const skyFunctions = `
uniform float storm,flash,night,day;
uniform sampler2D tile;
const vec3 sunlight=vec3(-.566,.092,-.819);
vec3 skyLight(vec3 d){
 float a=length(d-sunlight),h=abs(d.y);
 vec3 peach=mix(vec3(1.,.38,.265),vec3(.99,.642,.567),day);
 vec3 edge=mix(peach,vec3(.34,.131,.44),night);
 vec3 upper=mix(vec3(.055,.018,.186),vec3(.094,.067,.33),day);
 vec3 mid=mix(vec3(.338,.114,.459),vec3(.48,.348,.775),day);
 vec3 col=mix(edge,mid,smoothstep(.0,.215,h));
 col=mix(col,upper,smoothstep(.103,.6,h))*(1.-.71*night);
 float glow=exp(-a*4.1)+1.5*exp(-a*14.);
 col+=mix(vec3(1.5,.58,.2),vec3(.25,.19,.59),night)*(glow+4.*(1.-smoothstep(.032,.035,a)));
 vec3 dark=mix(vec3(.089,.045,.151),vec3(.018,.007,.052),smoothstep(0.,.42,h));
 return mix(col,dark,storm);
}
float fnoise(vec2 p){
 return dot(vec4(texture2D(tile,p).r,texture2D(tile,p*2.16+.21).r,texture2D(tile,p*4.59+.4).r,texture2D(tile,p*9.7+.67).r),vec4(.54,.265,.13,.065));
}
`;
const sky =
  `
varying vec3 ray;
uniform float travel,seconds,airport,veil; uniform vec3 burst;
` +
  skyFunctions +
  `
float volume(vec3 p){
 vec3 b=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=b.xy+vec2(37.,17.)*b.z+f.xy;
 vec2 r=textureLod(tile,(uv+.5)/256.,0.).rg;
 return mix(r.x,r.y,f.z);
}
float weather(vec3 p){
 float f=volume(p)*.53;
 p=vec3(p.z,p.x,p.y)*2.12+12.;
 f+=volume(p)*.27;
 p=p.yzx*2.13+2.;
 f+=volume(p)*.135;
 return f+volume(p*2.1)*.065;
}
// Broad cumulus banks with a turbulent erosion layer. Evaluate the field in
// world space, retaining a clearer corridor immediately around the aircraft.
float densityAt(vec3 p){
 float coverage=volume(p*.085+vec3(21.7,41.4,3.1));
 float detail=weather(p*.248+vec3(8.,19.,31.));
 float lower=(p.y+16.)/13.;
 float upper=(p.y-17.+storm*5.)/10.;
 float envelope=min(lower*lower+(airport*2.),upper*upper+.16*(1.-storm));
 return max(0.,coverage*.48+detail*.59-.476-.254*envelope+.070*storm);
}
void main(){
 vec3 d=normalize(ray);
 float sun=length(d-sunlight);
 vec3 col=skyLight(d);
 vec2 wind=vec2(seconds*.00019,travel*.00009);
 vec2 uv=d.xz/(abs(d.y)+.054)*.009+wind;
 float farCloud=fnoise(uv);
 float highCloud=smoothstep(.38,.72,farCloud+.074*storm)*smoothstep(.035,.27,d.y);
 vec3 silver=mix(vec3(1.48,1.01,.9),vec3(.39,.23,.62),night);
 vec3 shadow=mix(vec3(.091,.048,.208),vec3(.015,.008,.047),storm);
 vec3 lit=mix(silver,vec3(.21,.119,.35),storm);
 col=mix(col,lit,highCloud*.39);
 float rim=exp(-sun*3.6);
 vec3 origin=vec3(cameraPosition.x+seconds*.39,clamp(cameraPosition.y*.28-3.,-7.,6.),cameraPosition.z+travel);
 vec3 scattered=vec3(0.);
 float trans=1.;
 vec3 arcDirection=normalize(burst-cameraPosition);
 float glow=flash*exp(-3.8*length(d-arcDirection));
 // Stratify steps, with static subpixel jitter to soften slices at grazing angles.
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
 for(int i=0;i<STEPS;i++){
   float t=(float(i)+.43+.14*jitter)/float(STEPS);
   float depth=36.+91.*t*t;
   vec3 p=origin+d*depth;
   float density=densityAt(p);
   if(density<.001)continue;
   float attenuation=1.-exp(-density*(.62+1.42*t)*39./float(STEPS));
   float ambient=smoothstep(-28.,-3.,p.y)*(1.-smoothstep(0.,19.,p.y));
   float sunDepth=densityAt(p+vec3(-1.34,2.3,-1.67));
   #if STEPS > 14
     sunDepth+=.53*densityAt(p+vec3(-6.2,7.4,-9.1));
   #endif
   float illumination=clamp(.11+.28*ambient+.68*exp(-sunDepth*9.)+.72*(density-sunDepth),0.,1.);
   float erosion=volume(p*.61+27.2);
   vec3 local=mix(shadow,lit,pow(clamp(illumination+.23*(erosion-.5),0.,1.),2.35));
   local+=vec3(1.45,.62,.32)*rim*illumination*(1.-storm)*(1.-night);
   local+=vec3(.68,.4,1.45)*glow*(.46+illumination);
   local=mix(local,col,.57*smoothstep(60.,147.,depth));
   scattered+=trans*attenuation*local;
   trans*=1.-attenuation;
   if(trans<.025)break;
 }
 col=scattered+trans*col;
 vec2 shaft=normalize(d.xy-sunlight.xy+vec2(.0001));
 float beam=fnoise(shaft*.062+seconds*.00016);
 col+=vec3(1.,.545,.296)*rim*(.08+.24*beam)*(1.-storm)*(1.-night)*trans;
 col+=glow*vec3(.28,.15,.62);
 float ridge=.004+.024*fnoise(vec2((d.x+d.z*.6)*.16,.1))+.012*fnoise(vec2(d.x,.11));
 col=mix(col,vec3(.203,.083,.222),airport*(1.-smoothstep(ridge-.002,ridge,d.y)));
 col=mix(col,lit,veil*.42);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function Atmosphere({
  frame,
  quality,
  time,
  airport,
}: {
  frame: Frame;
  quality: GraphicsPreset;
  time: TimeOfDay;
  airport: boolean;
}) {
  const dome = useRef<T.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      tile: { value: noise },
      travel: { value: 0 },
      seconds: { value: 0 },
      veil: { value: 0 },
      storm: { value: 0 },
      flash: { value: 0 },
      airport: { value: Number(airport) },
      burst: { value: new T.Vector3() },
      night: { value: Number(!airport && time === "night") },
      day: { value: Number(!airport && time === "day") },
    }),
    [time],
  );
  useFrame(({ camera }) => {
    dome.current!.position.copy(camera.position);
    uniforms.travel.value = frame.travel;
    uniforms.seconds.value = frame.still ? 0 : frame.clock;
    uniforms.burst.value.set(
      frame.impact !== -1 ? -29 : frame.seconds < 2.75 ? 6 : -10,
      frame.impact !== -1 ? 13 : 31,
      frame.impact !== -1 ? 22 : 0,
    );
    uniforms.airport.value = frame.airport;
    uniforms.night.value = Number(time === "night") * (1 - frame.airport);
    uniforms.day.value = Number(time === "day") * (1 - frame.airport);
    uniforms.storm.value = frame.storm;
    uniforms.flash.value = frame.flash;
    uniforms.veil.value = frame.veil;
  });
  return (
    <mesh ref={dome} renderOrder={-100}>
      <sphereGeometry args={[1300, 32, 20]} />
      <shaderMaterial
        key={quality}
        defines={{ STEPS: quality === "LOW" ? 6 : quality === "HIGH" ? 22 : 13 }}
        uniforms={uniforms}
        side={T.BackSide}
        depthWrite={false}
        vertexShader="varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
        fragmentShader={sky}
      />
    </mesh>
  );
}

// A curved layer in front of the distant terrain, behind the aircraft. The camera
// moves through its world-space noise during rotation and the dive to sea level.
export function Crossing({ frame, crash }: { frame: Frame; crash: boolean }) {
  const layer = useRef<T.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      tile: { value: noise },
      travel: { value: 0 },
      veil: { value: 0 },
      storm: { value: 0 },
      flash: { value: 0 },
    }),
    [],
  );
  useFrame(({ camera }) => {
    const mesh = layer.current!;
    mesh.visible = frame.veil > 0.01;
    mesh.position.copy(camera.position);
    const radius = 32;
    mesh.scale.setScalar(radius * Math.max(1, 1.32 / (camera as T.PerspectiveCamera).aspect));
    uniforms.travel.value = frame.travel;
    uniforms.veil.value = frame.veil;
    uniforms.storm.value = frame.storm;
    uniforms.flash.value = frame.flash;
  });
  return (
    <mesh ref={layer} renderOrder={-2} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={T.BackSide}
        vertexShader="varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}"
        fragmentShader={
          skyFunctions +
          `
   varying vec3 world;uniform float travel,veil;
   void main(){
    vec3 ray=normalize(world-cameraPosition);
    vec3 b=world+vec3(0.,0.,travel);
    // Sample across tilted planes to preserve detail at grazing angles.
    vec2 p=vec2(b.x+.41*b.z,b.y+.29*b.z)*.00091;
    float n=.68*fnoise(p)+.32*fnoise(b.yz*.00127)+.23*fnoise(p*4.1);
    float detail=fnoise(p*2.6+vec2(.13,.87));
    float bank=n-.35*ray.y+.107*detail;
    float full=1.-smoothstep(.034,.195,ray.y);
    float weight=mix(smoothstep(.43,.84,bank)*.51,full, smoothstep(.46,.8,veil)*(1.-storm))*min(1.,veil*1.28);
    vec3 low=mix(vec3(.31,.15,.51),vec3(.037,.016,.079),storm);
    vec3 high=mix(vec3(1.4,.87,.66),vec3(.207,.104,.312),storm);
    vec3 col=mix(low,high,clamp(.74+1.25*(detail-n)+.47*(fnoise(p*4.7)-.5),.0,1.))+flash*vec3(.055,.028,.09);
    gl_FragColor=vec4(col,weight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
        }
      />
    </mesh>
  );
}
