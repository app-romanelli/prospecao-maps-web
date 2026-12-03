import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  falhou: boolean;
  mensagem: string;
}

// Isola falhas do viewport 3D (WebGL ausente, driver antigo, erro de cena):
// a HUD e a coleta continuam utilizáveis mesmo se o canvas quebrar.
export class ViewportBoundary extends React.Component<Props, State> {
  state: State = { falhou: false, mensagem: '' };

  static getDerivedStateFromError(erro: unknown): State {
    return { falhou: true, mensagem: erro instanceof Error ? erro.message : String(erro) };
  }

  componentDidCatch(erro: unknown) {
    console.error('[viewport-3d] falha isolada:', erro);
  }

  render() {
    if (this.state.falhou) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#FF6B00]">
            viewport 3d indisponível
          </span>
          <span className="text-[10px] font-mono text-[#FFFFFF]/40 break-all">
            {this.state.mensagem || 'WebGL não disponível neste ambiente'}
          </span>
          <span className="text-[10px] font-mono text-[#FFFFFF]/30">coleta e tabela seguem operacionais</span>
        </div>
      );
    }
    return this.props.children;
  }
}
