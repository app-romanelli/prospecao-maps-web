// Contrato do backend (src/core.mjs FIELDS) → modelo usado pela HUD.
// O servidor entrega campos como `tipo_negocio` e `nivel_presenca_digital`;
// a UI mostra rótulos próprios, então a tradução fica centralizada aqui.

export interface Registro {
  nome_empresa: string;
  categoria: string;
  endereco: string;
  bairro: string;
  telefone: string;
  whatsapp: string;
  instagram: string;
  site: string;
  nota_google: string;
  numero_avaliacoes: string;
  respondeu_avaliacoes: string;
  pontos_fortes: string;
  pontos_fracos: string;
  nivel_presenca: string;
  publico_alvo: string;
  gancho_abordagem: string;
  pagina_url: string;
  evidencias: {
    pagina_maps: string;
    contatos: Record<string, unknown>;
    avaliacoes: unknown[];
  };
}

type Bruto = Record<string, any>;

function texto(valor: unknown): string {
  return typeof valor === 'string' && valor.trim() ? valor : '';
}

export function normalizarRegistro(bruto: Bruto): Registro {
  const evidencias = (bruto?.evidencias ?? {}) as Bruto;
  return {
    nome_empresa: texto(bruto?.nome_empresa),
    categoria: texto(bruto?.tipo_negocio),
    endereco: texto(bruto?.endereco_completo),
    bairro: texto(bruto?.bairro),
    telefone: texto(bruto?.telefone),
    whatsapp: texto(bruto?.whatsapp),
    instagram: texto(bruto?.instagram),
    site: texto(bruto?.site_oficial),
    nota_google: texto(bruto?.nota_google),
    numero_avaliacoes: texto(bruto?.numero_avaliacoes),
    respondeu_avaliacoes: texto(bruto?.responde_avaliacoes),
    pontos_fortes: texto(bruto?.pontos_fortes),
    pontos_fracos: texto(bruto?.pontos_fracos),
    nivel_presenca: texto(bruto?.nivel_presenca_digital),
    publico_alvo: texto(bruto?.publico_alvo_aparente),
    gancho_abordagem: texto(bruto?.gancho_abordagem),
    pagina_url: texto(evidencias.pagina_maps) || texto(bruto?.pagina_url),
    evidencias: {
      pagina_maps: texto(evidencias.pagina_maps),
      contatos: (evidencias.contatos ?? {}) as Record<string, unknown>,
      avaliacoes: Array.isArray(evidencias.avaliacoes) ? evidencias.avaliacoes : [],
    },
  };
}

export function normalizarRegistros(lista: unknown): Registro[] {
  if (!Array.isArray(lista)) return [];
  return lista.filter((item) => item && typeof item === 'object').map((item) => normalizarRegistro(item as Bruto));
}

// "4,3" (pt-BR) e "4.3" precisam ordenar igual.
export function numeroPt(valor: string | number | undefined): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  const n = Number.parseFloat(String(valor ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
