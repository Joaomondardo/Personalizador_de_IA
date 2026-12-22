'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Abas, BotaoLink, CabecalhoPagina, Cartao, EsqueletoPagina, EstadoErro, EstadoVazio, Icone, Pagina, Selo, ValorCopiavel } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { useCarregar } from '@/lib/usarCarregar';
import { ConteudoBases } from '../../../../(app)/bases/conteudo';
import { AmbienteBasesDaEmpresa } from '../../../../(app)/bases/_componentes/ambiente';
import { empresasApi } from '../../../../_api/empresas';
import { useSessao } from '../../../../_sessao/ProvedorSessao';
import { abasDaEmpresa, podeEditarDadosEmpresa, type AbaEmpresa } from '../../../../_sessao/permissoes';
import { DadosEmpresa } from '../../../../_componentes/dados-empresa/DadosEmpresa';
import { TEXTOS_DADOS_EMPRESA } from '../../../../_componentes/dados-empresa/textos';
import { AbaAcesso } from '../_componentes/AbaAcesso';
import { AbaFalhas } from '../_componentes/AbaFalhas';
import { AbaProdutos } from '../_componentes/AbaProdutos';
import { AbaWebhooks } from '../_componentes/AbaWebhooks';

const ROTULOS: Record<AbaEmpresa, string> = { acesso: 'Acesso', dados: TEXTOS_DADOS_EMPRESA.abaUpp, bases: 'Bases', produtos: 'Produtos e serviços', webhooks: 'Agentes e webhooks', falhas: 'Falhas' };

/** Detalhe da empresa em `/upp/empresas/:id`. Em `/upp/empresas/:id/bases` é a mesma tela, com a aba "Bases" aberta. */
export function ConteudoEmpresa() {
  const { id } = useParams<{ id: string }>();
  const { dados: empresa, setDados, carregando, erro, recarregar } = useCarregar((s) => empresasApi.obter(id, s), [id]);
  const { sessao } = useSessao();
  const [escolhida, setEscolhida] = useState<AbaEmpresa | null>(null);
  const abas = empresa ? abasDaEmpresa(empresa.master, sessao) : [];
  const enderecoDaEmpresa = `/upp/empresas/${id}`;
  const enderecoDeBases = usePathname() === `${enderecoDaEmpresa}/bases`;
  const aba = enderecoDeBases && abas.includes('bases') ? 'bases' : (escolhida ?? abas[0]);

  // "Bases" tem endereço próprio. A troca é pelo histórico, sem abrir outra página: o foco do teclado continua na aba.
  function mudarAba(nova: AbaEmpresa) {
    if (nova !== 'bases') setEscolhida(nova);
    if ((nova === 'bases') !== enderecoDeBases) window.history.pushState(null, '', nova === 'bases' ? `${enderecoDaEmpresa}/bases` : enderecoDaEmpresa);
  }

  const nomeEmpresa = empresa?.nome;
  useEffect(() => {
    if (nomeEmpresa) document.title = aba === 'bases' ? `Bases · ${nomeEmpresa} · Personalizador` : 'Empresa · Personalizador';
  }, [aba, nomeEmpresa]);

  if (carregando) return <EsqueletoPagina rotulo="Carregando a empresa" />;
  if (erro || !empresa) {
    const nao = erro instanceof ErroApi && (erro.status === 404 || erro.status === 400);
    return (
      <Pagina>
        {nao ? <EstadoVazio icone="empresa" titulo="Empresa não encontrada" acao={<BotaoLink href="/upp/empresas" variante="outline-primary">Voltar para as empresas</BotaoLink>} /> : <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar a empresa." />}
      </Pagina>
    );
  }

  return (
    <Pagina larga>
      <Link href="/upp/empresas" className="u-link u-voltar"><Icone nome="chevron-esquerda" />Empresas</Link>
      <CabecalhoPagina
        titulo={empresa.nome}
        descricao={`Identificador interno: ${empresa.slug}`}
      />
      <div className="u-row" style={{ marginBottom: 'var(--up-space-4)' }}>
        {empresa.master && <Selo status="info">Empresa master</Selo>}
        {empresa.acessoHabilitado ? <Selo status="ativo">Acesso liberado</Selo> : <Selo status="inativo">Acesso desligado</Selo>}
        {empresa.integracao.uppchannelConfigurada ? <Selo status="concluido">Token Uppchannel configurado</Selo> : <Selo status="pendente">Sem token Uppchannel</Selo>}
      </div>
      <div style={{ marginBottom: 'var(--up-space-6)', maxWidth: '48rem' }}>
        <Cartao titulo="Conta no Uppchannel" descricao="Identificador da conta da empresa. As pessoas entram pelo Uppchannel, que abre o painel desta conta com um acesso assinado e de uso único. Não existe link para copiar e enviar.">
          <ValorCopiavel valor={empresa.id} rotuloAcessivel="Identificador da conta no Uppchannel" mensagem="Identificador copiado." />
        </Cartao>
      </div>
      {aba && (
        <>
          <Abas rotulo="Seções da empresa" ativa={aba} aoMudar={mudarAba} prefixoId="emp" itens={abas.map((id) => ({ id, rotulo: ROTULOS[id] }))} />
          <div role="tabpanel" id={`emp-painel-${aba}`} aria-labelledby={`emp-aba-${aba}`} style={{ marginTop: 'var(--up-space-5)' }}>
            {aba === 'acesso' && <AbaAcesso empresa={empresa} aoAtualizar={setDados} />}
            {aba === 'dados' && <DadosEmpresa tenantId={empresa.id} podeEditar={podeEditarDadosEmpresa(sessao)} />}
            {aba === 'bases' && (
              <AmbienteBasesDaEmpresa id={empresa.id} nome={empresa.nome}>
                <ConteudoBases />
              </AmbienteBasesDaEmpresa>
            )}
            {aba === 'produtos' && <AbaProdutos empresaId={empresa.id} />}
            {aba === 'webhooks' && <AbaWebhooks tenantId={empresa.id} nomeEmpresa={empresa.nome} />}
            {aba === 'falhas' && <AbaFalhas tenantId={empresa.id} />}
          </div>
        </>
      )}
    </Pagina>
  );
}
