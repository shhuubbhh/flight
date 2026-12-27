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
 return mix(col,dark,storm)+flash*vec3(.23,.15,.42)*(.22+glow);
}
float fnoise(vec2 p){
 return dot(vec4(texture2D(tile,p).r,texture2D(tile,p*2.16+.21).r,texture2D(tile,p*4.59+.4).r,texture2D(tile,p*9.7+.67).r),vec4(.54,.265,.13,.065));
}
`;
const sky =
  `
varying vec3 ray;
uniform float travel,seconds,airport,veil;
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
void main(){
 vec3 d=normalize(ray);
 float h=abs(d.y),sun=length(d-sunlight);
 vec3 col=skyLight(d);
 vec2 drift=vec2(seconds*.00028,travel*.000073);
 vec2 uv=d.xz/(h+.08)*.021+drift;
 float n=fnoise(uv);
 float cirrus=fnoise(uv*vec2(1.3,3.3)+.2);
 float amount=smoothstep(.4,.69,n*.78+cirrus*.22+storm*.12)*smoothstep(.006,.105,h);
 vec3 silver=mix(vec3(1.,.736,.67),vec3(.51,.294,.7),night);
 vec3 shadow=mix(vec3(.172,.073,.281),vec3(.041,.021,.113),storm);
 vec3 lit=mix(silver,vec3(.148,.075,.227),storm)+flash*vec3(.35,.21,.56);
 col=mix(col,mix(lit,shadow,smoothstep(.4,.77,n)),amount*.83);
 if(d.y<0.&&airport<.5){
   vec2 earth=d.xz/(h+.014)*.19+drift*1.44;
   float hills=fnoise(earth*.14);
   float sparkle=fnoise(earth*vec2(1.4,7.));
   vec3 sea=mix(vec3(.051,.038,.146),vec3(.32,.136,.336),sparkle);
   sea=mix(sea,vec3(.104,.068,.144),smoothstep(.574,.634,hills));
   col=mix(col,sea,smoothstep(.018,.28,h)*.84);
 }
 float base=mix(d.y>0.?16.:11.,6.,storm);
 float mask=smoothstep(.012,.15,h)*(d.y<0.?1.-airport:1.);
 float rim=exp(-sun*4.);
 vec3 cloud=vec3(0.);
 float trans=1.;
 if(mask>.001){
  #if STEPS > 0

  for(int i=0;i<STEPS;i++){
   float k=(float(i)+.5)/float(STEPS);
   vec3 pos=d*(base+13.*k)/(h+.03)+vec3(cameraPosition.x+seconds*.36,0.,cameraPosition.z+travel);
   pos.y=14.*k;
   pos=pos*.057;
   float density=weather(pos)-.493-.39*pow(abs(k*2.-1.),3.)+.082*storm+(d.y<0.?.054:0.);
   float a=clamp(density*25./float(STEPS),0.,1.);
   float lighting=clamp(.92-2.55*density-.58*(d.y>0.?1.-k:k),0.,1.);
   #if STEPS > 6
   lighting+=.78*(density+.46-volume(pos+vec3(-.24,.38,-.5)));
   #endif
   vec3 sampleCol=mix(shadow,lit,clamp(lighting,0.,1.));
   sampleCol+=vec3(1.5,.58,.23)*rim*(1.-storm)*(1.-night)*lighting;
   cloud+=trans*a*sampleCol;
   trans*=1.-a;
   if(trans<.035)break;
  }
  #else
  float c=fnoise(uv*2.3+drift*3.+.51);
  trans=1.-smoothstep(.35,.65,c+.11*storm);
  cloud=(1.-trans)*mix(lit,shadow,smoothstep(.35,.71,c));
  #endif
 }
 // Low banks below the flight path. The samples are in world space so banking
 // and lateral movement reveal a different silhouette against the far deck.
 if(airport<.5&&d.y<.18){
   vec3 p=vec3(cameraPosition.x*.36,cameraPosition.y*.14,cameraPosition.z*.36+travel);
   float fog=1.-smoothstep(.02,.18,d.y);
   #if STEPS > 0
   vec3 billow=vec3(0.); float through=1.;
   for(int j=0;j<STEPS;j++){
     float u=(float(j)+.5)/float(STEPS);
     vec3 b=p+d*(23.+u*54.);
     float top=volume(b.xzy*.026+37.4);
     float shape=weather(b*.085+47.27);
     float wall=top*.56+shape*.52-.588-abs(b.y+9.)*.014;
     float weight=smoothstep(-.047,.084,wall)*(.78-.31*u);
     float rimLight=clamp(.71-2.42*wall+.015*b.y,0.,1.);
     rimLight+=.38*(shape-volume(b*.085+vec3(47.,47.64,47.1)));
     vec3 tint=mix(shadow,lit,rimLight)+rim*rimLight*vec3(.69,.31,.135)*(1.-storm);
     billow+=through*weight*tint;
     through*=1.-weight;
   }
   col=mix(col,billow+through*col,.88*fog);
   #endif
 }
 col=mix(col,cloud+trans*col,mask*.74);
 // Forward scatter, interrupted by narrow shafts at the cloud edge.
 vec2 shaft=normalize(d.xy-sunlight.xy+vec2(.0001));
 float beam=texture2D(tile,shaft*.032+seconds*.00013).r;
 col+=vec3(1.,.545,.296)*rim*(.109+.061*beam)*(1.-storm)*(1.-night);
 if(airport>.5){
  float ridge=.004+.024*fnoise(vec2((d.x+d.z*.6)*.16,.1))+.012*fnoise(vec2(d.x,.11));
  col=mix(vec3(.203,.083,.222),col,smoothstep(ridge-.002,ridge,d.y));
 }
 col=mix(col,lit,veil*.48);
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
      night: { value: Number(!airport && time === "night") },
      day: { value: Number(!airport && time === "day") },
    }),
    [time, airport],
  );
  useFrame(({ camera }) => {
    dome.current!.position.copy(camera.position);
    uniforms.travel.value = frame.travel;
    uniforms.seconds.value = frame.still ? 0 : frame.seconds;
    uniforms.storm.value = frame.storm;
    uniforms.flash.value = frame.flash;
    uniforms.veil.value = frame.veil;
  });
  return (
    <mesh ref={dome} renderOrder={-100}>
      <sphereGeometry args={[1300, 32, 20]} />
      <shaderMaterial
        key={quality + time + airport}
        defines={{ STEPS: quality === "LOW" ? 0 : quality === "HIGH" ? 10 : 5 }}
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
    const radius = crash ? 40 : 32;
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
    float weight=max(full*(1.-storm),smoothstep(.48,.85,bank))*min(1.,veil*1.28);
    vec3 low=mix(vec3(.31,.15,.51),vec3(.037,.016,.079),storm);
    vec3 high=mix(vec3(1.4,.87,.66),vec3(.207,.104,.312),storm);
    vec3 col=mix(low,high,clamp(.74+1.25*(detail-n)+.47*(fnoise(p*4.7)-.5),.0,1.))+flash*vec3(.37,.28,.49);
    gl_FragColor=vec4(col,weight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
        }
      />
    </mesh>
  );
}
