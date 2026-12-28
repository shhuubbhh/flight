import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GraphicsPreset } from "@flight404/game-types";
import { distantStrike, strikes, random, ease, type Frame } from "./timeline";
import { noise } from "./Atmosphere";

function lightning(seed: number, index: number, quality: GraphicsPreset) {
  const next = random(seed + index * 771);
  const parts: T.BufferGeometry[] = [];
  function branch(start: T.Vector3, delta: T.Vector3, width: number, depth: number) {
    const count = depth ? 9 : index === 1 ? 53 : 47;
    const trail = [start];
    for (let i = 1; i <= count; i++) {
      const point = start.clone().addScaledVector(delta, i / count);
      const u = i / count;
      const scale = Math.min(i * 0.65, 1) * (depth ? 0.37 : 1);
      point.x +=
        scale * ((next() - 0.5) * 1.5 + Math.sin(i * 0.51 + index) * 0.67 + Math.sin(u * 11) * 1.22);
      point.y += scale * (next() - 0.5) * 0.62;
      point.z += scale * ((next() - 0.5) * 1.37 + Math.sin(u * 17 + index) * 1.08);
      trail.push(point);
    }
    const path = new T.CatmullRomCurve3(trail, false, "catmullrom", 0.08);
    const tube = new T.TubeGeometry(path, count * 3, width, 6, false);
    const vertices = tube.attributes.position;
    const taper = [];
    const normal = new T.Vector3(),
      point = new T.Vector3();
    for (let j = 0; j < vertices.count; j++) {
      const u = tube.attributes.uv.getX(j);
      const gain = (depth ? 1 - u * 0.985 : 0.93 + 0.26 * Math.sin(u * 63 + index)) * (depth ? 0.61 : 1);
      normal.fromBufferAttribute(tube.attributes.normal, j);
      point.fromBufferAttribute(vertices, j).addScaledVector(normal, width * (gain - 1));
      vertices.setXYZ(j, point.x, point.y, point.z);
      taper.push(gain);
    }
    tube.setAttribute("taper", new T.Float32BufferAttribute(taper, 1));
    parts.push(tube);
    if (depth < (quality === "HIGH" ? 2 : 1)) {
      const n = depth ? 2 : quality === "LOW" ? 6 : index === 1 ? 16 : 11;
      for (let j = 0; j < n; j++) {
        const offset = Math.min(
          count - 1,
          1 + Math.floor((depth ? next() : Math.pow(next(), 1.55)) * (count - 1)),
        );
        branch(
          trail[offset],
          new T.Vector3((next() - 0.5) * 10, -1 - next() * 4, (next() - 0.5) * 7).multiplyScalar(
            depth ? 0.37 : 1,
          ),
          width * 0.39,
          depth + 1,
        );
      }
    }
  }
  branch(
    new T.Vector3(),
    new T.Vector3(index === 0 ? 5 : -9, 24, index === 0 ? -4 : 3),
    index === 0 ? 0.043 : 0.062,
    0,
  );
  return mergeGeometries(parts);
}
// Keep attributes attached until dispose so Three can release the backing GL buffers.
function useParticles(positions: Float32Array) {
  const geometry = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(positions, 3));
    return g;
  }, [positions]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
function Bolt({
  frame,
  index,
  quality,
  seed,
}: {
  frame: Frame;
  index: number;
  quality: GraphicsPreset;
  seed: number;
}) {
  const shape = useMemo(() => lightning(seed, index, quality), [seed, index, quality]);
  useEffect(() => () => shape.dispose(), [shape]);
  const group = useRef<T.Group>(null);
  const uniforms = useMemo(() => ({ energy: { value: 0 }, age: { value: 0 }, spark: { value: 1 } }), []);
  const sparks = useMemo(() => {
    const rand = random(seed + index);
    return new Float32Array(Array.from({ length: 3 * 128 }, () => rand() * 2 - 1));
  }, [seed, index]);
  const arcGeometry = useParticles(sparks);
  useFrame(() => {
    const age = frame.seconds - (index < 2 ? strikes[index] : distantStrike);
    const a = frame.noFlash ? 0.32 : 1;
    group.current!.visible = age >= 0 && age < 1.05;
    uniforms.energy.value =
      (frame.noFlash ? ease(0, 0.24, age) : 0.82 + 0.18 * Math.cos(age * (index ? 64 : 52))) *
      a *
      (1 - ease(0.06, frame.noFlash ? 0.9 : index === 0 ? 0.44 : 0.56, age));

    uniforms.age.value = age;
    uniforms.spark.value = frame.noFlash ? 0 : 1;
  });
  return (
    <group
      ref={group}
      position={index === 0 ? [0, 1.195, 2.86] : index === 1 ? [-4.12, -0.21, -0.28] : [-29, -4, 20]}
    >
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={shape} renderOrder={3 + i} frustumCulled={false}>
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={T.AdditiveBlending}
            uniforms={uniforms}
            vertexShader={`attribute float taper;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*taper*${[0.47, 0.128, 0][i].toFixed(3)},1.);}`}
            fragmentShader={`uniform float energy;void main(){gl_FragColor=vec4(${[".33,.09,.98,.065", ".55,.26,1.,.49", "1.,.96,1.,1."][i]});gl_FragColor.a*=energy;
 #include <colorspace_fragment>
 }`}
          />
        </mesh>
      ))}
      {index < 2 && (
        <points geometry={arcGeometry} frustumCulled={false}>
          <shaderMaterial
            uniforms={uniforms}
            transparent
            depthWrite={false}
            blending={T.AdditiveBlending}
            vertexShader={`
 uniform float age;
 void main(){
 vec3 p=position*age*4.7;p.y+=age*(2.5-4.*age);p.z-=age*6.;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=1.+3.*abs(position.y);
 }`}
            fragmentShader={`uniform float age,spark;void main(){gl_FragColor=vec4(.78,.57,1.,spark*(1.-smoothstep(.16,.5,length(gl_PointCoord-.5)))*(1.-smoothstep(.1,.91,age)));}`}
          />
        </points>
      )}
    </group>
  );
}
export function Storm({
  frame,
  quality,
  seed,
  crash,
}: {
  frame: Frame;
  quality: GraphicsPreset;
  seed: number;
  crash: boolean;
}) {
  const weather = useRef<T.Group>(null);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, strength: { value: 0 }, tile: { value: noise } }),
    [],
  );
  const rainfall = useMemo(() => {
    const rng = random(561);
    const n = quality === "LOW" ? 280 : quality === "HIGH" ? 1950 : 950;
    const pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = rng() * 66 - 33,
        y = rng() * 44 - 22,
        z = rng() * 60 - 30;
      pos.set([x, y, z, x + 0.065, y - 0.32, z - 0.74], i * 6);
    }
    return pos;
  }, [quality]);
  const rainGeometry = useParticles(rainfall);
  useFrame(() => {
    weather.current!.visible = !frame.still && frame.storm > 0.04 && frame.impact < 0.5;
    uniforms.time.value = frame.clock;
    uniforms.strength.value =
      frame.storm * (1 - ease(-0.15, 0.49, frame.impact)) * (frame.gentle ? 0.21 : 1);
  });
  return (
    <>
      {crash ? (
        <Bolt {...{ frame, quality, seed }} index={2} />
      ) : (
        <>
          <Bolt {...{ frame, quality, seed }} index={0} />
          <Bolt {...{ frame, quality, seed }} index={1} />
        </>
      )}
      <group ref={weather}>
        <lineSegments geometry={rainGeometry} frustumCulled={false}>
          <shaderMaterial
            transparent
            depthWrite={false}
            uniforms={uniforms}
            vertexShader={`
 uniform float time;varying float alpha;
 void main(){
 vec3 stepDir=vec3(.065,-.32,-.74);
 float k=float(gl_VertexID%2);
 vec3 p=mod(position-k*stepDir+time*stepDir*54.+vec3(33.,22.,30.),vec3(66.,44.,60.))-vec3(33.,22.,30.);
 alpha=(1.-smoothstep(17.,29.,length(p)))*(.24+k*.76);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p+k*stepDir,1.);
 }`}
            fragmentShader="varying float alpha;uniform float strength;void main(){gl_FragColor=vec4(.83,.73,1.,alpha*strength*.29);}"
          />
        </lineSegments>
        <mesh position={[-3.32, -1.04, -8.6]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.6, 18, 12, 22]} />
          <shaderMaterial
            uniforms={uniforms}
            transparent
            depthWrite={false}
            side={T.DoubleSide}
            vertexShader={`
 varying vec2 v;void main(){v=uv;vec3 p=position;p.z=-pow(1.-v.y,2.)*3.;p.x*=1.-v.y*.8;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`}
            fragmentShader={`varying vec2 v;uniform float time,strength;uniform sampler2D tile;void main(){
 float n=texture2D(tile,vec2(v.x*.021,v.y*.11+time*.08)).r;
 gl_FragColor=vec4(.12,.086,.18,strength*.7*n*smoothstep(0.,.5,v.y)*(1.-smoothstep(.05,.5,abs(v.x-.5))));
 }`}
          />
        </mesh>
      </group>
    </>
  );
}
