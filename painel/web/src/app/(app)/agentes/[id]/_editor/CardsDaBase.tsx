'use client';

import { BotaoLink, Icone, Selo } from '@/componentes';
import type { CardBaseAgente, VinculoBase } from '../../../../_api/agentes';

/**
 * Cards da base do agente do catalogo (E3.1, versao enxuta): o que o agente precisa saber, com o que ja tem conteudo.
 * O conteudo entra na base (tela da base, com o card marcado). Card obrigatorio sem item pronto impede so a publicacao.
 */
export function CardsDaBase({ agenteId, cards, vinculos, podeAdicionar }: { agenteId: string; cards: CardBaseAgente[]; vinculos: VinculoBase[]; podeAdicionar: boolean }) {
  if (cards.length === 0) return null;
  const obrigatorios = cards.filter((c) => c.obrigatorio);
  const prontos = obrigatorios.filter((c) => c.preenchido).length;
  // Bases onde da para adicionar: vinculadas e utilizaveis (arquivada ou indisponivel nao recebe conteudo).
  const bases = vinculos.filter((v) => v.situacao === 'OK' || v.situacao === 'REVISAO_NOVA');
  const revisaoNova = vinculos.some((v) => v.situacao === 'REVISAO_NOVA');

  return (
    <section aria-labelledby="cards-base">
      <div className="u-agente-grupo__linha">
        <h3 id="cards-base" className="u-agente-grupo__titulo">O que o agente precisa saber</h3>
        {obrigatorios.length > 0 && (
          <span className="u-apoio" aria-live="polite">
            {prontos === obrigatorios.length ? 'Todos os cards obrigatórios têm conteúdo.' : `${prontos} de ${obrigatorios.length} cards obrigatórios com conteúdo.`}
          </span>
        )}
      </div>
      <p className="u-apoio u-agente-cards__intro">
        Cada card diz o que colocar na base para este agente responder bem. Os obrigatórios precisam ter conteúdo pronto para publicar; você pode testar antes.
        {bases.length === 0 && ' Vincule uma base abaixo para começar a preencher.'}
      </p>
      {revisaoNova && (
        <p className="u-agente-base__aviso u-agente-cards__intro"><Icone nome="info" />Conteúdo novo só conta para os cards depois que você usar a revisão mais recente da base.</p>
      )}
      <ul className="u-agente-bases">
        {cards.map((c) => (
          <CartaoCard key={c.id} card={c} agenteId={agenteId} bases={podeAdicionar ? bases : []} />
        ))}
      </ul>
    </section>
  );
}

function situacaoDoCard(c: CardBaseAgente): { status: 'concluido' | 'pendente' | 'inativo'; rotulo: string } {
  if (c.preenchido) return { status: 'concluido', rotulo: 'Com conteúdo' };
  return c.obrigatorio ? { status: 'pendente', rotulo: 'Falta preencher' } : { status: 'inativo', rotulo: 'Sem conteúdo' };
}

function CartaoCard({ card, agenteId, bases }: { card: CardBaseAgente; agenteId: string; bases: VinculoBase[] }) {
  const s = situacaoDoCard(card);
  const destino = (baseId: string) => `/bases/${baseId}?agente=${encodeURIComponent(agenteId)}&card=${encodeURIComponent(card.id)}`;
  return (
    <li className="u-agente-base" id={`card-base-${card.id}`}>
      <div className="u-agente-base__corpo">
        <div className="u-agente-base__topo">
          <span className="u-agente-base__nome">{card.titulo}</span>
          <Selo>{card.obrigatorio ? 'Obrigatório' : 'Recomendado'}</Selo>
          <Selo status={s.status}>{s.rotulo}</Selo>
        </div>
        {card.paraQueServe && <p className="u-agente-base__meta">{card.paraQueServe}</p>}
        <details className="u-agente-padrao">
          <summary>Como preencher</summary>
          <div className="u-agente-card__guia">
            {card.orientacoes.length > 0 && (
              <>
                <p className="u-agente-base__meta">O que informar:</p>
                <ul className="u-agente-card__lista">
                  {card.orientacoes.map((o) => <li key={o}>{o}</li>)}
                </ul>
              </>
            )}
            {card.exemplo && <p className="u-agente-base__meta">Exemplo: <em>{card.exemplo}</em></p>}
            <p className="u-agente-base__meta">Pode ser texto, pergunta e resposta, PDF, imagem ou link. Arquivo é opcional: um texto já conta.</p>
          </div>
        </details>
      </div>
      {bases.length > 0 && (
        <div className="u-agente-base__acoes">
          {bases.length === 1 ? (
            <BotaoLink href={destino(bases[0]!.baseId)} variante={card.preenchido ? 'ghost' : 'outline-primary'} tamanho="sm" icone="mais" aria-label={`Adicionar conteúdo ao card ${card.titulo}`}>Adicionar conteúdo</BotaoLink>
          ) : (
            bases.map((b) => (
              <BotaoLink key={b.baseId} href={destino(b.baseId)} variante="ghost" tamanho="sm" icone="mais" aria-label={`Adicionar conteúdo ao card ${card.titulo} na base ${b.baseNome}`}>Em {b.baseNome}</BotaoLink>
            ))
          )}
        </div>
      )}
    </li>
  );
}
