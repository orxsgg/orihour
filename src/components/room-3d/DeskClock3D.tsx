'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createWalnutWoodPbr, drawFlipClockFace } from './textures';

interface DeskClock3DProps {
  hourDecimal: number;
  isLiveTime: boolean;
  phaseLabel: string;
  onClickClock: () => void;
  onHoverLabel: (label: string | null) => void;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  s.closePath();
  return s;
}

const KNURL_ANGLES = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);

export default function DeskClock3D({
  hourDecimal,
  isLiveTime,
  phaseLabel,
  onClickClock,
  onHoverLabel,
}: DeskClock3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const wood = useMemo(() => createWalnutWoodPbr(), []);

  const { faceCanvas, faceTexture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    return { faceCanvas: canvas, faceTexture: tex };
  }, []);

  useEffect(() => () => faceTexture.dispose(), [faceTexture]);

  const roundedMinuteKey = Math.floor((((hourDecimal % 24) + 24) % 24) * 60);

  useEffect(() => {
    drawFlipClockFace(faceCanvas, hourDecimal, isLiveTime, phaseLabel);
    faceTexture.needsUpdate = true;
  }, [faceCanvas, faceTexture, roundedMinuteKey, isLiveTime, phaseLabel, hourDecimal]);

  const { cabinetGeo, bezelGeo } = useMemo(() => {
    const bodyShape = createRoundedRectShape(0.31, 0.168, 0.022);
    const cGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.108,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 5,
      curveSegments: 18,
    });
    cGeo.translate(0, 0, -0.054);

    const outerFrame = createRoundedRectShape(0.28, 0.144, 0.016);
    const innerHole = createRoundedRectShape(0.254, 0.122, 0.011);
    outerFrame.holes.push(innerHole);

    const bGeo = new THREE.ExtrudeGeometry(outerFrame, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.002,
      bevelSegments: 4,
      curveSegments: 16,
    });

    return { cabinetGeo: cGeo, bezelGeo: bGeo };
  }, []);

  useEffect(() => {
    return () => {
      cabinetGeo.dispose();
      bezelGeo.dispose();
    };
  }, [cabinetGeo, bezelGeo]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    const targetY = 1.48 + (hovered ? 0.008 : 0);
    groupRef.current.position.y += (targetY - groupRef.current.position.y) * dt * 10;
  });

  return (
    <group
      ref={groupRef}
      position={[-1.82, 1.48, 0.18]}
      rotation={[0, 0.36, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickClock();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHoverLabel('Flip Clock: Scrub Time of Day');
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHoverLabel(null);
      }}
    >
      {/* Turned Brushed-Brass Stabilizer Feet with Rubber Cushion Pads */}
      {[
        [-0.105, 0.009, 0.028],
        [0.105, 0.009, 0.028],
        [-0.105, 0.009, -0.032],
        [0.105, 0.009, -0.032],
      ].map(([fx, fy, fz], idx) => (
        <group key={idx} position={[fx, fy, fz]}>
          <mesh position={[0, -0.0075, 0]}>
            <cylinderGeometry args={[0.0135, 0.0145, 0.003, 18]} />
            <meshStandardMaterial color="#181412" roughness={0.9} />
          </mesh>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.011, 0.0138, 0.016, 18]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Subtle Ergonomic Upward-Tilted Walnut Chronometer Case */}
      <group position={[0, 0.106, 0]} rotation={[-0.1, 0, 0]}>
        {/* Sculpted Oil-Rubbed Walnut Wood Cabinet */}
        <mesh geometry={cabinetGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.0025}
            roughnessMap={wood.roughnessMap}
            color="#5B3823"
            roughness={0.48}
            clearcoat={0.28}
            clearcoatRoughness={0.34}
          />
        </mesh>

        {/* Matte Espresso Front Cavity Backer */}
        <mesh position={[0, 0, 0.063]}>
          <planeGeometry args={[0.274, 0.138]} />
          <meshStandardMaterial color="#150E09" roughness={0.68} />
        </mesh>

        {/* High-Definition Backlit Split-Flap Dial */}
        <mesh position={[0, 0, 0.0648]}>
          <planeGeometry args={[0.252, 0.121]} />
          <meshStandardMaterial
            map={faceTexture}
            roughness={0.32}
            metalness={0.04}
            emissive="#FFF1D6"
            emissiveMap={faceTexture}
            emissiveIntensity={0.64}
          />
        </mesh>

        {/* Physical 3D Stainless Split-Flap Drum Axle Bars & Brass Side Clips Inside Crystal */}
        {[-0.0615, 0.0615].map((wx, idx) => (
          <group key={idx} position={[wx, 0.0045, 0.066]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.0012, 0.0012, 0.104, 10]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.18} metalness={0.95} />
            </mesh>
            {[-0.052, 0.052].map((cx, cIdx) => (
              <mesh key={cIdx} position={[cx, 0, 0.0005]}>
                <boxGeometry args={[0.004, 0.012, 0.0025]} />
                <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Brushed-Brass Front Rim Bezel + 4 Miniature Corner Slotted Screws */}
        <mesh geometry={bezelGeo} position={[0, 0, 0.0625]} castShadow>
          <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
        </mesh>
        {[
          [-0.129, 0.061],
          [0.129, 0.061],
          [-0.129, -0.061],
          [0.129, -0.061],
        ].map(([sx, sy], idx) => (
          <mesh key={idx} position={[sx, sy, 0.0748]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0028, 0.0028, 0.0018, 12]} />
            <meshStandardMaterial color="#E5BE78" roughness={0.2} metalness={0.94} />
          </mesh>
        ))}

        {/* Anti-Reflective Optical Crystal Glass Lens */}
        <mesh position={[0, 0, 0.073]}>
          <planeGeometry args={[0.256, 0.124]} />
          <meshPhysicalMaterial
            color="#FFFDF9"
            transparent
            opacity={0.08}
            roughness={0.05}
            metalness={0.03}
            clearcoat={0.95}
            clearcoatRoughness={0.05}
            ior={1.5}
            depthWrite={false}
          />
        </mesh>

        {/* Top Brushed-Brass Snooze / Backlight Push Bar + Recessed Escutcheon */}
        <mesh position={[0, 0.091, -0.004]}>
          <boxGeometry args={[0.118, 0.004, 0.034]} />
          <meshStandardMaterial color="#23160E" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.096, -0.004]} castShadow>
          <boxGeometry args={[0.106, 0.011, 0.025]} />
          <meshStandardMaterial color="#DFB66C" roughness={0.22} metalness={0.92} />
        </mesh>

        {/* Right-Side Machined Knurled Brass Time-Scrubbing Crown Wheel */}
        <group position={[0.168, -0.004, 0.005]} rotation={[0, 0, Math.PI / 2]}>
          <mesh position={[0, 0.008, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.012, 16]} />
            <meshStandardMaterial color="#B58944" roughness={0.28} metalness={0.88} />
          </mesh>
          <mesh castShadow>
            <cylinderGeometry args={[0.0225, 0.024, 0.016, 28]} />
            <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
          </mesh>
          {/* Physical Axial Knurling Ridges Around Crown Circumference */}
          {KNURL_ANGLES.map((ang, idx) => (
            <mesh
              key={idx}
              position={[Math.cos(ang) * 0.023, 0, Math.sin(ang) * 0.023]}
              rotation={[0, -ang, 0]}
            >
              <boxGeometry args={[0.0016, 0.0145, 0.0022]} />
              <meshStandardMaterial color="#E5BE78" roughness={0.22} metalness={0.92} />
            </mesh>
          ))}
          <mesh position={[0, -0.0085, 0]}>
            <cylinderGeometry args={[0.0165, 0.0165, 0.0025, 24]} />
            <meshStandardMaterial color="#3B2314" roughness={0.48} />
          </mesh>
        </group>

        {/* Rear Inspection & Cooling Louver Plate */}
        <mesh position={[0, 0, -0.0635]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.22, 0.1]} />
          <meshStandardMaterial color="#231710" roughness={0.65} />
        </mesh>
      </group>
    </group>
  );
}
