// "Agent-Orb": Fibonacci-Kugel aus leuchtenden Partikeln (React Three Fiber + Bloom).
// Wird lazy geladen – three.js landet so nur im Bundle-Teil, der es braucht.
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";

const N = 1500;
const LINK_POINTS = 420; // Teilmenge für Verbindungslinien (Performance)

function fibonacciSphere(n) {
  const pos = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    pos[i * 3] = Math.cos(th) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(th) * r;
  }
  return pos;
}

const vertex = /* glsl */ `
  uniform float uTime, uBreath, uImpulse, uScale, uSize;
  attribute float aSeed;
  varying float vY;
  varying float vGlow;
  void main() {
    vec3 p = position;
    // Atmen: Partikel schwingen individuell nach aussen
    float wobble = sin(uTime * 2.2 + aSeed * 6.283) * 0.5 + 0.5;
    p *= 1.0 + uBreath * 0.14 * wobble;
    // Lichtimpuls: Welle läuft von innen nach aussen
    p *= 1.0 + uImpulse * 0.12;
    p *= uScale;
    vY = position.y;
    vGlow = wobble * uBreath + uImpulse;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uSize * (0.7 + aSeed * 0.6) * (1.0 + uImpulse) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColorA, uColorB, uErr;
  uniform float uError, uOpacity;
  varying float vY;
  varying float vGlow;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    vec3 col = mix(uColorA, uColorB, vY * 0.5 + 0.5);
    col = mix(col, uErr, uError);
    col *= 1.0 + vGlow * 0.8;
    gl_FragColor = vec4(col * 1.6, a * uOpacity);
  }
`;

function Orb({ state, pulse }) {
  const group = useRef();
  const core = useRef();
  const lines = useRef();
  const anim = useRef({ rot: 0.15, breath: 0, impulse: 0, scale: 1, error: 0, opacity: 1, core: 0.5, lastPulse: pulse });

  const { geometry, lineGeometry } = useMemo(() => {
    const pos = fibonacciSphere(N);
    const seeds = new Float32Array(N).map(() => Math.random());
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    // Feine Linien zwischen nahen Punkten einer Teilmenge
    const sub = fibonacciSphere(LINK_POINTS);
    const seg = [];
    for (let i = 0; i < LINK_POINTS; i++) {
      for (let j = i + 1; j < LINK_POINTS; j++) {
        const dx = sub[i * 3] - sub[j * 3];
        const dy = sub[i * 3 + 1] - sub[j * 3 + 1];
        const dz = sub[i * 3 + 2] - sub[j * 3 + 2];
        if (dx * dx + dy * dy + dz * dz < 0.028) seg.push(sub[i * 3], sub[i * 3 + 1], sub[i * 3 + 2], sub[j * 3], sub[j * 3 + 1], sub[j * 3 + 2]);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(seg), 3));
    return { geometry: g, lineGeometry: lg };
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBreath: { value: 0 },
      uImpulse: { value: 0 },
      uScale: { value: 1 },
      uSize: { value: 26 },
      uColorA: { value: new THREE.Color("#6366F1") },
      uColorB: { value: new THREE.Color("#22D3EE") },
      uErr: { value: new THREE.Color("#ef4444") },
      uError: { value: 0 },
      uOpacity: { value: 1 },
    }),
    [],
  );

  useFrame((s, dt) => {
    const a = anim.current;
    const t = s.clock.elapsedTime;
    if (pulse !== a.lastPulse) {
      a.lastPulse = pulse;
      a.impulse = 1;
    }
    const target = {
      search: { rot: 0.9, breath: 1, core: 0.6 },
      think: { rot: 0.22, breath: 0.25, core: 1.4 + Math.sin(t * 2.4) * 0.5 },
      work: { rot: 0.4, breath: 0.4, core: 0.8 },
      done: { rot: 1.4, breath: 0, core: 0.2 },
      error: { rot: 0.1, breath: 0, core: 0.3 },
      idle: { rot: 0.15, breath: 0.1, core: 0.5 },
    }[state] || { rot: 0.3, breath: 0.3, core: 0.6 };
    const k = Math.min(1, dt * 3);
    a.rot += (target.rot - a.rot) * k;
    a.breath += (target.breath - a.breath) * k;
    a.core += (target.core - a.core) * k;
    a.impulse *= Math.exp(-dt * 4);
    a.error += ((state === "error" ? 1 : 0) - a.error) * Math.min(1, dt * (state === "error" ? 6 : 1.5));
    if (state === "error" && a.error > 0.95) a.error = 0.95; // kurz rot, dann ruhig
    // Fertig: zusammenziehen und weich auflösen
    const doneT = state === "done" ? 1 : 0;
    a.scale += ((doneT ? 0.35 : 1) - a.scale) * Math.min(1, dt * 1.6);
    a.opacity += ((doneT ? 0 : 1) - a.opacity) * Math.min(1, dt * (doneT ? 1.1 : 3));

    if (group.current) {
      group.current.rotation.y += a.rot * dt;
      group.current.rotation.x = Math.sin(t * 0.25) * 0.25;
    }
    uniforms.uTime.value = t;
    uniforms.uBreath.value = a.breath;
    uniforms.uImpulse.value = a.impulse;
    uniforms.uScale.value = a.scale;
    uniforms.uError.value = a.error;
    uniforms.uOpacity.value = a.opacity;
    if (core.current) {
      core.current.scale.setScalar(0.16 * a.scale * (1 + a.impulse * 0.6));
      core.current.material.opacity = a.opacity;
      core.current.material.color.setRGB(0.55 * a.core + a.error, 0.6 * a.core, 1.0 * a.core).multiplyScalar(1.2);
    }
    if (lines.current) {
      lines.current.material.opacity = 0.18 * a.opacity * (1 + a.impulse);
      lines.current.scale.setScalar(a.scale * (1 + a.impulse * 0.12));
    }
  });

  return (
    <group ref={group}>
      <points geometry={geometry}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={vertex}
          fragmentShader={fragment}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <lineSegments ref={lines} geometry={lineGeometry}>
        <lineBasicMaterial color="#818cf8" transparent opacity={0.18} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <mesh ref={core}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial color="#a5b4fc" transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

export default function AgentOrb3D({ state, pulse, size }) {
  return (
    <Canvas
      style={{ width: size, height: size }}
      dpr={[1, 2]}
      camera={{ position: [0, 0, 3.1], fov: 45 }}
      gl={{ antialias: true, alpha: false, powerPreference: "low-power" }}
      onCreated={({ gl }) => gl.setClearColor("#0b1020")}
    >
      <Orb state={state} pulse={pulse} />
      <EffectComposer>
        <Bloom intensity={0.9} luminanceThreshold={0.15} luminanceSmoothing={0.4} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
