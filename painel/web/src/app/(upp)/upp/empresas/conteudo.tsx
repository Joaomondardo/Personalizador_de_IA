'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Botao, BotaoCopiar, Busca, CabecalhoPagina, EstadoErro, EstadoVazio, Pagina, Selo, Tabela, textoContador } from '@/componentes';
import { formatarData } from '@/lib/formatar';
import { useAtrasado, useCarregar } from '@/lib/usarCarregar';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { ehMaster } from '../../../_sessao/permissoes';
import { empresasApi } from '../../../_api/empresas';
import { ModalNovaEmpresa } from './_componentes/ModalNovaEmpresa';

export function ConteudoEmpresas() {
  const router = useRouter();
  const { sessao } = useSessao();
  const podeCriar = ehMaster(sessao); // POST /tenants exige MASTER
  const [busca, setBusca] = useState('');
  const [modal, setModal] = useState(false);
  const atrasada = useAtrasado(busca.trim());
  const { dados, carregando, recarregando, erro, recarregar } = useCarregar((s) => empresasApi.listar(atrasada, s), [atrasada]);
  const itens = dados?.itens ?? [];

  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo="Empresas"
        contador={dados ? textoContador(itens.length, 'empresa', 'empresas', true) : undefined}
        descricao="Empresas atendidas pelo Personalizador."
        acaoPrimaria={podeCriar ? <Botao icone="mais" onClick={() => setModal(true)}>Nova empresa</Botao> : undefined}
        aoRecarregar={recarregar}
        recarregando={recarregando}
      />
      <div className="u-toolbar">
        <div className="u-toolbar__busca">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar empresas pelo nome" placeholder="Buscar pelo nome" />
        </div>
      </div>
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar as empresas." />
      ) : (
        <Tabela
          legenda="Empresas"
          carregando={carregando}
          linhas={itens}
          chave={(e) => e.id}
          vazio={
            <EstadoVazio
              nivel="tabela"
              titulo={atrasada ? 'Nenhuma empresa encontrada para a busca' : 'Nenhuma empresa cadastrada'}
              descricao={!atrasada ? 'Crie a primeira empresa para começar.' : undefined}
            />
          }
          colunas={[
            {
              id: 'nome',
              cabecalho: 'Empresa',
              larguraMinima: '14rem',
              celula: (e) => (
                <div>
                  <Link href={`/upp/empresas/${e.id}`} className="u-link" style={{ fontWeight: 'var(--up-font-weight-medium)' }}>{e.nome}</Link>
                  {e.master && <div className="u-linha-campo__apoio">Empresa master</div>}
                </div>
              ),
            },
            { id: 'acesso', cabecalho: 'Acesso', celula: (e) => (e.acessoHabilitado ? <Selo status="ativo">Liberado</Selo> : <Selo status="inativo">Desligado</Selo>) },
            { id: 'limite', cabecalho: 'Limite de agentes', alinhamento: 'direita', celula: (e) => e.limiteAgentes },
            { id: 'integ', cabecalho: 'Integração', celula: (e) => (e.integracao.uppchannelConfigurada ? <Selo status="concluido">Uppchannel configurado</Selo> : <Selo status="pendente">Sem token Uppchannel</Selo>) },
            { id: 'conta', cabecalho: 'Conta no Uppchannel', celula: (e) => <BotaoCopiar valor={e.id} rotulo="Copiar identificador" mensagem={`Identificador de ${e.nome} copiado.`} /> },
            { id: 'atualizada', cabecalho: 'Atualizada em', celula: (e) => formatarData(e.atualizadoEm) },
          ]}
        />
      )}
      {podeCriar && <ModalNovaEmpresa aberto={modal} aoFechar={() => setModal(false)} aoCriada={(e) => { setModal(false); router.push(`/upp/empresas/${e.id}`); }} />}
    </Pagina>
  );
}
