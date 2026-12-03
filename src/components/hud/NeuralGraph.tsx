import React, { useRef, useState, useEffect } from 'react';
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
  size: number;
  type: 'card' | 'aprovado' | 'decorativo';
}

const generateNodes = (cards: number, aprovados: number): NodeData[] => {
  const result: NodeData[] = [];
  
  // Nodes para CARDS (cyan) - camada externa
  const cardRadius = 10;
  for (let i = 0; i < Math.max(1, Math.ceil(cards / 10)); i++) {
    const angle = (i / Math.max(1, Math.ceil(cards / 10))) * Math.PI * 2;
    result.push({
      id: `card-${i}`,
      color: '#00F0FF',
      x: Math.cos(angle) * cardRadius,
      y: (Math.random() - 0.5) * 2,
      z: Math.sin(angle) * cardRadius,
      size: 0.4,
      type: 'card',
    });
  }

  // Nodes para APROVADOS (lime) - camada intermediária, brilhantes
  const aprovadoRadius = 6;
  for (let i = 0; i < Math.max(1, Math.ceil(aprovados / 5)); i++) {
    const angle = (i / Math.max(1, Math.ceil(aprovados / 5))) * Math.PI * 2 + Math.PI / 4;
    result.push({
      id: `aprovado-${i}`,
      color: '#00FF88',
      x: Math.cos(angle) * aprovadoRadius,
      y: (Math.random() - 0.5) * 1.5,
      z: Math.sin(angle) * aprovadoRadius,
      size: 0.6,
      type: 'aprovado',
    });
  }

  // Nodes decorativos (purple) - centro
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    result.push({
      id: `decorativo-${i}`,
      color: '#C084FC',
      x: Math.cos(angle) * 2,
      y: (Math.random() - 0.5) * 0.5,
      z: Math.sin(angle) * 2,
      size: 0.2,
      type: 'decorativo',
    });
  }

  return result;
};

const NeuralNetwork: React.FC<{ nodes: NodeData[] }> = ({ nodes }) => {
  const nodesRef = useRef<THREE.Group>(null);
  const connectionsRef = useRef<THREE.LineSegments>(null);

  // Gerar conexões entre nós próximos
  const getConnections = () => {
    const connections: { from: NodeData; to: NodeData }[] = [];
    const maxDistance = 12;
    
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dz = nodes[i].z - nodes[j].z;
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        
        if (distance < maxDistance) {
          connections.push({ from: nodes[i], to: nodes[j] });
        }
      }
    }
    return connections;
  };

  const connections = getConnections();

  useFrame((state, delta) => {
    if (nodesRef.current) {
      nodesRef.current.rotation.y += delta * 0.02;
      nodesRef.current.rotation.x += delta * 0.01;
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
            opacity={0.1}
          />
        </line>
      ))}

      {/* Nodes */}
      {nodes.map((n) => (
        <mesh key={n.id} position={[n.x, n.y, n.z]}>
          <sphereGeometry args={[n.size, 16, 16]} />
          <meshBasicMaterial 
            color={n.color} 
            transparent 
            opacity={n.type === 'aprovado' ? 1.0 : 0.8} 
          />
          {/* Glow effect para aprovados */}
          {n.type === 'aprovado' && (
            <mesh scale={1.3}>
              <sphereGeometry args={[n.size, 16, 16]} />
              <meshBasicMaterial 
                color={n.color} 
                transparent 
                opacity={0.2} 
              />
            </mesh>
          )}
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
    <Canvas
      camera={{ position: [0, 5, 20], fov: 45 }}
      gl={{ antialias: true, alpha: true }}
    >
      <ambientLight intensity={0.4} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#00F0FF" />
      <pointLight position={[-10, -10, 10]} intensity={0.5} color="#00FF88" />
      <NeuralNetwork nodes={nodes} />
    </Canvas>
  );
};