'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WeatherType } from '@/types/orihour';

interface RainyWindowGlassProps {
  weather: WeatherType;
  onCycleWeather: () => void;
  onHoverLabel: (label: string | null) => void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Architectural 4-pane window glass with realistic isotropic clear-water beads,
// stick-slip gravity trails, stationary micro-beads, and cleared-condensation wakes.
const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRainMix;
  uniform float uSheenStrength;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Returns vec4(body, darkRim, caustic, spec) + writes cleared-mist wake into outWake
  vec4 slidingDropLayer(
    vec2 posM,
    float t,
    vec2 cellSize,
    float speed,
    float dropScale,
    float spawnCutoff,
    float seed,
    out float outWake
  ) {
    outWake = 0.0;

    vec2 gv = posM / cellSize;
    float colId = floor(gv.x);
    float colRnd = hash21(vec2(colId, seed * 7.13));

    // Monotonic stick-slip downward scroll (dy/dt <= 0.85 so droplets never creep upward)
    float dropTime = t * speed * (0.78 + colRnd * 0.44) + colRnd * 19.3;
    gv.y += dropTime;

    vec2 id = floor(gv);
    vec2 f = fract(gv) - 0.5;

    float rnd = hash21(id + vec2(seed * 13.7, colId * 3.1));
    if (rnd < spawnCutoff) return vec4(0.0);

    // World-Y-locked subtle meandering path so trail beads stay aligned with the drop's real track
    float wobble =
      sin(posM.y * 18.0 + colRnd * 6.2831) * 0.55 +
      sin(posM.y * 34.0 + rnd * 6.2831) * 0.25;
    float xCenter = (rnd - 0.5) * 0.42 + wobble * 0.075;

    float phase = dropTime * 2.15 + rnd * 6.2831;
    float yCenter = 0.25 * sin(phase + 0.48 * sin(phase));

    // Convert offset to exact world meters (isotropic — zero vertical stretching!)
    vec2 dM = (f - vec2(xCenter, yCenter)) * cellSize;
    float rM = (0.0044 + fract(rnd * 17.3) * 0.0034) * dropScale;

    // Natural gravity-sagged round bead (slightly plumper bottom, gently tapered top)
    float yNorm = clamp(dM.y / max(rM, 0.0001), -1.2, 1.3);
    float widthTaper = mix(0.93, 1.15, smoothstep(-0.75, 0.95, yNorm));
    vec2 dropVec = vec2(dM.x * widthTaper, dM.y * 0.88);
    float dropDist = length(dropVec);

    float dropBody = smoothstep(rM, rM * 0.72, dropDist);
    vec2 nXY = dropVec / max(rM, 0.0001);
    float edge = clamp(length(nXY), 0.0, 1.0);

    // Clear-water droplet optics: crisp outer/upper refractive shadow, lower sky caustic, pinpoint specular
    float darkRim =
      (smoothstep(0.56, 0.96, edge) * 0.68 + smoothstep(0.18, 0.88, nXY.y) * 0.42) * dropBody;
    float caustic =
      smoothstep(0.26, 0.92, -nXY.y) * smoothstep(0.98, 0.46, edge) * dropBody;
    float spec =
      smoothstep(0.34, 0.05, length(nXY - vec2(-0.32, 0.40))) * dropBody;

    // Subtle cleared-mist wake behind the sliding drop (no solid line!)
    float topFade = 1.0 - smoothstep(0.16, 0.46, f.y);
    float behindMask = smoothstep(rM * 0.4, rM * 1.8, dM.y) * topFade;
    outWake = smoothstep(rM * 1.15, rM * 0.25, abs(dM.x)) * behindMask;

    // Sparse, stationary world-locked micro-beads left behind on the glass (never move with drop)
    float beadStep = 0.021;
    float beadId = floor(posM.y / beadStep);
    float beadRnd = hash21(vec2(colId * 11.9 + seed * 5.3, beadId));
    float beadPresent = step(0.58, beadRnd);
    float beadLocalY = (fract(posM.y / beadStep) - 0.5) * beadStep;
    float beadJitterX = (hash21(vec2(beadId * 3.7, colId + seed)) - 0.5) * rM * 0.65;
    float beadR =
      (0.0011 + fract(beadRnd * 23.1) * 0.0014) *
      dropScale *
      (0.45 + 0.55 * topFade);

    vec2 bVec = vec2(dM.x - beadJitterX, beadLocalY);
    float bDist = length(bVec);
    float trailWindow = smoothstep(rM * 1.35, rM * 2.5, dM.y) * topFade;
    float beadBody = smoothstep(beadR, beadR * 0.55, bDist) * beadPresent * trailWindow;
    vec2 bN = bVec / max(beadR, 0.0001);
    float beadEdge = clamp(length(bN), 0.0, 1.0);

    float beadRim = smoothstep(0.52, 0.96, beadEdge) * beadBody * 0.72;
    float beadCaustic = smoothstep(0.25, 0.9, -bN.y) * beadBody * 0.75;
    float beadSpec =
      smoothstep(0.38, 0.06, length(bN - vec2(-0.28, 0.36))) * beadBody * 0.8;

    return vec4(
      max(dropBody, beadBody * 0.82),
      max(darkRim, beadRim),
      max(caustic, beadCaustic),
      max(spec, beadSpec)
    );
  }

  // Round, stationary condensation droplets scattered naturally across the glass
  vec4 staticBeadLayer(
    vec2 posM,
    float t,
    float cellSizeM,
    float spawnCutoff,
    float seed
  ) {
    vec2 gv = posM / cellSizeM;
    vec2 id = floor(gv);
    vec2 f = fract(gv) - 0.5;

    float n1 = hash21(id + vec2(seed * 17.1, seed * 5.3));
    if (n1 < spawnCutoff) return vec4(0.0);

    float n2 = hash21(id * 2.13 + vec2(19.7, 3.1 + seed));
    vec2 offset = (vec2(fract(n1 * 13.7), n2) - 0.5) * 0.54;
    vec2 dM = (f - offset) * cellSizeM;

    float rM = cellSizeM * (0.085 + fract(n1 * 29.3) * 0.115);
    float shimmer = 0.84 + 0.16 * sin(t * 0.35 + n2 * 6.2831);

    float dist = length(dM);
    float body = smoothstep(rM, rM * 0.62, dist) * shimmer;
    if (body <= 0.001) return vec4(0.0);

    vec2 nXY = dM / max(rM, 0.0001);
    float edge = clamp(length(nXY), 0.0, 1.0);

    float darkRim = smoothstep(0.55, 0.96, edge) * body * 0.65;
    float caustic = smoothstep(0.22, 0.92, -nXY.y) * body * 0.72;
    float spec = smoothstep(0.36, 0.06, length(nXY - vec2(-0.30, 0.38))) * body * 0.85;

    return vec4(body, darkRim, caustic, spec);
  }

  void main() {
    // 4-pane architectural casement quadrant coordinates
    vec2 paneUv = fract(vUv * 2.0);
    vec2 edgeDist = min(paneUv, 1.0 - paneUv);
    float minEdge = min(edgeDist.x, edgeDist.y);

    // Physical rubber glazing gasket & beveled wood-mullion contact shadow inside each pane
    float gasketMask = 1.0 - smoothstep(0.0, 0.011, minEdge);
    float mullionAO = (1.0 - smoothstep(0.008, 0.055, minEdge)) * 0.13;
    float bevelCatchlight = exp(-pow((minEdge - 0.016) * 180.0, 2.0)) * 0.16;

    // View-dependent Schlick Fresnel glass reflection
    vec3 V = normalize(cameraPosition - vWorldPos);
    float cosTheta = clamp(abs(dot(normalize(vWorldNormal), V)), 0.0, 1.0);
    float fresnel = 0.04 + 0.34 * pow(1.0 - cosTheta, 3.5);

    // Soft double-pane diagonal architectural daylight & warm room reflection bands
    float diag = paneUv.x * 0.72 + paneUv.y * 0.68;
    float band1 = exp(-pow((diag - 0.46) * 8.5, 2.0)) * 0.13;
    float band2 = exp(-pow((diag - 0.66) * 14.0, 2.0)) * 0.075;
    float cornerSheen = smoothstep(0.85, 0.05, length(paneUv - vec2(0.15, 0.85))) * 0.065;

    float glassReflection = (band1 + band2 + cornerSheen + bevelCatchlight + fresnel * 0.55) * uSheenStrength;
    vec3 skySheenCol = mix(vec3(0.89, 0.95, 1.0), vec3(1.0, 0.95, 0.86), 0.18);
    vec3 col = mix(skySheenCol, vec3(0.09, 0.07, 0.06), clamp(gasketMask * 0.85 + mullionAO * 1.4, 0.0, 0.95));
    float alpha = 0.045 * uSheenStrength + glassReflection + gasketMask * 0.52 + mullionAO;

    if (uRainMix > 0.005) {
      vec2 posM = vUv * vec2(2.94, 1.68);

      float wake1 = 0.0;
      float wake2 = 0.0;
      vec4 bigSlides = slidingDropLayer(posM, uTime, vec2(0.105, 0.42), 0.25, 1.0, 0.56, 1.0, wake1);
      vec4 midSlides = slidingDropLayer(posM + vec2(0.052, 0.17), uTime * 1.08, vec2(0.070, 0.29), 0.34, 0.72, 0.62, 2.7, wake2);

      float wakeClear = clamp(wake1 + wake2 * 0.75, 0.0, 1.0);
      float staticKeep = 1.0 - wakeClear * 0.85;

      vec4 micro1 = staticBeadLayer(posM, uTime, 0.025, 0.56, 4.1) * staticKeep;
      vec4 micro2 = staticBeadLayer(posM + vec2(0.011, 0.007), uTime * 0.8, 0.015, 0.60, 7.9) * staticKeep;

      float dropBody = clamp(
        bigSlides.x * 0.95 + midSlides.x * 0.75 + micro1.x * 0.55 + micro2.x * 0.38,
        0.0,
        1.0
      );
      float darkRim = clamp(
        bigSlides.y * 0.95 + midSlides.y * 0.75 + micro1.y * 0.52 + micro2.y * 0.35,
        0.0,
        1.0
      );
      float caustic = clamp(
        bigSlides.z * 0.95 + midSlides.z * 0.78 + micro1.z * 0.55 + micro2.z * 0.38,
        0.0,
        1.0
      );
      float spec = clamp(
        bigSlides.w * 1.0 + midSlides.w * 0.8 + micro1.w * 0.55 + micro2.w * 0.35,
        0.0,
        1.0
      );

      // Soft condensation mist around pane perimeter, cleared where drops slid down
      float mistEdge = 1.0 - smoothstep(0.0, 0.26, minEdge);
      float mistAlpha = (0.024 + mistEdge * 0.078) * (1.0 - wakeClear * 0.78) * uRainMix;

      // Translucent clear-water shading (almost clear center, crisp dark rim + bright lower caustic & glint)
      vec3 dropColor = vec3(0.56, 0.64, 0.73);
      dropColor = mix(dropColor, vec3(0.06, 0.09, 0.13), clamp(darkRim * 0.88, 0.0, 0.88));
      dropColor = mix(dropColor, vec3(0.86, 0.92, 0.98), clamp(caustic * 0.82, 0.0, 0.82));
      dropColor = mix(dropColor, vec3(1.0, 1.0, 1.0), clamp(spec * 0.95, 0.0, 0.95));

      float dropAlpha = (
        dropBody * 0.055 +
        darkRim * 0.24 +
        caustic * 0.28 +
        spec * 0.50
      ) * uRainMix;

      vec3 mistColor = vec3(0.76, 0.82, 0.88);
      float totalRainAlpha = mistAlpha + dropAlpha;
      vec3 combinedRainCol = mix(
        mistColor,
        dropColor,
        clamp(dropAlpha / max(totalRainAlpha, 0.0001), 0.0, 1.0)
      );

      float paneMask = 1.0 - gasketMask;
      col = mix(col, combinedRainCol, clamp(totalRainAlpha * 1.9 * paneMask, 0.0, 0.94));
      alpha = clamp(alpha * (1.0 - uRainMix * 0.28) + totalRainAlpha * paneMask, 0.0, 0.74);
    }

    gl_FragColor = vec4(col, alpha);
  }
`;

export default function RainyWindowGlass({
  weather,
  onCycleWeather,
  onHoverLabel,
}: RainyWindowGlassProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const rainMixRef = useRef(weather === 'RAIN' ? 1 : 0);
  const elapsedRef = useRef(0);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRainMix: { value: weather === 'RAIN' ? 1 : 0 },
      uSheenStrength: { value: 1.0 },
    }),
    []
  );

  useFrame((_, delta) => {
    if (!matRef.current) return;
    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;

    const targetRain = weather === 'RAIN' ? 1.0 : 0.0;
    rainMixRef.current += (targetRain - rainMixRef.current) * Math.min(1, dt * 3.5);

    const targetSheen =
      weather === 'RAIN'
        ? 0.55
        : weather === 'CLOUDY'
        ? 0.95
        : weather === 'BREEZY'
        ? 1.05
        : 1.15;

    matRef.current.uniforms.uTime.value = elapsedRef.current;
    matRef.current.uniforms.uRainMix.value = rainMixRef.current;
    matRef.current.uniforms.uSheenStrength.value +=
      (targetSheen - matRef.current.uniforms.uSheenStrength.value) * Math.min(1, dt * 4.0);
  });

  return (
    <group position={[-0.15, 2.45, -1.24]}>
      <mesh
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
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}