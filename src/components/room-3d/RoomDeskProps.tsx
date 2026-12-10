'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PosterItem, RoomConfig, WeatherType } from '@/types/orihour';
import {
  createBrushedMetalPbr,
  createCeramicGlazePbr,
  createCoffeeSurfaceTexture,
  createMaroonRugPbr,
  createPlasterWallPbr,
  createPosterFallbackTexture,
  createRugFringeTexture,
  createWallPlaqueTexture,
  createWalnutWoodPbr,
  createWoodFloorPbr,
} from './textures';
import RainyWindowGlass from './RainyWindowGlass';

interface RoomDeskProps {
  config: RoomConfig;
  wallTint: string;
  weather: WeatherType;
  lampOn: boolean;
  interactionLocked?: boolean;
  onToggleLamp: () => void;
  onCycleWeather: () => void;
  onHoverLabel: (label: string | null) => void;
}

const STEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const STEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = rot * p * 2.04;
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    float y = vUv.y;
    float x = vUv.x * 2.0 - 1.0;

    float sway =
      sin(y * 5.2 - uTime * 1.1 + uSeed) * 0.24 * y +
      cos(y * 3.1 - uTime * 0.72 + uSeed * 1.7) * 0.14 * y;

    float plumeWidth = mix(0.42, 0.94, y);
    float radialMask = smoothstep(plumeWidth, 0.0, abs(x - sway));

    float vertMask = smoothstep(0.0, 0.15, y) * pow(max(0.0, 1.0 - y), 1.3);

    vec2 flowUv = vec2((x - sway) * 2.15 + uSeed, y * 2.7 - uTime * 0.44);
    float warp = fbm(flowUv + vec2(0.0, -uTime * 0.18));
    float wisp = fbm(flowUv + vec2(warp * 1.5, warp * 0.85 - uTime * 0.12));
    float tendrils = smoothstep(0.35, 0.78, wisp);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float facing = abs(dot(normalize(vWorldNormal), viewDir));
    float angleFade = smoothstep(0.1, 0.58, facing);

    float alpha = radialMask * vertMask * tendrils * angleFade * 0.44;
    if (alpha < 0.004) discard;

    vec3 steamColor = mix(vec3(0.95, 0.91, 0.85), vec3(1.0, 0.98, 0.94), tendrils);
    gl_FragColor = vec4(steamColor, alpha);
  }
`;

// Smooth Glazed Ceramic Mug with Tiger-Crema Espresso & Curling Vapor (no spoon)
function ArtisanCoffeeMug({
  wood,
}: {
  wood: ReturnType<typeof createWalnutWoodPbr>;
}) {
  const coffeeTex = useMemo(() => createCoffeeSurfaceTexture(), []);
  const ceramic = useMemo(() => createCeramicGlazePbr(), []);
  const elapsedRef = useRef(0);

  const { mugGeo, handleGeo, steamMaterials } = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.008),
      new THREE.Vector2(0.048, 0.008),
      new THREE.Vector2(0.052, 0.012),
      new THREE.Vector2(0.058, 0.024),
      new THREE.Vector2(0.0625, 0.048),
      new THREE.Vector2(0.0645, 0.076),
      new THREE.Vector2(0.066, 0.106),
      new THREE.Vector2(0.0672, 0.126),
      new THREE.Vector2(0.0682, 0.137),
      new THREE.Vector2(0.0656, 0.1415),
      new THREE.Vector2(0.0614, 0.1415),
      new THREE.Vector2(0.059, 0.134),
      new THREE.Vector2(0.057, 0.105),
      new THREE.Vector2(0.053, 0.03),
      new THREE.Vector2(0.044, 0.018),
      new THREE.Vector2(0.0, 0.017),
    ];

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.061, 0.114, 0),
      new THREE.Vector3(0.096, 0.118, 0),
      new THREE.Vector3(0.112, 0.089, 0),
      new THREE.Vector3(0.103, 0.055, 0),
      new THREE.Vector3(0.082, 0.039, 0),
      new THREE.Vector3(0.057, 0.042, 0),
    ]);

    const seeds = [0.4, 4.1, 8.7];
    const mats = seeds.map(
      (seed) =>
        new THREE.ShaderMaterial({
          vertexShader: STEAM_VERTEX_SHADER,
          fragmentShader: STEAM_FRAGMENT_SHADER,
          uniforms: {
            uTime: { value: 0 },
            uSeed: { value: seed },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
    );

    return {
      mugGeo: new THREE.LatheGeometry(pts, 44),
      handleGeo: new THREE.TubeGeometry(handleCurve, 28, 0.008, 14, false),
      steamMaterials: mats,
    };
  }, []);

  useEffect(() => {
    return () => {
      mugGeo.dispose();
      handleGeo.dispose();
      steamMaterials.forEach((m) => m.dispose());
    };
  }, [mugGeo, handleGeo, steamMaterials]);

  useFrame((_, delta) => {
    elapsedRef.current += Math.min(delta, 0.05);
    const t = elapsedRef.current;
    for (let i = 0; i < steamMaterials.length; i++) {
      steamMaterials[i].uniforms.uTime.value = t;
    }
  });

  return (
    <group position={[1.76, 1.48, 0.24]} rotation={[0, -0.42, 0]}>
      {/* Turned Solid-Walnut Coaster with Recessed Cork Inlay */}
      <mesh position={[0, 0.005, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.095, 0.099, 0.01, 36]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.002}
          color="#4A2E1B"
          roughness={0.5}
          clearcoat={0.28}
        />
      </mesh>
      <mesh position={[0, 0.0102, 0]} receiveShadow>
        <cylinderGeometry args={[0.081, 0.081, 0.0018, 32]} />
        <meshStandardMaterial color="#9E764E" roughness={0.94} />
      </mesh>

      {/* Raw Unglazed Stoneware Clay Foot Ring */}
      <mesh position={[0, 0.0125, 0]} receiveShadow>
        <cylinderGeometry args={[0.0535, 0.05, 0.007, 32]} />
        <meshStandardMaterial color="#C8B69F" roughness={0.85} />
      </mesh>

      {/* Smooth Cream Glazed Ceramic Body */}
      <mesh geometry={mugGeo} position={[0, 0.004, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          map={ceramic.map}
          bumpMap={ceramic.bumpMap}
          bumpScale={0.0004}
          roughnessMap={ceramic.roughnessMap}
          roughness={0.2}
          metalness={0.02}
          clearcoat={0.78}
          clearcoatRoughness={0.12}
        />
      </mesh>

      {/* Toasted Rim Lip Glaze */}
      <mesh position={[0, 0.144, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.0635, 0.003, 12, 40]} />
        <meshPhysicalMaterial
          color="#B58E68"
          roughness={0.28}
          metalness={0.04}
          clearcoat={0.55}
        />
      </mesh>

      {/* Sculpted Ceramic Handle */}
      <mesh geometry={handleGeo} position={[0, 0.004, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          map={ceramic.map}
          bumpMap={ceramic.bumpMap}
          bumpScale={0.0004}
          roughness={0.2}
          metalness={0.02}
          clearcoat={0.78}
          clearcoatRoughness={0.12}
        />
      </mesh>

      {/* Glossy Recessed Espresso with Tiger-Striped Golden Crema */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.123, 0]}>
        <circleGeometry args={[0.0585, 36]} />
        <meshPhysicalMaterial
          map={coffeeTex}
          roughness={0.12}
          metalness={0.02}
          clearcoat={0.92}
          clearcoatRoughness={0.06}
        />
      </mesh>

      {/* Meniscus Crema Rim Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1236, 0]}>
        <ringGeometry args={[0.0505, 0.0588, 36]} />
        <meshStandardMaterial
          color="#BC834E"
          roughness={0.38}
          transparent
          opacity={0.55}
        />
      </mesh>

      {/* Volumetric GLSL Curling Vapor Plumes */}
      <group position={[0, 0.242, 0]}>
        {steamMaterials.map((mat, idx) => (
          <mesh
            key={idx}
            material={mat}
            rotation={[0, (idx * Math.PI) / 3, 0]}
            renderOrder={4}
          >
            <planeGeometry args={[0.135, 0.245]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// Mid-Century Articulated Architect Lamp (Cord Removed)
function ArticulatedDeskLamp({
  lampOn,
  locked,
  wood,
  onToggleLamp,
  onHoverLabel,
}: {
  lampOn: boolean;
  locked: boolean;
  wood: ReturnType<typeof createWalnutWoodPbr>;
  onToggleLamp: () => void;
  onHoverLabel: (label: string | null) => void;
}) {
  const { outerShadeGeo, innerShadeGeo } = useMemo(() => {
    const outerPts = [
      new THREE.Vector2(0.132, -0.102),
      new THREE.Vector2(0.128, -0.094),
      new THREE.Vector2(0.114, -0.058),
      new THREE.Vector2(0.088, -0.012),
      new THREE.Vector2(0.056, 0.024),
      new THREE.Vector2(0.032, 0.044),
      new THREE.Vector2(0.028, 0.068),
      new THREE.Vector2(0.001, 0.068),
    ];
    const innerPts = [
      new THREE.Vector2(0.118, -0.092),
      new THREE.Vector2(0.103, -0.056),
      new THREE.Vector2(0.077, -0.013),
      new THREE.Vector2(0.045, 0.021),
      new THREE.Vector2(0.02, 0.056),
      new THREE.Vector2(0.001, 0.058),
    ];
    return {
      outerShadeGeo: new THREE.LatheGeometry(outerPts, 44),
      innerShadeGeo: new THREE.LatheGeometry(innerPts, 44),
    };
  }, []);

  useEffect(() => {
    return () => {
      outerShadeGeo.dispose();
      innerShadeGeo.dispose();
    };
  }, [outerShadeGeo, innerShadeGeo]);

  return (
    <group
      position={[1.92, 1.48, -0.24]}
      rotation={[0, -0.32, 0]}
      onClick={(e) => {
        if (locked) return;
        e.stopPropagation();
        onToggleLamp();
      }}
      onPointerOver={(e) => {
        if (locked) return;
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverLabel(lampOn ? 'Desk Lamp: Turn Off' : 'Desk Lamp: Turn On');
      }}
      onPointerOut={() => {
        if (locked) return;
        document.body.style.cursor = 'auto';
        onHoverLabel(null);
      }}
    >
      {/* Weighted Cast-Iron Base + Inlaid Walnut Ring + Brass Turret Collar */}
      <mesh position={[0, 0.013, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.138, 0.148, 0.026, 36]} />
        <meshStandardMaterial color="#1B1E25" roughness={0.36} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.028, 0]} castShadow>
        <cylinderGeometry args={[0.114, 0.126, 0.008, 36]} />
        <meshStandardMaterial map={wood.map} color="#4B2E1C" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.035, 0]} castShadow>
        <cylinderGeometry args={[0.082, 0.096, 0.008, 32]} />
        <meshStandardMaterial color="#252933" roughness={0.38} metalness={0.7} />
      </mesh>

      {/* Hex Collar + Tactile Brass Toggle Bat Switch */}
      <mesh position={[-0.072, 0.035, 0.048]}>
        <cylinderGeometry args={[0.01, 0.011, 0.006, 6]} />
        <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.9} />
      </mesh>
      <mesh position={[-0.072, 0.046, 0.048]} rotation={[0, 0, lampOn ? 0.28 : -0.28]}>
        <cylinderGeometry args={[0.0042, 0.0055, 0.02, 12]} />
        <meshStandardMaterial color="#E0B870" roughness={0.2} metalness={0.94} />
      </mesh>

      {/* Swivel Turret Post */}
      <mesh position={[0, 0.058, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.026, 0.044, 20]} />
        <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
      </mesh>

      {/* Lower Articulated Parallelogram Arm + Twin Tension Coil Springs */}
      <group position={[0, 0.072, 0]} rotation={[0, 0, -0.28]}>
        <mesh>
          <sphereGeometry args={[0.02, 14, 14]} />
          <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.012, 16]} />
          <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
        </mesh>

        {[-0.011, 0.011].map((zo, idx) => (
          <mesh key={idx} position={[0, 0.195, zo]} castShadow>
            <cylinderGeometry args={[0.0068, 0.0075, 0.39, 12]} />
            <meshStandardMaterial color="#20232B" roughness={0.32} metalness={0.8} />
          </mesh>
        ))}

        {[-0.019, 0.019].map((zo, idx) => (
          <group key={idx} position={[0.022, 0.085, zo]} rotation={[0, 0, -0.06]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.0075, 0.0075, 0.13, 14]} />
              <meshStandardMaterial color="#AEB6C2" roughness={0.24} metalness={0.92} />
            </mesh>
            {[-0.05, -0.03, -0.01, 0.01, 0.03, 0.05].map((ry, rIdx) => (
              <mesh key={rIdx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.0078, 0.0014, 6, 16]} />
                <meshStandardMaterial color="#E2E8F0" roughness={0.18} metalness={0.95} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Elbow Joint Assembly + Upper Arm */}
        <group position={[0, 0.39, 0]} rotation={[0, 0, 1.1]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.021, 0.021, 0.032, 18]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.021]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.01, 16]} />
            <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
          </mesh>

          {[-0.0085, 0.0085].map((zo, idx) => (
            <mesh key={idx} position={[0, 0.205, zo]} castShadow>
              <cylinderGeometry args={[0.0062, 0.0068, 0.41, 12]} />
              <meshStandardMaterial color="#20232B" roughness={0.32} metalness={0.8} />
            </mesh>
          ))}
          <mesh position={[0, 0.21, 0]}>
            <boxGeometry args={[0.014, 0.018, 0.024]} />
            <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
          </mesh>

          {/* Wrist Swivel + Spun Oxblood Enamel Shade */}
          <group position={[0, 0.41, 0]} rotation={[0, 0, -1.26]}>
            <mesh castShadow>
              <sphereGeometry args={[0.018, 14, 14]} />
              <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
            </mesh>
            <mesh position={[0, -0.022, 0]} castShadow>
              <cylinderGeometry args={[0.023, 0.032, 0.046, 24]} />
              <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
            </mesh>
            <mesh position={[0, 0.006, 0]}>
              <cylinderGeometry args={[0.011, 0.013, 0.014, 16]} />
              <meshStandardMaterial color="#1B1E25" roughness={0.4} metalness={0.6} />
            </mesh>

            <group position={[0, -0.09, 0]}>
              <mesh geometry={outerShadeGeo} receiveShadow>
                <meshPhysicalMaterial
                  color="#6E1D2C"
                  roughness={0.24}
                  metalness={0.14}
                  clearcoat={0.78}
                  clearcoatRoughness={0.14}
                  side={THREE.FrontSide}
                />
              </mesh>
              <mesh position={[0, -0.099, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.128, 0.0082, 16, 44]} />
                <meshPhysicalMaterial
                  color="#581522"
                  roughness={0.26}
                  metalness={0.2}
                  clearcoat={0.7}
                />
              </mesh>
              <mesh geometry={innerShadeGeo}>
                <meshStandardMaterial
                  color={lampOn ? '#FFF4D6' : '#DDD6C8'}
                  emissive={lampOn ? '#FFCC78' : '#000000'}
                  emissiveIntensity={lampOn ? 0.65 : 0}
                  roughness={0.4}
                  side={THREE.BackSide}
                />
              </mesh>
              <mesh position={[0, -0.025, 0]}>
                <sphereGeometry args={[0.033, 20, 20]} />
                <meshStandardMaterial
                  color={lampOn ? '#FFF8E2' : '#8D939E'}
                  emissive={lampOn ? '#FFD282' : '#000000'}
                  emissiveIntensity={lampOn ? 1.35 : 0}
                  roughness={0.18}
                />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

function MidCenturyStudyDesk({
  wood,
}: {
  wood: ReturnType<typeof createWalnutWoodPbr>;
}) {
  const legSpecs: {
    pos: [number, number, number];
    rot: [number, number, number];
  }[] = [
    { pos: [-2.08, 0.66, -0.96], rot: [-0.045, 0, -0.055] },
    { pos: [2.12, 0.66, -0.96], rot: [-0.045, 0, 0.055] },
    { pos: [-2.08, 0.66, 0.24], rot: [0.045, 0, -0.055] },
    { pos: [2.12, 0.66, 0.24], rot: [0.045, 0, 0.055] },
  ];

  return (
    <group>
      {/* Solid Oil-Rubbed American Walnut Tabletop (Top Plane strictly at Y = 1.480) */}
      <mesh position={[0.02, 1.452, -0.36]} castShadow receiveShadow>
        <boxGeometry args={[4.52, 0.056, 1.52]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0022}
          roughnessMap={wood.roughnessMap}
          roughness={0.5}
          metalness={0.02}
          clearcoat={0.28}
          clearcoatRoughness={0.36}
        />
      </mesh>
      {/* Seamless Flush Front Bullnose Edge Cap */}
      <mesh position={[0.02, 1.452, 0.4]} rotation={[0, 0, Math.PI / 2]} receiveShadow>
        <cylinderGeometry
          args={[0.0278, 0.0278, 4.52, 20, 1, false, -Math.PI / 2, Math.PI]}
        />
        <meshPhysicalMaterial
          map={wood.map}
          color="#563520"
          roughness={0.5}
          clearcoat={0.26}
          clearcoatRoughness={0.38}
        />
      </mesh>

      {/* Recessed Shadow Reveal Sub-Top Molding */}
      <mesh position={[0.02, 1.414, -0.36]} receiveShadow>
        <boxGeometry args={[4.42, 0.022, 1.44]} />
        <meshStandardMaterial map={wood.map} color="#3E2516" roughness={0.62} />
      </mesh>

      {/* Main Drawer Apron Casework + Dark Drawer Reveal Cavity Face */}
      <mesh position={[0.02, 1.322, -0.37]} castShadow receiveShadow>
        <boxGeometry args={[4.26, 0.165, 1.32]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.002}
          color="#4A2E1C"
          roughness={0.56}
          clearcoat={0.2}
        />
      </mesh>
      <mesh position={[0.02, 1.322, 0.291]}>
        <planeGeometry args={[4.14, 0.15]} />
        <meshStandardMaterial color="#180E08" roughness={0.9} />
      </mesh>

      {/* 3 Hand-Fitted Dovetail Drawer Fronts with Brass Pulls & Center Keyhole */}
      {[
        { x: -1.36, w: 1.31, handleW: 0.24, hasLock: false },
        { x: 0.02, w: 1.33, handleW: 0.28, hasLock: true },
        { x: 1.4, w: 1.31, handleW: 0.24, hasLock: false },
      ].map((d, idx) => (
        <group key={idx} position={[d.x, 1.322, 0.298]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[d.w, 0.138, 0.022]} />
            <meshPhysicalMaterial
              map={wood.map}
              bumpMap={wood.bumpMap}
              bumpScale={0.002}
              roughnessMap={wood.roughnessMap}
              color="#633E26"
              roughness={0.5}
              clearcoat={0.24}
            />
          </mesh>
          {[-d.handleW * 0.38, d.handleW * 0.38].map((px, pIdx) => (
            <group key={pIdx} position={[px, -0.004, 0.012]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.013, 0.014, 0.004, 16]} />
                <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.011]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0055, 0.0055, 0.018, 12]} />
                <meshStandardMaterial color="#B98E48" roughness={0.28} metalness={0.88} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.004, 0.032]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.0062, 0.0062, d.handleW, 14]} />
            <meshStandardMaterial color="#DFB56C" roughness={0.2} metalness={0.93} />
          </mesh>

          {d.hasLock && (
            <group position={[0, 0.042, 0.012]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.011, 0.011, 0.003, 16]} />
                <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.002]}>
                <boxGeometry args={[0.0032, 0.009, 0.002]} />
                <meshStandardMaterial color="#120B06" roughness={0.9} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Angled Lathe-Turned Walnut Legs with Brass Ferrules & Floor Glides */}
      {legSpecs.map((leg, idx) => (
        <group key={idx} position={leg.pos} rotation={leg.rot}>
          <mesh position={[0, 0.615, 0]}>
            <cylinderGeometry args={[0.056, 0.052, 0.014, 18]} />
            <meshStandardMaterial color="#B98E48" roughness={0.28} metalness={0.88} />
          </mesh>
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.045, 0.0255, 1.13, 20]} />
            <meshPhysicalMaterial
              map={wood.map}
              bumpMap={wood.bumpMap}
              bumpScale={0.002}
              color="#4C2E1C"
              roughness={0.48}
              clearcoat={0.24}
            />
          </mesh>
          <mesh position={[0, -0.512, 0]}>
            <torusGeometry args={[0.0262, 0.0025, 10, 20]} />
            <meshStandardMaterial color="#E2BA72" roughness={0.2} metalness={0.94} />
          </mesh>
          <mesh position={[0, -0.568, 0]} castShadow>
            <cylinderGeometry args={[0.0262, 0.0225, 0.11, 20]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          <mesh position={[0, -0.624, 0]}>
            <cylinderGeometry args={[0.028, 0.03, 0.007, 18]} />
            <meshStandardMaterial color="#B58944" roughness={0.3} metalness={0.88} />
          </mesh>
        </group>
      ))}

      {/* Stretcher Rails */}
      {[-2.11, 2.15].map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.34, -0.36]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.016, 1.24, 14]} />
          <meshStandardMaterial map={wood.map} color="#422818" roughness={0.54} />
        </mesh>
      ))}

      <mesh position={[0.02, 0.34, -0.99]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.0155, 0.0155, 4.24, 14]} />
        <meshStandardMaterial map={wood.map} color="#3E2516" roughness={0.56} />
      </mesh>
    </group>
  );
}

// Reference Bi-Amp Nearfield Studio Monitors
function ModernStudioSpeaker({
  position,
  rotationY,
  wood,
  brushedMetal,
}: {
  position: [number, number, number];
  rotationY: number;
  wood: ReturnType<typeof createWalnutWoodPbr>;
  brushedMetal: ReturnType<typeof createBrushedMetalPbr>;
}) {
  const wooferConeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.018, -0.016),
      new THREE.Vector2(0.032, -0.012),
      new THREE.Vector2(0.048, -0.006),
      new THREE.Vector2(0.062, 0.0),
    ];
    const g = new THREE.LatheGeometry(pts, 32);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);

  useEffect(() => () => wooferConeGeo.dispose(), [wooferConeGeo]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.228, 0.024, 0.228]} />
        <meshStandardMaterial color="#17191F" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.026, 0]}>
        <boxGeometry args={[0.218, 0.004, 0.218]} />
        <meshStandardMaterial color="#C89B54" roughness={0.28} metalness={0.88} />
      </mesh>

      <group position={[0, 0.218, 0]} rotation={[-0.08, 0, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.23, 0.36, 0.23]} />
          <meshPhysicalMaterial
            color="#ECE8DF"
            roughness={0.34}
            metalness={0.04}
            clearcoat={0.25}
            clearcoatRoughness={0.32}
          />
        </mesh>

        {[-0.12, 0.12].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0, 0]} castShadow>
            <boxGeometry args={[0.018, 0.354, 0.224]} />
            <meshPhysicalMaterial
              map={wood.map}
              bumpMap={wood.bumpMap}
              bumpScale={0.002}
              roughness={0.46}
              clearcoat={0.28}
            />
          </mesh>
        ))}

        <mesh position={[0, 0, 0.114]}>
          <boxGeometry args={[0.206, 0.334, 0.008]} />
          <meshStandardMaterial
            color="#1B1E25"
            bumpMap={brushedMetal.bumpMap}
            bumpScale={0.0007}
            roughnessMap={brushedMetal.roughnessMap}
            roughness={0.38}
            metalness={0.55}
          />
        </mesh>

        <group position={[0, -0.044, 0.1185]}>
          <mesh>
            <ringGeometry args={[0.068, 0.081, 36]} />
            <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
          </mesh>
          {[0, 1, 2, 3].map((q) => {
            const ang = (q * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh
                key={q}
                position={[Math.cos(ang) * 0.0745, Math.sin(ang) * 0.0745, 0.001]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.0024, 0.0024, 0.002, 6]} />
                <meshStandardMaterial color="#181A20" roughness={0.35} metalness={0.8} />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.0005]}>
            <torusGeometry args={[0.064, 0.0052, 12, 36]} />
            <meshStandardMaterial color="#16181E" roughness={0.62} metalness={0.08} />
          </mesh>
          <mesh geometry={wooferConeGeo}>
            <meshStandardMaterial
              color="#262A34"
              roughness={0.48}
              metalness={0.18}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0, -0.015]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.019, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            <meshPhysicalMaterial
              color="#111318"
              roughness={0.22}
              metalness={0.35}
              clearcoat={0.8}
            />
          </mesh>
        </group>

        <group position={[0, 0.092, 0.1188]}>
          <mesh>
            <ringGeometry args={[0.025, 0.044, 32]} />
            <meshStandardMaterial color="#2D323E" roughness={0.3} metalness={0.72} />
          </mesh>
          <mesh position={[0, 0, -0.001]}>
            <circleGeometry args={[0.026, 28]} />
            <meshStandardMaterial color="#151820" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.001]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.0165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshPhysicalMaterial
              color="#0E1015"
              roughness={0.26}
              metalness={0.2}
              clearcoat={0.55}
            />
          </mesh>
          <mesh position={[0, 0, 0.0085]}>
            <boxGeometry args={[0.052, 0.0032, 0.0018]} />
            <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
          </mesh>
        </group>

        <mesh position={[0, -0.142, 0.1186]}>
          <boxGeometry args={[0.124, 0.02, 0.003]} />
          <meshStandardMaterial color="#2A2F3B" roughness={0.42} metalness={0.5} />
        </mesh>
        <mesh position={[0, -0.142, 0.1195]}>
          <boxGeometry args={[0.112, 0.013, 0.003]} />
          <meshBasicMaterial color="#050608" />
        </mesh>

        <mesh position={[0.075, 0.136, 0.119]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0065, 0.0065, 0.002, 12]} />
          <meshStandardMaterial color="#C89B54" roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh position={[0.075, 0.136, 0.1205]}>
          <sphereGeometry args={[0.0038, 10, 10]} />
          <meshBasicMaterial color="#34D399" />
        </mesh>
      </group>
    </group>
  );
}

function ModernBedroomDoor({
  wood,
}: {
  wood: ReturnType<typeof createWalnutWoodPbr>;
}) {
  return (
    <group position={[-0.78, 0.04, 5.245]} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 0.006, 0.012]} receiveShadow>
        <boxGeometry args={[1.42, 0.012, 0.085]} />
        <meshStandardMaterial color="#352116" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.018, 0.01]}>
        <boxGeometry args={[1.38, 0.014, 0.036]} />
        <meshStandardMaterial color="#120C09" roughness={0.95} />
      </mesh>

      <mesh position={[-0.77, 1.66, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[0.12, 3.32, 0.068]} />
        <meshStandardMaterial map={wood.map} color="#3B2416" roughness={0.48} />
      </mesh>
      <mesh position={[0.77, 1.66, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[0.12, 3.32, 0.068]} />
        <meshStandardMaterial map={wood.map} color="#3B2416" roughness={0.48} />
      </mesh>
      <mesh position={[0, 3.29, 0.028]} castShadow receiveShadow>
        <boxGeometry args={[1.68, 0.13, 0.076]} />
        <meshStandardMaterial map={wood.map} color="#3B2416" roughness={0.48} />
      </mesh>

      <mesh position={[-0.705, 1.62, 0.014]}>
        <boxGeometry args={[0.02, 3.22, 0.05]} />
        <meshStandardMaterial color="#1A110B" roughness={0.75} />
      </mesh>
      <mesh position={[0.705, 1.62, 0.014]}>
        <boxGeometry args={[0.02, 3.22, 0.05]} />
        <meshStandardMaterial color="#1A110B" roughness={0.75} />
      </mesh>
      <mesh position={[0, 3.22, 0.014]}>
        <boxGeometry args={[1.43, 0.02, 0.05]} />
        <meshStandardMaterial color="#1A110B" roughness={0.75} />
      </mesh>

      <mesh position={[0, 1.614, -0.006]} receiveShadow>
        <boxGeometry args={[1.38, 3.18, 0.04]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0022}
          roughnessMap={wood.roughnessMap}
          color="#764E33"
          roughness={0.54}
          clearcoat={0.2}
        />
      </mesh>

      {[-0.59, 0.59].map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.614, 0.018]} receiveShadow>
          <boxGeometry args={[0.21, 3.18, 0.024]} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.002}
            color="#966847"
            roughness={0.5}
            clearcoat={0.22}
          />
        </mesh>
      ))}

      {[
        [3.094, 0.22],
        [2.26, 0.16],
        [1.24, 0.18],
        [0.154, 0.26],
      ].map(([ry, rh], idx) => (
        <mesh key={idx} position={[0, ry, 0.018]} receiveShadow>
          <boxGeometry args={[0.98, rh, 0.024]} />
          <meshPhysicalMaterial
            map={wood.map}
            color="#966847"
            roughness={0.5}
            clearcoat={0.22}
          />
        </mesh>
      ))}

      {[
        [2.66, 0.56],
        [1.755, 0.75],
        [0.715, 0.77],
      ].map(([py, ph], idx) => (
        <mesh key={idx} position={[0, py, 0.008]} receiveShadow>
          <boxGeometry args={[0.84, ph, 0.014]} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.002}
            color="#885C3D"
            roughness={0.52}
            clearcoat={0.2}
          />
        </mesh>
      ))}

      {[0.55, 1.62, 2.72].map((hy, idx) => (
        <group key={idx} position={[-0.7, hy, 0.036]}>
          <mesh>
            <cylinderGeometry args={[0.012, 0.012, 0.11, 14]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.062, 0]}>
            <sphereGeometry args={[0.013, 12, 12]} />
            <meshStandardMaterial color="#DFB66C" roughness={0.2} metalness={0.92} />
          </mesh>
          <mesh position={[0, -0.062, 0]}>
            <sphereGeometry args={[0.013, 12, 12]} />
            <meshStandardMaterial color="#DFB66C" roughness={0.2} metalness={0.92} />
          </mesh>
        </group>
      ))}

      <group position={[0.56, 1.48, 0.032]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.044, 0.012, 24]} />
          <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.014, 0.058, 16]} />
          <meshStandardMaterial color="#DFB66C" roughness={0.2} metalness={0.93} />
        </mesh>
        <mesh position={[-0.078, 0, 0.062]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0105, 0.0115, 0.17, 16]} />
          <meshStandardMaterial color="#DFB66C" roughness={0.2} metalness={0.93} />
        </mesh>

        <group position={[0, -0.145, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.03, 0.032, 0.01, 20]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.018]}>
            <boxGeometry args={[0.012, 0.038, 0.024]} />
            <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
          </mesh>
        </group>
      </group>

      <group position={[0.98, 1.38, 0.018]}>
        <mesh castShadow>
          <boxGeometry args={[0.088, 0.135, 0.01]} />
          <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0, 0.01]} rotation={[-0.35, 0, 0]}>
          <boxGeometry args={[0.014, 0.032, 0.018]} />
          <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
        </mesh>
      </group>
    </group>
  );
}

// Museum-Framed Gallery Poster (No White Border — Full-Bleed Artwork Inside Walnut Frame)
function FramedWallPoster({
  poster,
  position,
  rotation,
  size = [0.82, 1.12],
  wood,
}: {
  poster: PosterItem;
  position: [number, number, number];
  rotation: [number, number, number];
  size?: [number, number];
  wood: ReturnType<typeof createWalnutWoodPbr>;
}) {
  const fallbackTex = useMemo(() => createPosterFallbackTexture(poster), [poster]);
  const [customTex, setCustomTex] = useState<THREE.Texture | null>(null);

  useEffect(() => () => fallbackTex.dispose(), [fallbackTex]);

  useEffect(() => {
    if (!poster.imageUrl?.trim()) {
      setCustomTex(null);
      return;
    }
    let active = true;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      poster.imageUrl.trim(),
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        loadedTex = tex;
        setCustomTex(tex);
      },
      undefined,
      () => {
        if (active) setCustomTex(null);
      }
    );
    return () => {
      active = false;
      loadedTex?.dispose();
    };
  }, [poster.imageUrl]);

  const activeMap = customTex || fallbackTex;
  const fw = size[0];
  const fh = size[1];
  const railW = 0.038;
  const outerW = fw + railW * 2;
  const outerH = fh + railW * 2;

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, 0.008]} castShadow receiveShadow>
        <boxGeometry args={[outerW - 0.008, outerH - 0.008, 0.016]} />
        <meshStandardMaterial color="#1F140D" roughness={0.8} />
      </mesh>

      <mesh position={[0, fh * 0.5 + railW * 0.5, 0.022]} castShadow receiveShadow>
        <boxGeometry args={[outerW, railW, 0.042]} />
        <meshPhysicalMaterial
          map={wood.map}
          color="#321F14"
          roughness={0.44}
          clearcoat={0.28}
        />
      </mesh>
      <mesh position={[0, -(fh * 0.5 + railW * 0.5), 0.022]} castShadow receiveShadow>
        <boxGeometry args={[outerW, railW, 0.042]} />
        <meshPhysicalMaterial
          map={wood.map}
          color="#321F14"
          roughness={0.44}
          clearcoat={0.28}
        />
      </mesh>
      <mesh position={[-(fw * 0.5 + railW * 0.5), 0, 0.022]} castShadow receiveShadow>
        <boxGeometry args={[railW, fh, 0.042]} />
        <meshPhysicalMaterial
          map={wood.map}
          color="#321F14"
          roughness={0.44}
          clearcoat={0.28}
        />
      </mesh>
      <mesh position={[fw * 0.5 + railW * 0.5, 0, 0.022]} castShadow receiveShadow>
        <boxGeometry args={[railW, fh, 0.042]} />
        <meshPhysicalMaterial
          map={wood.map}
          color="#321F14"
          roughness={0.44}
          clearcoat={0.28}
        />
      </mesh>

      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[fw + 0.006, fh + 0.006]} />
        <meshStandardMaterial map={activeMap} roughness={0.58} />
      </mesh>

      <mesh position={[0, 0, 0.036]}>
        <planeGeometry args={[fw, fh]} />
        <meshPhysicalMaterial
          color="#F8FBFF"
          transparent
          opacity={0.055}
          roughness={0.06}
          metalness={0.02}
          clearcoat={0.92}
          clearcoatRoughness={0.06}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

export default function RoomDeskProps({
  config,
  wallTint,
  weather,
  lampOn,
  interactionLocked = false,
  onToggleLamp,
  onCycleWeather,
  onHoverLabel,
}: RoomDeskProps) {
  const plaqueTexture = useMemo(() => createWallPlaqueTexture(config), [config]);
  const wood = useMemo(() => createWalnutWoodPbr(), []);
  const woodFloor = useMemo(() => createWoodFloorPbr(), []);
  const brushedMetal = useMemo(() => createBrushedMetalPbr(), []);
  const plaster = useMemo(() => createPlasterWallPbr(), []);
  const maroonRug = useMemo(() => createMaroonRugPbr(), []);
  const rugFringeTex = useMemo(() => createRugFringeTexture(), []);

  useEffect(() => () => plaqueTexture.dispose(), [plaqueTexture]);

  // Oversized single-plane front wall occluder (invisible outside room bounds)
  // blocks 100% of sunlight from every angle so side/back/ceiling walls need zero castShadow
  // -> eliminates all VSM depth-discontinuity lines at room corners.
  const frontWallGeo = useMemo(() => {
    const wall = new THREE.Shape();
    wall.moveTo(-8.5, -1.5);
    wall.lineTo(8.5, -1.5);
    wall.lineTo(8.5, 11.5);
    wall.lineTo(-8.5, 11.5);
    wall.closePath();

    const winHole = new THREE.Path();
    winHole.moveTo(-1.65, 1.58);
    winHole.lineTo(-1.65, 3.32);
    winHole.lineTo(1.35, 3.32);
    winHole.lineTo(1.35, 1.58);
    winHole.closePath();
    wall.holes.push(winHole);

    const geo = new THREE.ExtrudeGeometry(wall, {
      depth: 0.4,
      bevelEnabled: false,
    });

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = (pos.getX(i) + 4.4) / 8.8;
      uvs[i * 2 + 1] = (pos.getY(i) + 0.2) / 5.1;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geo;
  }, []);

  return (
    <group>
      {/* Rich Dark Brown Espresso Wood-Grain Floor Slab (Satin-Matte Finish — Zero Mirror Glare) */}
      <mesh position={[0, -0.16, 2.0]} receiveShadow>
        <boxGeometry args={[8.6, 0.4, 7.6]} />
        <meshStandardMaterial
          map={woodFloor.map}
          bumpMap={woodFloor.bumpMap}
          bumpScale={0.0022}
          roughnessMap={woodFloor.roughnessMap}
          roughness={0.82}
          metalness={0.0}
          dithering
        />
      </mesh>

      {/* Hand-Knotted Crimson-Maroon Wool Rug with Matching Maroon Wool Fringe Strands */}
      <group position={[0, 0.044, 2.15]}>
        <mesh receiveShadow>
          <boxGeometry args={[4.4, 0.008, 3.3]} />
          <meshStandardMaterial
            map={maroonRug.map}
            bumpMap={maroonRug.bumpMap}
            bumpScale={0.014}
            roughnessMap={maroonRug.roughnessMap}
            roughness={0.92}
          />
        </mesh>

        {/* Matching Maroon Knotted Wool Fringe Fibers at Left & Right Ends */}
        {[
          { x: -2.248, rotZ: -Math.PI / 2 },
          { x: 2.248, rotZ: Math.PI / 2 },
        ].map((side, sideIdx) => (
          <group key={sideIdx}>
            <mesh
              position={[side.x, -0.0024, 0]}
              rotation={[-Math.PI / 2, 0, side.rotZ]}
              receiveShadow
            >
              <planeGeometry args={[3.28, 0.11]} />
              <meshStandardMaterial
                map={rugFringeTex}
                transparent
                alphaTest={0.14}
                roughness={0.96}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh
              position={[side.x, -0.0004, 0.007]}
              rotation={[-Math.PI / 2, 0, side.rotZ]}
              receiveShadow
            >
              <planeGeometry args={[3.26, 0.095]} />
              <meshStandardMaterial
                map={rugFringeTex}
                transparent
                alphaTest={0.18}
                roughness={0.96}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Solid Plaster Ceiling Slab (receiveShadow + dithering — zero corner lines & zero banding) */}
      <mesh position={[0, 4.82, 2.0]} receiveShadow>
        <boxGeometry args={[8.8, 0.44, 7.2]} />
        <meshStandardMaterial
          map={plaster.map}
          bumpMap={plaster.bumpMap}
          bumpScale={0.0006}
          color="#F0EBE2"
          roughness={0.92}
          dithering
        />
      </mesh>

      {/* Dark Brown Walnut Architectural Crown Molding Around All 4 Wall-Ceiling Junctions */}
      {[
        {
          pos: [-3.616, 4.578, 2.0] as [number, number, number],
          args: [0.068, 0.044, 6.502] as [number, number, number],
        },
        {
          pos: [3.616, 4.578, 2.0] as [number, number, number],
          args: [0.068, 0.044, 6.502] as [number, number, number],
        },
        {
          pos: [0, 4.578, -1.216] as [number, number, number],
          args: [7.166, 0.044, 0.068] as [number, number, number],
        },
        {
          pos: [0, 4.578, 5.216] as [number, number, number],
          args: [7.166, 0.044, 0.068] as [number, number, number],
        },
        {
          pos: [-3.631, 4.539, 2.0] as [number, number, number],
          args: [0.038, 0.034, 6.502] as [number, number, number],
        },
        {
          pos: [3.631, 4.539, 2.0] as [number, number, number],
          args: [0.038, 0.034, 6.502] as [number, number, number],
        },
        {
          pos: [0, 4.539, -1.231] as [number, number, number],
          args: [7.226, 0.034, 0.038] as [number, number, number],
        },
        {
          pos: [0, 4.539, 5.231] as [number, number, number],
          args: [7.226, 0.034, 0.038] as [number, number, number],
        },
      ].map((m, idx) => (
        <mesh key={`crown-${idx}`} position={m.pos} receiveShadow>
          <boxGeometry args={m.args} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.0018}
            color="#3B2314"
            roughness={0.5}
            clearcoat={0.22}
          />
        </mesh>
      ))}

      {/* Mid-Century Spun-Brass & Frosted Opal Milk-Glass Drum Ceiling Fixture */}
      <group position={[0, 4.55, 1.8]}>
        <mesh>
          <cylinderGeometry args={[0.3, 0.28, 0.036, 32]} />
          <meshStandardMaterial color="#C89B54" roughness={0.28} metalness={0.86} />
        </mesh>
        <mesh position={[0, -0.042, 0]}>
          <cylinderGeometry args={[0.265, 0.255, 0.055, 32]} />
          <meshStandardMaterial color="#2A201A" roughness={0.38} metalness={0.45} />
        </mesh>
        <mesh position={[0, -0.068, 0]}>
          <cylinderGeometry args={[0.242, 0.228, 0.032, 32]} />
          <meshStandardMaterial
            color="#FFF8E8"
            emissive="#FFE8BE"
            emissiveIntensity={0.88}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0, -0.088, 0]}>
          <cylinderGeometry args={[0.018, 0.012, 0.014, 16]} />
          <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
        </mesh>
      </group>

      {/* Mid-Century Walnut Study & Listening Desk */}
      <MidCenturyStudyDesk wood={wood} />

      {/* Front Matte Plaster Window Wall (Single Clean Sun-Facing Shadow Plane + dithering) */}
      <mesh geometry={frontWallGeo} position={[0, 0, -1.65]} castShadow receiveShadow>
        <meshStandardMaterial
          map={plaster.map}
          bumpMap={plaster.bumpMap}
          bumpScale={0.0009}
          roughnessMap={plaster.roughnessMap}
          color={wallTint}
          roughness={0.92}
          shadowSide={THREE.FrontSide}
          dithering
        />
      </mesh>

      {/* Left, Right & Back Matte Plaster Walls (receiveShadow + dithering — eliminates night circular banding) */}
      <mesh position={[-3.85, 2.3, 2.0]} receiveShadow>
        <boxGeometry args={[0.4, 5.2, 8.0]} />
        <meshStandardMaterial
          map={plaster.map}
          bumpMap={plaster.bumpMap}
          bumpScale={0.0009}
          roughnessMap={plaster.roughnessMap}
          color={wallTint}
          roughness={0.92}
          dithering
        />
      </mesh>
      <mesh position={[3.85, 2.3, 2.0]} receiveShadow>
        <boxGeometry args={[0.4, 5.2, 8.0]} />
        <meshStandardMaterial
          map={plaster.map}
          bumpMap={plaster.bumpMap}
          bumpScale={0.0009}
          roughnessMap={plaster.roughnessMap}
          color={wallTint}
          roughness={0.92}
          dithering
        />
      </mesh>
      <mesh position={[0, 2.3, 5.45]} receiveShadow>
        <boxGeometry args={[8.8, 5.2, 0.4]} />
        <meshStandardMaterial
          map={plaster.map}
          bumpMap={plaster.bumpMap}
          bumpScale={0.0009}
          roughnessMap={plaster.roughnessMap}
          color={wallTint}
          roughness={0.92}
          dithering
        />
      </mesh>

      {/* Clean Single-Tier Solid Walnut Baseboards Seamlessly Joined at All 4 Room Corners */}
      {[
        {
          pos: [-3.631, 0.108, 2.0] as [number, number, number],
          args: [0.038, 0.14, 6.502] as [number, number, number],
        },
        {
          pos: [3.631, 0.108, 2.0] as [number, number, number],
          args: [0.038, 0.14, 6.502] as [number, number, number],
        },
        {
          pos: [0, 0.108, -1.231] as [number, number, number],
          args: [7.226, 0.14, 0.038] as [number, number, number],
        },
        {
          pos: [-2.611, 0.108, 5.231] as [number, number, number],
          args: [2.004, 0.14, 0.038] as [number, number, number],
        },
        {
          pos: [1.831, 0.108, 5.231] as [number, number, number],
          args: [3.564, 0.14, 0.038] as [number, number, number],
        },
      ].map((b, idx) => (
        <mesh key={`base-${idx}`} position={b.pos} receiveShadow>
          <boxGeometry args={b.args} />
          <meshStandardMaterial map={wood.map} color="#3E271A" roughness={0.54} />
        </mesh>
      ))}

      {/* Architectural 3-Panel Bedroom Door & Light Switch */}
      <ModernBedroomDoor wood={wood} />

      {/* 4 Museum-Framed Archival Wall Posters (Zero White Border) */}
      {config.posters[0] && (
        <FramedWallPoster
          poster={config.posters[0]}
          position={[-3.62, 2.35, 0.85]}
          rotation={[0, Math.PI / 2, 0]}
          wood={wood}
        />
      )}
      {config.posters[1] && (
        <FramedWallPoster
          poster={config.posters[1]}
          position={[-3.62, 2.35, 2.95]}
          rotation={[0, Math.PI / 2, 0]}
          wood={wood}
        />
      )}
      {config.posters[2] && (
        <FramedWallPoster
          poster={config.posters[2]}
          position={[3.62, 2.35, 3.25]}
          rotation={[0, -Math.PI / 2, 0]}
          wood={wood}
        />
      )}
      {config.posters[3] && (
        <FramedWallPoster
          poster={config.posters[3]}
          position={[1.55, 2.35, 5.22]}
          rotation={[0, Math.PI, 0]}
          size={[0.92, 1.24]}
          wood={wood}
        />
      )}

      {/* Deep Recessed Solid-Walnut Casement Window Frame, Sill & Clean Mullions */}
      <group>
        <mesh position={[-0.15, 1.58, -1.19]} receiveShadow>
          <boxGeometry args={[3.24, 0.072, 0.39]} />
          <meshStandardMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.002}
            color="#452B1B"
            roughness={0.76}
          />
        </mesh>
        <mesh position={[-0.15, 1.515, -1.23]} receiveShadow>
          <boxGeometry args={[3.12, 0.062, 0.045]} />
          <meshStandardMaterial map={wood.map} color="#3B2416" roughness={0.78} />
        </mesh>

        <mesh position={[-0.15, 3.33, -1.23]} receiveShadow>
          <boxGeometry args={[3.22, 0.095, 0.29]} />
          <meshStandardMaterial map={wood.map} color="#3D2618" roughness={0.76} />
        </mesh>
        <mesh position={[-1.66, 2.45, -1.23]} receiveShadow>
          <boxGeometry args={[0.095, 1.84, 0.29]} />
          <meshStandardMaterial map={wood.map} color="#3D2618" roughness={0.76} />
        </mesh>
        <mesh position={[1.36, 2.45, -1.23]} receiveShadow>
          <boxGeometry args={[0.095, 1.84, 0.29]} />
          <meshStandardMaterial map={wood.map} color="#3D2618" roughness={0.76} />
        </mesh>

        {/* Cross Mullions / Muntins (Only these cast the clean interior window cross shadow) */}
        <mesh position={[-0.15, 2.45, -1.22]} castShadow receiveShadow>
          <boxGeometry args={[0.046, 1.7, 0.075]} />
          <meshStandardMaterial map={wood.map} color="#3D2618" roughness={0.78} />
        </mesh>
        <mesh position={[-0.15, 2.45, -1.22]} castShadow receiveShadow>
          <boxGeometry args={[2.96, 0.046, 0.075]} />
          <meshStandardMaterial map={wood.map} color="#3D2618" roughness={0.78} />
        </mesh>
      </group>

      <RainyWindowGlass
        weather={weather}
        onCycleWeather={interactionLocked ? () => {} : onCycleWeather}
        onHoverLabel={interactionLocked ? () => {} : onHoverLabel}
      />

      {/* Handcrafted Walnut & Brushed-Brass Architectural Studio Nameplate */}
      <group position={[-0.15, 3.72, -1.236]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.08, 0.44, 0.026]} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.003}
            color="#4C2F1E"
            roughness={0.5}
            clearcoat={0.24}
          />
        </mesh>

        <mesh position={[0, 0.224, 0.004]} castShadow>
          <boxGeometry args={[2.13, 0.026, 0.036]} />
          <meshStandardMaterial color="#3A2215" roughness={0.48} />
        </mesh>
        <mesh position={[0, -0.224, 0.004]} castShadow>
          <boxGeometry args={[2.13, 0.026, 0.036]} />
          <meshStandardMaterial color="#3A2215" roughness={0.48} />
        </mesh>
        <mesh position={[-1.052, 0, 0.004]} castShadow>
          <boxGeometry args={[0.026, 0.474, 0.036]} />
          <meshStandardMaterial color="#3A2215" roughness={0.48} />
        </mesh>
        <mesh position={[1.052, 0, 0.004]} castShadow>
          <boxGeometry args={[0.026, 0.474, 0.036]} />
          <meshStandardMaterial color="#3A2215" roughness={0.48} />
        </mesh>

        <mesh position={[0, 0, 0.014]}>
          <planeGeometry args={[2.04, 0.41]} />
          <meshStandardMaterial map={plaqueTexture} roughness={0.48} metalness={0.18} />
        </mesh>

        {[
          [-0.96, 0.155],
          [0.96, 0.155],
          [-0.96, -0.155],
          [0.96, -0.155],
        ].map(([px, py], idx) => (
          <mesh key={idx} position={[px, py, 0.017]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.009, 0.009, 0.008, 16]} />
            <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
          </mesh>
        ))}
      </group>

      <ModernStudioSpeaker
        position={[-1.98, 1.48, -0.78]}
        rotationY={0.34}
        wood={wood}
        brushedMetal={brushedMetal}
      />
      <ModernStudioSpeaker
        position={[2.02, 1.48, -0.78]}
        rotationY={-0.34}
        wood={wood}
        brushedMetal={brushedMetal}
      />

      <ArticulatedDeskLamp
        lampOn={lampOn}
        locked={interactionLocked}
        wood={wood}
        onToggleLamp={onToggleLamp}
        onHoverLabel={onHoverLabel}
      />

      <ArtisanCoffeeMug wood={wood} />
    </group>
  );
}