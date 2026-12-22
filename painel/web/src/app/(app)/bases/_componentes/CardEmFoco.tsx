'use client';

import { useEffect, useRef, useState } from 'react';
import { Alerta, Botao, BotaoLink, Cartao, Icone, Selo, useToast } from '@/componentes';
import { ErroApi } from '@/lib/api';
import { mensagemDeErro } from '@/lib/erros';
import { useCarregar } from '@/lib/usarCarregar';
import type { CardBaseAgente } from '../../../_api/agentes';
import type { DetalheBase } from '../../../_api/bases';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { useAmbienteAgentes } from '../../agentes/_componentes/ambiente';
import { baseFicouPronta, ehBaseDoAgente } from './baseDoAgente';
import { situacaoDoCard } from './situacaoDoCard';

/**
 * Base aberta a partir de um card do agente (E3.1, `?agente=...&card=...`): carrega o agente para saber o titulo e a orientacao
 * do card. Sem os parametros, ou se o agente ou o card nao vierem, a tela da base fica como sempre.
 */
export function useCardDoAgente(agenteId: string | null, cardId: string | null) {
  const { api } = useAmbienteAgentes();
  const carga = useCarregar((s) => (agenteId ? api.obter(agenteId, s) : Promise.resolve(null)), [agenteId, api]);
  const agente = carga.dados ?? null;
  const cards = agente?.conhecimento?.cards ?? [];
  const card = cardId ? (cards.find((c) => c.id === cardId) ?? null) : null;
  const podeVincular = Boolean(agente?.permissoes.editar && agente.conhecimento?.permissao === 'edicao');
  const vinculadas = agente?.conhecimento?.vinculos.map((v) => v.baseId) ?? [];
  return { agente: agente ? { id: agente.id, nome: agente.nome } : null, card, cards, podeVincular, vinculadas, recarregar: carga.recarregarSilencioso };
}

/**
 * Base criada por "Adicionar conteúdo" num agente sem base (DEV-363, E3.1): entra no agente quando o primeiro item fica pronto. Parte sempre do
 * que o servidor tem agora e só acrescenta esta base, então não desfaz a edição de outra pessoa. PROPOSTA: os três textos.
 */
export function useVincularQuandoPronta(base: DetalheBase | null, emFoco: ReturnType<typeof useCardDoAgente>) {
  const { api } = useAmbienteAgentes();
  const { tratarErro } = useSessao();
  const toast = useToast();
  const [erro, setErro] = useState<string | null>(null);
  const [vinculando, setVinculando] = useState(false);
  const tentada = useRef(false);
  const { agente, podeVincular, vinculadas, recarregar } = emFoco;
  const daqui = base !== null && agente !== null && podeVincular && ehBaseDoAgente(base, agente);
  const vinculada = base !== null && vinculadas.includes(base.id);

  // O selo do card acompanha os itens desta base.
  const situacoes = base?.itens.map((i) => `${i.id}:${i.status}`).sort().join() ?? null;
  const vistas = useRef<string | null>(null);
  useEffect(() => {
    if (situacoes === null || !agente) return;
    if (vistas.current !== null && vistas.current !== situacoes) recarregar();
    vistas.current = situacoes;
  }, [situacoes, agente, recarregar]);

  async function vincular() {
    if (!base || !agente) return;
    tentada.current = true;
    setErro(null);
    setVinculando(true);
    const acrescentar = async () => {
      const atual = await api.obter(agente.id);
      const lista = (atual.conhecimento?.vinculos ?? []).map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId }));
      if (!lista.some((v) => v.baseId === base.id)) await api.alterarConhecimento(agente.id, [...lista, { baseId: base.id }], atual.revisaoRascunho);
    };
    try {
      await acrescentar().catch((e: unknown) => {
        // Alguém salvou o agente entre a leitura e a gravação: lê de novo e tenta mais uma vez.
        if (e instanceof ErroApi && e.codigo === 'RASCUNHO_DESATUALIZADO') return acrescentar();
        throw e;
      });
      baseFicouPronta(agente.id, base, true);
      toast.sucesso(`Esta base já está no agente ${agente.nome}.`);
      recarregar();
    } catch (e) {
      if (!tratarErro(e)) setErro(`Não foi possível colocar esta base no agente. O conteúdo está salvo. ${mensagemDeErro(e)}`);
    } finally {
      setVinculando(false);
    }
  }
  useEffect(() => {
    if (daqui && base && agente && baseFicouPronta(agente.id, base, vinculada) && !tentada.current) void vincular();
  });

  return { esperando: daqui && !vinculada && base.itensProntos === 0, erro, vinculando, tentarDeNovo: vincular };
}

export function CartaoCardEmFoco({ agente, card, vinculo }: { agente: { id: string; nome: string }; card: CardBaseAgente; vinculo: ReturnType<typeof useVincularQuandoPronta> }) {
  const situacao = situacaoDoCard(card);
  const { raiz } = useAmbienteAgentes();
  return (
    <Cartao
      titulo={`Conteúdo para o card "${card.titulo}"`}
      descricao={`Do agente ${agente.nome}. O que você adicionar aqui fica marcado neste card.`}
      acoes={<BotaoLink href={`${raiz}/${agente.id}`} variante="ghost" tamanho="sm" icone="chevron-esquerda">Voltar para o agente</BotaoLink>}
    >
      <div className="u-stack">
        <div className="u-row">
          <Selo>{card.obrigatorio ? 'Obrigatório' : 'Recomendado'}</Selo>
          <Selo status={situacao.status}>{situacao.rotulo}</Selo>
        </div>
        {vinculo.esperando && <p className="u-agente-base__aviso"><Icone nome="info" />Esta base entra no agente assim que o primeiro conteúdo ficar pronto.</p>}
        {vinculo.erro && <Alerta tom="danger" acao={<Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={vinculo.tentarDeNovo} carregando={vinculo.vinculando} textoCarregando="Tentando...">Tentar de novo</Botao>}>{vinculo.erro}</Alerta>}
        {card.paraQueServe && <p className="u-apoio">{card.paraQueServe}</p>}
        {card.orientacoes.length > 0 && (
          <>
            <p className="u-apoio">O que informar:</p>
            <ul className="u-apoio" style={{ margin: 0, paddingLeft: 'var(--up-space-5)' }}>{card.orientacoes.map((o) => <li key={o}>{o}</li>)}</ul>
          </>
        )}
        {card.exemplo && <p className="u-apoio">Exemplo: <em>{card.exemplo}</em></p>}
        <p className="u-apoio">Pode ser texto, pergunta e resposta, PDF, imagem ou link. Arquivo é opcional: um texto já conta.</p>
      </div>
    </Cartao>
  );
}
