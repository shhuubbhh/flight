import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { CrashEnvironment, TimeOfDay } from "@flight404/game-types";
import * as THREE from "three";

import { getSoftCloudTexture } from "../aircraft/aircraftTextures";

// A wrapping noise tile keeps the sky shader inexpensive even on integrated GPUs.
function noiseMap() {
  let seed = 8404;
  const data = Uint8Array.from({ length: 256 * 256 }, () => (seed = (seed * 16807) % 2147483647) % 256);
  const tex = new THREE.DataTexture(data, 256, 256, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
const noise = noiseMap();
const skyFragment = `
  varying vec3 ray;
  uniform sampler2D tile;
  uniform float drift;
  uniform vec3 horizon,topColor,cloudColor;
  float fbm(vec2 p) {
    float sum=0., f=.52;
    for(int i=0;i<5;i++){
      sum+=f*texture2D(tile,p).r;
      p=p*2.08+vec2(.2,.33); f*=.51;
    }
    return sum;
  }
  void main(){
    vec3 d=normalize(ray);
    vec3 light=normalize(vec3(-.51,.045,-.86));
    float sun=length(d-light);
    float h=abs(d.y);
    vec3 col=mix(horizon,topColor,smoothstep(.0,.54,h));
    vec2 uv=d.xz/(.13+h)*.019+vec2(.13,drift);
    float n=fbm(uv);
    float edge=d.y<0. ? .29 : .53;
    float coverage=smoothstep(edge-.05,edge+.16,n)*smoothstep(.0,.11,h);
    vec3 shade=mix(cloudColor,topColor,smoothstep(.37,1.06,n));
    col=mix(col,shade,coverage);
    if(horizon.r>.1) col+=vec3(1.,.47,.16)*(.42*exp(-sun*4.)+1.4*exp(-sun*17.)+2.*(1.-smoothstep(.031,.034,sun)));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`;

export function Atmosphere({ time, still }: { time: TimeOfDay; still: boolean }) {
  const sky = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => {
    const night = time === "night",
      day = time === "day";
    return {
      tile: { value: noise },
      drift: { value: 0 },
      horizon: { value: new THREE.Color(night ? "#274365" : day ? "#c1ebff" : "#ffb583") },
      topColor: { value: new THREE.Color(night ? "#04071b" : day ? "#2662a4" : "#162e57") },
      cloudColor: { value: new THREE.Color(night ? "#536585" : day ? "#ffffff" : "#ffe2c6") },
    };
  }, [time]);
  useFrame(({ camera, clock }) => {
    if (sky.current) sky.current.position.copy(camera.position);
    uniforms.drift.value = still ? 0 : clock.elapsedTime * 0.0015;
  });
  return (
    <mesh ref={sky} renderOrder={-1}>
      <sphereGeometry args={[280, 32, 18]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader="varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
        fragmentShader={skyFragment}
      />
    </mesh>
  );
}

export function CloudLayer({ count, speed, tint }: { count: number; speed: number; tint: string }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) =>
    group.current?.children.forEach((child) => {
      child.position.z -= speed * dt;
      if (child.position.z < -100) child.position.z += 200;
    }),
  );
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <sprite
          key={i}
          position={[Math.cos(i * 13.45) * 60, -15 - Math.sin(i * 5) * 6, ((i * 37) % 200) - 100]}
          scale={[44, 13, 1]}
        >
          <spriteMaterial
            map={getSoftCloudTexture()}
            transparent
            opacity={0.74}
            depthWrite={false}
            color={tint}
          />
        </sprite>
      ))}
    </group>
  );
}

export function AirportEnvironment() {
  return (
    <group name="airport-environment" position={[0, -2.55, 0]}>
      {/* Tarmac / Apron */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 18]}>
        <planeGeometry args={[4200, 4200]} />
        <meshStandardMaterial color="#182230" roughness={0.92} />
      </mesh>

      {/* Main Runway */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 55]}>
        <planeGeometry args={[18, 220]} />
        <meshStandardMaterial color="#0F172A" roughness={0.88} />
      </mesh>

      {[-1, 1].map((side) => (
        <mesh key={side} rotation={[-Math.PI / 2, 0, 0]} position={[side * 8.4, 0.055, 55]}>
          <planeGeometry args={[0.14, 220]} />
          <meshBasicMaterial color="#c5d6db" />
        </mesh>
      ))}
      {/* Runway Centerline Dashes */}
      {Array.from({ length: 22 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, -40 + i * 9.5]}>
          <planeGeometry args={[0.55, 4.2]} />
          <meshStandardMaterial color="#F8FAFC" emissive="#F8FAFC" emissiveIntensity={0.35} />
        </mesh>
      ))}

      {/* Runway Edge Lights */}
      {Array.from({ length: 20 }, (_, i) => {
        const z = -35 + i * 10;
        return (
          <group key={i}>
            <mesh position={[-9.3, 0.25, z]}>
              <sphereGeometry args={[0.2, 8, 8]} />
              <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.8} />
            </mesh>
            <mesh position={[9.3, 0.25, z]}>
              <sphereGeometry args={[0.2, 8, 8]} />
              <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.8} />
            </mesh>
          </group>
        );
      })}

      {/* Airport Terminal Building */}
      <group position={[-30, 0, -4]}>
        <mesh castShadow receiveShadow position={[0, 5.5, 0]}>
          <boxGeometry args={[18, 11, 64]} />
          <meshStandardMaterial color="#1E293B" metalness={0.35} roughness={0.45} />
        </mesh>
        {/* Terminal Glass Facade */}
        <mesh position={[9.05, 5.2, 0]}>
          <boxGeometry args={[0.2, 7.6, 58]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0EA5E9"
            emissiveIntensity={0.65}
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
      <group position={[-28, 0, -48]}>
        <mesh castShadow position={[0, 12, 0]}>
          <cylinderGeometry args={[2.2, 3.2, 24, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.6} />
        </mesh>
        <mesh position={[0, 25.5, 0]}>
          <cylinderGeometry args={[4.4, 3.2, 3.6, 12]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.55} />
        </mesh>
      </group>

      {/* Ground Support Vehicle (Pushback Tug) */}
      <group position={[-15.5, 0.7, 9.5]}>
        <mesh castShadow>
          <boxGeometry args={[2.2, 1.2, 3.4]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.85, -0.4]}>
          <boxGeometry args={[1.9, 0.8, 1.6]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
      </group>
    </group>
  );
}

// Procedural chop and grazing highlights on the sea, without a reflection pass.
function Sea({ still }: { still: boolean }) {
  const uniforms = useMemo(() => ({ tile: { value: noise }, time: { value: 0 } }), []);
  useFrame(({ clock }) => {
    if (!still) uniforms.time.value = clock.elapsedTime;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[4200, 4200]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`
        varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`}
        fragmentShader={`
        varying vec3 world;
        uniform sampler2D tile;
        uniform float time;
        void main(){
          vec2 uv=world.xz*vec2(.017,.004);
          float wave=texture2D(tile,uv+vec2(.006*time,0.)).r*.6
            +texture2D(tile,uv*2.6-vec2(.01*time,.003*time)).r*.4;
          float dist=length(cameraPosition-world);
          float rim=pow(1.-clamp((cameraPosition.y-world.y)/dist,0.,1.),3.);
          vec3 color=mix(vec3(.006,.07,.115),vec3(.21,.37,.5),rim);
          color+=vec3(.65,.56,.45)*smoothstep(.56,.92,wave)*rim;
          color=mix(color,vec3(.47,.47,.53),smoothstep(50.,200.,dist));
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`}
      />
    </mesh>
  );
}

export function CrashTerrain({ environment, still }: { environment: CrashEnvironment; still: boolean }) {
  const palette: Record<CrashEnvironment, { base: string; accent: string; rough: number; metal: number }> = {
    ocean: { base: "#0B3B5E", accent: "#0EA5E9", rough: 0.22, metal: 0.6 },
    desert: { base: "#B47B44", accent: "#D99B5E", rough: 0.95, metal: 0.05 },
    snow: { base: "#DDE8F3", accent: "#94B2CE", rough: 0.75, metal: 0.1 },
    island: { base: "#0A4A63", accent: "#22A06B", rough: 0.35, metal: 0.3 },
    grassland: { base: "#2C5E3B", accent: "#4A804D", rough: 0.92, metal: 0.05 },
  };
  const style = palette[environment] ?? palette.ocean;
  const hills = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: (i % 2 ? 1 : -1) * (32 + Math.abs(Math.sin(i * 1.9)) * 47),
        z: Math.cos(i * 2.3) * 55,
        r: 8 + (i % 4) * 5,
        h: environment === "ocean" ? 0.5 : 5 + (i % 5) * 3.5,
      })),
    [environment],
  );

  return (
    <group position={[0, -28, 30]}>
      {environment === "ocean" || environment === "island" ? (
        <Sea still={still} />
      ) : (
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4200, 4200]} />
          <meshStandardMaterial color={style.base} roughness={style.rough} metalness={style.metal} />
        </mesh>
      )}
      {environment !== "ocean" &&
        hills.map((h, i) => (
          <mesh key={i} position={[h.x, -1, h.z]} scale={[1, h.h / h.r, 1]}>
            <sphereGeometry args={[h.r, 16, 10]} />
            <meshStandardMaterial color={style.accent} roughness={0.9} />
          </mesh>
        ))}
      {environment === "island" && (
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[18, 26, 3.2, 16]} />
          <meshStandardMaterial color="#D6B579" roughness={0.95} />
        </mesh>
      )}
    </group>
  );
}

export function SkyMoodConfig(timeOfDay: TimeOfDay) {
  if (timeOfDay === "night") {
    return { bg: "#050B18", fog: "#0A1428", sunColor: "#60A5FA", sunIntensity: 1.1, cloudTint: "#334155" };
  }
  if (timeOfDay === "day") {
    return { bg: "#0E2D52", fog: "#2A5885", sunColor: "#FFF5E0", sunIntensity: 2.2, cloudTint: "#F1F5F9" };
  }
  return { bg: "#0C1A32", fog: "#1E3A5F", sunColor: "#FDBB74", sunIntensity: 1.9, cloudTint: "#CBD5E1" };
}
