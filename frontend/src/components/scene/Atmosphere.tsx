"use client";

import React, { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface AtmosphereProps {
  sweeping: boolean;
}

const RAIN_COUNT = 180;
const RIPPLE_COUNT = 18;

// Pooled geometries & materials
const RAIN_GEO = new THREE.BoxGeometry(0.009, 0.45, 0.009);
const RAIN_MAT = new THREE.MeshBasicMaterial({
  color: "#7DD3FC",
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
});

const RIPPLE_GEO = new THREE.RingGeometry(0.78, 1.0, 14);
const RIPPLE_MAT = new THREE.MeshBasicMaterial({
  color: "#38BDF8",
  transparent: true,
  opacity: 0.14,
  depthWrite: false,
});

const SWEEP_CURTAIN_GEO = new THREE.PlaneGeometry(8.4, 2.1);
const SWEEP_CURTAIN_MAT = new THREE.MeshBasicMaterial({
  color: "#38BDF8",
  transparent: true,
  opacity: 0.16,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const SWEEP_GROUND_GEO = new THREE.BoxGeometry(8.4, 0.03, 0.06);
const SWEEP_GROUND_MAT = new THREE.MeshStandardMaterial({
  color: "#7DD3FC",
  emissive: "#38BDF8",
  emissiveIntensity: 3.2,
  toneMapped: false,
});

const SWEEP_TOP_GEO = new THREE.BoxGeometry(8.4, 0.02, 0.03);
const SWEEP_TOP_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 1.6,
  transparent: true,
  opacity: 0.7,
  toneMapped: false,
});

/**
 * 3D Neo-Noir Atmosphere:
 * - 180-streak InstancedMesh diagonal falling rain
 * - 18 instanced wet-pavement raindrop ripples
 * - Persistent FHE laser sweep (never unmounts pointLight -> zero shader recompile stutter)
 */
export const Atmosphere = memo(function Atmosphere({
  sweeping,
}: AtmosphereProps) {
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh>(null);
  const sweepGroupRef = useRef<THREE.Group>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  const rainDrops = useMemo(() => {
    return Array.from({ length: RAIN_COUNT }, (_, i) => {
      const seed1 = Math.sin(i * 12.9898) * 43758.5453;
      const seed2 = Math.sin(i * 78.233) * 43758.5453;
      const seed3 = Math.sin(i * 39.425) * 43758.5453;
      const r1 = seed1 - Math.floor(seed1);
      const r2 = seed2 - Math.floor(seed2);
      const r3 = seed3 - Math.floor(seed3);

      return {
        x: -2.5 + r1 * 12.5,
        y: r2 * 9.5,
        z: -2.5 + r3 * 12.5,
        speed: 7.5 + r1 * 4.5,
        length: 0.75 + r3 * 0.55,
      };
    });
  }, []);

  const ripples = useMemo(() => {
    return Array.from({ length: RIPPLE_COUNT }, (_, i) => {
      const s1 = Math.sin(i * 91.7) * 10000;
      const s2 = Math.sin(i * 47.3) * 10000;
      return {
        x: (s1 - Math.floor(s1)) * 7.6,
        z: (s2 - Math.floor(s2)) * 7.6,
        phase: (i / RIPPLE_COUNT) * Math.PI * 2,
        speed: 1.4 + (i % 4) * 0.25,
      };
    });
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    if (rainMeshRef.current) {
      dummy.rotation.set(0.06, 0, -0.14);
      for (let i = 0; i < RAIN_COUNT; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= drop.speed * 0.14 * dt;

        if (drop.y < -0.2) {
          drop.y = 8.5 + (i % 5) * 0.4;
          drop.x = -2.0 + ((i * 0.6180339 + t * 0.07) % 1) * 12.5;
          drop.z = -2.0 + ((i * 0.381966 + t * 0.05) % 1) * 12.5;
        }

        dummy.position.set(drop.x, drop.y, drop.z);
        dummy.scale.set(1, drop.length, 1);
        dummy.updateMatrix();
        rainMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rippleMeshRef.current) {
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        const r = ripples[i];
        const cycle = (t * r.speed + r.phase) % 1;
        const scale = 0.04 + cycle * 0.22;
        dummy.position.set(r.x, 0.008, r.z);
        dummy.scale.set(scale, scale, 1);
        dummy.updateMatrix();
        rippleMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      rippleMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // Keep sweep light permanently mounted; drive intensity cleanly to avoid WebGL shader recompile
    if (sweepGroupRef.current && sweepLightRef.current) {
      if (sweeping) {
        const sweepProgress = (t * 0.62) % 1;
        sweepGroupRef.current.position.z = -0.5 + sweepProgress * 8.0;
        sweepLightRef.current.intensity = 3.0 + Math.sin(t * 14) * 0.5;
      } else if (sweepLightRef.current.intensity > 0.001) {
        sweepLightRef.current.intensity = 0;
      }
    }
  });

  return (
    <group>
      <instancedMesh
        ref={rainMeshRef}
        args={[RAIN_GEO, RAIN_MAT, RAIN_COUNT]}
        frustumCulled={false}
      />

      <instancedMesh
        ref={rippleMeshRef}
        args={[RIPPLE_GEO, RIPPLE_MAT, RIPPLE_COUNT]}
        frustumCulled={false}
      />

      {/* Persistent FHE Surveillance Sweep Group */}
      <group ref={sweepGroupRef} position={[3.5, 0, 0]}>
        <mesh
          visible={sweeping}
          geometry={SWEEP_CURTAIN_GEO}
          material={SWEEP_CURTAIN_MAT}
          position={[0, 1.05, 0]}
        />
        <mesh
          visible={sweeping}
          geometry={SWEEP_GROUND_GEO}
          material={SWEEP_GROUND_MAT}
          position={[0, 0.04, 0]}
        />
        <mesh
          visible={sweeping}
          geometry={SWEEP_TOP_GEO}
          material={SWEEP_TOP_MAT}
          position={[0, 2.08, 0]}
        />
        <pointLight
          ref={sweepLightRef}
          position={[0, 0.8, 0]}
          color="#38BDF8"
          intensity={0}
          distance={6}
          decay={2}
        />
      </group>
    </group>
  );
});
