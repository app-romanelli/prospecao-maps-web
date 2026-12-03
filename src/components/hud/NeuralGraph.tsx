import React, { useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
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
  size: number;
}

const generateNodes = (cards: number, aprovados: number): NodeData[] => {
  const result: NodeData[] = [];
  
  // Nodes para CARDS (cyan) - camada externa
  const cardCount = Math.max(2, Math.ceil(cards / 10));
  for (let i = 0; i < cardCount; i++) {
    const angle = (i / cardCount) * Math.PI * 2;
    result.push({
      id: `card-${i}`,
      color: '#00F0FF',
      x: Math.cos(angle) * 10,
      y: (Math.random() - 0.5) * 2,
      z: Math.sin(angle) * 10,
      size: 0.4,
    });
  }

  // Nodes para APROVADOS (lime) - camada intermediária
  const aprovadoCount = Math.max(1, Math.ceil(aprovados / 5));
  for (let i = 0; i < aprovadoCount; i++) {
    const angle = (i / aprovadoCount) * Math.PI * 2 + Math.PI / 4;
    result.push({
      id: `aprovado-${i}`,
      color: '#00FF88',
      x: Math.cos(angle) * 6,
      y: (Math.random() - 0.5) * 1.5,
      z: Math.sin(angle) * 6,
      size: 0.6,
    });
  }

  // Nodes decorativos (purple) - centro
  for (let i = 0; i < 2; i++) {
    const angle = (i / 2) * Math.PI * 2;
    result.push({
      id: `decorativo-${i}`,
      color: '#C084FC',
      x: Math.cos(angle) * 2,
      y: 0,
      z: Math.sin(angle) * 2,
      size: 0.2,
    });
  }

  return result;
};

const NeuralNetwork: React.FC<{ nodes: NodeData[] }> = ({ nodes }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.02;
    }
  });

  return (
    <group ref={groupRef}>
      {nodes.map((n) => (
        <mesh key={n.id} position={[n.x, n.y, n.z]}>
          <sphereGeometry args={[n.size, 12, 12]} />
          <meshBasicMaterial color={n.color} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
};

export const NeuralGraph: React.FC<NeuralGraphProps> = ({ kpis }) => {
  const [nodes, setNodes] = useState<NodeData[]>(() => generateNodes(kpis.cards, kpis.aprovados));

  useEffect(() => {
    setNodes(generateNodes(kpis.cards, kpis.aprovados));
  }, [kpis.cards, kpis.aprovados]);

  return (
    <Canvas camera={{ position: [0, 5, 20], fov: 45 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.4} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#00F0FF" />
      <pointLight position={[-10, -10, 10]} intensity={0.5} color="#00FF88" />
      <NeuralNetwork nodes={nodes} />
    </Canvas>
  );
};
