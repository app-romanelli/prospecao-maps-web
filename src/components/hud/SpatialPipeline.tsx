import React, { useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CatmullRomCurve3, Vector3 } from 'three';

interface SpatialPipelineProps {
  kpis: { vistos: number; cards: number; aprovados: number };
}

const Core: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.x += delta * 0.5;
      meshRef.current.rotation.y += delta * 0.5;
      meshRef.current.rotation.z += delta * 0.3;
    }
  });

  return (
    <mesh ref={meshRef} position={[0, 0, 0]}>
      <icosahedronGeometry args={[1.2, 0]} />
      <meshBasicMaterial color="#00F0FF" wireframe transparent opacity={0.6} />
    </mesh>
  );
};

const Trail: React.FC = () => {
  const points = [];
  const curve = new CatmullRomCurve3([
    new Vector3(-5, 0, 0),
    new Vector3(-2, 2, 0),
    new Vector3(2, -2, 0),
    new Vector3(5, 0, 0),
  ]);
  for (let i = 0; i <= 50; i++) {
    points.push(curve.getPoint(i / 50));
  }

  return (
    <line>
      <catmullRomCurveGeometry points={points} />
      <lineBasicMaterial color="#00FF88" transparent opacity={0.4} />
    </line>
  );
};

// Helper component for CatmullRomCurve3 geometry
const CatmullRomCurveGeometry: React.FC<{ points: Vector3[] }> = ({ points }) => {
  const geometryRef = useRef<THREE.BufferGeometry>(null);

  if (!geometryRef.current) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    geometryRef.current = geometry;
  }

  return <primitive object={geometryRef.current} />;
};

const Spheres: React.FC = () => {
  const spheres = [
    { position: [-3, 1, -2], color: '#00F0FF', size: 0.4 },
    { position: [3, -1, 2], color: '#00FF88', size: 0.5 },
    { position: [-1, -2, 4], color: '#FF6B00', size: 0.3 },
    { position: [2, 2, -4], color: '#C084FC', size: 0.4 },
  ];

  return (
    <>
      {spheres.map((s, i) => (
        <mesh key={i} position={s.position}>
          <sphereGeometry args={[s.size, 16, 16]} />
          <meshBasicMaterial color={s.color} transparent opacity={0.8} />
        </mesh>
      ))}
    </>
  );
};

export const SpatialPipeline: React.FC<SpatialPipelineProps> = ({ kpis }) => {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null);
  const [target, setTarget] = useState(new Vector3(0, 0, 5));

  useFrame((state, delta) => {
    if (cameraRef.current) {
      cameraRef.current.position.lerp(target, delta * 0.1);
      cameraRef.current.lookAt(0, 0, 0);
    }
  });

  return (
    <Canvas
      camera={{ position: [0, 0, 6], fov: 45 }}
      shadows
      gl={{ antialias: true, alpha: true }}
    >
      <fog color="#05070A" near={1} far={50} />
      <ambientLight intensity={0.3} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#00F0FF" />
      <pointLight position={[-10, -10, 10]} intensity={0.5} color="#00FF88" />
      <grid
        args={[50, 50]}
        cellSize={1}
        thickness={1}
        color="#00F0FF"
        sectionColor="#FFFFFF/05"
        sectionSize={10}
      />
      <Core />
      <Trail />
      <Spheres />
      <mesh>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.1} />
      </mesh>
      <mesh position={[5, 0, -5]}>
        <boxGeometry args={[0.4, 0.4, 0.4]} />
        <meshBasicMaterial color="#FF6B00" transparent opacity={0.15} />
      </mesh>
      <mesh position={[-5, 0, 5]}>
        <boxGeometry args={[0.4, 0.4, 0.4]} />
        <meshBasicMaterial color="#C084FC" transparent opacity={0.15} />
      </mesh>
    </Canvas>
  );
};