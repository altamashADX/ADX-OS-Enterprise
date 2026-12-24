"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

function AtmosphericEmbers({
  pointerRef,
  count = 260,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  count?: number;
}) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const { geometry, initialUniforms } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = a - Math.floor(a);
      const b = Math.sin(i * 78.233 + 1.3) * 43758.5453;
      const r2 = b - Math.floor(b);
      const c = Math.sin(i * 45.164 + 2.7) * 43758.5453;
      const r3 = c - Math.floor(c);

      positions[i * 3] = (r1 - 0.5) * 14;
      positions[i * 3 + 1] = (r2 - 0.5) * 8;
      positions[i * 3 + 2] = (r3 - 0.5) * 6;
      scales[i] = 0.8 + r1 * 2.2;
      seeds[i] = r2 * 6.283;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    return {
      geometry: geo,
      initialUniforms: { uTime: { value: 0 } },
    };
  }, [count]);

  useFrame((state, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
    if (pointsRef.current) {
      const dt = Math.min(delta, 0.05);
      pointsRef.current.rotation.y = THREE.MathUtils.lerp(
        pointsRef.current.rotation.y,
        pointerRef.current.x * 0.08,
        dt * 1.8,
      );
      pointsRef.current.rotation.x = THREE.MathUtils.lerp(
        pointsRef.current.rotation.x,
        pointerRef.current.y * 0.04,
        dt * 1.8,
      );
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={initialUniforms}
        vertexShader={/* glsl */ `
          uniform float uTime;
          attribute float aScale;
          attribute float aSeed;
          varying float vAlpha;
          void main() {
            vec3 pos = position;
            pos.y += sin(uTime * 0.25 + aSeed) * 0.25;
            pos.x += cos(uTime * 0.18 + aSeed * 1.3) * 0.18;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = aScale * (28.0 / -mvPosition.z);
            vAlpha = 0.22 + 0.35 * sin(uTime * 0.6 + aSeed * 2.1);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={/* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            float strength = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(vec3(0.95, 0.84, 0.52), strength * vAlpha);
          }
        `}
      />
    </points>
  );
}

export default function AmbientParticlesCanvas({
  pointerRef,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 5.5], fov: 50 }}
      gl={{
        antialias: false,
        alpha: true,
        powerPreference: "high-performance",
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <AtmosphericEmbers pointerRef={pointerRef} count={240} />
    </Canvas>
  );
}
