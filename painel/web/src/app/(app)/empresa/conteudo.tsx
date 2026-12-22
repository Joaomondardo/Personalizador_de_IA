'use client';

import { Alerta, CabecalhoPagina, LinkTexto, Pagina } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import { produtosNaBaseApi, type ProdutosNaBase } from '../../_api/produtos-na-base';
import { DadosEmpresa } from '../../_componentes/dados-empresa/DadosEmpresa';
import { TEXTOS_DADOS_EMPRESA } from '../../_componentes/dados-empresa/textos';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { podeEditarDadosEmpresa } from '../../_sessao/permissoes';

/** Onde estão os produtos e serviços quando não estão mais no cadastro (DEV-363). Textos aprovados pelo João em 21/12. */
function AvisoProdutos({ produtos }: { produtos: ProdutosNaBase | null }) {
  if (!produtos || produtos.estado === 'ORIGEM') return null;
  return (
    <div style={{ marginBottom: 'var(--up-space-6)' }}>
      <Alerta tom="info">
        {produtos.estado === 'COPIADO'
          ? 'Estamos levando os produtos e serviços para a base de conhecimento. Por enquanto, esse texto não pode ser editado.'
          : <>Os produtos e serviços agora ficam na base de conhecimento. <LinkTexto href={`/bases/${produtos.baseId}`}>Abrir a base</LinkTexto></>}
      </Alerta>
    </div>
  );
}

/** "Sobre a empresa" da conta cliente (EMP-6, DEV-364): o gestor edita e publica; o leitor so le. */
export function ConteudoEmpresa() {
  const { sessao } = useSessao();
  const produtos = useCarregar((s) => produtosNaBaseApi.atual(s), [sessao.conta.id]).dados;
  return (
    <Pagina>
      <CabecalhoPagina titulo={TEXTOS_DADOS_EMPRESA.titulo} />
      <AvisoProdutos produtos={produtos} />
      <DadosEmpresa podeEditar={podeEditarDadosEmpresa(sessao)} />
    </Pagina>
  );
}
