'use client';

import type { ReactNode } from 'react';
import { CascaLateral } from '@/componentes/CascaLateral';
import type { ItemNavegacao } from '@/componentes/MenuConta';
import { nomeExibido } from '../_tipos/acesso';
import { useSessao } from './ProvedorSessao';
import { filtrarPorPapel } from './permissoes';

const NAVEGACAO: ItemNavegacao[] = [
  { rotulo: 'Empresas', href: '/upp/empresas', icone: 'empresa' },
  { rotulo: 'Perfis', href: '/upp/perfis', icone: 'usuarios' },
  { rotulo: 'Preços e cotação', href: '/upp/precos', icone: 'moeda' },
  { rotulo: 'Administradores', href: '/upp/administradores', icone: 'cadeado' },
  { rotulo: 'Auditoria', href: '/upp/auditoria', icone: 'arquivo' },
  { rotulo: 'Ambiente', href: '/upp/ambiente', icone: 'monitor' },
  { rotulo: 'Guias', href: '/upp/guias', icone: 'ajuda' },
];

/** O catalogo global fica no menu da conta, fora da navegacao da area (decisao do dono, D-R2-5). */
const CATALOGO_GLOBAL: ItemNavegacao[] = [
  { rotulo: 'Habilidades (catálogo global)', href: '/habilidades', icone: 'faisca' },
  { rotulo: 'Provedores de IA (catálogo global)', href: '/provedores', icone: 'caixa' },
];

/** Casca da conta Upp: a mesma barra lateral do cliente, com os destinos da Upp. Usada em `/upp/*` e nas telas globais de Habilidades e Provedores. */
export function EstruturaUpp({ children }: { children: ReactNode }) {
  const { sessao, sair, saindo } = useSessao();
  return (
    <CascaLateral
      itens={filtrarPorPapel(NAVEGACAO, sessao)}
      inicio="/upp/empresas"
      eyebrow="Área da Upp"
      conta={{
        nome: nomeExibido(sessao),
        detalhe: 'Conta da Upp',
        empresa: sessao.pessoa?.nome ? sessao.conta.nome : undefined,
        aoSair: sair,
        saindo,
        extras: filtrarPorPapel(CATALOGO_GLOBAL, sessao),
      }}
    >
      {children}
    </CascaLateral>
  );
}
