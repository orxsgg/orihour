'use client';

import React, { ComponentRef, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AtmosphereState } from '@/lib/timeAtmosphere';
import {
  CameraFocusTarget,
  GuestbookPostcard,
  RoomConfig,
  VinylRecord,
  WeatherType,
} from '@/types/orihour';
import WindowWorld from './WindowWorld';
import RoomDeskProps from './RoomDeskProps';
import DeskClock3D from './DeskClock3D';
import DeskNotepad3D from './DeskNotepad3D';
import DeskWallet3D from './DeskWallet3D';
import Turntable3D from './Turntable3D';
import VinylCrate3D from './VinylCrate3D';
import Pinboard3D from './Pinboard3D';

interface OrihourCanvasProps {
  config: RoomConfig;
  vinyls: VinylRecord[];
  activeVinyl: VinylRecord | null;
  previousVinyl: VinylRecord | null;
  postcards: GuestbookPostcard[];
  isPlaying: boolean;
  isTransferring: boolean;
  rackReadyToShift: boolean;
  walletOpen: boolean;
  transferOrigin: THREE.Vector3;
  cameraFocus: CameraFocusTarget;
  isEntryMode?: boolean;
  paused?: boolean;
  hourDecimal: number;
  isLiveTime: boolean;
  weather: WeatherType;
  lampOn: boolean;
  atmosphere: AtmosphereState;
  onSceneReady?: () => void;
  onSelectVinyl: (vinyl: VinylRecord, origin: THREE.Vector3) => void;
  onRackCleared: () => void;
  onTransferComplete: () => void;
  onTogglePlay: () => void;
  onToggleLamp: () => void;
  onCycleWeather: () => void;
  onClickClock: () => void;
  onFocusNotepad: () => void;
  onOpenLinerNotes: () => void;
  onClickPinboard: () => void;
  onOpenWallet: () => void;
  onHoverLabel: (label: string | null) => void;
}

const CAMERA_RIG: Record<
  CameraFocusTarget,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  ENTRY: { pos: [2.95, 2.68, 4.45], target: [-0.38, 1.92, -0.35] },
  ROOM: { pos: [0.0, 2.25, 3.85], target: [0.0, 2.08, 1.85] },
  DESK: { pos: [0.0, 2.34, 2.82], target: [0.0, 2.22, 1.15] },
  TURNTABLE: { pos: [0.06, 2.58, 2.08], target: [0.06, 1.68, -0.28] },
  CRATE: { pos: [-0.14, 3.04, 1.32], target: [-1.06, 1.74, -0.3] },
  CLOCK: { pos: [-1.52, 1.78, 0.88], target: [-1.82, 1.59, 0.18] },
  WINDOW: { pos: [-0.15, 2.48, 0.95], target: [-0.15, 2.48, -2.5] },
  NOTES: { pos: [1.14, 2.26, 0.32], target: [1.18, 1.49, 0.08] },
  PINBOARD: { pos: [1.45, 2.34, 0.95], target: [3.62, 2.34, 0.95] },
  WALLET: { pos: [-0.52, 2.04, 0.96], target: [-0.52, 1.97, 0.38] },
};

const CAMERA_TRANSITION_DURATION = 0.92;

function easeInOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const NOOP = () => {};

function SceneReadyNotifier({ onReady }: { onReady?: () => void }) {
  const { gl, scene, camera } = useThree();
  const totalFrames = useRef(0);
  const smoothStreak = useRef(0);
  const compiled = useRef(false);
  const notified = useRef(false);

  useFrame((_, delta) => {
    if (notified.current) return;

    if (!compiled.current) {
      compiled.current = true;
      try {
        gl.compile(scene, camera);
      } catch {
        // Ignore compile errors on fallback contexts
      }
      return;
    }

    totalFrames.current += 1;
    if (delta < 0.045) {
      smoothStreak.current += 1;
    } else {
      smoothStreak.current = 0;
    }

    if (smoothStreak.current >= 3 || totalFrames.current >= 14) {
      notified.current = true;
      onReady?.();
    }
  });

  return null;
}

function CameraOrbitRig({
  focus,
  isEntryMode,
}: {
  focus: CameraFocusTarget;
  isEntryMode: boolean;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const isTransitioning = useRef(false);
  const transitionProgress = useRef(1);
  const elapsedRef = useRef(0);

  const startPos = useRef(new THREE.Vector3(...CAMERA_RIG.ENTRY.pos));
  const startTarget = useRef(new THREE.Vector3(...CAMERA_RIG.ENTRY.target));
  const goalPos = useRef(new THREE.Vector3(...CAMERA_RIG.ENTRY.pos));
  const goalTarget = useRef(new THREE.Vector3(...CAMERA_RIG.ENTRY.target));
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const rig = CAMERA_RIG[focus] || CAMERA_RIG.DESK;
    startPos.current.copy(camera.position);
    if (controlsRef.current) {
      startTarget.current.copy(controlsRef.current.target);
    } else {
      startTarget.current.copy(goalTarget.current);
    }
    goalPos.current.set(...rig.pos);
    goalTarget.current.set(...rig.target);
    transitionProgress.current = 0;
    isTransitioning.current = !isEntryMode;
  }, [focus, isEntryMode, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const dt = Math.min(delta, 0.045);

    if (isEntryMode) {
      elapsedRef.current += dt;
      const t = elapsedRef.current;
      const entryRig = CAMERA_RIG.ENTRY;
      desiredPos.set(
        entryRig.pos[0] + Math.sin(t * 0.2) * 0.14,
        entryRig.pos[1] + Math.cos(t * 0.16) * 0.04,
        entryRig.pos[2] + Math.cos(t * 0.18) * 0.1
      );
      desiredTarget.set(
        entryRig.target[0] + Math.sin(t * 0.14) * 0.06,
        entryRig.target[1],
        entryRig.target[2]
      );
      const alpha = 1 - Math.exp(-2.8 * dt);
      camera.position.lerp(desiredPos, alpha);
      controls.target.lerp(desiredTarget, alpha);
      controls.update();
      return;
    }

    if (isTransitioning.current) {
      transitionProgress.current = Math.min(
        1,
        transitionProgress.current + dt / CAMERA_TRANSITION_DURATION
      );
      const eased = easeInOutCubic(transitionProgress.current);
      camera.position.lerpVectors(startPos.current, goalPos.current, eased);
      controls.target.lerpVectors(startTarget.current, goalTarget.current, eased);

      if (transitionProgress.current >= 1) {
        isTransitioning.current = false;
      }
    }

    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -3.35, 3.35);
    camera.position.y = THREE.MathUtils.clamp(camera.position.y, 0.55, 4.25);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -1.0, 4.95);

    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -3.55, 3.65);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.7, 3.7);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -1.1, 4.4);

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!isEntryMode}
      enableDamping
      dampingFactor={0.07}
      enableZoom
      zoomSpeed={0.95}
      enableRotate
      rotateSpeed={0.85}
      enablePan
      panSpeed={0.65}
      minDistance={0.42}
      maxDistance={4.8}
      minAzimuthAngle={-Infinity}
      maxAzimuthAngle={Infinity}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI * 0.65}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}

function SceneContents(props: OrihourCanvasProps) {
  const { atmosphere, lampOn, walletOpen, weather, hourDecimal } = props;
  const { gl } = useThree();

  const returnSlotTargetRef = useRef(new THREE.Vector3(-1.04, 1.815, -0.36));
  const bgHover = walletOpen ? NOOP : props.onHoverLabel;

  // Smooth daytime factor (0 at night, 1 in full daylight) so daytime walls stay cozy & non-glaring
  const dayFactor = useMemo(() => {
    const h = ((hourDecimal % 24) + 24) % 24;
    return smoothstepRange(5.5, 7.5, h) * (1 - smoothstepRange(16.5, 18.5, h));
  }, [hourDecimal]);

  useEffect(() => {
    gl.toneMappingExposure = THREE.MathUtils.lerp(1.02, 0.9, dayFactor);
  }, [gl, dayFactor]);

  const effectiveWallTint = useMemo(() => {
    if (dayFactor <= 0.001) return atmosphere.wallTint;
    const col = new THREE.Color(atmosphere.wallTint);
    const warmStone = new THREE.Color('#D5C7B4');
    col.lerp(warmStone, 0.28 * dayFactor);
    col.multiplyScalar(THREE.MathUtils.lerp(1.0, 0.88, dayFactor));
    return `#${col.getHexString()}`;
  }, [atmosphere.wallTint, dayFactor]);

  const envMult = THREE.MathUtils.lerp(0.68, 0.46, dayFactor);
  const hemiMult = THREE.MathUtils.lerp(0.94, 0.6, dayFactor);
  const roomFillMult = THREE.MathUtils.lerp(11.2, 4.8, dayFactor);
  const sunMult = THREE.MathUtils.lerp(0.72, 0.54, dayFactor);

  const lampTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(1.22, 1.48, -0.05);
    return obj;
  }, []);

  const sunTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0.0, 2.0, 1.8);
    return obj;
  }, []);

  const sunShadowRadius = weather === 'CLOUDY' ? 8.2 : weather === 'RAIN' ? 9.0 : 6.5;

  const walletLightBoost = atmosphere.isNightHud ? (lampOn ? 1.0 : 1.18) : 0.55;

  return (
    <>
      <color attach="background" args={[atmosphere.fogColor]} />
      <fogExp2 attach="fog" args={[atmosphere.fogColor, 0.009]} />

      <SceneReadyNotifier onReady={props.onSceneReady} />
      <CameraOrbitRig focus={props.cameraFocus} isEntryMode={Boolean(props.isEntryMode)} />

      {/* Balanced Soft Interior IBL */}
      <Environment resolution={256} environmentIntensity={atmosphere.envIntensity * envMult}>
        <Lightformer
          form="rect"
          intensity={atmosphere.isNightHud ? 0.45 : 0.82}
          color={atmosphere.skyHorizon}
          position={[-0.15, 2.6, -2.6]}
          scale={[3.0, 1.75, 1]}
        />
        <Lightformer
          form="circle"
          intensity={Math.max(0.22, atmosphere.sunIntensity * 0.52)}
          color={atmosphere.sunColor}
          position={[atmosphere.sunLightPosition[0] * 0.42, 3.4, -3.8]}
          scale={1.35}
        />
        <Lightformer
          form="rect"
          intensity={0.44}
          color="#F3ECE2"
          position={[0, 2.5, 6]}
          rotation={[0, Math.PI, 0]}
          scale={[6.5, 3.6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.38}
          color="#F1E9DE"
          position={[-5, 2.5, 1.5]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[6, 3.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.38}
          color="#F1E9DE"
          position={[5, 2.5, 1.5]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[6, 3.5, 1]}
        />
        <Lightformer
          form="circle"
          intensity={lampOn ? 2.8 : 0.15}
          color="#FFC370"
          position={[1.86, 2.16, -0.24]}
          scale={1.25}
        />
        <Lightformer
          form="rect"
          intensity={0.5}
          color="#F7EFE2"
          position={[0, 4.5, 1.8]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[5.4, 5.4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.22}
          color="#3A2316"
          position={[0, -0.5, 1.4]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[6, 6, 1]}
        />
      </Environment>

      <hemisphereLight
        args={[atmosphere.roomFillColor, atmosphere.hemiGround, atmosphere.hemiIntensity * hemiMult]}
      />

      {/* Overhead Room Ambient Fill (Softened in Daylight, Unchanged at Night) */}
      <pointLight
        position={[0.0, 4.1, 1.8]}
        color={atmosphere.roomFillColor}
        intensity={atmosphere.roomFillIntensity * roomFillMult}
        distance={14}
        decay={1.45}
      />

      {/* Wide-Frustum Smooth VSM Sunlight Shadow */}
      <primitive object={sunTarget} />
      <directionalLight
        position={atmosphere.sunLightPosition}
        target={sunTarget}
        color={atmosphere.sunColor}
        intensity={atmosphere.sunIntensity * sunMult}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={sunShadowRadius}
        shadow-blurSamples={24}
        shadow-camera-left={-6.0}
        shadow-camera-right={6.0}
        shadow-camera-top={5.4}
        shadow-camera-bottom={-4.4}
        shadow-camera-near={3}
        shadow-camera-far={28}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
      />

      {/* Desk-Scoped Smooth VSM Lamp Spotlight (Falls off cleanly before reaching the floor) */}
      <primitive object={lampTarget} />
      <spotLight
        position={[1.68, 2.01, -0.28]}
        target={lampTarget}
        color="#FFB85C"
        intensity={lampOn ? 7.8 : 0}
        distance={2.2}
        angle={Math.PI * 0.28}
        penumbra={0.95}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={6.5}
        shadow-blurSamples={22}
        shadow-bias={-0.00018}
        shadow-normalBias={0.02}
      />
      <pointLight
        position={[1.67, 1.98, -0.27]}
        color="#FFAE42"
        intensity={lampOn ? 1.25 : 0}
        distance={1.75}
      />

      {/* Baked Desktop ContactShadows */}
      <ContactShadows
        frames={1}
        position={[0.05, 1.4825, -0.38]}
        opacity={0.56}
        scale={5.2}
        blur={1.6}
        far={1.35}
        resolution={512}
        color="#160D07"
      />

      {/* Baked Hardwood Floor ContactShadows under Desk Legs & Rug */}
      <ContactShadows
        frames={1}
        position={[0.02, 0.049, 0.35]}
        opacity={0.44}
        scale={6.4}
        blur={2.2}
        far={1.65}
        resolution={256}
        color="#140B06"
      />

      <WindowWorld
        atmosphere={atmosphere}
        weather={props.weather}
        hourDecimal={props.hourDecimal}
      />

      <RoomDeskProps
        config={props.config}
        wallTint={effectiveWallTint}
        weather={props.weather}
        lampOn={lampOn}
        interactionLocked={walletOpen}
        onToggleLamp={walletOpen ? NOOP : props.onToggleLamp}
        onCycleWeather={walletOpen ? NOOP : props.onCycleWeather}
        onHoverLabel={bgHover}
      />

      <Pinboard3D
        postcards={props.postcards}
        onClickPinboard={walletOpen ? NOOP : props.onClickPinboard}
        onHoverLabel={bgHover}
      />

      <DeskClock3D
        hourDecimal={props.hourDecimal}
        isLiveTime={props.isLiveTime}
        phaseLabel={atmosphere.phaseLabel}
        onClickClock={walletOpen ? NOOP : props.onClickClock}
        onHoverLabel={bgHover}
      />

      <DeskNotepad3D
        activeVinyl={props.activeVinyl}
        isPlaying={props.isPlaying}
        onFocusNotepad={walletOpen ? NOOP : props.onFocusNotepad}
        onHoverLabel={bgHover}
      />

      <DeskWallet3D
        owner={props.config.ownerProfile}
        isOpen={walletOpen}
        lightBoost={walletLightBoost}
        onOpenWallet={props.onOpenWallet}
        onHoverLabel={props.onHoverLabel}
      />

      <Turntable3D
        activeVinyl={props.activeVinyl}
        previousVinyl={props.previousVinyl}
        isPlaying={props.isPlaying}
        isTransferring={props.isTransferring}
        transferOrigin={props.transferOrigin}
        returnSlotTargetRef={returnSlotTargetRef}
        onRackCleared={props.onRackCleared}
        onTransferComplete={props.onTransferComplete}
        onTogglePlay={walletOpen ? NOOP : props.onTogglePlay}
        onOpenLinerNotes={walletOpen ? NOOP : props.onOpenLinerNotes}
        onHoverLabel={bgHover}
      />

      <VinylCrate3D
        vinyls={props.vinyls}
        activeVinylId={props.activeVinyl?.id ?? null}
        isTransferring={props.isTransferring || walletOpen}
        canShiftRack={props.rackReadyToShift}
        returningVinylId={props.isTransferring ? props.previousVinyl?.id ?? null : null}
        returnSlotTargetRef={returnSlotTargetRef}
        onSelectVinyl={walletOpen ? NOOP : props.onSelectVinyl}
        onHoverLabel={bgHover}
      />
    </>
  );
}

export default function OrihourCanvas(props: OrihourCanvasProps) {
  return (
    <Canvas
      frameloop={props.paused ? 'never' : 'always'}
      shadows="variance"
      dpr={[1, 1.5]}
      camera={{ position: CAMERA_RIG.ENTRY.pos, fov: 46, near: 0.1, far: 120 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.02,
      }}
      className="fixed inset-0 h-screen w-screen bg-[#120E0B]"
    >
      <SceneContents {...props} />
    </Canvas>
  );
}