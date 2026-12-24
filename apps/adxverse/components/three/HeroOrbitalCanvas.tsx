"use client";

import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

interface OrbitalRigProps {
  activeIndex: number;
  pointerX: number;
  pointerY: number;
}

function OrbitalRig({ activeIndex, pointerX, pointerY }: OrbitalRigProps) {
  const rigRef = useRef<THREE.Group | null>(null);
  const innerRingRef = useRef<THREE.Mesh | null>(null);
  const outerRingRef = useRef<THREE.Mesh | null>(null);

  const nodes = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => {
      const angle = (i / 5) * Math.PI * 2 + 0.35;
      return {
        index: i,
        position: [Math.cos(angle) * 2.55, Math.sin(angle) * 0.58, Math.sin(angle) * 1.45] as [
          number,
          number,
          number,
        ],
      };
    });
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (rigRef.current) {
      rigRef.current.rotation.y += dt * 0.065;
      rigRef.current.rotation.x = THREE.MathUtils.lerp(
        rigRef.current.rotation.x,
        0.18 + pointerY * 0.12,
        dt * 2.2,
      );
      rigRef.current.rotation.z = THREE.MathUtils.lerp(
        rigRef.current.rotation.z,
        -0.14 + pointerX * 0.08,
        dt * 2.2,
      );
      rigRef.current.position.y = Math.sin(t * 0.55) * 0.08;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z += dt * 0.09;
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z -= dt * 0.04;
    }
  });

  return (
    <group ref={rigRef} position={[1.55, 0.15, 0]} scale={0.96}>
      {/* Precision brushed-gold orbital ring */}
      <mesh ref={outerRingRef} rotation={[Math.PI * 0.44, 0.18, 0]}>
        <torusGeometry args={[2.55, 0.012, 16, 128]} />
        <meshStandardMaterial
          color="#D4AF37"
          metalness={0.92}
          roughness={0.22}
          emissive="#6B5314"
          emissiveIntensity={0.45}
        />
      </mesh>

      {/* Secondary tilted silver datum ring */}
      <mesh ref={innerRingRef} rotation={[Math.PI * 0.52, -0.34, 0.2]}>
        <torusGeometry args={[1.95, 0.008, 12, 128]} />
        <meshStandardMaterial
          color="#D0D4DC"
          metalness={0.9}
          roughness={0.28}
          transparent
          opacity={0.72}
        />
      </mesh>

      {/* Fine vertical architectural axis ring */}
      <mesh rotation={[0.1, Math.PI * 0.18, 0.25]}>
        <torusGeometry args={[2.22, 0.005, 10, 96]} />
        <meshStandardMaterial
          color="#FFFFFF"
          metalness={0.8}
          roughness={0.25}
          transparent
          opacity={0.32}
        />
      </mesh>

      {/* Five equal satellite beacons representing the five divisions */}
      {nodes.map((node) => {
        const isActive = node.index === activeIndex;
        return (
          <group key={node.index} position={node.position}>
            <mesh>
              <octahedronGeometry args={[isActive ? 0.12 : 0.075, 0]} />
              <meshStandardMaterial
                color={isActive ? "#F1D77A" : "#C8CCD4"}
                metalness={0.85}
                roughness={0.18}
                emissive={isActive ? "#D4AF37" : "#3A3E47"}
                emissiveIntensity={isActive ? 1.4 : 0.3}
              />
            </mesh>
            {isActive && (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.18, 0.21, 32]} />
                <meshBasicMaterial
                  color="#E7C96D"
                  side={THREE.DoubleSide}
                  transparent
                  opacity={0.8}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

export default function HeroOrbitalCanvas({
  activeIndex,
  pointerX,
  pointerY,
}: OrbitalRigProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.35, 6.2], fov: 40 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 5, 4]} intensity={1.8} color="#FFF4D6" />
      <directionalLight position={[-5, -2, -3]} intensity={0.8} color="#B8C5DB" />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.2}
          position={[4, 4, 3]}
          scale={[6, 3, 1]}
          color="#FFF2CC"
        />
        <Lightformer
          form="ring"
          intensity={1.2}
          position={[-4, 2, -2]}
          scale={5}
          color="#A9B7CC"
        />
      </Environment>
      <OrbitalRig
        activeIndex={activeIndex}
        pointerX={pointerX}
        pointerY={pointerY}
      />
    </Canvas>
  );
}
