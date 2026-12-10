'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VinylRecord } from '@/types/orihour';
import { createLeatherPbr, createNotepadTexture, createPageEdgeTexture } from './textures';

interface DeskNotepad3DProps {
  activeVinyl: VinylRecord | null;
  isPlaying: boolean;
  onFocusNotepad: () => void;
  onHoverLabel: (label: string | null) => void;
}

/**
 * Builds a gravity-draped satin silk bookmark ribbon with a classic swallowtail V-notch
 * that clears the rounded front bullnose molding of the desk cleanly without clipping.
 */
function buildNaturalRibbonGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.036, 0.0205, 0.24),
      new THREE.Vector3(0.042, 0.02, 0.265),
      new THREE.Vector3(0.05, 0.0145, 0.285),
      new THREE.Vector3(0.06, 0.004, 0.308),
      new THREE.Vector3(0.07, 0.0028, 0.342),
      new THREE.Vector3(0.076, 0.0025, 0.362),
      new THREE.Vector3(0.079, -0.0045, 0.379),
      new THREE.Vector3(0.08, -0.024, 0.391),
      new THREE.Vector3(0.08, -0.056, 0.393),
      new THREE.Vector3(0.078, -0.088, 0.392),
    ],
    false,
    'centripetal',
    0.5
  );

  const segments = 44;
  const halfWidth = 0.0115;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const p = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();

    const baseRight = new THREE.Vector3(1, 0, -0.06).normalize();
    const right = baseRight
      .clone()
      .addScaledVector(tan, -baseRight.dot(tan))
      .normalize();

    const leftPt = p.clone().addScaledVector(right, -halfWidth);
    const centerPt = p.clone();
    const rightPt = p.clone().addScaledVector(right, halfWidth);

    if (i === segments) {
      centerPt.addScaledVector(tan, -0.013);
    }

    positions.push(
      leftPt.x,
      leftPt.y,
      leftPt.z,
      centerPt.x,
      centerPt.y,
      centerPt.z,
      rightPt.x,
      rightPt.y,
      rightPt.z
    );
    uvs.push(0, u, 0.5, u, 1, u);

    if (i < segments) {
      const b = i * 3;
      const n = (i + 1) * 3;
      indices.push(b, n, b + 1);
      indices.push(b + 1, n, n + 1);
      indices.push(b + 1, n + 1, b + 2);
      indices.push(b + 2, n + 1, n + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organically arched archival top sheet that dips gently into the left binding spine,
 * crowns subtly over the page block, and settles flat toward the fore-edge.
 */
function buildArchedPageGeometry(width: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 24, 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + width * 0.5) / width;
    const gutterDip = -Math.exp(-u * 11.0) * 0.0024;
    const crown = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.0014;
    pos.setY(i, gutterDip + crown);
  }
  geo.computeVertexNormals();
  return geo;
}

export default function DeskNotepad3D({
  activeVinyl,
  isPlaying,
  onFocusNotepad,
  onHoverLabel,
}: DeskNotepad3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const pageTexture = useMemo(
    () => createNotepadTexture(activeVinyl, isPlaying),
    [activeVinyl, isPlaying]
  );

  useEffect(() => () => pageTexture.dispose(), [pageTexture]);

  const leather = useMemo(() => createLeatherPbr(), []);
  const pageEdgeTex = useMemo(() => createPageEdgeTexture(), []);

  const { coverGeo, ribbonGeo, topPageGeo, penNibGeo } = useMemo(() => {
    const w = 0.43;
    const h = 0.55;
    const r = 0.016;
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5 + r, -h * 0.5);
    shape.lineTo(w * 0.5 - r, -h * 0.5);
    shape.quadraticCurveTo(w * 0.5, -h * 0.5, w * 0.5, -h * 0.5 + r);
    shape.lineTo(w * 0.5, h * 0.5 - r);
    shape.quadraticCurveTo(w * 0.5, h * 0.5, w * 0.5 - r, h * 0.5);
    shape.lineTo(-w * 0.5 + 0.006, h * 0.5);
    shape.quadraticCurveTo(-w * 0.5, h * 0.5, -w * 0.5, h * 0.5 - 0.006);
    shape.lineTo(-w * 0.5, -h * 0.5 + 0.006);
    shape.quadraticCurveTo(-w * 0.5, -h * 0.5, -w * 0.5 + 0.006, -h * 0.5);
    shape.closePath();

    const cGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.0022,
      bevelSegments: 4,
      curveSegments: 14,
    });
    cGeo.rotateX(-Math.PI / 2);

    const nibShape = new THREE.Shape();
    nibShape.moveTo(-0.0038, 0);
    nibShape.lineTo(0.0038, 0);
    nibShape.lineTo(0.0046, 0.011);
    nibShape.lineTo(0.0005, 0.031);
    nibShape.lineTo(-0.0005, 0.031);
    nibShape.lineTo(-0.0046, 0.011);
    nibShape.closePath();
    const nGeo = new THREE.ExtrudeGeometry(nibShape, {
      depth: 0.0008,
      bevelEnabled: false,
    });
    nGeo.rotateX(-Math.PI / 2);

    return {
      coverGeo: cGeo,
      ribbonGeo: buildNaturalRibbonGeometry(),
      topPageGeo: buildArchedPageGeometry(0.394, 0.514),
      penNibGeo: nGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      coverGeo.dispose();
      ribbonGeo.dispose();
      topPageGeo.dispose();
      penNibGeo.dispose();
    };
  }, [coverGeo, ribbonGeo, topPageGeo, penNibGeo]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    const targetY = 1.48 + (hovered ? 0.007 : 0);
    groupRef.current.position.y += (targetY - groupRef.current.position.y) * dt * 10;
  });

  return (
    <group
      ref={groupRef}
      position={[1.18, 1.48, 0.04]}
      rotation={[0, -0.14, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onFocusNotepad();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHoverLabel(
          activeVinyl
            ? 'Listening Journal: Zoom & Read Liner Notes'
            : 'Listening Journal: Standby (Empty Platter)'
        );
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHoverLabel(null);
      }}
    >
      {/* Hardcover Deep Burgundy Fine-Grain Leather Back Board */}
      <mesh geometry={coverGeo} position={[0, 0.0022, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          map={leather.map}
          bumpMap={leather.bumpMap}
          bumpScale={0.0014}
          roughnessMap={leather.roughnessMap}
          color="#5C1826"
          roughness={0.56}
          clearcoat={0.16}
          clearcoatRoughness={0.42}
        />
      </mesh>

      {/* Rounded Leather Book Spine with Raised Binding Hubs & Antique Brass Bands */}
      <mesh position={[-0.214, 0.017, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.017, 0.017, 0.548, 18]} />
        <meshPhysicalMaterial
          map={leather.map}
          bumpMap={leather.bumpMap}
          bumpScale={0.0013}
          roughnessMap={leather.roughnessMap}
          color="#4E1420"
          roughness={0.54}
          clearcoat={0.18}
        />
      </mesh>
      {[-0.2, -0.07, 0.07, 0.2].map((bz, idx) => (
        <mesh key={idx} position={[-0.214, 0.017, bz]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.009, 18]} />
          <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
        </mesh>
      ))}

      {/* Lower Half of Stacked Cream Archival Page Block */}
      <mesh position={[0.004, 0.0155, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.398, 0.009, 0.518]} />
        <meshStandardMaterial
          map={pageEdgeTex}
          bumpMap={pageEdgeTex}
          bumpScale={0.0008}
          color="#E4D9C6"
          roughness={0.9}
        />
      </mesh>

      {/* Upper Half of Stacked Cream Archival Page Block */}
      <mesh position={[0.004, 0.0255, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.398, 0.009, 0.518]} />
        <meshStandardMaterial
          map={pageEdgeTex}
          bumpMap={pageEdgeTex}
          bumpScale={0.0008}
          color="#ECE3D2"
          roughness={0.88}
        />
      </mesh>

      {/* Subtle Secondary Offset Sheet Layer */}
      <mesh position={[0.006, 0.0303, 0.001]} rotation={[0, 0.004, 0]} receiveShadow>
        <boxGeometry args={[0.396, 0.0014, 0.516]} />
        <meshStandardMaterial color="#F1E9DA" roughness={0.9} />
      </mesh>

      {/* Organically Arched Top Printed Archival Stationery Page */}
      <mesh geometry={topPageGeo} position={[0.005, 0.0315, 0]} receiveShadow>
        <meshStandardMaterial
          map={pageTexture}
          roughness={0.84}
          metalness={0.0}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Gravity-Draped Woven Burgundy Silk Ribbon Bookmark Clearing the Desk Bullnose */}
      <mesh geometry={ribbonGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#7C1E30"
          roughness={0.44}
          metalness={0.06}
          clearcoat={0.22}
          clearcoatRoughness={0.38}
          sheen={0.65}
          sheenRoughness={0.35}
          sheenColor="#D46A7E"
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Mitred Folded Brass Corner Protectors + Micro Rivets */}
      {[
        [0.206, 0.264],
        [0.206, -0.264],
      ].map(([cx, cz], idx) => (
        <group key={idx} position={[cx, 0.007, cz]}>
          <mesh>
            <boxGeometry args={[0.024, 0.0135, 0.024]} />
            <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
          </mesh>
          <mesh position={[-0.004, 0.0072, cz > 0 ? -0.004 : 0.004]}>
            <cylinderGeometry args={[0.0018, 0.0018, 0.001, 10]} />
            <meshStandardMaterial color="#E6C27A" roughness={0.2} metalness={0.94} />
          </mesh>
        </group>
      ))}

      {/* Luxury Urushi Burgundy-Lacquer & 18k-Gold Fountain Pen */}
      <group position={[0.275, 0.011, 0.04]} rotation={[0, 0.16, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0086, 0.0074, 0.246, 20]} />
          <meshPhysicalMaterial
            color="#5A1523"
            roughness={0.16}
            metalness={0.12}
            clearcoat={0.92}
            clearcoatRoughness={0.08}
          />
        </mesh>
        <mesh position={[0, 0, 0.124]}>
          <sphereGeometry args={[0.0074, 16, 16]} />
          <meshPhysicalMaterial color="#5A1523" roughness={0.16} clearcoat={0.92} />
        </mesh>
        <mesh position={[0, 0, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0052, 0.0052, 0.005, 14]} />
          <meshStandardMaterial color="#DFBA74" roughness={0.2} metalness={0.94} />
        </mesh>

        {[-0.031, -0.024, -0.018].map((rz, rIdx) => (
          <mesh key={rIdx} position={[0, 0, rz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry
              args={[0.0091, 0.0091, rIdx === 1 ? 0.0065 : 0.0022, 20]}
            />
            <meshStandardMaterial color="#E0B86E" roughness={0.18} metalness={0.94} />
          </mesh>
        ))}

        <mesh position={[0, 0, -0.138]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0054, 0.008, 0.032, 16]} />
          <meshPhysicalMaterial color="#181514" roughness={0.28} clearcoat={0.6} />
        </mesh>
        <mesh position={[0, 0, -0.155]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0053, 0.0056, 0.003, 16]} />
          <meshStandardMaterial color="#E0B86E" roughness={0.2} metalness={0.94} />
        </mesh>

        <mesh geometry={penNibGeo} position={[0, 0.0012, -0.155]} castShadow>
          <meshStandardMaterial color="#E8C57B" roughness={0.16} metalness={0.96} />
        </mesh>
        <mesh position={[0, -0.0008, -0.166]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.0038, 0.022, 10]} />
          <meshStandardMaterial color="#151312" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.0022, -0.168]}>
          <cylinderGeometry args={[0.0008, 0.0008, 0.0005, 8]} />
          <meshBasicMaterial color="#181310" />
        </mesh>

        <mesh position={[0.0085, 0.0035, 0.114]}>
          <boxGeometry args={[0.004, 0.003, 0.006]} />
          <meshStandardMaterial color="#E0B86E" roughness={0.2} metalness={0.94} />
        </mesh>
        <mesh position={[0.0102, 0.0038, 0.068]}>
          <boxGeometry args={[0.002, 0.0026, 0.092]} />
          <meshStandardMaterial color="#E0B86E" roughness={0.2} metalness={0.94} />
        </mesh>
        <mesh position={[0.0096, 0.0038, 0.021]}>
          <sphereGeometry args={[0.0024, 10, 10]} />
          <meshStandardMaterial color="#E8C57B" roughness={0.18} metalness={0.95} />
        </mesh>
      </group>
    </group>
  );
}