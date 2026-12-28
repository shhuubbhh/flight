import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { GraphicsPreset, CrashEnvironment, TimeOfDay } from "@flight404/game-types";
import * as THREE from "three";

import { Ocean } from "./Ocean";
import { noise } from "./Atmosphere";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Frame } from "./timeline";
const lamps = mergeGeometries(
  Array.from({ length: 90 }, (_, i) =>
    new THREE.SphereGeometry(0.1, 8, 6).translate(i % 2 ? 9.3 : -9.3, 0.17, -54 + Math.floor(i / 2) * 7),
  ),
);
const stripes = mergeGeometries(
  Array.from({ length: 30 }, (_, i) =>
    new THREE.PlaneGeometry(0.39, 4.3).rotateX(-Math.PI / 2).translate(0, 0.056, -40 + i * 9.5),
  ),
);
const facade = mergeGeometries(
  Array.from({ length: 32 }, (_, i) =>
    new THREE.BoxGeometry(0.43, 8, 0.1).translate(9.17, 5.2, -29 + i * 1.86),
  ),
);
export function AirportEnvironment({ frame, inspection = false }: { frame: Frame; inspection?: boolean }) {
  const uniforms = useMemo(
    () => ({ tile: { value: noise }, velocity: { value: 0 }, distanceTravelled: { value: 0 } }),
    [],
  );
  const tug = useRef<THREE.Group>(null);
  useFrame(() => {
    uniforms.velocity.value = frame.still ? 0 : frame.progress;
    uniforms.distanceTravelled.value = frame.roll;
    tug.current!.position.z = 9 + (frame.still ? 0 : frame.seconds * 0.72);
  });
  return (
    <group name="airport-environment" position={[0, -2.55, 0]}>
      {/* Tarmac / Apron */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 18]}>
        <planeGeometry args={[4200, 4200]} />
        <meshStandardMaterial color="#59435a" roughness={0.92} />
      </mesh>

      {/* Main Runway */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 55]}>
        <planeGeometry args={[18, 360]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader="varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}"
          fragmentShader={`
 varying vec3 world;uniform sampler2D tile;uniform float velocity,distanceTravelled;
 void main(){
 vec2 p=world.xz+vec2(0.,distanceTravelled);
 vec2 dx=dFdx(p),dy=dFdy(p)+vec2(0.,velocity*.84);
 float grit=textureGrad(tile,p*.23,dx*.23,dy*.23).r;
 vec3 dir=normalize(world-cameraPosition);
 float streak=pow(max(0.,dot(normalize(dir.xz),normalize(vec2(-.42,-.9)))),16.);
 float wet=texture2D(tile,p*vec2(.081,.017)).r;
 float track=1.-smoothstep(.24,.75,abs(abs(p.x)-1.56));
 vec3 col=vec3(.083,.063,.091)*(.6+grit-.43*track)+vec3(.51,.234,.186)*wet*streak;
 float shade=length(world.xz/vec2(5.4,8.4));
 col*=.35+.65*smoothstep(.24,1.,shade);
 col+=vec3(.24,.15,.33)*pow(1.-abs(dir.y),4.)*(.3+wet)*smoothstep(.04,1.3,shade);
 gl_FragColor=vec4(mix(col,vec3(.78,.542,.68),smoothstep(.80,1.,velocity)*.87),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}
        />
      </mesh>

      {[-1, 1].map((side) => (
        <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} position={[side * 8.4, 0.055, 55]}>
          <planeGeometry args={[0.14, 360]} />
          <meshBasicMaterial color="#c5d6db" />
        </mesh>
      ))}
      <mesh geometry={stripes}>
        <meshStandardMaterial color="#fff3e1" />
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial color={[5, 3.5, 1.95]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 10]}>
        <planeGeometry args={[110, 330]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader="varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
          fragmentShader={`
         varying vec2 v; uniform float velocity;uniform sampler2D tile;
         void main(){
          vec2 p=v*vec2(110.,330.);
          float n=texture2D(tile,p*.004).r;
          vec2 grid=smoothstep(vec2(.446),vec2(.5),abs(fract(p*.21)-.5));
          vec3 color=vec3(.109,.087,.121)*(.83+n*.35-.085*max(grid.x,grid.y));
          float lane=1.-smoothstep(.045,.14,abs(abs(p.x-55.)-11.45));
          color=mix(color,vec3(.84,.44,.22),lane);
          color=mix(color,vec3(.69,.366,.527),max(smoothstep(.765,1.,velocity),smoothstep(25.,85.,1./gl_FragCoord.w)));
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
         }`}
        />
      </mesh>
      {/* Keep the inspection orbit clear of the terminal and jet bridge. */}
      <group visible={!inspection}>
        <group position={[-30, 0, -4]}>
          <mesh geometry={facade}>
            <meshStandardMaterial color="#504354" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 5.5, 0]}>
            <boxGeometry args={[18, 11, 64]} />
            <meshStandardMaterial color="#251c30" metalness={0.35} roughness={0.45} />
          </mesh>
          {/* Terminal Glass Facade */}
          <mesh position={[9.05, 5.2, 0]}>
            <boxGeometry args={[0.2, 7.6, 58]} />
            <meshStandardMaterial
              color="#C4B5FD"
              emissive="#8B5CF6"
              emissiveIntensity={0.21}
              metalness={0.9}
              roughness={0.12}
            />
          </mesh>
          {/* Jet Bridge */}
          <mesh castShadow position={[16.5, 3.8, 3.5]}>
            <boxGeometry args={[15, 2.2, 2.6]} />
            <meshStandardMaterial color="#64748B" roughness={0.55} />
          </mesh>
        </group>

        {/* Air Traffic Control Tower */}
        <group position={[-41, 0, -52]} scale={0.69}>
          <mesh castShadow position={[0, 12, 0]}>
            <cylinderGeometry args={[2.2, 3.2, 24, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.6} />
          </mesh>
          <mesh position={[0, 25.5, 0]}>
            <cylinderGeometry args={[4.4, 3.2, 3.6, 12]} />
            <meshStandardMaterial color="#4d315d" emissive="#ae95cf" emissiveIntensity={0.28} />
          </mesh>
        </group>
      </group>
      {/* Ground Support Vehicle (Pushback Tug) */}
      <group ref={tug} visible={!inspection} position={[-15.5, 0.7, 9.5]}>
        <mesh castShadow>
          <boxGeometry args={[2.2, 1.2, 3.4]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.4} />
        </mesh>
        {[-1, 1].map((k) => (
          <group key={k}>
            <mesh position={[0, -0.45, k * 0.93]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.34, 0.34, 2.35, 16]} />
              <meshStandardMaterial color="#211b29" />
            </mesh>
            <mesh position={[k * 0.92, 0.13, 0.6]}>
              <boxGeometry args={[0.48, 0.65, 2.04]} />
              <meshStandardMaterial color="#e5d9d5" />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.85, -0.4]}>
          <boxGeometry args={[1.9, 0.8, 1.6]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
      </group>
    </group>
  );
}

export function CrashTerrain({
  environment,
  frame,
  quality,
  time,
}: {
  environment: CrashEnvironment;
  frame: Frame;
  quality: GraphicsPreset;
  time: TimeOfDay;
}) {
  const island = environment === "island";
  const detail = quality === "HIGH" ? 252 : quality === "LOW" ? 90 : 162;
  const uniforms = useMemo(
    () => ({
      tile: { value: noise },
      sand: {
        value: new THREE.Color(
          environment === "snow" ? "#d7cedb" : environment === "grassland" ? "#686548" : "#ba895f",
        ),
      },
      rock: {
        value: new THREE.Color(
          environment === "desert" ? "#754839" : environment === "snow" ? "#625c74" : "#354636",
        ),
      },
      island: { value: Number(island) },
      flash: { value: 0 },
    }),
    [island, environment],
  );
  useFrame(() => {
    uniforms.flash.value = frame.flash;
  });
  return (
    <group position={[0, -28, 30]}>
      {(environment === "ocean" || island) && <Ocean {...{ frame, quality, time }} impact={!island} />}
      {environment !== "ocean" && (
        <mesh frustumCulled={false}>
          <planeGeometry args={[2, 2, detail, detail]} />
          <shaderMaterial
            uniforms={uniforms}
            side={THREE.DoubleSide}
            vertexShader={`
       uniform sampler2D tile;uniform float island;
       varying vec3 p;varying vec3 world;
       float h(vec2 x){return textureLod(tile,x,0.).r;}
       void main(){
         vec2 q=position.xy;
         vec2 pos=q*(68.+175.*pow(abs(q),vec2(4.)));
         float r=length(pos);
         vec2 uv=pos*.00014;
         float n=h(uv)+.52*h(uv*2.48)+.26*h(uv*5.43)+.13*h(uv*11.12);
         float elevation=smoothstep(12.,64.,r)*max(0.,n-.57)*22.;
         elevation+=.64*(h(uv*8.)-.5)*smoothstep(4.,17.,r);
         if(island>.5)elevation=3.+.2*elevation-6.*smoothstep(16.,28.,r+n*3.);
         p=vec3(pos.x,elevation,pos.y);
         world=(modelMatrix*vec4(p,1.)).xyz;
         gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
       }`}
            fragmentShader={`
       varying vec3 p;varying vec3 world;uniform sampler2D tile;
       uniform vec3 sand,rock;uniform float island,flash;
       void main(){
         vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
         vec2 uv=p.xz*vec2(.006,.013);
         float n=texture2D(tile,uv*.28).r+.41*texture2D(tile,uv).r+.21*texture2D(tile,uv*4.).r;
         float ridge=.5+.5*sin(5.*p.z+.36*p.x+n);
         vec3 col=mix(sand,rock,smoothstep(.65,1.36,n+.38*(1.-abs(normal.y))+.09*ridge));
         col*=.54+.76*max(0.,dot(normal,normalize(vec3(-.55,.69,-.32))));
         col*=mix(.39,1.,smoothstep(1.,9.,length(p.xz-vec2(0.,3.))));
         if(island>.5)col=mix(vec3(.67,.45,.28),col,smoothstep(.2,2.95,p.y));
         col+=flash*vec3(.23,.14,.32);
         col=mix(col,vec3(.089,.045,.151),smoothstep(27.,133.,distance(cameraPosition,world)));
         gl_FragColor=vec4(col,1.);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
       }`}
          />
        </mesh>
      )}
    </group>
  );
}
