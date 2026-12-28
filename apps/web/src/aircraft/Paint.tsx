import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import thunder from "../../../../Pythenians-II/Decals/01-Thunder-Relay.png";
import orbit from "../../../../Pythenians-II/Decals/02-Orbit-Break.png";
import halo from "../../../../Pythenians-II/Decals/03-Halo-Riff.png";
import comet from "../../../../Pythenians-II/Decals/04-Comet-Sling.png";
import wordmark from "../../../../Pythenians-II/Brand/logo-pythenians-ii.webp";
import crest from "../../../../Pythenians-II/Brand/Winged-P-II.png";
import { microFinish } from "./aircraftTextures";
import { ease, type Frame } from "../scenes/timeline";

const finish = microFinish();
const sources = { thunder, orbit, halo, comet, wordmark, crest };
// One immutable set per renderer. Start decoding while the airport is mounting.
// A missing image leaves the base paint in place and cannot suspend multiplayer.
const sets = new WeakMap<T.WebGLRenderer, Record<string, T.Uniform<T.Texture>>>();
export function preloadPaint(gl: T.WebGLRenderer) {
  const cached = sets.get(gl);
  if (cached) return cached;
  const compact = matchMedia("(pointer:coarse)").matches || gl.capabilities.maxTextureSize < 2172;
  const set: Record<string, T.Uniform<T.Texture>> = {};
  for (const [key, url] of Object.entries(sources)) {
    const map = new T.Texture();
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    set[key] = new T.Uniform(map);
    const img = new Image();
    img.src = url;
    void img
      .decode()
      .then(() => {
        if (compact) {
          const canvas = document.createElement("canvas");
          canvas.width = img.width / 2;
          canvas.height = Math.round(img.height / 2);
          const ctx = canvas.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          map.image = canvas;
        } else map.image = img;
        map.needsUpdate = true;
      })
      .catch(() => console.warn("Could not decode aircraft paint", key));
  }
  sets.set(gl, set);
  return set;
}

const common = `
varying vec3 paintPoint;
uniform float sweep,spool,arc;
uniform sampler2D thunder,orbit,halo,comet,wordmark,crest;
const vec3 violet=vec3(.13,.0116,.54), plum=vec3(.0194,.0044,.0561);
const vec3 orange=vec3(1.,.1746,.0116), gold=vec3(1.,.591,.041);
float stripe(float dist,float w){
 float aa=max(.002,fwidth(dist)*.55);
 return 1.-smoothstep(w-aa,w+aa,abs(dist));
}
vec4 ink(sampler2D tex,vec2 coord){
 vec4 c=texture2D(tex,coord);
 vec2 edge=min(coord,1.-coord);
 c.a*=smoothstep(0.,.006,min(edge.x,edge.y));
 return c;
}
float spot(vec2 p){return exp(-dot(p,p));}
`;
// Project perpendicular to each side in model units. This keeps the broadside
// dimensions exact even on the loft's tapered stations. No second depth surface.
const body = `
 float sideSign = paintPoint.x<0.?1.:-1.;
 float z=paintPoint.z,y=paintPoint.y;
 float wave=.15*sin(z*.84+.6)+.09*sin(z*1.54);
 float ribbon=y+.89-wave;
 vec3 paint=mix(plum,violet,.10+.18*sin(z*.87+y*4.)*.5+.38*exp(-abs(ribbon)*4.));
 float accents=stripe(ribbon,.035)+stripe(ribbon+.09,.013)+stripe(y-1.06+.084*sin(z*1.34),.024);
 paint=mix(paint,vec3(.45,.17,.92),.47*stripe(ribbon-.107,.033));
 paint=mix(paint,orange,min(1.,accents));
 paint=mix(paint,vec3(.97,.94,1.),smoothstep(7.42,8.53,z+.72*y));
 // Port mirrors the character layers only. The wordmark reads toward screen right on each side.
 float width=sideSign>0.?5.82:5.31;
 vec2 front=vec2(z-(sideSign>0.?5.88:5.64),3.*(y+.052))/width+.5;
 vec2 rear=vec2((z+5.18)/5.55,(y+.018)/1.85)+.5;
 vec2 centre=vec2(sideSign*(z-.34)/4.65,(y-.018)/(4.65*797./2048.))+.5;
 vec4 f=sideSign>0.?ink(thunder,front):ink(comet,front);
 vec4 r=sideSign>0.?ink(orbit,rear):ink(halo,rear);
 vec4 logo=ink(wordmark,centre);
 float shell=smoothstep(.035,.23,abs(paintPoint.x));
 paint=mix(paint,f.rgb,f.a*shell);
 paint=mix(paint,r.rgb,r.a*shell);
 paint=mix(paint,logo.rgb,logo.a*shell);
 float hatch=abs(z-.34)-2.54;
 float seam=length(max(abs(vec2(hatch,y-.05))-vec2(.068,.42),0.))-.055;
 paint=mix(paint,vec3(.75,.59,.82),.45*stripe(seam,.009));
 paint=mix(paint,plum,stripe(hatch,.045)*stripe(y-.2,.076));
 paint=mix(paint,gold,stripe(hatch,.061)*stripe(y+.06,.012));
 float spear=spot(vec2((front.x-.37-.68*sweep)*19.,(front.y-.14-front.x*.2)*25.))*f.a;
 float orb=spot((rear-vec2(.88,.41))*vec2(13.,4.))*r.a;
 float ring=spot((rear-vec2(.293,.91))*vec2(11.,12.))*r.a;
 float streak=exp(-pow(abs(z+10.-21.*sweep)*.75,2.));
 float trail=(f.a+r.a)*max(0.,max(paint.g-paint.r,paint.b-paint.g));
 vec3 glow=sideSign>0.?gold*spear+vec3(.85,.14,1.)*orb*(.48+.45*sin(sweep*12.)):gold*ring;
 totalEmissiveRadiance+=shell*(glow*(spool*.82+arc*.25)+(.22*trail*paint+.48*accents*gold)*streak*spool);
 diffuseColor.rgb=paint;
`;
const tail = `
 float z=paintPoint.z,y=paintPoint.y;
 vec2 p=vec2((paintPoint.x<0.?1.:-1.)*(z+8.49),y-2.11)/1.86+.5;
 vec4 c=ink(crest,p);
 float line=y-1.01-.21*sin(z*2.);
 vec3 paint=mix(plum,violet,.12+.28*smoothstep(1.2,3.7,y));
 paint=mix(paint,orange,stripe(line,.038)+stripe(y-3.31+.14*(z+9.),.048));
 diffuseColor.rgb=mix(paint,c.rgb,c.a);
 totalEmissiveRadiance+=gold*c.a*max(0.,c.r-c.b)*(.29*arc+.34*spool*spot((p-vec2(sweep,.83))*8.));
`;
const engine = `
 float z=paintPoint.z,y=paintPoint.y;
 float k=z-.46*y-.09*y*y;
 float pair=stripe(abs(k-.16)-.115,.049);
 vec3 paint=mix(plum,violet,.29+.23*cos(4.*y));
 paint=mix(paint,orange,pair);
 paint=mix(paint,vec3(.5,.52,.66),smoothstep(.83,.84,z)+1.-smoothstep(-.9,-.89,z));
 diffuseColor.rgb=mix(paint,vec3(.032,.022,.052),1.-smoothstep(.52,.55,length(paintPoint.xy)));
 totalEmissiveRadiance+=pair*gold*spool*.14;
`;
export function Paint({
  part,
  frame,
  high,
}: {
  part: "body" | "tail" | "engine";
  frame?: Frame;
  high?: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const uniforms = useMemo(
    () => ({
      ...preloadPaint(gl),
      spool: new T.Uniform(0),
      sweep: new T.Uniform(0),
      arc: new T.Uniform(0),
    }),
    [gl],
  );
  useFrame(() => {
    const p = frame?.progress ?? 0;
    uniforms.spool.value = frame?.still ? 0 : ease(0, 0.13, p) * (1 - ease(0.83, 1, p));
    uniforms.sweep.value = (p * 2.35) % 1;
    uniforms.arc.value = frame?.flash ?? 0;
  });
  return (
    <meshPhysicalMaterial
      clearcoat={high ? 0.19 : 0.096}
      clearcoatRoughness={0.25}
      normalMap={part === "body" ? finish.normal : null}
      aoMap={part === "body" ? finish.ao : null}
      envMapIntensity={0.36}
      metalness={part === "engine" ? 0.38 : 0.17}
      roughness={0.29}
      customProgramCacheKey={() => "pythenians-" + part}
      onBeforeCompile={(shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader =
          "varying vec3 paintPoint;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\npaintPoint=position;",
          );
        shader.fragmentShader =
          common + shader.fragmentShader.replace("#include <map_fragment>", { body, tail, engine }[part]);
      }}
    />
  );
}
