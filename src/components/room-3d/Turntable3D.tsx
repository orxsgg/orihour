'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VinylRecord } from '@/types/orihour';
import {
  createBrushedMetalPbr,
  createSleeveTexture,
  createVinylDiscTexture,
  createVinylGrooveBumpMap,
  createWalnutWoodPbr,
  loadCorsImage,
} from './textures';

interface Turntable3DProps {
  activeVinyl: VinylRecord | null;
  previousVinyl: VinylRecord | null;
  isPlaying: boolean;
  isTransferring: boolean;
  transferOrigin: THREE.Vector3;
  returnSlotTargetRef?: React.MutableRefObject<THREE.Vector3>;
  onRackCleared: () => void;
  onTransferComplete: () => void;
  onTogglePlay: () => void;
  onOpenLinerNotes: () => void;
  onHoverLabel: (label: string | null) => void;
}

const NO_RAYCAST = () => {};

// Matches the exact resting vinyl peek inside VinylCrate3D (0.048 offset, 0.258 effective radius)
const PEEK_OFFSET_X = 0.048;
const PEEK_DISC_SCALE = 0.84;
const SLIDE_OUT_OFFSET_X = 0.64;

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function easeOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

let cachedStrobeRimTex: THREE.CanvasTexture | null = null;
function getPlatterStrobeTexture(): THREE.CanvasTexture {
  if (cachedStrobeRimTex) return cachedStrobeRimTex;

  const w = 1024;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#D4DCE6');
  grad.addColorStop(0.16, '#232730');
  grad.addColorStop(0.84, '#181B22');
  grad.addColorStop(1, '#AEB8C6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rows = [
    { y: 26, count: 128, r: 2.3 },
    { y: 40, count: 112, r: 2.8 },
    { y: 56, count: 96, r: 2.8 },
    { y: 70, count: 140, r: 2.1 },
  ];
  ctx.fillStyle = '#E6ECF4';
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const x = ((i + 0.5) / row.count) * w;
      ctx.beginPath();
      ctx.arc(x, row.y, row.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  cachedStrobeRimTex = tex;
  return tex;
}

let cachedPitchScaleTex: THREE.CanvasTexture | null = null;
function getPitchScaleTexture(): THREE.CanvasTexture {
  if (cachedPitchScaleTex) return cachedPitchScaleTex;

  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151820';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(216, 224, 236, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.fillStyle = '#060709';
  ctx.fillRect(w * 0.5 - 10, 32, 20, h - 64);

  for (let i = -8; i <= 8; i++) {
    const y = 44 + ((i + 8) / 16) * (h - 88);
    const major = i % 2 === 0;
    ctx.strokeStyle = i === 0 ? '#34D399' : 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 15, y);
    ctx.lineTo(w * 0.5 + (major ? 32 : 24), y);
    ctx.moveTo(w * 0.5 - 15, y);
    ctx.lineTo(w * 0.5 - (major ? 26 : 21), y);
    ctx.stroke();

    if (i % 4 === 0) {
      ctx.fillStyle = i === 0 ? '#6EE7B7' : '#CBD5E1';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lbl = i > 0 ? `+${i}` : `${i}`;
      ctx.fillText(lbl, w * 0.5 + 35, y);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedPitchScaleTex = tex;
  return tex;
}

function VinylDiscMesh({ texture }: { texture: THREE.CanvasTexture }) {
  const grooveBump = useMemo(() => createVinylGrooveBumpMap(), []);

  return (
    <group>
      {/* Bevelled 180g Audiophile Virgin Vinyl Edge */}
      <mesh>
        <cylinderGeometry args={[0.307, 0.308, 0.0075, 64]} />
        <meshPhysicalMaterial
          color="#090A0E"
          roughness={0.22}
          metalness={0.08}
          clearcoat={0.9}
          clearcoatRoughness={0.14}
        />
      </mesh>
      {/* Top Playing Surface with Concentric Micro-Groove Relief */}
      <mesh position={[0, 0.0042, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.307, 64]} />
        <meshPhysicalMaterial
          map={texture}
          bumpMap={grooveBump}
          bumpScale={0.0026}
          roughness={0.22}
          metalness={0.08}
          clearcoat={0.92}
          clearcoatRoughness={0.14}
          iridescence={0.16}
          iridescenceIOR={1.32}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      {/* Bottom B-Side Playing Surface */}
      <mesh position={[0, -0.0042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.307, 64]} />
        <meshPhysicalMaterial
          map={texture}
          bumpMap={grooveBump}
          bumpScale={0.0026}
          roughness={0.22}
          metalness={0.08}
          clearcoat={0.92}
          clearcoatRoughness={0.14}
          iridescence={0.16}
          iridescenceIOR={1.32}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    </group>
  );
}

export default function Turntable3D({
  activeVinyl,
  previousVinyl,
  isPlaying,
  isTransferring,
  transferOrigin,
  returnSlotTargetRef,
  onRackCleared,
  onTransferComplete,
  onTogglePlay,
  onOpenLinerNotes,
  onHoverLabel,
}: Turntable3DProps) {
  const spinningDiscRef = useRef<THREE.Group>(null);
  const spinningDiscVisualRef = useRef<THREE.Group>(null);
  const platterSpinRef = useRef<THREE.Group>(null);
  const dockedSleeveAnchorRef = useRef<THREE.Group>(null);
  const dockedSleeveRef = useRef<THREE.Mesh>(null);
  const tonearmYawRef = useRef<THREE.Group>(null);
  const tonearmPitchRef = useRef<THREE.Group>(null);

  const flyingSleeveRef = useRef<THREE.Group>(null);
  const flyingDiscRef = useRef<THREE.Group>(null);
  const returningSleeveRef = useRef<THREE.Group>(null);
  const returningDiscRef = useRef<THREE.Group>(null);

  const transferProgress = useRef(0);
  const rackClearedNotified = useRef(false);
  const transferCompletedRef = useRef(false);

  const [activeCoverImg, setActiveCoverImg] = useState<HTMLImageElement | null>(null);
  const [prevCoverImg, setPrevCoverImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let mounted = true;
    const url = activeVinyl?.coverUrl?.trim();
    if (!url) {
      setActiveCoverImg(null);
      return;
    }
    loadCorsImage(url).then((img) => {
      if (mounted) setActiveCoverImg(img);
    });
    return () => {
      mounted = false;
    };
  }, [activeVinyl?.coverUrl]);

  useEffect(() => {
    let mounted = true;
    const url = previousVinyl?.coverUrl?.trim();
    if (!url) {
      setPrevCoverImg(null);
      return;
    }
    loadCorsImage(url).then((img) => {
      if (mounted) setPrevCoverImg(img);
    });
    return () => {
      mounted = false;
    };
  }, [previousVinyl?.coverUrl]);

  const math = useMemo(
    () => ({
      endSleevePos: new THREE.Vector3(),
      endSleeveQuat: new THREE.Quaternion(),
      endDiscPos: new THREE.Vector3(),
      rackBackSlotPos: new THREE.Vector3(-1.04, 1.815, -0.36),
      rackBackAbovePos: new THREE.Vector3(-1.04, 2.56, -0.36),
      liftSleevePos: new THREE.Vector3(),
      // Staging positions kept strictly IN FRONT of and/or ABOVE the open acrylic lid (z ~ -0.76..-0.52, y <= 2.38)
      prepSleevePos: new THREE.Vector3(-0.38, 2.16, -0.14),
      standPullControl: new THREE.Vector3(1.14, 2.08, -0.34),
      standReceivePos: new THREE.Vector3(0.76, 2.16, -0.04),
      standLiftPos: new THREE.Vector3(0.52, 2.66, -0.14),
      standRightDir: new THREE.Vector3(),
      oldDiscEntryPos: new THREE.Vector3(),
      oldDiscLiftControl: new THREE.Vector3(0.58, 2.24, 0.16),
      returnArcControl: new THREE.Vector3(-0.28, 2.74, -0.22),
      prepRightDir: new THREE.Vector3(),
      newDiscStartPos: new THREE.Vector3(),
      newDiscOutPos: new THREE.Vector3(),
      newDiscAbovePlatterPos: new THREE.Vector3(),
      dockArcControl: new THREE.Vector3(0.68, 2.66, -0.18),
      startSleeveQuat: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.08, 0.16, 0, 'YXZ')
      ),
      prepSleeveQuat: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.05, 0.08, 0, 'YXZ')
      ),
      standReceiveQuat: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.05, -0.18, 0, 'YXZ')
      ),
      discAlignRot: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
      flatQuat: new THREE.Quaternion(),
      oldDiscUprightQuat: new THREE.Quaternion(),
      newDiscOutQuat: new THREE.Quaternion(),
      newDiscLandQuat: new THREE.Quaternion(),
      tempRightDir: new THREE.Vector3(),
      tempVecA: new THREE.Vector3(),
      tempVecB: new THREE.Vector3(),
      yAxis: new THREE.Vector3(0, 1, 0),
    }),
    []
  );

  const wood = useMemo(() => createWalnutWoodPbr(), []);
  const brushedMetal = useMemo(() => createBrushedMetalPbr(), []);
  const strobeTex = useMemo(() => getPlatterStrobeTexture(), []);
  const pitchScaleTex = useMemo(() => getPitchScaleTexture(), []);

  const discTexture = useMemo(
    () => (activeVinyl ? createVinylDiscTexture(activeVinyl) : null),
    [activeVinyl]
  );
  const sleeveTexture = useMemo(
    () => (activeVinyl ? createSleeveTexture(activeVinyl, activeCoverImg) : null),
    [activeVinyl, activeCoverImg]
  );
  const prevSleeveTexture = useMemo(
    () => (previousVinyl ? createSleeveTexture(previousVinyl, prevCoverImg) : null),
    [previousVinyl, prevCoverImg]
  );
  const prevDiscTexture = useMemo(
    () => (previousVinyl ? createVinylDiscTexture(previousVinyl) : null),
    [previousVinyl]
  );

  useEffect(() => () => discTexture?.dispose(), [discTexture]);
  useEffect(() => () => sleeveTexture?.dispose(), [sleeveTexture]);
  useEffect(() => () => prevSleeveTexture?.dispose(), [prevSleeveTexture]);
  useEffect(() => () => prevDiscTexture?.dispose(), [prevDiscTexture]);

  const { tonearmCurve, restPlacement, cueBarCurve } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.07),
      new THREE.Vector3(0, 0, 0.12),
      new THREE.Vector3(-0.035, 0, 0.26),
      new THREE.Vector3(-0.082, 0, 0.405),
    ]);

    const pt = curve.getPoint(0.64);
    const tan = curve.getTangent(0.64).normalize();
    const tubeCenterX = 0.34 + pt.x;
    const tubeCenterY = 0.261 + pt.y;
    const tubeCenterZ = -0.22 + pt.z;
    const cradleYaw = Math.atan2(tan.x, tan.z);

    const deckTopY = 0.173;
    const cradleBottomY = tubeCenterY - 0.0125;
    const postHeight = Math.max(0.02, cradleBottomY - deckTopY);

    const cueArc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.052, 0, 0.105),
      new THREE.Vector3(-0.024, 0.002, 0.118),
      new THREE.Vector3(0.008, 0, 0.114),
    ]);

    return {
      tonearmCurve: curve,
      cueBarCurve: cueArc,
      restPlacement: {
        x: tubeCenterX,
        y: tubeCenterY,
        z: tubeCenterZ,
        yaw: cradleYaw,
        postCenterY: deckTopY + postHeight * 0.5,
        postHeight,
      },
    };
  }, []);

  useLayoutEffect(() => {
    if (isTransferring && activeVinyl) {
      transferProgress.current = previousVinyl ? 0 : 0.24;
      rackClearedNotified.current = false;
      transferCompletedRef.current = false;

      const currentSpinY = spinningDiscRef.current ? spinningDiscRef.current.rotation.y : 0;
      math.flatQuat.setFromAxisAngle(math.yAxis, currentSpinY);

      if (spinningDiscVisualRef.current) spinningDiscVisualRef.current.visible = false;
      if (dockedSleeveRef.current) dockedSleeveRef.current.visible = false;

      if (flyingSleeveRef.current) {
        flyingSleeveRef.current.position.copy(transferOrigin);
        flyingSleeveRef.current.quaternion.copy(math.startSleeveQuat);
        flyingSleeveRef.current.visible = true;
      }
      if (flyingDiscRef.current) {
        // Keep the new vinyl disc immediately visible & realistically peeking out of its sleeve
        math.tempRightDir.set(1, 0, 0).applyQuaternion(math.startSleeveQuat).normalize();
        flyingDiscRef.current.position
          .copy(transferOrigin)
          .addScaledVector(math.tempRightDir, PEEK_OFFSET_X);
        flyingDiscRef.current.quaternion
          .copy(math.startSleeveQuat)
          .multiply(math.discAlignRot);
        flyingDiscRef.current.scale.setScalar(PEEK_DISC_SCALE);
        flyingDiscRef.current.visible = true;
      }
      if (returningSleeveRef.current && dockedSleeveAnchorRef.current && previousVinyl) {
        dockedSleeveAnchorRef.current.getWorldPosition(returningSleeveRef.current.position);
        dockedSleeveAnchorRef.current.getWorldQuaternion(returningSleeveRef.current.quaternion);
        returningSleeveRef.current.visible = true;
      }
      if (returningDiscRef.current && spinningDiscRef.current && previousVinyl) {
        spinningDiscRef.current.getWorldPosition(returningDiscRef.current.position);
        returningDiscRef.current.quaternion.copy(math.flatQuat);
        returningDiscRef.current.scale.setScalar(1.0);
        returningDiscRef.current.visible = true;
      }
    } else {
      const hasRecord = Boolean(activeVinyl);
      if (spinningDiscVisualRef.current) spinningDiscVisualRef.current.visible = hasRecord;
      if (dockedSleeveRef.current) dockedSleeveRef.current.visible = hasRecord;
      if (flyingDiscRef.current) flyingDiscRef.current.visible = false;
      if (returningDiscRef.current) returningDiscRef.current.visible = false;
      if (flyingSleeveRef.current) flyingSleeveRef.current.visible = false;
      if (returningSleeveRef.current) returningSleeveRef.current.visible = false;
    }
  }, [isTransferring, activeVinyl, previousVinyl, transferOrigin, math]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (
      isTransferring &&
      activeVinyl &&
      !transferCompletedRef.current &&
      flyingSleeveRef.current &&
      flyingDiscRef.current &&
      dockedSleeveAnchorRef.current &&
      spinningDiscRef.current
    ) {
      transferProgress.current += dt / 2.45;
      const t = Math.min(1, transferProgress.current);

      if (returnSlotTargetRef?.current) {
        math.rackBackSlotPos.copy(returnSlotTargetRef.current);
        math.rackBackAbovePos.set(
          returnSlotTargetRef.current.x,
          2.56,
          returnSlotTargetRef.current.z
        );
      }

      dockedSleeveAnchorRef.current.getWorldPosition(math.endSleevePos);
      dockedSleeveAnchorRef.current.getWorldQuaternion(math.endSleeveQuat);
      spinningDiscRef.current.getWorldPosition(math.endDiscPos);

      // Right-opening staging for old record (completely in front of the acrylic dust cover)
      math.standRightDir.set(1, 0, 0).applyQuaternion(math.standReceiveQuat).normalize();
      math.oldDiscEntryPos
        .copy(math.standReceivePos)
        .addScaledVector(math.standRightDir, SLIDE_OUT_OFFSET_X);
      math.oldDiscUprightQuat.copy(math.standReceiveQuat).multiply(math.discAlignRot);

      math.liftSleevePos.set(
        transferOrigin.x,
        Math.max(transferOrigin.y + 0.58, 2.48),
        transferOrigin.z
      );

      math.prepRightDir.set(1, 0, 0).applyQuaternion(math.prepSleeveQuat).normalize();
      math.newDiscStartPos
        .copy(math.prepSleevePos)
        .addScaledVector(math.prepRightDir, PEEK_OFFSET_X);
      math.newDiscOutPos
        .copy(math.prepSleevePos)
        .addScaledVector(math.prepRightDir, SLIDE_OUT_OFFSET_X);
      math.newDiscOutQuat.copy(math.prepSleeveQuat).multiply(math.discAlignRot);
      // Hover slightly forward & high above platter so tilting flat clears the open glass lid cleanly
      math.newDiscAbovePlatterPos.set(
        math.endDiscPos.x,
        math.endDiscPos.y + 0.34,
        math.endDiscPos.z + 0.14
      );

      if (t >= 0.45 && !rackClearedNotified.current) {
        rackClearedNotified.current = true;
        onRackCleared();
      }

      // ===== 1. RETURNING OLD VINYL & OLD SLEEVE (100% CLEAR OF GLASS LID) =====
      if (previousVinyl && returningSleeveRef.current && returningDiscRef.current) {
        if (t < 0.26) {
          // Move old sleeve smoothly forward-right from easel stand to receiving spot in front of lid
          const sleeveMoveU = smoothstep01(Math.min(1, t / 0.13));
          math.tempVecA.lerpVectors(math.endSleevePos, math.standPullControl, sleeveMoveU);
          math.tempVecB.lerpVectors(math.standPullControl, math.standReceivePos, sleeveMoveU);
          returningSleeveRef.current.position.lerpVectors(math.tempVecA, math.tempVecB, sleeveMoveU);
          returningSleeveRef.current.quaternion.slerpQuaternions(
            math.endSleeveQuat,
            math.standReceiveQuat,
            sleeveMoveU
          );

          returningDiscRef.current.visible = true;
          if (t < 0.14) {
            // Lift old disc forward & up off platter toward right-side sleeve opening (never touches lid)
            const u = smoothstep01(t / 0.14);
            math.tempVecA.lerpVectors(math.endDiscPos, math.oldDiscLiftControl, u);
            math.tempVecB.lerpVectors(math.oldDiscLiftControl, math.oldDiscEntryPos, u);
            returningDiscRef.current.position.lerpVectors(math.tempVecA, math.tempVecB, u);
            returningDiscRef.current.quaternion.slerpQuaternions(
              math.flatQuat,
              math.oldDiscUprightQuat,
              u
            );
            returningDiscRef.current.scale.setScalar(1.0);
          } else {
            // Slide old disc smoothly into the right jacket opening until resting at peeking offset
            const u = smoothstep01((t - 0.14) / 0.12);
            const curOffset = THREE.MathUtils.lerp(SLIDE_OUT_OFFSET_X, PEEK_OFFSET_X, u);
            returningDiscRef.current.position
              .copy(math.standReceivePos)
              .addScaledVector(math.standRightDir, curOffset);
            returningDiscRef.current.quaternion.copy(math.oldDiscUprightQuat);
            const scaleU = smoothstep01(Math.min(1, u / 0.55));
            returningDiscRef.current.scale.setScalar(
              THREE.MathUtils.lerp(1.0, PEEK_DISC_SCALE, scaleU)
            );
          }
        } else {
          // Carry old sleeve back to rack over & in front of the acrylic lid, keeping vinyl visibly peeking
          if (t < 0.4) {
            const u = smoothstep01((t - 0.26) / 0.14);
            returningSleeveRef.current.position.lerpVectors(
              math.standReceivePos,
              math.standLiftPos,
              u
            );
            returningSleeveRef.current.quaternion.copy(math.standReceiveQuat);
          } else if (t < 0.58) {
            const u = smoothstep01((t - 0.4) / 0.18);
            math.tempVecA.lerpVectors(math.standLiftPos, math.returnArcControl, u);
            math.tempVecB.lerpVectors(math.returnArcControl, math.rackBackAbovePos, u);
            returningSleeveRef.current.position.lerpVectors(math.tempVecA, math.tempVecB, u);
            returningSleeveRef.current.quaternion.slerpQuaternions(
              math.standReceiveQuat,
              math.startSleeveQuat,
              u
            );
          } else if (t < 0.72) {
            const u = easeOutCubic((t - 0.58) / 0.14);
            returningSleeveRef.current.position.lerpVectors(
              math.rackBackAbovePos,
              math.rackBackSlotPos,
              u
            );
            returningSleeveRef.current.quaternion.copy(math.startSleeveQuat);
          } else {
            returningSleeveRef.current.position.copy(math.rackBackSlotPos);
            returningSleeveRef.current.quaternion.copy(math.startSleeveQuat);
          }

          // Lock peeking vinyl inside returning sleeve for seamless handoff into the rack
          math.tempRightDir
            .set(1, 0, 0)
            .applyQuaternion(returningSleeveRef.current.quaternion)
            .normalize();
          returningDiscRef.current.visible = true;
          returningDiscRef.current.position
            .copy(returningSleeveRef.current.position)
            .addScaledVector(math.tempRightDir, PEEK_OFFSET_X);
          returningDiscRef.current.quaternion
            .copy(returningSleeveRef.current.quaternion)
            .multiply(math.discAlignRot);
          returningDiscRef.current.scale.setScalar(PEEK_DISC_SCALE);
        }
      }

      // ===== 2. NEW VINYL & NEW SLEEVE (CONTINUOUS PEEK -> SMOOTH SLIDE OUT -> CLEAR LID) =====
      if (t < 0.56) {
        if (t < 0.26) {
          flyingSleeveRef.current.position.copy(transferOrigin);
          flyingSleeveRef.current.quaternion.copy(math.startSleeveQuat);
        } else if (t < 0.42) {
          const u = smoothstep01((t - 0.26) / 0.16);
          flyingSleeveRef.current.position.lerpVectors(transferOrigin, math.liftSleevePos, u);
          flyingSleeveRef.current.quaternion.copy(math.startSleeveQuat);
        } else {
          const u = smoothstep01((t - 0.42) / 0.14);
          flyingSleeveRef.current.position.lerpVectors(math.liftSleevePos, math.prepSleevePos, u);
          flyingSleeveRef.current.quaternion.slerpQuaternions(
            math.startSleeveQuat,
            math.prepSleeveQuat,
            u
          );
        }

        // Keep new vinyl continuously visible & peeking realistically from the right jacket opening
        math.tempRightDir
          .set(1, 0, 0)
          .applyQuaternion(flyingSleeveRef.current.quaternion)
          .normalize();
        flyingDiscRef.current.visible = true;
        flyingDiscRef.current.position
          .copy(flyingSleeveRef.current.position)
          .addScaledVector(math.tempRightDir, PEEK_OFFSET_X);
        flyingDiscRef.current.quaternion
          .copy(flyingSleeveRef.current.quaternion)
          .multiply(math.discAlignRot);
        flyingDiscRef.current.scale.setScalar(PEEK_DISC_SCALE);
      } else if (t < 0.8) {
        flyingSleeveRef.current.position.copy(math.prepSleevePos);
        flyingSleeveRef.current.quaternion.copy(math.prepSleeveQuat);
        flyingDiscRef.current.visible = true;

        if (t < 0.68) {
          // Smoothly pull the already-peeking vinyl out from PEEK_OFFSET_X to SLIDE_OUT_OFFSET_X
          const u = smoothstep01((t - 0.56) / 0.12);
          const curOffset = THREE.MathUtils.lerp(PEEK_OFFSET_X, SLIDE_OUT_OFFSET_X, u);
          flyingDiscRef.current.position
            .copy(math.prepSleevePos)
            .addScaledVector(math.prepRightDir, curOffset);
          flyingDiscRef.current.quaternion.copy(math.newDiscOutQuat);
          const scaleU = smoothstep01(Math.max(0, (u - 0.42) / 0.58));
          flyingDiscRef.current.scale.setScalar(
            THREE.MathUtils.lerp(PEEK_DISC_SCALE, 1.0, scaleU)
          );
        } else {
          // Curve smoothly down onto platter while staying clear of the open dust cover
          const u = easeOutCubic((t - 0.68) / 0.12);
          math.tempVecA.lerpVectors(math.newDiscOutPos, math.newDiscAbovePlatterPos, u);
          math.tempVecB.lerpVectors(math.newDiscAbovePlatterPos, math.endDiscPos, u);
          flyingDiscRef.current.position.lerpVectors(math.tempVecA, math.tempVecB, u);

          math.newDiscLandQuat.setFromAxisAngle(math.yAxis, -u * Math.PI * 0.5);
          flyingDiscRef.current.quaternion.slerpQuaternions(
            math.newDiscOutQuat,
            math.newDiscLandQuat,
            smoothstep01(u * 1.2)
          );
          flyingDiscRef.current.scale.setScalar(1.0);
        }
      } else {
        // Disc sits flat on platter while empty sleeve arcs high & forward around glass lid to stand
        const u = smoothstep01((t - 0.8) / 0.2);

        flyingDiscRef.current.visible = true;
        flyingDiscRef.current.position.copy(math.endDiscPos);
        flyingDiscRef.current.quaternion.setFromAxisAngle(math.yAxis, -Math.PI * 0.5);
        flyingDiscRef.current.scale.setScalar(1.0);

        math.tempVecA.lerpVectors(math.prepSleevePos, math.dockArcControl, u);
        math.tempVecB.lerpVectors(math.dockArcControl, math.endSleevePos, u);
        flyingSleeveRef.current.position.lerpVectors(math.tempVecA, math.tempVecB, u);
        flyingSleeveRef.current.quaternion.slerpQuaternions(
          math.prepSleeveQuat,
          math.endSleeveQuat,
          u
        );
      }

      if (t >= 1) {
        transferCompletedRef.current = true;
        spinningDiscRef.current.rotation.y = -Math.PI * 0.5;
        if (returningSleeveRef.current && returningDiscRef.current && previousVinyl) {
          returningSleeveRef.current.position.copy(math.rackBackSlotPos);
          returningSleeveRef.current.quaternion.copy(math.startSleeveQuat);
          math.tempRightDir.set(1, 0, 0).applyQuaternion(math.startSleeveQuat).normalize();
          returningDiscRef.current.position
            .copy(math.rackBackSlotPos)
            .addScaledVector(math.tempRightDir, PEEK_OFFSET_X);
          returningDiscRef.current.quaternion
            .copy(math.startSleeveQuat)
            .multiply(math.discAlignRot);
          returningDiscRef.current.scale.setScalar(PEEK_DISC_SCALE);
        }
        flyingDiscRef.current.position.copy(math.endDiscPos);
        flyingSleeveRef.current.position.copy(math.endSleevePos);
        flyingSleeveRef.current.quaternion.copy(math.endSleeveQuat);
        onTransferComplete();
      }
    }

    const activeSpin = isPlaying && !isTransferring && Boolean(activeVinyl);

    if (activeSpin) {
      if (spinningDiscRef.current) {
        spinningDiscRef.current.rotation.y -= dt * 3.49;
      }
      if (platterSpinRef.current) {
        platterSpinRef.current.rotation.y -= dt * 3.49;
      }
    }

    if (tonearmYawRef.current) {
      const targetYaw = activeSpin ? -0.44 : 0.0;
      tonearmYawRef.current.rotation.y +=
        (targetYaw - tonearmYawRef.current.rotation.y) * dt * 6.5;
    }

    if (tonearmPitchRef.current && tonearmYawRef.current) {
      const yaw = tonearmYawRef.current.rotation.y;
      const overGrooves = yaw < -0.35;
      const parkedOverRest = Math.abs(yaw) < 0.045;

      let targetPitch = -0.055;
      if (activeSpin && overGrooves) {
        targetPitch = 0.019;
      } else if (!activeSpin && parkedOverRest) {
        targetPitch = 0.0;
      }

      tonearmPitchRef.current.rotation.x +=
        (targetPitch - tonearmPitchRef.current.rotation.x) * dt * 7.5;
    }
  });

  const hasRecord = Boolean(activeVinyl);
  const isAlbumRelease = Boolean(activeVinyl && activeVinyl.releaseType !== 'Song');

  return (
    <group>
      {/* Direct-Drive Audiophile Turntable Center-Desk (Y = 1.48) */}
      <group
        position={[0.16, 1.48, -0.34]}
        onClick={(e) => {
          e.stopPropagation();
          if (hasRecord) onTogglePlay();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = hasRecord ? 'pointer' : 'default';
          onHoverLabel(
            !hasRecord
              ? 'Turntable: Empty Platter (Pick a vinyl from the rack)'
              : isPlaying
              ? 'Turntable: Pause & Lift Needle'
              : 'Turntable: Drop Needle & Spin'
          );
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHoverLabel(null);
        }}
      >
        {/* Multi-Tier Machined Aluminum & Sorbothane Isolation Feet */}
        {[
          [-0.45, 0, -0.33],
          [0.45, 0, -0.33],
          [-0.45, 0, 0.33],
          [0.45, 0, 0.33],
        ].map(([x, , z], i) => (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, 0.006, 0]} castShadow>
              <cylinderGeometry args={[0.049, 0.052, 0.012, 24]} />
              <meshStandardMaterial color="#121317" roughness={0.85} metalness={0.05} />
            </mesh>
            <mesh position={[0, 0.017, 0]} castShadow>
              <cylinderGeometry args={[0.044, 0.047, 0.012, 24]} />
              <meshStandardMaterial color="#CFD6E0" roughness={0.24} metalness={0.88} />
            </mesh>
          </group>
        ))}

        {/* Mitered Solid American Walnut Plinth Cabinet */}
        <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.03, 0.014, 0.79]} />
          <meshStandardMaterial map={wood.map} color="#3B2314" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.092, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.06, 0.118, 0.82]} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.0028}
            roughnessMap={wood.roughnessMap}
            roughness={0.48}
            metalness={0.02}
            clearcoat={0.28}
            clearcoatRoughness={0.36}
          />
        </mesh>
        <mesh position={[0, 0.092, 0.411]}>
          <boxGeometry args={[0.135, 0.022, 0.004]} />
          <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
        </mesh>

        {/* Brushed Gunmetal Anodized Aluminum Top Deck Plate */}
        <mesh position={[0, 0.162, 0]} receiveShadow>
          <boxGeometry args={[1.0, 0.022, 0.76]} />
          <meshPhysicalMaterial
            color="#1D212A"
            bumpMap={brushedMetal.bumpMap}
            bumpScale={0.0008}
            roughnessMap={brushedMetal.roughnessMap}
            roughness={0.32}
            metalness={0.76}
            clearcoat={0.18}
            clearcoatRoughness={0.28}
          />
        </mesh>

        {/* Recessed Platter Well Shadow Dish */}
        <mesh position={[-0.095, 0.1735, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.34, 48]} />
          <meshStandardMaterial color="#0D0F14" roughness={0.7} metalness={0.3} />
        </mesh>

        {/* Die-Cast Stroboscopic Aluminum Platter + Ribbed Audiophile Rubber Platter Mat */}
        <group ref={platterSpinRef} position={[-0.095, 0.188, 0.02]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.322, 0.335, 0.03, 64]} />
            <meshStandardMaterial
              map={strobeTex}
              roughness={0.24}
              metalness={0.86}
            />
          </mesh>
          <mesh position={[0, 0.015, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.319, 0.003, 12, 64]} />
            <meshStandardMaterial color="#E6ECF5" roughness={0.16} metalness={0.95} />
          </mesh>
          <mesh position={[0, 0.017, 0]}>
            <cylinderGeometry args={[0.313, 0.313, 0.006, 56]} />
            <meshStandardMaterial color="#13151A" roughness={0.9} metalness={0.04} />
          </mesh>
          {[0.112, 0.198, 0.278].map((r, idx) => (
            <mesh key={idx} position={[0, 0.0203, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[r - 0.004, r + 0.004, 48]} />
              <meshStandardMaterial color="#1C1F27" roughness={0.82} />
            </mesh>
          ))}
        </group>

        {/* Spinning 180g Vinyl Record + Precision Stainless Center Spindle */}
        <group ref={spinningDiscRef} position={[-0.095, 0.215, 0.02]}>
          <group ref={spinningDiscVisualRef} visible={!isTransferring && Boolean(discTexture)}>
            {discTexture && <VinylDiscMesh texture={discTexture} />}
          </group>
          <mesh position={[0, 0.011, 0]}>
            <cylinderGeometry args={[0.0105, 0.011, 0.024, 18]} />
            <meshStandardMaterial color="#F1F5F9" roughness={0.12} metalness={0.96} />
          </mesh>
          <mesh position={[0, 0.0265, 0]}>
            <cylinderGeometry args={[0.0045, 0.0105, 0.007, 18]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.12} metalness={0.96} />
          </mesh>
        </group>

        {/* Machined Aluminum 45-RPM Single Adapter Puck */}
        <group position={[-0.425, 0.175, -0.29]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.034, 0.034, 0.009, 28]} />
            <meshStandardMaterial color="#D8E0EA" roughness={0.22} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.005, 0]}>
            <cylinderGeometry args={[0.0105, 0.0105, 0.003, 18]} />
            <meshStandardMaterial color="#181B22" roughness={0.5} metalness={0.5} />
          </mesh>
        </group>

        {/* Precision-Aligned Tonearm Rest Pillar + Locking U-Cradle Clip */}
        <group position={[restPlacement.x, 0, restPlacement.z]}>
          <mesh position={[0, 0.177, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.021, 0.008, 16]} />
            <meshStandardMaterial color="#23262E" roughness={0.38} metalness={0.65} />
          </mesh>
          <mesh position={[0, restPlacement.postCenterY, 0]} castShadow>
            <cylinderGeometry args={[0.0085, 0.0115, restPlacement.postHeight, 14]} />
            <meshStandardMaterial color="#282C36" roughness={0.36} metalness={0.68} />
          </mesh>
          <mesh position={[0, restPlacement.y - 0.016, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.006, 16]} />
            <meshStandardMaterial color="#C89B54" roughness={0.28} metalness={0.86} />
          </mesh>
          <group
            position={[0, restPlacement.y, 0]}
            rotation={[0, restPlacement.yaw, 0]}
          >
            <mesh rotation={[0, 0, Math.PI]} castShadow>
              <torusGeometry args={[0.011, 0.0032, 12, 24, Math.PI]} />
              <meshStandardMaterial color="#1C1F26" roughness={0.42} metalness={0.55} />
            </mesh>
            <mesh position={[-0.011, 0.004, 0]}>
              <boxGeometry args={[0.0055, 0.008, 0.01]} />
              <meshStandardMaterial color="#1C1F26" roughness={0.42} metalness={0.55} />
            </mesh>
            <mesh position={[0.011, 0.004, 0]}>
              <boxGeometry args={[0.0055, 0.008, 0.01]} />
              <meshStandardMaterial color="#1C1F26" roughness={0.42} metalness={0.55} />
            </mesh>
          </group>
        </group>

        {/* Stationary Tonearm VTA Base Assembly, Anti-Skate Dial & Hydraulic Cueing Lift Bar */}
        <group position={[0.34, 0.173, -0.22]}>
          <mesh position={[0, 0.007, 0]}>
            <cylinderGeometry args={[0.078, 0.082, 0.014, 32]} />
            <meshStandardMaterial color="#14171E" roughness={0.38} metalness={0.72} />
          </mesh>
          <group position={[0.068, 0.02, 0.028]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.017, 0.019, 0.016, 20]} />
              <meshStandardMaterial color="#CFD6E0" roughness={0.24} metalness={0.88} />
            </mesh>
            <mesh position={[0, 0.009, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.003, 16]} />
              <meshStandardMaterial color="#1B1E26" roughness={0.45} />
            </mesh>
          </group>
          <mesh position={[-0.022, 0.036, 0.112]} castShadow>
            <cylinderGeometry args={[0.0055, 0.0065, 0.056, 12]} />
            <meshStandardMaterial color="#DCE3EC" roughness={0.18} metalness={0.92} />
          </mesh>
          <mesh position={[0, 0.064, 0]}>
            <tubeGeometry args={[cueBarCurve, 14, 0.0042, 8, false]} />
            <meshStandardMaterial color="#181A20" roughness={0.78} />
          </mesh>
          <mesh position={[0.036, 0.038, 0.072]} rotation={[0.45, 0, -0.35]}>
            <cylinderGeometry args={[0.0022, 0.0022, 0.048, 8]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.18} metalness={0.94} />
          </mesh>
        </group>

        {/* Precision Gimbal Chrome S-Tonearm Assembly */}
        <group ref={tonearmYawRef} position={[0.34, 0.173, -0.22]}>
          <mesh position={[0, 0.026, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.058, 0.046, 24]} />
            <meshStandardMaterial color="#262A34" roughness={0.3} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.072, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.03, 0.048, 20]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.16} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.088, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.034, 0.0045, 10, 24, Math.PI * 1.3]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.9} />
          </mesh>

          <group ref={tonearmPitchRef} position={[0, 0.088, 0]}>
            <mesh position={[0, 0, -0.092]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.007, 0.007, 0.068, 14]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.2} metalness={0.92} />
            </mesh>
            <group position={[0, 0, -0.078]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.028, 0.028, 0.042, 24]} />
                <meshStandardMaterial color="#D8E0EA" roughness={0.2} metalness={0.92} />
              </mesh>
              <mesh position={[0, -0.006, 0]}>
                <cylinderGeometry args={[0.0288, 0.0288, 0.015, 24]} />
                <meshStandardMaterial color="#191C23" roughness={0.55} metalness={0.35} />
              </mesh>
              <mesh position={[0, 0.017, 0]}>
                <cylinderGeometry args={[0.0265, 0.0265, 0.008, 24]} />
                <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
              </mesh>
            </group>

            <mesh castShadow>
              <tubeGeometry args={[tonearmCurve, 32, 0.0076, 16, false]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.12} metalness={0.97} />
            </mesh>

            <mesh position={[-0.082, 0, 0.402]} rotation={[Math.PI / 2, -0.28, 0]}>
              <cylinderGeometry args={[0.0105, 0.0105, 0.014, 16]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.92} />
            </mesh>

            <group position={[-0.088, -0.004, 0.422]} rotation={[0, -0.28, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.031, 0.012, 0.064]} />
                <meshPhysicalMaterial
                  color="#3B2314"
                  roughness={0.34}
                  metalness={0.16}
                  clearcoat={0.4}
                />
              </mesh>
              {[-0.014, 0.0, 0.014].map((dz, idx) => (
                <mesh key={idx} position={[0, 0.0063, dz]}>
                  <cylinderGeometry args={[0.0038, 0.0038, 0.001, 12]} />
                  <meshStandardMaterial color="#15100D" roughness={0.7} />
                </mesh>
              ))}
              {[-0.007, 0.007].map((dx, idx) => (
                <mesh key={idx} position={[dx, 0.0065, 0.022]}>
                  <cylinderGeometry args={[0.0022, 0.0022, 0.0014, 10]} />
                  <meshStandardMaterial color="#E2E8F0" roughness={0.2} metalness={0.94} />
                </mesh>
              ))}
              <mesh position={[0.022, 0.002, 0.008]} rotation={[0, 0, 0.28]}>
                <boxGeometry args={[0.019, 0.0026, 0.0065]} />
                <meshStandardMaterial color="#D4AA63" roughness={0.24} metalness={0.9} />
              </mesh>
              {(
                [
                  [-0.008, '#F8FAFC'],
                  [-0.003, '#38BDF8'],
                  [0.003, '#EF4444'],
                  [0.008, '#22C55E'],
                ] as [number, string][]
              ).map(([lx, col], idx) => (
                <mesh key={idx} position={[lx, -0.007, -0.018]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.0011, 0.0011, 0.014, 6]} />
                  <meshStandardMaterial color={col} roughness={0.4} />
                </mesh>
              ))}
            </group>

            <group position={[-0.091, -0.0155, 0.433]} rotation={[0, -0.28, 0]}>
              <mesh>
                <boxGeometry args={[0.02, 0.013, 0.032]} />
                <meshStandardMaterial color="#18191F" roughness={0.36} metalness={0.45} />
              </mesh>
              <mesh position={[0, -0.002, 0.004]}>
                <boxGeometry args={[0.017, 0.009, 0.022]} />
                <meshStandardMaterial color="#C89B54" roughness={0.26} metalness={0.88} />
              </mesh>
            </group>
            <mesh position={[-0.094, -0.0275, 0.44]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.003, 0.013, 10]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.12} metalness={0.96} />
            </mesh>
          </group>
        </group>

        {/* Graduated Pitch Control Fader Assembly */}
        <mesh position={[0.42, 0.1742, 0.14]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.058, 0.245]} />
          <meshStandardMaterial map={pitchScaleTex} roughness={0.42} metalness={0.45} />
        </mesh>
        <mesh position={[0.382, 0.175, 0.14]}>
          <sphereGeometry args={[0.0032, 8, 8]} />
          <meshBasicMaterial color={hasRecord ? '#34D399' : '#475569'} />
        </mesh>
        <group position={[0.42, 0.184, 0.14]}>
          <mesh castShadow>
            <boxGeometry args={[0.032, 0.015, 0.038]} />
            <meshStandardMaterial color="#D8E0EA" roughness={0.22} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.0078, 0]}>
            <boxGeometry args={[0.033, 0.0015, 0.003]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        </group>

        {/* Clean Tactile START/STOP Push Button Only */}
        <group position={[-0.415, 0.174, 0.295]}>
          <mesh>
            <boxGeometry args={[0.086, 0.008, 0.062]} />
            <meshStandardMaterial color="#CFD6E0" roughness={0.26} metalness={0.86} />
          </mesh>
          <mesh position={[0, 0.0055, 0]} castShadow>
            <boxGeometry args={[0.072, 0.008, 0.048]} />
            <meshStandardMaterial color="#272B36" roughness={0.34} metalness={0.7} />
          </mesh>
        </group>

        {/* Die-Cast Angled Strobe Illuminator Tower */}
        <group position={[-0.41, 0.174, 0.21]} rotation={[0, 0.52, 0]}>
          <mesh position={[0, 0.016, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.02, 0.032, 18]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.9} />
          </mesh>
          <mesh position={[0.011, 0.018, 0]}>
            <boxGeometry args={[0.01, 0.014, 0.016]} />
            <meshBasicMaterial
              color={isPlaying ? '#34D399' : hasRecord ? '#F59E0B' : '#64748B'}
            />
          </mesh>
        </group>

        {/* Rear Spring-Loaded Hinges & Open Molded Crystal-Clear Acrylic Dust Cover */}
        {[-0.36, 0.36].map((hx, idx) => (
          <group key={idx} position={[hx, 0.165, -0.392]}>
            <mesh raycast={NO_RAYCAST}>
              <boxGeometry args={[0.044, 0.028, 0.024]} />
              <meshStandardMaterial color="#181B22" roughness={0.42} metalness={0.68} />
            </mesh>
            <mesh position={[0, 0.012, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.005, 0.005, 0.048, 12]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.2} metalness={0.92} />
            </mesh>
          </group>
        ))}

        <group position={[0, 0.178, -0.392]} rotation={[-1.24, 0, 0]}>
          <mesh position={[0, 0.036, 0.375]} raycast={NO_RAYCAST}>
            <boxGeometry args={[1.01, 0.005, 0.75]} />
            <meshPhysicalMaterial
              color="#F4F9FF"
              transparent
              opacity={0.13}
              roughness={0.05}
              metalness={0.02}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              ior={1.49}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0.018, 0.748]} raycast={NO_RAYCAST}>
            <boxGeometry args={[1.01, 0.038, 0.005]} />
            <meshPhysicalMaterial
              color="#E2F0FF"
              transparent
              opacity={0.18}
              roughness={0.06}
              clearcoat={1.0}
              depthWrite={false}
            />
          </mesh>
          {[-0.503, 0.503].map((sx, idx) => (
            <mesh key={idx} position={[sx, 0.018, 0.375]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.005, 0.038, 0.745]} />
              <meshPhysicalMaterial
                color="#E2F0FF"
                transparent
                opacity={0.17}
                roughness={0.06}
                clearcoat={1.0}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Handcrafted Walnut & Brushed-Brass "Now Playing" Easel Display Stand */}
      <group
        position={[1.12, 1.48, -0.74]}
        rotation={[0, -0.28, 0]}
        onClick={(e) => {
          e.stopPropagation();
          if (hasRecord) onOpenLinerNotes();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = hasRecord ? 'pointer' : 'default';
          onHoverLabel(
            !hasRecord
              ? 'Now Playing Stand: Empty'
              : isAlbumRelease
              ? `Now Playing ${activeVinyl?.releaseType}: Open Tracklist & Liner Notes`
              : 'Now Playing Sleeve: Open Liner Notes'
          );
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          onHoverLabel(null);
        }}
      >
        <mesh position={[0, 0.017, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.5, 0.034, 0.19]} />
          <meshPhysicalMaterial
            map={wood.map}
            bumpMap={wood.bumpMap}
            bumpScale={0.0025}
            color="#462B1A"
            roughness={0.46}
            clearcoat={0.24}
          />
        </mesh>
        <mesh position={[0, 0.038, 0.064]} castShadow>
          <boxGeometry args={[0.48, 0.014, 0.022]} />
          <meshStandardMaterial map={wood.map} color="#3A2214" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.017, 0.096]}>
          <boxGeometry args={[0.24, 0.008, 0.003]} />
          <meshStandardMaterial color="#D4AA63" roughness={0.24} metalness={0.9} />
        </mesh>

        {[-0.14, 0.14].map((bx, idx) => (
          <mesh key={idx} position={[bx, 0.165, -0.068]} rotation={[-0.16, 0, 0]} castShadow>
            <cylinderGeometry args={[0.0055, 0.0055, 0.29, 12]} />
            <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, 0.295, -0.09]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0055, 0.0055, 0.29, 12]} />
          <meshStandardMaterial color="#C89B54" roughness={0.25} metalness={0.9} />
        </mesh>

        <group
          ref={dockedSleeveAnchorRef}
          position={[0, 0.325, -0.015]}
          rotation={[-0.14, 0, 0]}
        >
          {sleeveTexture && (
            <mesh ref={dockedSleeveRef} visible={!isTransferring} castShadow receiveShadow>
              <boxGeometry args={[0.58, 0.58, 0.015]} />
              <meshPhysicalMaterial
                map={sleeveTexture}
                roughness={0.42}
                metalness={0.02}
                clearcoat={0.22}
                clearcoatRoughness={0.36}
              />
              <mesh position={[0.289, 0, 0]}>
                <boxGeometry args={[0.005, 0.556, 0.0105]} />
                <meshStandardMaterial color="#EFE7D6" roughness={0.86} />
              </mesh>
            </mesh>
          )}
        </group>
      </group>

      {/* Animated Transfer Meshes (Matching Jacket Size + Paper Inner Lip + Continuous Peeking Disc) */}
      {isTransferring && activeVinyl && discTexture && sleeveTexture && (
        <>
          {prevDiscTexture && (
            <group ref={returningDiscRef} visible={false}>
              <VinylDiscMesh texture={prevDiscTexture} />
            </group>
          )}

          {prevSleeveTexture && (
            <group ref={returningSleeveRef}>
              <mesh castShadow>
                <boxGeometry args={[0.6, 0.6, 0.015]} />
                <meshPhysicalMaterial
                  map={prevSleeveTexture}
                  roughness={0.42}
                  clearcoat={0.2}
                />
              </mesh>
              <mesh position={[0.299, 0, 0]}>
                <boxGeometry args={[0.005, 0.576, 0.0105]} />
                <meshStandardMaterial color="#EFE7D6" roughness={0.86} />
              </mesh>
            </group>
          )}

          <group ref={flyingSleeveRef}>
            <mesh castShadow>
              <boxGeometry args={[0.6, 0.6, 0.015]} />
              <meshPhysicalMaterial
                map={sleeveTexture}
                roughness={0.42}
                clearcoat={0.2}
              />
            </mesh>
            <mesh position={[0.299, 0, 0]}>
              <boxGeometry args={[0.005, 0.576, 0.0105]} />
              <meshStandardMaterial color="#EFE7D6" roughness={0.86} />
            </mesh>
          </group>

          <group ref={flyingDiscRef} visible={false}>
            <VinylDiscMesh texture={discTexture} />
          </group>
        </>
      )}
    </group>
  );
}