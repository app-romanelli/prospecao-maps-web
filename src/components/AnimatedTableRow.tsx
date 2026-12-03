import React from 'react';
import { motion } from 'framer-motion';
import { Registro } from '../App';

interface AnimatedTableRowProps {
  record: Registro;
  index: number;
  onSelect: (record: Registro) => void;
}

export const AnimatedTableRow: React.FC<AnimatedTableRowProps> = ({ record, index, onSelect }) => {
  return (
    <motion.tr
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="border-b border-[#FFFFFF]/05 hover:bg-[#FFFFFF]/05 cursor-pointer transition-colors"
      onClick={() => onSelect(record)}
    >
      <td className="py-2 text-[#FFFFFF] hover:text-[#00F0FF] transition-colors">{record.nome_empresa}</td>
      <td className="py-2 text-[#FFFFFF]/70">{record.categoria}</td>
      <td className="py-2 text-[#FFFFFF]/70">{record.bairro}</td>
      <td className="py-2 text-center text-[#00F0FF]">{record.nota_google}</td>
      <td className="py-2 text-center text-[#FFFFFF]/70">{record.numero_avaliacoes}</td>
      <td className="py-2">
        {record.whatsapp ? (
          <a
            href={record.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#00FF88] hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {record.whatsapp}
          </a>
        ) : (
          <span className="text-[#FFFFFF]/30">—</span>
        )}
      </td>
      <td className="py-2 text-[#FFFFFF]/70">{record.nivel_presenca}</td>
    </motion.tr>
  );
};
