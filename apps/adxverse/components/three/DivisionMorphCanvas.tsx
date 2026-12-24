"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const DIVISION_MOODS = [
  { freq: 1.35, amp: 0.26, rim: "#E7C96D", accent: "#FFF4C2", core: "#161518", rotSpeed: 0.14 }, // AI
  { freq: 0.85, amp: 0.34, rim: "#D4B878", accent: "#F5EAD2", core: "#181715", rotSpeed: 0.11 }, // Growth
  { freq: 1.75, amp: 0.16, rim: "#B8C7DC", accent: "#E7F0FA", core: "#10141A", rotSpeed: 0.18 }, // Digital
  { freq: 0.65, amp: 0.36, rim: "#C99A4E", accent: "#F7DC9C", core: "#191511", rotSpeed: 0.08 }, // Nexus
  { freq: 1.05, amp: 0.29, rim: "#DED7C7", accent: "#FFFFFF", core: "#181716", rotSpeed: 0.1 },   // Studios
];

function MorphingCore({ activeIndex }: { activeIndex: number }) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const wireRef = useRef<THREE.Mesh | null>(null);

  const initialUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFreq: { value: DIVISION_MOODS[0].freq },
      uAmp: { value: DIVISION_MOODS[0].amp },
      uRim: { value: new THREE.Color(DIVISION_MOODS[0].rim) },
      uAccent: { value: new THREE.Color(DIVISION_MOODS[0].accent) },
      uCore: { value: new THREE.Color(DIVISION_MOODS[0].core) },
    }),
    [],
  );

  const targetRim = useMemo(() => new THREE.Color(), []);
  const targetAccent = useMemo(() => new THREE.Color(), []);
  const targetCore = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const mood = DIVISION_MOODS[activeIndex] ?? DIVISION_MOODS[0];

    if (matRef.current) {
      const u = matRef.current.uniforms;
      u.uTime.value = state.clock.elapsedTime;
      u.uFreq.value = THREE.MathUtils.lerp(u.uFreq.value, mood.freq, dt * 2.5);
      u.uAmp.value = THREE.MathUtils.lerp(u.uAmp.value, mood.amp, dt * 2.5);

      targetRim.set(mood.rim);
      targetAccent.set(mood.accent);
      targetCore.set(mood.core);

      u.uRim.value.lerp(targetRim, dt * 2.5);
      u.uAccent.value.lerp(targetAccent, dt * 2.5);
      u.uCore.value.lerp(targetCore, dt * 2.5);
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += dt * mood.rotSpeed;
      meshRef.current.rotation.x = THREE.MathUtils.lerp(
        meshRef.current.rotation.x,
        activeIndex * 0.28,
        dt * 1.8,
      );
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= dt * (mood.rotSpeed * 0.8);
      ringRef.current.rotation.x = THREE.MathUtils.lerp(
        ringRef.current.rotation.x,
        Math.PI * 0.42 + activeIndex * 0.14,
        dt * 2,
      );
    }
    if (wireRef.current) {
      wireRef.current.rotation.y -= dt * (mood.rotSpeed * 0.6);
      wireRef.current.rotation.z += dt * 0.05;
    }
  });

  return (
    <group position={[0.9, 0, 0]}>
      <mesh ref={meshRef}>
        <torusKnotGeometry args={[1.25, 0.24, 180, 28, 2, 3]} />
        <shaderMaterial
          ref={matRef}
          uniforms={initialUniforms}
          vertexShader={/* glsl */ `
            uniform float uTime;
            uniform float uFreq;
            uniform float uAmp;
            varying vec3 vNormalView;
            varying vec3 vViewPos;
            varying float vWave;
            void main() {
              float w = sin(position.x * uFreq * 1.8 + uTime * 0.7)
                      * cos(position.y * uFreq * 1.6 - uTime * 0.5)
                      * sin(position.z * uFreq * 1.4 + uTime * 0.4);
              vec3 displaced = position + normal * (w * uAmp * 0.32);
              vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
              vViewPos = -mvPos.xyz;
              vNormalView = normalize(normalMatrix * normal);
              vWave = w;
              gl_Position = projectionMatrix * mvPos;
            }
          `}
          fragmentShader={/* glsl */ `
            uniform vec3 uRim;
            uniform vec3 uAccent;
            uniform vec3 uCore;
            varying vec3 vNormalView;
            varying vec3 vViewPos;
            varying float vWave;
            void main() {
              vec3 N = normalize(vNormalView);
              vec3 V = normalize(vViewPos);
              float ndotv = clamp(dot(N, V), 0.0, 1.0);
              float fres = pow(1.0 - ndotv, 3.6);
              float rim = pow(1.0 - ndotv, 6.5);
              vec3 L = normalize(vec3(0.6, 0.8, 0.5));
              float spec = pow(max(dot(N, normalize(L + V)), 0.0), 72.0);
              vec3 col = uCore * 0.45 + uRim * fres * 0.95 + uAccent * rim * 1.1 + vec3(1.0) * spec * 0.7;
              col += uRim * smoothstep(0.15, 0.9, abs(vWave)) * 0.1;
              gl_FragColor = vec4(col, 0.92);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }
          `}
        />
      </mesh>

      <mesh ref={ringRef}>
        <torusGeometry args={[2.35, 0.008, 12, 128]} />
        <meshBasicMaterial color="#D4AF37" transparent opacity={0.48} />
      </mesh>

      <mesh ref={wireRef}>
        <icosahedronGeometry args={[2.0, 1]} />
        <meshBasicMaterial color="#FFFFFF" wireframe transparent opacity={0.07} />
      </mesh>
    </group>
  );
}

export default function DivisionMorphCanvas({ activeIndex }: { activeIndex: number }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 8.2], fov: 40 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <MorphingCore activeIndex={activeIndex} />
    </Canvas>
  );
}
