"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const SIMPLEX_NOISE_GLSL = /* glsl */ `
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}

float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0/7.0;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
`;

const VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uFreq;
uniform float uAmp;
uniform vec2 uPointer;

varying vec3 vNormalWorld;
varying vec3 vViewPos;
varying float vDisp;
varying vec3 vPos;

${SIMPLEX_NOISE_GLSL}

void main() {
  vec3 p = position;
  float n1 = snoise(p * uFreq + vec3(uTime * 0.14, uTime * 0.11, -uTime * 0.09));
  float n2 = snoise(p * (uFreq * 2.05) - vec3(uTime * 0.18, -uTime * 0.08, uTime * 0.12)) * 0.35;
  float pointerWave = sin(p.x * 2.2 + uPointer.x * 3.0) * cos(p.y * 2.2 + uPointer.y * 3.0) * 0.06;
  float disp = (n1 + n2) * uAmp + pointerWave;

  // Compute slightly perturbed normal using finite differences for crisp specular ripples
  vec3 eps = vec3(0.025, 0.0, 0.0);
  float nx = snoise((p + eps.xyy) * uFreq + vec3(uTime * 0.14, uTime * 0.11, -uTime * 0.09)) * uAmp;
  float ny = snoise((p + eps.yxy) * uFreq + vec3(uTime * 0.14, uTime * 0.11, -uTime * 0.09)) * uAmp;
  float nz = snoise((p + eps.yyx) * uFreq + vec3(uTime * 0.14, uTime * 0.11, -uTime * 0.09)) * uAmp;
  vec3 displaced = p + normal * disp;
  vec3 perturbedNormal = normalize(normal - (vec3(nx, ny, nz) - n1 * uAmp) * 3.4);

  vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
  vViewPos = -mvPosition.xyz;
  vNormalWorld = normalize(normalMatrix * perturbedNormal);
  vDisp = disp;
  vPos = displaced;

  gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uRimColor;
uniform vec3 uCoreColor;
uniform vec3 uAccentColor;

varying vec3 vNormalWorld;
varying vec3 vViewPos;
varying float vDisp;
varying vec3 vPos;

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(vViewPos);

  float ndotv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 4.6);
  float sharpRim = pow(1.0 - ndotv, 8.5);

  // Dual studio directional key & cool fill lights for razor-sharp chrome reflections
  vec3 L1 = normalize(vec3(0.75, 0.9, 0.65));
  vec3 H1 = normalize(L1 + V);
  float diff1 = max(dot(N, L1), 0.0);
  float spec1 = pow(max(dot(N, H1), 0.0), 96.0);

  vec3 L2 = normalize(vec3(-0.85, -0.3, 0.5));
  vec3 H2 = normalize(L2 + V);
  float diff2 = max(dot(N, L2), 0.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 64.0);

  // Hairline architectural contour lines
  float contour = smoothstep(0.475, 0.5, abs(fract(vPos.y * 6.5 + vDisp * 2.8) - 0.5)) * 0.22;

  // Glossy liquid obsidian core + crisp metallic highlights + tight gold edge rim
  vec3 base = uCoreColor * (0.28 + diff1 * 0.75 + diff2 * 0.35);
  base += vec3(0.95, 0.96, 1.0) * spec1 * 1.4;
  base += vec3(0.62, 0.72, 0.88) * spec2 * 0.75;
  base += uRimColor * fresnel * 1.1;
  base += uAccentColor * sharpRim * 1.5;
  base += uRimColor * contour * (0.18 + fresnel);

  gl_FragColor = vec4(base, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function FloatingDust({ count = 360 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const { geometry, initialUniforms } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random distribution for consistent SSR/CSR visual balance
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = a - Math.floor(a);
      const b = Math.sin(i * 78.233 + 1.7) * 43758.5453;
      const r2 = b - Math.floor(b);
      const c = Math.sin(i * 45.164 + 3.1) * 43758.5453;
      const r3 = c - Math.floor(c);

      const radius = 2.6 + r1 * 5.8;
      const theta = r2 * Math.PI * 2;
      const phi = Math.acos(2 * r3 - 1);

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.7;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 0.6;
      scales[i] = 0.6 + r1 * 1.9;
      seeds[i] = r2 * 6.283;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    return {
      geometry: geo,
      initialUniforms: {
        uTime: { value: 0 },
      },
    };
  }, [count]);

  useFrame((state, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y += Math.min(delta, 0.05) * 0.018;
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
            pos.y += sin(uTime * 0.35 + aSeed) * 0.14;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = aScale * (26.0 / -mvPosition.z);
            vAlpha = 0.25 + 0.35 * sin(uTime * 0.8 + aSeed * 2.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={/* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            float strength = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(vec3(0.92, 0.82, 0.52), strength * vAlpha);
          }
        `}
      />
    </points>
  );
}

function SculptureRig({
  pointerRef,
  scrollRef,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const ringARef = useRef<THREE.Mesh | null>(null);
  const ringBRef = useRef<THREE.Mesh | null>(null);
  const ringCRef = useRef<THREE.Mesh | null>(null);

  const initialUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFreq: { value: 1.18 },
      uAmp: { value: 0.16 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCoreColor: { value: new THREE.Color("#0b0c0f") },
      uRimColor: { value: new THREE.Color("#d4af37") },
      uAccentColor: { value: new THREE.Color("#fae28c") },
    }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const scroll = scrollRef.current;

    if (matRef.current) {
      const u = matRef.current.uniforms;
      u.uTime.value = t;
      u.uPointer.value.x = THREE.MathUtils.lerp(
        u.uPointer.value.x,
        pointerRef.current.x,
        dt * 3,
      );
      u.uPointer.value.y = THREE.MathUtils.lerp(
        u.uPointer.value.y,
        pointerRef.current.y,
        dt * 3,
      );
    }

    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.08;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        pointerRef.current.y * 0.28 + scroll * 0.65,
        dt * 2.5,
      );
      groupRef.current.position.x = THREE.MathUtils.lerp(
        groupRef.current.position.x,
        1.95 - scroll * 0.7,
        dt * 2.5,
      );
      groupRef.current.position.y = Math.sin(t * 0.45) * 0.08 - scroll * 0.55;
      const s = 1 + scroll * 0.28;
      groupRef.current.scale.setScalar(
        THREE.MathUtils.lerp(groupRef.current.scale.x, s, dt * 3),
      );
    }

    if (ringARef.current) {
      ringARef.current.rotation.z += dt * 0.075;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z -= dt * 0.055;
    }
    if (ringCRef.current) {
      ringCRef.current.rotation.y += dt * 0.09;
    }
  });

  return (
    <group ref={groupRef} position={[1.95, 0.05, 0]}>
      {/* Central liquid-obsidian & gold-Fresnel sculptural monolith */}
      <mesh>
        <icosahedronGeometry args={[1.5, 64]} />
        <shaderMaterial
          ref={matRef}
          uniforms={initialUniforms}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
        />
      </mesh>

      {/* Precision architectural gyroscope rings */}
      <mesh ref={ringARef} rotation={[Math.PI * 0.42, 0.22, 0]}>
        <torusGeometry args={[2.55, 0.0085, 16, 160]} />
        <meshStandardMaterial
          color="#D4AF37"
          metalness={0.95}
          roughness={0.18}
          emissive="#7A5E14"
          emissiveIntensity={0.6}
        />
      </mesh>

      <mesh ref={ringBRef} rotation={[Math.PI * 0.56, -0.45, 0.25]}>
        <torusGeometry args={[2.95, 0.0055, 12, 160]} />
        <meshStandardMaterial
          color="#E5E7EB"
          metalness={0.9}
          roughness={0.25}
          transparent
          opacity={0.52}
        />
      </mesh>

      <mesh ref={ringCRef} rotation={[0.18, Math.PI * 0.25, 0.4]}>
        <torusGeometry args={[2.22, 0.004, 10, 128]} />
        <meshBasicMaterial color="#F2DA83" transparent opacity={0.28} />
      </mesh>
    </group>
  );
}

export default function HeroMonolithCanvas({
  pointerRef,
  scrollRef,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number>;
}) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.08, 6.8], fov: 40 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      }}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 6, 4]} intensity={2.2} color="#FFF3D1" />
      <directionalLight position={[-5, -2, -4]} intensity={0.8} color="#9EB2D1" />
      <SculptureRig pointerRef={pointerRef} scrollRef={scrollRef} />
      <FloatingDust count={340} />
    </Canvas>
  );
}
