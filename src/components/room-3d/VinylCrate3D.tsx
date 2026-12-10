'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RACK_CAPACITY } from '@/data/mockVinyls';
import { VinylRecord } from '@/types/orihour';
import { createSleeveTexture, createWalnutWoodPbr, loadCorsImage } from './textures';

interface VinylCrate3DProps {
  vinyls: VinylRecord[];
  activeVinylId: string | null;
  isTransferring?: boolean;
  canShiftRack?: boolean;
  returningVinylId?: string | null;
  returnSlotTargetRef?: React.MutableRefObject<THREE.Vector3>;
  onSelectVinyl: (vinyl: VinylRecord, worldOrigin: THREE.Vector3) => void;
  onHoverLabel: (label: string | null) => void;
}

const CRATE_POS_X = -1.04;
const CRATE_POS_Y = 1.48;
const CRATE_POS_Z = -0.36;
const CRATE_ROT_Y = 0.16;
const SLEEVE_BASE_Y = 0.335;

function computeSlotStartZ(count: number): { spacing: number; startZ: number } {
  const spacing = count > 1 ? Math.min(0.095, 0.48 / (count - 1)) : 0;
  const startZ = -((count - 1) * spacing) * 0.5;
  return { spacing, startZ };
}

function buildRackIdsFromSlots(
  vinyls: VinylRecord[],
  activeVinylId: string | null
): string[] {
  const assigned = vinyls
    .filter(
      (v) =>
        v.id !== activeVinylId &&
        typeof v.rackSlot === 'number' &&
        v.rackSlot >= 1 &&
        v.rackSlot <= RACK_CAPACITY
    )
    .sort((a, b) => (b.rackSlot ?? 99) - (a.rackSlot ?? 99));

  return assigned.slice(0, RACK_CAPACITY).map((v) => v.id);
}

function RackSleeveItem({
  vinyl,
  baseZ,
  hidden,
  disabled,
  onSelect,
  onHoverLabel,
}: {
  vinyl: VinylRecord;
  baseZ: number;
  hidden: boolean;
  disabled: boolean;
  onSelect: (vinyl: VinylRecord, worldOrigin: THREE.Vector3) => void;
  onHoverLabel: (label: string | null) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const initializedRef = useRef(false);
  const targetZRef = useRef(baseZ);
  targetZRef.current = baseZ;

  const [hovered, setHovered] = useState(false);
  const [coverImg, setCoverImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let mounted = true;
    const url = vinyl.coverUrl?.trim();
    if (!url) {
      setCoverImg(null);
      return;
    }
    loadCorsImage(url).then((img) => {
      if (mounted) setCoverImg(img);
    });
    return () => {
      mounted = false;
    };
  }, [vinyl.coverUrl]);

  const texture = useMemo(
    () => createSleeveTexture(vinyl, coverImg),
    [vinyl, coverImg]
  );

  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    if (disabled || hidden) {
      setHovered(false);
    }
  }, [disabled, hidden]);

  // Snap ONLY on initial mount or while hidden (so visible rack sleeves glide smoothly when baseZ shifts)
  useLayoutEffect(() => {
    if (!meshRef.current) return;
    if (!initializedRef.current || hidden) {
      meshRef.current.position.set(0, SLEEVE_BASE_Y, baseZ);
      initializedRef.current = true;
    }
  }, [hidden, baseZ]);

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    if (hidden) {
      meshRef.current.position.set(0, SLEEVE_BASE_Y, targetZRef.current);
      return;
    }
    const dt = Math.min(delta, 0.05);
    const targetY = SLEEVE_BASE_Y + (hovered && !disabled ? 0.13 : 0);
    const yAlpha = 1 - Math.exp(-10 * dt);
    const zAlpha = 1 - Math.exp(-7.5 * dt);
    meshRef.current.position.y += (targetY - meshRef.current.position.y) * yAlpha;
    meshRef.current.position.z += (targetZRef.current - meshRef.current.position.z) * zAlpha;
  });

  return (
    <mesh
      ref={meshRef}
      visible={!hidden}
      rotation={[-0.08, 0, 0]}
      castShadow
      receiveShadow
      onClick={(e) => {
        if (hidden || disabled) return;
        e.stopPropagation();
        const origin = new THREE.Vector3();
        if (meshRef.current) {
          meshRef.current.getWorldPosition(origin);
        }
        onSelect(vinyl, origin);
      }}
      onPointerOver={(e) => {
        if (hidden || disabled) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHoverLabel(`▶ Spin Vinyl: ${vinyl.title} - ${vinyl.artist}`);
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHoverLabel(null);
      }}
    >
      <boxGeometry args={[0.6, 0.6, 0.015]} />
      <meshPhysicalMaterial
        map={texture}
        roughness={0.42}
        metalness={0.03}
        clearcoat={0.2}
        clearcoatRoughness={0.36}
      />
      <mesh position={[0.299, 0, 0]}>
        <boxGeometry args={[0.005, 0.576, 0.0105]} />
        <meshStandardMaterial color="#EFE7D6" roughness={0.86} />
      </mesh>
      <mesh position={[0.048, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry
          args={[0.258, 0.258, 0.0036, 36, 1, false, Math.PI * 0.36, Math.PI * 0.28]}
        />
        <meshStandardMaterial color="#0D0F14" roughness={0.24} metalness={0.18} />
      </mesh>
    </mesh>
  );
}

export default function VinylCrate3D({
  vinyls,
  activeVinylId,
  isTransferring = false,
  canShiftRack = false,
  returningVinylId = null,
  returnSlotTargetRef,
  onSelectVinyl,
  onHoverLabel,
}: VinylCrate3DProps) {
  const wood = useMemo(() => createWalnutWoodPbr(), []);
  const prevActiveRef = useRef<string | null>(activeVinylId);

  const sideHoopGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0.032, 0.292),
        new THREE.Vector3(0, 0.255, 0.292),
        new THREE.Vector3(0, 0.285, 0.268),
        new THREE.Vector3(0, 0.392, -0.268),
        new THREE.Vector3(0, 0.372, -0.294),
        new THREE.Vector3(0, 0.032, -0.294),
      ],
      false,
      'centripetal',
      0.25
    );
    return new THREE.TubeGeometry(curve, 36, 0.008, 12, false);
  }, []);

  useEffect(() => () => sideHoopGeo.dispose(), [sideHoopGeo]);

  const rackSignature = useMemo(
    () => vinyls.map((v) => `${v.id}:${v.rackSlot ?? ''}`).join('|'),
    [vinyls]
  );
  const lastSignatureRef = useRef<string>(rackSignature);

  const [rackIds, setRackIds] = useState<string[]>(() =>
    buildRackIdsFromSlots(vinyls, activeVinylId)
  );

  useEffect(() => {
    if (lastSignatureRef.current !== rackSignature) {
      lastSignatureRef.current = rackSignature;
      prevActiveRef.current = activeVinylId;
      setRackIds(buildRackIdsFromSlots(vinyls, activeVinylId));
      return;
    }

    if (isTransferring && !canShiftRack) return;

    const validIds = new Set(vinyls.map((v) => v.id));
    const prevActive = prevActiveRef.current;

    setRackIds((current) => {
      const remaining = current.filter((id) => validIds.has(id) && id !== activeVinylId);
      const next = [...remaining];

      if (
        prevActive &&
        prevActive !== activeVinylId &&
        validIds.has(prevActive) &&
        !next.includes(prevActive)
      ) {
        if (next.length >= RACK_CAPACITY) {
          next.shift();
        }
        next.unshift(prevActive);
      }

      return next.slice(0, RACK_CAPACITY);
    });

    prevActiveRef.current = activeVinylId;
  }, [activeVinylId, vinyls, rackSignature, isTransferring, canShiftRack]);

  const rackVinyls = useMemo(() => {
    const map = new Map(vinyls.map((v) => [v.id, v]));
    return rackIds.map((id) => map.get(id)).filter((v): v is VinylRecord => Boolean(v));
  }, [rackIds, vinyls]);

  const count = rackVinyls.length;
  const { spacing, startZ } = computeSlotStartZ(count);

  useLayoutEffect(() => {
    if (!returnSlotTargetRef) return;

    let projectedCount = count;
    if (isTransferring && !canShiftRack && returningVinylId) {
      const activeWasInRack = activeVinylId ? rackIds.includes(activeVinylId) : false;
      const returningAlreadyInRack = rackIds.includes(returningVinylId);
      let nextLen = rackIds.length - (activeWasInRack ? 1 : 0);
      if (!returningAlreadyInRack) {
        nextLen = Math.min(RACK_CAPACITY, nextLen + 1);
      }
      projectedCount = Math.max(1, nextLen);
    }

    const { startZ: targetLocalZ } = computeSlotStartZ(projectedCount);
    const wx = CRATE_POS_X + targetLocalZ * Math.sin(CRATE_ROT_Y);
    const wy = CRATE_POS_Y + SLEEVE_BASE_Y;
    const wz = CRATE_POS_Z + targetLocalZ * Math.cos(CRATE_ROT_Y);

    returnSlotTargetRef.current.set(wx, wy, wz);
  }, [
    count,
    rackIds,
    activeVinylId,
    returningVinylId,
    isTransferring,
    canShiftRack,
    returnSlotTargetRef,
  ]);

  return (
    <group position={[CRATE_POS_X, CRATE_POS_Y, CRATE_POS_Z]} rotation={[0, CRATE_ROT_Y, 0]}>
      {/* Brass Isolation Feet Underneath Walnut Plinth */}
      {[
        [-0.28, 0.003, -0.26],
        [0.28, 0.003, -0.26],
        [-0.28, 0.003, 0.26],
        [0.28, 0.003, 0.26],
      ].map(([fx, fy, fz], idx) => (
        <mesh key={idx} position={[fx, fy, fz]}>
          <cylinderGeometry args={[0.022, 0.024, 0.006, 16]} />
          <meshStandardMaterial color="#C89B54" roughness={0.28} metalness={0.88} />
        </mesh>
      ))}

      {/* Handcrafted Solid Walnut Base Platform */}
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.668, 0.028, 0.648]} />
        <meshPhysicalMaterial
          map={wood.map}
          bumpMap={wood.bumpMap}
          bumpScale={0.0035}
          roughnessMap={wood.roughnessMap}
          roughness={0.44}
          clearcoat={0.26}
          clearcoatRoughness={0.36}
        />
      </mesh>
      <mesh position={[0, 0.0346, 0]} receiveShadow>
        <boxGeometry args={[0.56, 0.002, 0.56]} />
        <meshStandardMaterial color="#2C1D15" roughness={0.94} />
      </mesh>
      {[-0.2, -0.1, 0, 0.1, 0.2].map((gz, idx) => (
        <mesh key={idx} position={[0, 0.036, gz]}>
          <boxGeometry args={[0.54, 0.0022, 0.006]} />
          <meshStandardMaterial color="#42291A" roughness={0.62} />
        </mesh>
      ))}

      {/* Continuous Bent Matte-Steel Side Frame Hoops + Machined Brass Base Ferrules */}
      {[-0.326, 0.326].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh geometry={sideHoopGeo} castShadow>
            <meshStandardMaterial color="#191C23" roughness={0.3} metalness={0.86} />
          </mesh>
          <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.006, 0.006, 0.585, 12]} />
            <meshStandardMaterial color="#191C23" roughness={0.3} metalness={0.86} />
          </mesh>
          {[0.292, -0.294].map((fz, fIdx) => (
            <mesh key={fIdx} position={[0, 0.041, fz]}>
              <cylinderGeometry args={[0.0125, 0.014, 0.015, 16]} />
              <meshStandardMaterial color="#C89B54" roughness={0.24} metalness={0.9} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Rear Welded Steel Crossbars */}
      <mesh position={[0, 0.382, -0.294]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.0078, 0.0078, 0.652, 12]} />
        <meshStandardMaterial color="#191C23" roughness={0.3} metalness={0.86} />
      </mesh>
      <mesh position={[0, 0.195, -0.294]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0065, 0.0065, 0.652, 12]} />
        <meshStandardMaterial color="#191C23" roughness={0.3} metalness={0.86} />
      </mesh>

      {/* Brushed Brass Lower Retainer Channel + Beveled Tempered Glass Front Guard */}
      <mesh position={[0, 0.041, 0.308]} castShadow>
        <boxGeometry args={[0.642, 0.014, 0.015]} />
        <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
      </mesh>
      <mesh position={[0, 0.14, 0.308]}>
        <boxGeometry args={[0.635, 0.19, 0.009]} />
        <meshPhysicalMaterial
          color="#F3FAF8"
          transparent
          opacity={0.18}
          roughness={0.05}
          metalness={0.02}
          clearcoat={1.0}
          clearcoatRoughness={0.05}
          ior={1.51}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.2355, 0.308]}>
        <boxGeometry args={[0.635, 0.0022, 0.009]} />
        <meshBasicMaterial color="#D8F3EC" transparent opacity={0.45} />
      </mesh>
      {[-0.275, 0.275].map((bx, idx) => (
        <mesh key={idx} position={[bx, 0.205, 0.313]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.008, 16]} />
          <meshStandardMaterial color="#D4AA63" roughness={0.22} metalness={0.92} />
        </mesh>
      ))}

      {/* Smoothly Gliding Ordered Vinyl Sleeves */}
      {rackVinyls.map((vinyl, idx) => (
        <RackSleeveItem
          key={vinyl.id}
          vinyl={vinyl}
          baseZ={startZ + idx * spacing}
          hidden={vinyl.id === returningVinylId || (isTransferring && vinyl.id === activeVinylId)}
          disabled={isTransferring}
          onSelect={onSelectVinyl}
          onHoverLabel={onHoverLabel}
        />
      ))}
    </group>
  );
}