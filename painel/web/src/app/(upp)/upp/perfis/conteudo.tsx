'use client';

import Link from 'next/link';
import { BotaoLink, CabecalhoPagina, EstadoErro, EstadoVazio, Pagina, Selo, Tabela, textoContador } from '@/componentes';
import { formatarData } from '@/lib/formatar';
import { useCarregar } from '@/lib/usarCarregar';
import { perfisApi } from '../../../_api/perfis';

export function ConteudoPerfis() {
  const { dados, carregando, recarregando, erro, recarregar } = useCarregar((s) => perfisApi.listar(s), []);
  const itens = dados?.itens ?? [];
  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo="Perfis de agente"
        contador={dados ? textoContador(itens.length, 'perfil', 'perfis') : undefined}
        descricao="Cada perfil define o que o cliente pode ver e editar ao criar um agente."
        acaoPrimaria={<BotaoLink href="/upp/perfis/novo" icone="mais">Novo perfil</BotaoLink>}
        aoRecarregar={recarregar}
        recarregando={recarregando}
      />
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar os perfis." />
      ) : (
        <Tabela
          legenda="Perfis de agente"
          carregando={carregando}
          linhas={itens}
          chave={(p) => p.id}
          vazio={<EstadoVazio nivel="tabela" titulo="Nenhum perfil cadastrado" />}
          colunas={[
            { id: 'nome', cabecalho: 'Perfil', larguraMinima: '14rem', celula: (p) => (<div><Link href={`/upp/perfis/${p.id}`} className="u-link" style={{ fontWeight: 'var(--up-font-weight-medium)' }}>{p.nome}</Link>{p.descricao && <div className="u-linha-campo__apoio">{p.descricao}</div>}</div>) },
            { id: 'ativo', cabecalho: 'Situação', celula: (p) => (p.ativo ? <Selo status="ativo" /> : <Selo status="inativo" />) },
            { id: 'catalogo', cabecalho: 'Catálogo', celula: (p) => (p.situacaoCatalogo === 'PUBLICADO' ? <Selo status="concluido">Publicado</Selo> : <Selo status="pendente">Rascunho</Selo>) },
            { id: 'disp', cabecalho: 'Disponível para', celula: (p) => (p.todasEmpresas ? 'Todas as empresas' : p.tenantIds.length === 0 ? 'Nenhuma empresa' : p.tenantIds.length === 1 ? '1 empresa' : `${p.tenantIds.length} empresas`) },
            { id: 'atual', cabecalho: 'Atualizado em', celula: (p) => formatarData(p.atualizadoEm) },
          ]}
        />
      )}
    </Pagina>
  );
}
