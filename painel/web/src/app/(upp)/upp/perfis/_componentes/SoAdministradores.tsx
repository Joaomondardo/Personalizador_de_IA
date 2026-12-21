'use client';

import type { ReactNode } from 'react';
import { CabecalhoPagina, EstadoSemPermissao, Pagina } from '@/componentes';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../../_sessao/permissoes';

/** Os modelos de agente sao so do administrador (a API recusa a equipe com 403): sem MASTER a tela nem busca. */
export function SoAdministradores({ children }: { children: ReactNode }) {
  const { sessao } = useSessao();
  if (ehMaster(sessao)) return <>{children}</>;
  return (
    <Pagina larga>
      <CabecalhoPagina titulo="Perfis de agente" />
      <EstadoSemPermissao mensagem="Só administradores da Upp mantêm os perfis de agente. Se você precisa deste acesso, fale com quem administra a conta da Upp." />
    </Pagina>
  );
}
