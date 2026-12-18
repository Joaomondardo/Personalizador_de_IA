'use client';

import { CabecalhoPagina, Pagina } from '@/componentes';
import { DadosEmpresa } from '../../_componentes/dados-empresa/DadosEmpresa';
import { TEXTOS_DADOS_EMPRESA } from '../../_componentes/dados-empresa/textos';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { podeEditarDadosEmpresa } from '../../_sessao/permissoes';

/** "Sobre a empresa" da conta cliente (EMP-6, DEV-364): o gestor edita e publica; o leitor so le. */
export function ConteudoEmpresa() {
  const { sessao } = useSessao();
  return (
    <Pagina>
      <CabecalhoPagina titulo={TEXTOS_DADOS_EMPRESA.titulo} />
      <DadosEmpresa podeEditar={podeEditarDadosEmpresa(sessao)} />
    </Pagina>
  );
}
