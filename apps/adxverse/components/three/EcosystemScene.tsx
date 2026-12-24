"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, Line } from "@react-three/drei";
import * as THREE from "three";

interface EcosystemSceneProps {
  activeIndex: number;
  onSelect: (index: number) => void;
  scrollProgressRef: React.MutableRefObject<number>;
}

const ORBIT_RADIUS = 2.65;

function DivisionMonolith({
  index,
  position,
  angle,
  isActive,
  onSelect,
}: {
  index: number;
  position: [number, number, number];
  angle: number;
  isActive: boolean;
  onSelect: (index: number) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const crownRef = useRef<THREE.Group | null>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      const targetY = isActive ? 0.24 : Math.sin(t * 0.9 + index * 1.3) * 0.04;
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        targetY,
        dt * 4,
      );
      const targetScale = isActive ? 1.07 : 1.0;
      groupRef.current.scale.setScalar(
        THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, dt * 4.5),
      );
    }
    if (crownRef.current) {
      crownRef.current.rotation.y += dt * (isActive ? 0.65 : 0.18);
    }
  });

  const accentColor = isActive ? "#E7C96D" : "#9BA2AE";
  const bodyColor = isActive ? "#3A3E48" : "#282B33";
  const emissiveIntensity = isActive ? 0.95 : 0.14;

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, -angle + Math.PI / 2, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(index);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Stepped architectural plinth */}
      <mesh position={[0, -0.58, 0]}>
        <cylinderGeometry args={[0.56, 0.66, 0.14, 6]} />
        <meshStandardMaterial color="#141518" metalness={0.78} roughness={0.38} />
      </mesh>

      {/* Main precision column */}
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.62, 1.15, 0.62]} />
        <meshStandardMaterial
          color={bodyColor}
          metalness={0.82}
          roughness={0.28}
        />
      </mesh>

      {/* Recessed vertical gold hairline ribs */}
      <mesh position={[0, 0.05, 0.315]}>
        <boxGeometry args={[0.045, 0.96, 0.015]} />
        <meshStandardMaterial
          color={accentColor}
          metalness={0.92}
          roughness={0.2}
          emissive={isActive ? "#D4AF37" : "#2D291C"}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
      <mesh position={[0, 0.05, -0.315]}>
        <boxGeometry args={[0.045, 0.96, 0.015]} />
        <meshStandardMaterial
          color={accentColor}
          metalness={0.92}
          roughness={0.2}
          emissive={isActive ? "#D4AF37" : "#2D291C"}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>

      {/* Brushed collar band */}
      <mesh position={[0, 0.65, 0]}>
        <boxGeometry args={[0.68, 0.05, 0.68]} />
        <meshStandardMaterial
          color={isActive ? "#D4AF37" : "#AEB3BD"}
          metalness={0.9}
          roughness={0.22}
          emissive={isActive ? "#8A6D1B" : "#111216"}
          emissiveIntensity={isActive ? 0.5 : 0.05}
        />
      </mesh>

      {/* Distinct sculptural crown for each division */}
      <group ref={crownRef} position={[0, 0.98, 0]}>
        {index === 0 && (
          /* ADX AI — Neural octahedron core with ring */
          <>
            <mesh>
              <octahedronGeometry args={[0.24, 0]} />
              <meshStandardMaterial
                color={isActive ? "#F2DA83" : "#C5C5C5"}
                metalness={0.9}
                roughness={0.18}
                emissive={isActive ? "#D4AF37" : "#2A2E36"}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.32, 0.016, 12, 48]} />
              <meshStandardMaterial color={accentColor} metalness={0.9} roughness={0.22} />
            </mesh>
          </>
        )}
        {index === 1 && (
          /* ADX Growth — Ascending layered fins */
          <>
            <mesh position={[-0.14, -0.06, 0]}>
              <boxGeometry args={[0.09, 0.28, 0.34]} />
              <meshStandardMaterial color="#BFC4CE" metalness={0.85} roughness={0.26} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.09, 0.44, 0.34]} />
              <meshStandardMaterial
                color={accentColor}
                metalness={0.92}
                roughness={0.18}
                emissive={isActive ? "#D4AF37" : "#2A261A"}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
            <mesh position={[0.14, 0.1, 0]}>
              <boxGeometry args={[0.09, 0.56, 0.34]} />
              <meshStandardMaterial color="#E6E8ED" metalness={0.88} roughness={0.2} />
            </mesh>
          </>
        )}
        {index === 2 && (
          /* ADX Digital — Precision nested wireframe cube */
          <>
            <mesh>
              <boxGeometry args={[0.36, 0.36, 0.36]} />
              <meshStandardMaterial
                color={isActive ? "#D4AF37" : "#C5C5C5"}
                metalness={0.88}
                roughness={0.2}
                wireframe
              />
            </mesh>
            <mesh>
              <boxGeometry args={[0.18, 0.18, 0.18]} />
              <meshStandardMaterial
                color={accentColor}
                metalness={0.9}
                roughness={0.18}
                emissive={isActive ? "#D4AF37" : "#2A261A"}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
          </>
        )}
        {index === 3 && (
          /* ADX Nexus — Cantilevered architectural portal */
          <>
            <mesh position={[-0.16, -0.02, 0]}>
              <boxGeometry args={[0.1, 0.42, 0.24]} />
              <meshStandardMaterial color="#C8CCD4" metalness={0.86} roughness={0.28} />
            </mesh>
            <mesh position={[0.16, -0.02, 0]}>
              <boxGeometry args={[0.1, 0.42, 0.24]} />
              <meshStandardMaterial color="#C8CCD4" metalness={0.86} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.58, 0.1, 0.3]} />
              <meshStandardMaterial
                color={accentColor}
                metalness={0.92}
                roughness={0.2}
                emissive={isActive ? "#D4AF37" : "#2A261A"}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
          </>
        )}
        {index === 4 && (
          /* ADX Studios — Sculpted faceted pavilion dome */
          <>
            <mesh rotation={[0, Math.PI / 4, 0]}>
              <icosahedronGeometry args={[0.25, 0]} />
              <meshStandardMaterial
                color={isActive ? "#F2DA83" : "#D4D8E0"}
                metalness={0.88}
                roughness={0.22}
                emissive={isActive ? "#D4AF37" : "#282A30"}
                emissiveIntensity={emissiveIntensity}
              />
            </mesh>
            <mesh position={[0, -0.18, 0]}>
              <cylinderGeometry args={[0.3, 0.34, 0.08, 16]} />
              <meshStandardMaterial color={accentColor} metalness={0.9} roughness={0.24} />
            </mesh>
          </>
        )}
      </group>

      {/* Halo floor indicator beneath active division */}
      {isActive && (
        <mesh position={[0, -0.63, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.68, 0.78, 48]} />
          <meshBasicMaterial color="#E7C96D" transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}

function EcosystemAssembly({
  activeIndex,
  onSelect,
  scrollProgressRef,
}: EcosystemSceneProps) {
  const worldRef = useRef<THREE.Group | null>(null);
  const coreHaloRef = useRef<THREE.Mesh | null>(null);

  const divisions = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return {
          index: i,
          angle,
          position: [
            Math.cos(angle) * ORBIT_RADIUS,
            0,
            Math.sin(angle) * ORBIT_RADIUS,
          ] as [number, number, number],
        };
      }),
    [],
  );

  // Focus selected division subtly toward the viewer
  const targetRotation = useMemo(() => {
    const active = divisions[activeIndex];
    return -(active?.angle ?? 0) + Math.PI / 2;
  }, [activeIndex, divisions]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (worldRef.current) {
      const scrollOffset = scrollProgressRef.current * 0.65;
      const desired = targetRotation + scrollOffset + Math.sin(t * 0.25) * 0.06;
      worldRef.current.rotation.y = THREE.MathUtils.lerp(
        worldRef.current.rotation.y,
        desired,
        dt * 2.2,
      );
    }
    if (coreHaloRef.current) {
      coreHaloRef.current.rotation.z += dt * 0.14;
    }
  });

  return (
    <group ref={worldRef} position={[0, -0.25, 0]}>
      {/* Central ADXverse Monumental Core */}
      <group>
        {/* Broad architectural foundation */}
        <mesh position={[0, -0.66, 0]}>
          <cylinderGeometry args={[1.05, 1.24, 0.16, 48]} />
          <meshStandardMaterial color="#121316" metalness={0.82} roughness={0.34} />
        </mesh>

        {/* Central monolith spire */}
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.38, 0.68, 2.2, 8]} />
          <meshStandardMaterial color="#30343E" metalness={0.82} roughness={0.28} />
        </mesh>

        {/* Gold spire crown */}
        <mesh position={[0, 1.72, 0]}>
          <coneGeometry args={[0.24, 0.6, 8]} />
          <meshStandardMaterial
            color="#E7C96D"
            metalness={0.94}
            roughness={0.16}
            emissive="#8A6D1B"
            emissiveIntensity={0.65}
          />
        </mesh>

        {/* Central luminous hairline collar */}
        <mesh ref={coreHaloRef} position={[0, 0.65, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.88, 0.018, 16, 96]} />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.92}
            roughness={0.18}
            emissive="#A68728"
            emissiveIntensity={0.6}
          />
        </mesh>
      </group>

      {/* Outer datum rings linking all five divisions equally */}
      <mesh position={[0, -0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ORBIT_RADIUS - 0.04, ORBIT_RADIUS + 0.04, 128]} />
        <meshStandardMaterial
          color="#C5C5C5"
          metalness={0.85}
          roughness={0.3}
          transparent
          opacity={0.45}
        />
      </mesh>
      <mesh position={[0, -0.63, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ORBIT_RADIUS + 0.62, ORBIT_RADIUS + 0.65, 128]} />
        <meshBasicMaterial color="#D4AF37" transparent opacity={0.24} />
      </mesh>

      {/* Precision tension bridges connecting center core to each division */}
      {divisions.map((div) => {
        const isActive = div.index === activeIndex;
        return (
          <Line
            key={`bridge-${div.index}`}
            points={[
              [0, 0.65, 0],
              [div.position[0], 0.65, div.position[2]],
            ]}
            color={isActive ? "#E7C96D" : "#6F7682"}
            lineWidth={isActive ? 2.2 : 1.0}
            transparent
            opacity={isActive ? 0.95 : 0.4}
          />
        );
      })}

      {/* Five Equal-Priority Division Monoliths */}
      {divisions.map((div) => (
        <DivisionMonolith
          key={div.index}
          index={div.index}
          position={div.position}
          angle={div.angle}
          isActive={div.index === activeIndex}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

export default function EcosystemScene({
  activeIndex,
  onSelect,
  scrollProgressRef,
}: EcosystemSceneProps) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 3.3, 8.2], fov: 38 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      }}
      onCreated={({ camera }) => {
        camera.lookAt(0, 0.2, 0);
      }}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 8, 5]} intensity={2.6} color="#FFF7E2" />
      <directionalLight position={[-6, 4, 4]} intensity={1.6} color="#CED9EC" />
      <directionalLight position={[0, 3, -7]} intensity={1.4} color="#DCE4F0" />
      <pointLight position={[0, 2.2, 0]} intensity={1.8} color="#D4AF37" distance={7} />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[4, 6, 4]}
          scale={[8, 4, 1]}
          color="#FFF2CC"
        />
        <Lightformer
          form="ring"
          intensity={1.5}
          position={[-5, 3, -3]}
          scale={6}
          color="#A4B4CC"
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          position={[0, -3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[10, 10, 1]}
          color="#2A2B30"
        />
      </Environment>
      <EcosystemAssembly
        activeIndex={activeIndex}
        onSelect={onSelect}
        scrollProgressRef={scrollProgressRef}
      />
    </Canvas>
  );
}
