import { useMemo, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Effect, EffectAttribute, BlendFunction, ToneMappingMode } from "postprocessing";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import * as T from "three";
import type { Frame } from "./timeline";

// Depth-gated lens blur. Keep the focal subject sharp and smear the ground in a pan.
const lens = `
uniform float velocity,heat,closeup,elapsed;
void mainImage(const in vec4 color,const in vec2 uv,const in float depth,out vec4 result){
 float z=-getViewZ(depth);
 float bg=smoothstep(4.,12.,z)*closeup;
 float fringe=smoothstep(.21,.55,length(uv-.5));
 vec2 delta=vec2(.005,0.)*velocity*fringe*smoothstep(14.,35.,z);
 vec2 shimmer=vec2(0.,.0017)*sin(uv.y*278.+elapsed*25.)*heat*smoothstep(27.,45.,z)*exp(-51.*pow(abs(uv.y-.45),2.));
 vec2 b=texelSize*bg*1.67;
 vec2 u=uv+shimmer;
 vec4 c=texture2D(inputBuffer,u+delta+b)+texture2D(inputBuffer,u-delta-b);
 c+=texture2D(inputBuffer,u+delta*.5+vec2(b.x,-b.y))+texture2D(inputBuffer,u-delta*.5+vec2(-b.x,b.y));
 result=mix(color,c*.25,.78);
}`;
export function Optics({ frame, engine }: { frame: Frame; engine: boolean }) {
  const { gl } = useThree();
  const effect = useMemo(
    () =>
      new Effect("FlightLens", lens, {
        blendFunction: BlendFunction.NORMAL,
        attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
        uniforms: new Map(["velocity", "heat", "closeup", "elapsed"].map((k) => [k, new T.Uniform(0)])),
      }),
    [],
  );
  useEffect(() => () => effect.dispose(), [effect]);
  useFrame(() => {
    const p = frame.progress;
    effect.uniforms.get("velocity")!.value = frame.still
      ? 0
      : p > 0
        ? p * (1 - T.MathUtils.smoothstep(p, 0.75, 1))
        : frame.storm * (frame.impact < 0 ? 0.48 : 0);
    effect.uniforms.get("heat")!.value =
      !frame.still && p > 0.3
        ? T.MathUtils.smoothstep(p, 0.3, 0.45) * (1 - T.MathUtils.smoothstep(p, 0.64, 0.84))
        : 0;
    effect.uniforms.get("closeup")!.value = engine ? 1 : 0;
    effect.uniforms.get("elapsed")!.value = frame.clock;
  });
  return (
    <EffectComposer multisampling={Math.min(2, gl.capabilities.maxSamples)} enableNormalPass={false}>
      <primitive object={effect} />
      <Bloom mipmapBlur luminanceThreshold={1.32} intensity={0.17} />
      <Vignette eskil={false} offset={0.24} darkness={0.29} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
