import { useState } from 'react';

export type SortColumn = 'nome_empresa' | 'nota_google' | 'numero_avaliacoes' | 'bairro' | 'nivel_presenca' | null;
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

export function useTableSort() {
  const [sort, setSort] = useState<SortState>({ column: 'nota_google', direction: 'desc' });

  const toggleSort = (column: SortColumn) => {
    setSort((prev) => ({
      column,
      direction: prev.column === column && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  return { sort, toggleSort };
}
