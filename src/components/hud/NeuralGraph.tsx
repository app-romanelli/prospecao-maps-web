import React, { useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface NeuralGraphProps {
  kpis: { vistos: number; cards: number; aprovados: number };
}

interface NodeData {
  id: string;
  color: string;
  x: number;
  y: number;
  z: number;
}

const colors = ['#00F0FF', '#00FF88', '#FF6B00', '#C084FC'];

const NeuralNetwork: React.FC = () => {
  const nodesRef = useRef<THREE.Group>(null);
  const [nodes] = useState<NodeData[]>(() => {
    const result: NodeData[] = [];
    const groups = 4;
    const nodesPerGroup = 6;
    const radius = 8;
    for (let g = 0; g < groups; g++) {
      const angleOffset = (g / groups) * Math.PI * 2;
      for (let i = 0; i < nodesPerGroup; i++) {
        const angle = angleOffset + (i / nodesPerGroup) * Math.PI * 2;
        result.push({
          id: `${g}-${i}`,
          color: colors[g],
          x: Math.cos(angle) * radius,
          y: (Math.random() - 0.5) * 4,
          z: Math.sin(angle) * radius,
        });
      }
    }
    return result;
  });

  const connections = nodes.flatMap((n, i) =>
    nodes.slice(i + 1).map((m) => ({ from: n, to: m }))
  );

  useFrame((state, delta) => {
    if (nodesRef.current) {
      nodesRef.current.rotation.y += delta * 0.05;
    }
  });

  return (
    <group ref={nodesRef}>
      {/* Connections */}
      {connections.map((c, i) => (
        <line key={`conn-${i}`}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={2}
              array={new Float32Array([
                c.from.x, c.from.y, c.from.z,
                c.to.x, c.to.y, c.to.z,
              ])}
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial
            color={c.from.color}
            transparent
            opacity={0.15}
          />
        </line>
      ))}

      {/* Nodes */}
      {nodes.map((n, i) => (
        <mesh key={n.id} position={[n.x, n.y, n.z]}>
          <sphereGeometry args={[0.3, 12, 12]} />
          <meshBasicMaterial color={n.color} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
};

export const NeuralGraph: React.FC<NeuralGraphProps> = ({ kpis }) => {
  return (
    <Canvas
      camera={{ position: [0, 0, 18], fov: 45 }}
      gl={{ antialias: true, alpha: true }}
    >
      <ambientLight intensity={0.4} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#00F0FF" />
      <pointLight position={[-10, -10, 10]} intensity={0.5} color="#00FF88" />
      <NeuralNetwork />
    </Canvas>
  );
};