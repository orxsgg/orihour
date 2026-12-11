'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { WeatherType } from '@/types/orihour';

interface RainyWindowGlassProps {
  weather: WeatherType;
  onCycleWeather: () => void;
  onHoverLabel: (label: string | null) => void;
}

const VERTEX_SHADER = /* glsl */ `
  out vec2 vUv;
  out vec3 vWorldPos;
  out vec3 vWorldNormal;
  out vec4 vClipPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vClipPos = projectionMatrix * viewMatrix * wp;
    gl_Position = vClipPos;
  }
`;

// Real-time optical refraction & condensation blur rain-on-glass shader (GLSL3 / WebGL2).
// Uses 4x MSAA full-resolution backdrop capture clipped strictly to the outdoor world (z <= -1.66)
// so falling rain and foliage behind the glass stay crisp and anti-aliased.
const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uBackdrop;
  uniform vec2 uBackdropTexel;
  uniform float uTime;
  uniform float uRainMix;
  uniform float uSheenStrength;
  uniform float uExposure;

  in vec2 vUv;
  in vec3 vWorldPos;
  in vec3 vWorldNormal;
  in vec4 vClipPos;

  out vec4 fragColor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Matches Three.js ACESFilmicToneMapping + sRGB OETF without colliding with built-in chunks
  vec3 orihourRrtOdtFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 linearToACESsRGB(vec3 lin) {
    const mat3 inputMat = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 outputMat = mat3(
      vec3( 1.60475, -0.10208, -0.00327),
      vec3(-0.53108,  1.10813, -0.07276),
      vec3(-0.07367, -0.00605,  1.07602)
    );

    vec3 c = lin * (uExposure / 0.6);
    c = inputMat * c;
    c = orihourRrtOdtFit(c);
    c = outputMat * c;
    c = clamp(c, 0.0, 1.0);

    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
  }

  // Smooth 9-tap circular disk filter + gentle mipmap LOD (zero pixelation or blocky edges)
  vec3 sampleBackdropSoft(vec2 uv, float blurAmount) {
    vec2 cUv = clamp(uv, vec2(0.002), vec2(0.998));
    if (blurAmount <= 0.03) {
      return linearToACESsRGB(textureLod(uBackdrop, cUv, 0.0).rgb);
    }

    float lod = blurAmount * 0.95;
    vec2 r = uBackdropTexel * (blurAmount * 2.6);
    vec2 d = r * 0.7071;

    vec3 acc = textureLod(uBackdrop, cUv, lod).rgb * 0.28;
    acc += textureLod(uBackdrop, clamp(cUv + vec2( r.x,  0.0), vec2(0.002), vec2(0.998)), lod).rgb * 0.10;
    acc += textureLod(uBackdrop, clamp(cUv + vec2(-r.x,  0.0), vec2(0.002), vec2(0.998)), lod).rgb * 0.10;
    acc += textureLod(uBackdrop, clamp(cUv + vec2( 0.0,  r.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.10;
    acc += textureLod(uBackdrop, clamp(cUv + vec2( 0.0, -r.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.10;
    acc += textureLod(uBackdrop, clamp(cUv + vec2( d.x,  d.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.08;
    acc += textureLod(uBackdrop, clamp(cUv + vec2(-d.x,  d.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.08;
    acc += textureLod(uBackdrop, clamp(cUv + vec2( d.x, -d.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.08;
    acc += textureLod(uBackdrop, clamp(cUv + vec2(-d.x, -d.y), vec2(0.002), vec2(0.998)), lod).rgb * 0.08;

    return linearToACESsRGB(acc);
  }

  // Organic convex water dome: returns vec3(normal.x, normal.y, mask)
  vec3 waterDome(vec2 dM, float rM, float gravitySag, float seed) {
    float ang = atan(dM.y, dM.x);
    float organic = 1.0
      + 0.08 * sin(ang * 2.0 + seed * 17.3)
      + 0.05 * cos(ang * 3.0 - seed * 29.1);

    float yN = clamp(dM.y / max(rM, 0.0001), -1.3, 1.3);
    float widthTaper = mix(1.0 - gravitySag * 0.5, 1.0 + gravitySag * 1.15, smoothstep(-0.75, 0.85, yN));
    vec2 sVec = vec2(dM.x * widthTaper, dM.y * (1.0 - gravitySag * 0.55)) * organic;

    float dist = length(sVec);
    float aa = max(fwidth(dist), 0.00025);
    float subpixelFade = smoothstep(rM * 1.2, rM * 0.32, aa);
    float mask = (1.0 - smoothstep(rM - aa * 1.15, rM + aa * 0.75, dist)) * subpixelFade;
    if (mask <= 0.001) return vec3(0.0);

    vec2 n = sVec / max(rM, 0.0001);
    float r = clamp(length(n), 0.0, 1.0);
    vec2 domeN = n * (0.82 + 0.32 * r * r) * mask;
    return vec3(domeN, mask);
  }

  // Meandering sliding raindrop + wiped condensation wake + pinned trail droplets
  vec3 slidingRivuletLayer(
    vec2 posM,
    float t,
    vec2 cellM,
    float speed,
    float minR,
    float maxR,
    float spawnCutoff,
    float seed,
    out float outClear
  ) {
    outClear = 0.0;

    float colId = floor(posM.x / cellM.x);
    float colRnd = hash21(vec2(colId, seed * 7.13));

    float colSpeed = speed * (0.68 + colRnd * 0.64);
    float scrollY = t * colSpeed + colRnd * 37.9;
    vec2 gv = vec2(posM.x / cellM.x, posM.y / cellM.y + scrollY);

    vec2 id = floor(gv);
    vec2 f = fract(gv) - 0.5;

    float rnd = hash21(id + vec2(seed * 13.7, colId * 3.1));
    if (rnd < spawnCutoff) return vec3(0.0);

    float colBaseX = (hash21(vec2(colId, seed * 3.9)) - 0.5) * 0.24;
    float meander =
      sin(posM.y * 11.0 + colRnd * 6.2831) * 0.08 +
      sin(posM.y * 23.0 + colRnd * 13.1) * 0.032 +
      sin(posM.y * 41.0 + colRnd * 4.7) * 0.012;
    float xCenter = colBaseX + (rnd - 0.5) * 0.16 + meander;

    float phase = scrollY * 2.1 + rnd * 6.2831;
    float yCenter = 0.24 * sin(phase + 0.38 * sin(phase));

    vec2 dM = (f - vec2(xCenter, yCenter)) * cellM;
    float rM = mix(minR, maxR, fract(rnd * 17.3));

    vec3 head = waterDome(dM, rM, 0.16, rnd + seed);

    float topFade = 1.0 - smoothstep(0.06, 0.47, f.y);
    float behind = smoothstep(0.0, rM * 1.5, dM.y) * topFade;
    float trackHalfW = rM * (1.22 + 0.2 * sin(posM.y * 34.0 + colRnd * 9.0));
    outClear = smoothstep(trackHalfW, trackHalfW * 0.28, abs(dM.x)) * behind;

    float beadStep = 0.034;
    float beadId = floor(posM.y / beadStep);
    float beadRnd = hash21(vec2(colId * 11.9 + seed * 5.3, beadId));
    vec3 trailBead = vec3(0.0);

    if (beadRnd > 0.46 && behind > 0.02 && dM.y > rM * 1.3) {
      float beadLocalY = (fract(posM.y / beadStep) - 0.5) * beadStep;
      float beadJitterX = (hash21(vec2(beadId * 3.7, colId + seed)) - 0.5) * rM * 0.65;
      float beadR = mix(0.0020, 0.0044, fract(beadRnd * 23.1)) * (0.45 + 0.55 * topFade);
      trailBead = waterDome(vec2(dM.x - beadJitterX, beadLocalY), beadR, 0.05, beadRnd) * behind;
    }

    if (trailBead.z > head.z) {
      return trailBead;
    }
    return vec3(head.xy + trailBead.xy * 0.4, max(head.z, trailBead.z));
  }

  vec3 staticDropLayer(
    vec2 posM,
    float t,
    float cellM,
    float minR,
    float maxR,
    float spawnCutoff,
    float seed
  ) {
    vec2 gv = posM / cellM;
    vec2 id = floor(gv);
    vec2 f = fract(gv) - 0.5;

    float n1 = hash21(id + vec2(seed * 17.1, seed * 5.3));
    if (n1 < spawnCutoff) return vec3(0.0);

    float n2 = hash21(id * 2.13 + vec2(19.7, 3.1 + seed));
    float n3 = hash21(id * 3.71 + vec2(7.3, 41.9 + seed));
    vec2 offset = (vec2(fract(n1 * 13.7), n2) - 0.5) * 0.64;
    vec2 dM = (f - offset) * cellM;

    float life = 0.88 + 0.12 * sin(t * 0.16 + n2 * 6.2831);
    float rM = mix(minR, maxR, pow(n3, 1.65)) * life;

    return waterDome(dM, rM, 0.08, n1 + n2);
  }

  void main() {
    vec2 paneUv = fract(vUv * 2.0);
    vec2 edgeDist = min(paneUv, 1.0 - paneUv);
    float minEdge = min(edgeDist.x, edgeDist.y);

    float gasketMask = 1.0 - smoothstep(0.0, 0.011, minEdge);
    float mullionAO = (1.0 - smoothstep(0.008, 0.055, minEdge)) * 0.13;
    float bevelCatchlight = exp(-pow((minEdge - 0.016) * 180.0, 2.0)) * 0.16;

    vec3 V = normalize(cameraPosition - vWorldPos);
    float cosTheta = clamp(abs(dot(normalize(vWorldNormal), V)), 0.0, 1.0);
    float fresnel = 0.04 + 0.34 * pow(1.0 - cosTheta, 3.5);

    float diag = paneUv.x * 0.72 + paneUv.y * 0.68;
    float band1 = exp(-pow((diag - 0.46) * 8.5, 2.0)) * 0.13;
    float band2 = exp(-pow((diag - 0.66) * 14.0, 2.0)) * 0.075;
    float cornerSheen = smoothstep(0.85, 0.05, length(paneUv - vec2(0.15, 0.85))) * 0.065;

    float glassReflection = (band1 + band2 + cornerSheen + bevelCatchlight + fresnel * 0.55) * uSheenStrength;
    vec3 skySheenCol = mix(vec3(0.89, 0.95, 1.0), vec3(1.0, 0.95, 0.86), 0.18);
    vec3 dryCol = mix(skySheenCol, vec3(0.09, 0.07, 0.06), clamp(gasketMask * 0.85 + mullionAO * 1.4, 0.0, 0.95));
    float dryAlpha = 0.045 * uSheenStrength + glassReflection + gasketMask * 0.52 + mullionAO;

    if (uRainMix <= 0.005) {
      fragColor = vec4(dryCol, dryAlpha);
      return;
    }

    vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
    vec2 posM = vUv * vec2(2.94, 1.68);
    float paneMask = 1.0 - gasketMask;
    float frameDamp = smoothstep(0.006, 0.036, minEdge);

    float clear1 = 0.0;
    float clear2 = 0.0;
    vec3 slide1 = slidingRivuletLayer(posM, uTime, vec2(0.165, 0.52), 0.19, 0.0068, 0.0112, 0.44, 1.0, clear1);
    vec3 slide2 = slidingRivuletLayer(posM + vec2(0.081, 0.23), uTime * 1.07, vec2(0.112, 0.36), 0.27, 0.0044, 0.0074, 0.52, 2.7, clear2);

    float wipeTrack = clamp(clear1 + clear2 * 0.85, 0.0, 1.0);
    float staticSurvival = 1.0 - wipeTrack * 0.92;

    mat2 rotA = mat2(0.96, -0.28, 0.28, 0.96);
    mat2 rotB = mat2(0.92,  0.39, -0.39, 0.92);
    vec3 stLarge = staticDropLayer(posM, uTime, 0.084, 0.0048, 0.0094, 0.56, 4.1) * staticSurvival;
    vec3 stMed   = staticDropLayer(rotA * posM + vec2(0.037, 0.019), uTime * 0.9, 0.044, 0.0028, 0.0058, 0.44, 7.3) * staticSurvival;
    vec3 stFine  = staticDropLayer(rotB * posM + vec2(0.017, 0.011), uTime * 0.7, 0.024, 0.0018, 0.0034, 0.38, 11.9) * staticSurvival;

    vec2 dropNormal = stFine.xy * 0.72;
    float dropMask = stFine.z * 0.8;

    dropNormal = mix(dropNormal, stMed.xy * 0.9, stMed.z);
    dropMask = max(dropMask, stMed.z * 0.92);

    dropNormal = mix(dropNormal, stLarge.xy, stLarge.z);
    dropMask = max(dropMask, stLarge.z);

    dropNormal = mix(dropNormal, slide2.xy, slide2.z);
    dropMask = max(dropMask, slide2.z);

    dropNormal = mix(dropNormal, slide1.xy * 1.15, slide1.z);
    dropMask = max(dropMask, slide1.z);

    vec2 totalN = dropNormal * frameDamp;

    float mistEdge = 1.0 - smoothstep(0.0, 0.28, minEdge);
    float baseBlur = mix(0.48, 1.18, mistEdge) * (1.0 - wipeTrack * 0.85);
    float finalBlur = mix(baseBlur, 0.0, clamp(dropMask * 1.3, 0.0, 1.0)) * uRainMix;

    float refractStrength = 0.042 * dropMask * uRainMix * frameDamp;
    vec2 refractedUv = screenUv - totalN * refractStrength;

    vec3 backdropCol = sampleBackdropSoft(refractedUv, finalBlur);

    float nLen = clamp(length(dropNormal), 0.0, 1.0);
    float bgLuma = dot(backdropCol, vec3(0.2126, 0.7152, 0.0722));

    float meniscusRim = smoothstep(0.72, 0.98, nLen) * dropMask * uRainMix;
    backdropCol *= 1.0 - meniscusRim * mix(0.22, 0.44, clamp(bgLuma * 1.4, 0.0, 1.0));

    float caustic = smoothstep(0.12, 0.86, -dropNormal.y) * smoothstep(0.98, 0.44, nLen) * dropMask * uRainMix;
    backdropCol += (backdropCol * 0.34 + vec3(0.09, 0.11, 0.13) * max(0.28, bgLuma)) * caustic;

    vec3 N3 = normalize(vec3(dropNormal * 1.35, sqrt(max(0.05, 1.0 - min(0.95, dot(dropNormal, dropNormal))))));
    vec3 L = normalize(vec3(-0.34, 0.66, 0.67));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N3, H), 0.0), 54.0) * dropMask * uRainMix;
    float specScale = mix(0.26, 0.82, clamp(bgLuma * 1.8, 0.0, 1.0));
    backdropCol += vec3(0.95, 0.98, 1.0) * spec * specScale;

    float mistVeil = (0.018 + mistEdge * 0.055) * (1.0 - wipeTrack * 0.88) * (1.0 - dropMask * 0.85) * uRainMix;
    backdropCol = mix(backdropCol, vec3(0.76, 0.82, 0.88) * max(0.32, bgLuma + 0.16), mistVeil);

    vec3 finalCol = mix(backdropCol, skySheenCol, clamp((0.025 + glassReflection) * (1.0 - uRainMix * 0.38) * paneMask, 0.0, 0.42));
    finalCol = mix(finalCol, vec3(0.09, 0.07, 0.06), clamp(gasketMask * 0.88 + mullionAO * 1.35, 0.0, 0.95));

    float blendIn = smoothstep(0.0, 0.22, uRainMix);
    fragColor = mix(vec4(dryCol, dryAlpha), vec4(finalCol, 1.0), blendIn);
  }
`;

export default function RainyWindowGlass({
  weather,
  onCycleWeather,
  onHoverLabel,
}: RainyWindowGlassProps) {
  const { gl, scene, camera } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const rainMixRef = useRef(weather === 'RAIN' ? 1 : 0);
  const elapsedRef = useRef(0);
  const sizeScratch = useMemo(() => new THREE.Vector2(), []);
  const rtDimsRef = useRef({ w: 1280, h: 720 });

  // Global clipping plane strictly behind the front wall (z <= -1.66) so indoor room geometry
  // never bleeds into backdrop refraction.
  const outdoorClipPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 0, -1), -1.66),
    []
  );

  // Full-resolution 4x MSAA mipmapped render target so outdoor falling rain & trees never pixelate
  const backdropRT = useMemo(() => {
    const isWebGL2 = gl.capabilities.isWebGL2;
    const supportsHalfFloat =
      isWebGL2 &&
      (gl.extensions.has('EXT_color_buffer_float') ||
        gl.extensions.has('EXT_color_buffer_half_float'));

    return new THREE.WebGLRenderTarget(1280, 720, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      generateMipmaps: true,
      samples: isWebGL2 ? 4 : 0,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }, [gl]);

  useEffect(() => {
    return () => {
      backdropRT.dispose();
    };
  }, [backdropRT]);

  const uniforms = useMemo(
    () => ({
      uBackdrop: { value: backdropRT.texture },
      uBackdropTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uTime: { value: 0 },
      uRainMix: { value: weather === 'RAIN' ? 1 : 0 },
      uSheenStrength: { value: 1.0 },
      uExposure: { value: 0.96 },
    }),
    [backdropRT]
  );

  useFrame((_, delta) => {
    if (!matRef.current || !meshRef.current) return;
    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;

    const targetRain = weather === 'RAIN' ? 1.0 : 0.0;
    rainMixRef.current += (targetRain - rainMixRef.current) * Math.min(1, dt * 3.5);

    const targetSheen =
      weather === 'RAIN'
        ? 0.42
        : weather === 'CLOUDY'
        ? 0.95
        : weather === 'BREEZY'
        ? 1.05
        : 1.15;

    matRef.current.uniforms.uTime.value = elapsedRef.current;
    matRef.current.uniforms.uRainMix.value = rainMixRef.current;
    matRef.current.uniforms.uExposure.value = gl.toneMappingExposure || 0.96;
    matRef.current.uniforms.uSheenStrength.value +=
      (targetSheen - matRef.current.uniforms.uSheenStrength.value) * Math.min(1, dt * 4.0);

    // Only run the outdoor backdrop capture pass while rain is active/fading (zero cost in dry weather)
    if (rainMixRef.current > 0.005) {
      gl.getDrawingBufferSize(sizeScratch);
      if (sizeScratch.x > 0 && sizeScratch.y > 0) {
        const aspect = sizeScratch.x / sizeScratch.y;
        const targetW = Math.min(1920, Math.max(640, Math.round(sizeScratch.x)));
        const targetH = Math.max(360, Math.round(targetW / aspect));
        if (targetW !== rtDimsRef.current.w || targetH !== rtDimsRef.current.h) {
          rtDimsRef.current = { w: targetW, h: targetH };
          backdropRT.setSize(targetW, targetH);
          matRef.current.uniforms.uBackdropTexel.value.set(1 / targetW, 1 / targetH);
        }
      }

      const mesh = meshRef.current;
      const prevTarget = gl.getRenderTarget();
      const prevShadowAuto = gl.shadowMap.autoUpdate;
      const prevClipPlanes = gl.clippingPlanes;

      mesh.visible = false;
      gl.shadowMap.autoUpdate = false;
      gl.clippingPlanes = [outdoorClipPlane];
      gl.setRenderTarget(backdropRT);
      gl.clear();
      gl.render(scene, camera);
      gl.setRenderTarget(prevTarget);
      gl.clippingPlanes = prevClipPlanes;
      gl.shadowMap.autoUpdate = prevShadowAuto;
      mesh.visible = true;
    }
  });

  return (
    <group position={[-0.15, 2.45, -1.24]}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onCycleWeather();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHoverLabel(`Window (${weather}): Click to Cycle Weather`);
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHoverLabel(null);
        }}
      >
        <planeGeometry args={[2.94, 1.68]} />
        <shaderMaterial
          ref={matRef}
          glslVersion={THREE.GLSL3}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}