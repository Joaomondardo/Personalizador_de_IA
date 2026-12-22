'use client';

import { BotaoLink, Cartao, Selo } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import type { CardBaseAgente } from '../../../_api/agentes';
import { useAmbienteAgentes } from '../../agentes/_componentes/ambiente';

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
  return { agente: agente ? { id: agente.id, nome: agente.nome } : null, card, cards };
}

export function CartaoCardEmFoco({ agente, card }: { agente: { id: string; nome: string }; card: CardBaseAgente }) {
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
          <Selo status={card.preenchido ? 'concluido' : card.obrigatorio ? 'pendente' : 'inativo'}>{card.preenchido ? 'Com conteúdo' : card.obrigatorio ? 'Falta preencher' : 'Sem conteúdo'}</Selo>
        </div>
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
