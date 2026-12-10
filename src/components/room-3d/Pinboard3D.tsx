'use client';

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GuestbookPostcard, MAX_PINBOARD_VISIBLE } from '@/types/orihour';
import { createCorkboardTexture, createPostcardTexture, createWalnutWoodPbr } from './textures';

interface Pinboard3DProps {
  postcards?: GuestbookPostcard[];
  onClickPinboard?: () => void;
  onHoverLabel: (label: string | null) => void;
}

const CARD_SLOTS: { pos: [number, number, number]; tilt: number; curl: number }[] = [
  { pos: [-0.54, 0.24, 0.032], tilt: 0.045, curl: 1.0 },
  { pos: [0.0, 0.25, 0.033], tilt: -0.025, curl: 0.85 },
  { pos: [0.54, 0.23, 0.032], tilt: 0.035, curl: 1.1 },
  { pos: [-0.52, -0.24, 0.033], tilt: -0.04, curl: 0.95 },
  { pos: [0.02, -0.25, 0.032], tilt: 0.03, curl: 1.05 },
  { pos: [0.53, -0.24, 0.033], tilt: -0.035, curl: 0.9 },
];

function buildCurledPostcardGeo(w: number, h: number, curlFactor: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / (w * 0.5); // -1..1
    const ny = pos.getY(i) / (h * 0.5); // -1 (bottom) .. +1 (top where pinned)
    // Pinned flush near top center; lower corners gently lift off the corkboard under natural paper curl
    const distFromTop = Math.max(0, (0.85 - ny) * 0.54);
    const cornerFlare = 0.45 + 0.55 * nx * nx;
    const zLift = Math.pow(distFromTop, 1.85) * cornerFlare * 0.011 * curlFactor;
    pos.setZ(i, zLift);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildPushpinHeadGeometry(): THREE.BufferGeometry {
  // Classic hourglass / waisted pushpin cap profile rotated along +Z (after rotateX(PI/2))
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0125, 0.0),
    new THREE.Vector2(0.013, 0.0025),
    new THREE.Vector2(0.0072, 0.0065),
    new THREE.Vector2(0.0068, 0.0125),
    new THREE.Vector2(0.0108, 0.0175),
    new THREE.Vector2(0.0102, 0.0205),
    new THREE.Vector2(0.0, 0.0212),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function PinnedPostcardMesh({
  postcard,
  slot,
  pushpinGeo,
}: {
  postcard: GuestbookPostcard;
  slot: { pos: [number, number, number]; tilt: number; curl: number };
  pushpinGeo: THREE.BufferGeometry;
}) {
  const cardTexture = useMemo(() => createPostcardTexture(postcard), [postcard]);
  const cardGeo = useMemo(() => buildCurledPostcardGeo(0.475, 0.335, slot.curl), [slot.curl]);

  useEffect(() => {
    return () => {
      cardTexture.dispose();
      cardGeo.dispose();
    };
  }, [cardTexture, cardGeo]);

  const pinColor =
    postcard.pinColor && postcard.pinColor.toUpperCase() !== '#D94E28'
      ? postcard.pinColor
      : '#6E1D2C';

  return (
    <group position={slot.pos} rotation={[0, 0, slot.tilt]}>
      {/* Backing Paper Shadow Thickness */}
      <mesh geometry={cardGeo} position={[0, 0, -0.0012]} castShadow receiveShadow>
        <meshStandardMaterial color="#E6DAC4" roughness={0.88} side={THREE.DoubleSide} />
      </mesh>
      {/* Curled Heavy-Cotton Postcard Print */}
      <mesh geometry={cardGeo} position={[0, 0, 0.0004]} castShadow receiveShadow>
        <meshStandardMaterial
          map={cardTexture}
          roughness={0.78}
          metalness={0.0}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Sculpted 3D Hourglass Pushpin Cap + Stainless Steel Needle Piercing Cork */}
      <group position={[0, 0.135, 0.001]} rotation={[-0.08, 0.04, 0]}>
        <mesh position={[0, 0, -0.004]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0018, 0.0012, 0.014, 10]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.16} />
        </mesh>
        <mesh geometry={pushpinGeo} castShadow>
          <meshPhysicalMaterial
            color={pinColor}
            roughness={0.24}
            metalness={0.08}
            clearcoat={0.75}
            clearcoatRoughness={0.14}
          />
        </mesh>
      </group>
    </group>
  );
}

export default function Pinboard3D({
  postcards = [],
  onClickPinboard,
  onHoverLabel,
}: Pinboard3DProps) {
  const cork = useMemo(() => createCorkboardTexture(), []);
  const wood = useMemo(() => createWalnutWoodPbr(), []);
  const pushpinGeo = useMemo(() => buildPushpinHeadGeometry(), []);

  useEffect(() => () => pushpinGeo.dispose(), [pushpinGeo]);

  const visiblePostcards = Array.isArray(postcards)
    ? postcards.slice(0, Math.min(CARD_SLOTS.length, MAX_PINBOARD_VISIBLE))
    : [];

  return (
    <group
      position={[3.62, 2.34, 0.95]}
      rotation={[0, -Math.PI / 2, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickPinboard?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverLabel('Visitor Pinboard: View & Pin Song Postcards');
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
        onHoverLabel(null);
      }}
    >
      {/* Pressed Natural Granular Cork Sheet */}
      <mesh position={[0, 0, 0.012]} receiveShadow castShadow>
        <boxGeometry args={[1.76, 1.12, 0.024]} />
        <meshStandardMaterial
          map={cork.map}
          bumpMap={cork.bumpMap}
          bumpScale={0.014}
          roughnessMap={cork.roughnessMap}
          roughness={0.92}
        />
      </mesh>

      {/* Inner Brass Rabbet Fillet Framing the Cork */}
      <mesh position={[0, 0.556, 0.025]}>
        <boxGeometry args={[1.765, 0.008, 0.006]} />
        <meshStandardMaterial color="#B58944" roughness={0.3} metalness={0.86} />
      </mesh>
      <mesh position={[0, -0.556, 0.025]}>
        <boxGeometry args={[1.765, 0.008, 0.006]} />
        <meshStandardMaterial color="#B58944" roughness={0.3} metalness={0.86} />
      </mesh>

      {/* 4-Piece Mitered Solid-Walnut Outer Frame */}
      <mesh position={[0, 0.59, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[1.88, 0.062, 0.052]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0025}
          roughness={0.46}
          clearcoat={0.26}
        />
      </mesh>
      <mesh position={[0, -0.59, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[1.88, 0.062, 0.052]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0025}
          roughness={0.46}
          clearcoat={0.26}
        />
      </mesh>
      <mesh position={[-0.91, 0, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[0.062, 1.12, 0.052]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0025}
          roughness={0.46}
          clearcoat={0.26}
        />
      </mesh>
      <mesh position={[0.91, 0, 0.024]} castShadow receiveShadow>
        <boxGeometry args={[0.062, 1.12, 0.052]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0025}
          roughness={0.46}
          clearcoat={0.26}
        />
      </mesh>

      {/* Brushed-Brass Corner Reinforcement Plates + Dome-Head Brass Rivets */}
      {[
        [-0.91, 0.59],
        [0.91, 0.59],
        [-0.91, -0.59],
        [0.91, -0.59],
      ].map(([cx, cy], idx) => (
        <group key={idx} position={[cx, cy, 0.051]}>
          <mesh>
            <boxGeometry args={[0.058, 0.058, 0.005]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          {[
            [-0.018, 0.018],
            [0.018, -0.018],
          ].map(([rx, ry], rIdx) => (
            <mesh key={rIdx} position={[rx, ry, 0.003]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.0032, 0.0032, 0.002, 10]} />
              <meshStandardMaterial color="#E6C27A" roughness={0.18} metalness={0.94} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Top Centered Brushed-Brass Guestbook Plaque + Twin Mounting Screws */}
      <group position={[0, 0.59, 0.051]}>
        <mesh>
          <boxGeometry args={[0.44, 0.038, 0.007]} />
          <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
        </mesh>
        {[-0.195, 0.195].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0035, 0.0035, 0.002, 12]} />
            <meshStandardMaterial color="#E8C680" roughness={0.18} metalness={0.95} />
          </mesh>
        ))}
      </group>

      {visiblePostcards.map((pc, idx) => (
        <PinnedPostcardMesh
          key={pc.id}
          postcard={pc}
          slot={CARD_SLOTS[idx]}
          pushpinGeo={pushpinGeo}
        />
      ))}
    </group>
  );
}
