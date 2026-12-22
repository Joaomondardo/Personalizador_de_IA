'use client';

import type { ReactNode } from 'react';
import { CascaLateral } from '@/componentes/CascaLateral';
import type { ItemNavegacao } from '@/componentes/MenuConta';
import { TEXTOS_DADOS_EMPRESA } from '../_componentes/dados-empresa/textos';
import { ehContaUpp, nomeExibido } from '../_tipos/acesso';
import { EstruturaUpp } from './EstruturaUpp';
import { ProvedorSessao, useSessao } from './ProvedorSessao';

const NAVEGACAO: ItemNavegacao[] = [
  { rotulo: 'Agentes', href: '/agentes', icone: 'agente' },
  { rotulo: TEXTOS_DADOS_EMPRESA.titulo, href: '/empresa', icone: 'empresa' },
  { rotulo: 'Base de conhecimento', href: '/bases', icone: 'livro' },
  { rotulo: 'Integração', href: '/integracao', icone: 'enviar' },
  // "Habilidades" saiu do menu (E4.6): o cliente escolhe as do agente na etapa do editor. A página /habilidades, que liga e desliga
  // para a empresa inteira, segue funcionando pelo endereço direto: a Upp ainda não tem essa ação por empresa.
  { rotulo: 'Guias', href: '/guias', icone: 'ajuda' },
];

function Estrutura({ children }: { children: ReactNode }) {
  const { sessao, sair, saindo } = useSessao();
  // Habilidades e Provedores sao telas comuns: a conta Upp as abre pela casca dela, nao pela do cliente.
  if (ehContaUpp(sessao)) return <EstruturaUpp>{children}</EstruturaUpp>;
  const { conta } = sessao;
  return (
    <CascaLateral
      itens={NAVEGACAO}
      inicio="/agentes"
      conta={{
        nome: nomeExibido(sessao),
        detalhe: 'Conta da empresa',
        empresa: sessao.pessoa?.nome ? conta.nome : undefined,
        aoSair: sair,
        saindo,
      }}
    >
      {children}
    </CascaLateral>
  );
}

/** Shell do cliente: barra lateral (CascaLateral) + corpo com rolagem propria. A navegacao nunca e responsabilidade da tela. */
export function CascaCliente({ children }: { children: ReactNode }) {
  return (
    <ProvedorSessao area="cliente">{() => <Estrutura>{children}</Estrutura>}</ProvedorSessao>
  );
}
