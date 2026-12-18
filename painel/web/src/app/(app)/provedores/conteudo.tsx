'use client';

import { useState } from 'react';
import { Alerta, Botao, CabecalhoPagina, EstadoErro, EstadoSemPermissao, EstadoVazio, ModalConfirmacao, Pagina, Selo, Tabela, textoContador, useToast } from '@/componentes';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import { provedoresApi, type EscopoProvedor, type ProvedorAdmin } from '../../_api/provedores';
import { useSessao } from '../../_sessao/ProvedorSessao';
import { ehMaster } from '../../_sessao/permissoes';
import { ehContaUpp } from '../../_tipos/acesso';
import { GavetaProvedor } from './_componentes/GavetaProvedor';

/**
 * Uma tela, duas familias de rota: a conta cliente cuida dos provedores da empresa (/tenant/providers, os da Upp
 * aparecem so para leitura); a conta Upp cuida dos provedores globais (/providers). A API recusa a rota errada.
 */
export function ConteudoProvedores() {
  const { sessao } = useSessao();
  if (ehContaUpp(sessao) && !ehMaster(sessao)) {
    // /providers exige MASTER: sem MASTER nem busca.
    return (
      <Pagina larga>
        <CabecalhoPagina titulo="Provedores de IA" />
        <EstadoSemPermissao mensagem="Só administradores da Upp mantêm o catálogo global de provedores de IA. Se você precisa deste acesso, fale com quem administra a conta da Upp." />
      </Pagina>
    );
  }
  return <ProvedoresConteudo />;
}

function ProvedoresConteudo() {
  const { sessao, tratarErro } = useSessao();
  const toast = useToast();
  const escopo: EscopoProvedor = ehContaUpp(sessao) ? 'global' : 'empresa';
  const daEmpresa = escopo === 'empresa';
  const { dados, carregando, recarregando, erro, recarregar, recarregarSilencioso } = useCarregar((s) => provedoresApi.listar(escopo, s), [escopo]);
  const [gaveta, setGaveta] = useState<{ provedor: ProvedorAdmin | null } | null>(null);
  const [remover, setRemover] = useState<ProvedorAdmin | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [erroRemocao, setErroRemocao] = useState<string | null>(null);
  const itens = dados?.itens ?? [];

  async function confirmarRemocao() {
    if (!remover) return;
    setRemovendo(true);
    setErroRemocao(null);
    try {
      await provedoresApi.remover(escopo, remover.id);
      toast.sucesso('Provedor removido. A chave foi apagada.');
      setRemover(null);
      recarregarSilencioso();
    } catch (e) {
      if (!tratarErro(e)) setErroRemocao(mensagemDeErro(e));
    } finally {
      setRemovendo(false);
    }
  }

  return (
    <Pagina larga>
      <CabecalhoPagina
        titulo={daEmpresa ? 'Provedores de IA' : 'Provedores de IA (catálogo global)'}
        contador={dados ? textoContador(itens.length, 'provedor', 'provedores') : undefined}
        descricao={daEmpresa ? 'Os provedores e modelos que os agentes da sua empresa podem usar.' : 'Provedores e modelos que as empresas podem escolher nos agentes. Valem para todas as empresas.'}
        acaoPrimaria={<Botao icone="mais" onClick={() => setGaveta({ provedor: null })}>Novo provedor</Botao>}
        aoRecarregar={recarregar}
        recarregando={recarregando}
      />
      <div className="u-stack" style={{ marginBottom: 'var(--up-space-4)' }}>
        {daEmpresa && <Alerta tom="info">Os provedores da Upp já vêm prontos e a Upp paga o uso. Se você cadastrar um provedor seu, o uso dele é cobrado na sua chave, e só a sua empresa o vê.</Alerta>}
        <Alerta tom="info">As chaves de API ficam guardadas cifradas e nunca aparecem na tela, só os 4 últimos caracteres.</Alerta>
      </div>
      {erro ? (
        <EstadoErro aoTentarDeNovo={recarregar} mensagem="Não foi possível carregar os provedores." />
      ) : (
        <Tabela
          legenda="Provedores de IA"
          carregando={carregando}
          linhas={itens}
          chave={(p) => p.id}
          vazio={<EstadoVazio nivel="tabela" titulo="Nenhum provedor cadastrado" descricao={daEmpresa ? 'Cadastre um provedor seu ou use os da Upp quando estiverem disponíveis.' : 'Cadastre um provedor para os agentes terem um modelo.'} />}
          colunas={[
            {
              id: 'nome',
              cabecalho: 'Provedor',
              larguraMinima: '12rem',
              celula: (p) => (
                <div>
                  <strong style={{ fontWeight: 'var(--up-font-weight-medium)', color: 'var(--up-text-heading)' }}>{p.nome}</strong>
                  <div className="u-linha-campo__apoio">
                    {p.tipo === 'demonstracao' ? 'Demonstração (somente leitura)' : p.tipo}
                    {daEmpresa && p.origem ? ` · ${p.origem === 'UPP' ? 'Da Upp' : 'Da sua empresa'}` : ''}
                  </div>
                </div>
              ),
            },
            { id: 'estado', cabecalho: 'Situação', celula: (p) => (p.ativo ? <Selo status="ativo" /> : <Selo status="inativo" />) },
            {
              id: 'chave',
              cabecalho: 'Chave de API',
              celula: (p) => (daEmpresa && p.origem === 'UPP' ? (p.temChave ? 'Chave da Upp' : 'Sem chave cadastrada (fale com a Upp)') : p.temChave ? `Termina em ${p.credencialFinal ?? '????'}` : 'Sem chave'),
            },
            { id: 'modelos', cabecalho: 'Modelos', celula: (p) => (p.modelos.length === 0 ? 'Nenhum' : p.modelos.map((m) => m.nome).join(', ')) },
            {
              id: 'acoes',
              cabecalho: 'Ações',
              rotuloOculto: true,
              alinhamento: 'direita',
              celula: (p) => {
                if (p.tipo === 'demonstracao' || p.editavel === false || (daEmpresa && p.origem === 'UPP')) return <Selo>Somente leitura</Selo>;
                return (
                  <div className="u-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                    <Botao soIcone icone="editar" variante="ghost" tamanho="sm" aria-label={`Editar ${p.nome}`} onClick={() => setGaveta({ provedor: p })} />
                    <Botao
                      soIcone
                      icone="lixeira"
                      variante="ghost"
                      tamanho="sm"
                      aria-label={p.emUso ? `Remover ${p.nome} (em uso por agentes)` : `Remover ${p.nome}`}
                      title={p.emUso ? 'Em uso por agentes: troque o provedor deles antes de remover.' : undefined}
                      disabled={p.emUso}
                      onClick={() => { setErroRemocao(null); setRemover(p); }}
                    />
                  </div>
                );
              },
            },
          ]}
        />
      )}
      <GavetaProvedor aberto={gaveta !== null} aoFechar={() => setGaveta(null)} escopo={escopo} provedor={gaveta?.provedor ?? null} aoSalvo={() => { setGaveta(null); recarregarSilencioso(); }} />
      <ModalConfirmacao
        aberto={remover !== null}
        aoFechar={() => setRemover(null)}
        aoConfirmar={confirmarRemocao}
        carregando={removendo}
        erro={erroRemocao}
        titulo={`Remover ${remover?.nome ?? 'provedor'}?`}
        rotuloConfirmar="Remover provedor"
        descricao={<p>O provedor é desativado e a chave de API é apagada. Se houver agentes usando este provedor, a remoção é recusada.</p>}
      />
    </Pagina>
  );
}
