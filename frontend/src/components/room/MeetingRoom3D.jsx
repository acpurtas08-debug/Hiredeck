// 3D-Meetingraum einer Investmentbank am Abend (React Three Fiber, alles prozedural – keine Downloads):
// Fensterfront mit Skyline, Glastisch, Lederstühle, warme Pendelleuchten, Bloom + Tiefenschärfe.
// Die Avatare (TalkingHead) liegen als transparente Ebene davor; Kamerafahrt/Schwenk passen dazu.
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";

function skylineTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#05070f";
  g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 6) {
    for (let x = 3; x < 61; x += 6) {
      if (Math.random() < 0.42) {
        g.fillStyle = Math.random() < 0.8 ? "#ffcf8a" : "#9fc4ff";
        g.globalAlpha = 0.45 + Math.random() * 0.55;
        g.fillRect(x, y, 3, 3);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function Skyline() {
  const tex = useMemo(skylineTexture, []);
  const buildings = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => {
        const w = 0.8 + Math.random() * 1.6;
        const h = 2 + Math.random() * 9 + (i % 7 === 0 ? 6 : 0);
        return { x: -30 + i * 1.3 + Math.random() * 0.5, z: -24 - Math.random() * 12, w: w * 1.3, h, d: 0.8 + Math.random() * 1.5 };
      }),
    [],
  );
  return (
    <group position={[0, -5.5, 0]}>
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial color="#0b0f1c" emissive="#ffffff" emissiveMap={tex} emissiveIntensity={1.6} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `varying vec3 vP;
          void main(){
            float h = normalize(vP).y;
            vec3 horizon = vec3(0.95, 0.45, 0.25);
            vec3 mid = vec3(0.35, 0.18, 0.42);
            vec3 top = vec3(0.03, 0.05, 0.14);
            vec3 col = mix(horizon, mid, smoothstep(-0.05, 0.18, h));
            col = mix(col, top, smoothstep(0.15, 0.6, h));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    [],
  );
  return (
    <mesh material={mat}>
      <sphereGeometry args={[60, 32, 16]} />
    </mesh>
  );
}

function Chair({ x }) {
  return (
    <group position={[x, 0, -0.9]}>
      <mesh position={[0, 1.35, 0]}>
        <boxGeometry args={[0.78, 1.35, 0.14]} />
        <meshStandardMaterial color="#1a1412" roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.62, 0.25]}>
        <boxGeometry args={[0.72, 0.12, 0.62]} />
        <meshStandardMaterial color="#1a1412" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Room({ panel }) {
  return (
    <>
      <Sky />
      <Skyline />
      {/* Fensterfront: Sprossen */}
      {[-6, -3, 0, 3, 6].map((x) => (
        <mesh key={x} position={[x, 2, -6]}>
          <boxGeometry args={[0.08, 8, 0.08]} />
          <meshStandardMaterial color="#111318" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0.05, -6]}>
        <boxGeometry args={[16, 0.1, 0.12]} />
        <meshStandardMaterial color="#111318" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Boden */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#1d1510" roughness={0.35} metalness={0.2} />
      </mesh>
      {/* Stühle hinter den Interviewern */}
      {(panel ? [-1.15, 1.15] : [0]).map((x) => <Chair key={x} x={x} />)}
      {/* Glastisch */}
      <mesh position={[0, 0.78, 0.75]}>
        <boxGeometry args={[4.6, 0.05, 1.6]} />
        <meshPhysicalMaterial color="#cfe3ff" transmission={0.9} roughness={0.05} thickness={0.4} ior={1.45} transparent opacity={0.55} />
      </mesh>
      {[-2, 2].map((x) => (
        <mesh key={x} position={[x, 0.39, 0.75]}>
          <cylinderGeometry args={[0.03, 0.03, 0.78]} />
          <meshStandardMaterial color="#a8a29e" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {/* Pendelleuchten */}
      {[-1.4, 0, 1.4].map((x) => (
        <group key={x} position={[x, 3.3, 0.9]}>
          <mesh>
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
          </mesh>
          <pointLight color="#ffc98a" intensity={3.2} distance={6} decay={1.6} />
        </group>
      ))}
      <ambientLight intensity={0.35} color="#ffe2c4" />
      <directionalLight position={[0, 4, -8]} intensity={0.6} color="#7f9cff" />
    </>
  );
}

function CameraRig({ intro, focusX }) {
  const t0 = useRef(null);
  useFrame(({ camera, clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const k = intro ? Math.min(1, (clock.elapsedTime - t0.current) / 3.6) : 1;
    const e = 1 - Math.pow(1 - k, 3); // easeOutCubic
    const tx = THREE.MathUtils.lerp(0, focusX, 0.5);
    camera.position.x += (tx - camera.position.x) * 0.03;
    camera.position.y = THREE.MathUtils.lerp(2.5, 1.55, e) + Math.sin(clock.elapsedTime * 0.3) * 0.01;
    camera.position.z = THREE.MathUtils.lerp(10, 5.2, e);
    camera.lookAt(camera.position.x * 0.6, 1.3, 0);
  });
  return null;
}

export default function MeetingRoom3D({ panel = false, intro = true, focusX = 0 }) {
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.5, 10], fov: 40 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <Room panel={panel} />
      <CameraRig intro={intro} focusX={focusX} />
      <EffectComposer>
        <DepthOfField focusDistance={0.012} focalLength={0.04} bokehScale={3.2} />
        <Bloom intensity={0.8} luminanceThreshold={0.55} luminanceSmoothing={0.3} mipmapBlur />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
