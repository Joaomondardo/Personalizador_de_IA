'use client';

import Link from 'next/link';
import { useId } from 'react';
import { Alerta, Botao, Cartao, Selo } from '@/componentes';
import { useCarregar } from '@/lib/usarCarregar';
import type { UsoDaBase } from '../../../_api/bases';
import { useSessao } from '../../../_sessao/ProvedorSessao';
import { useAmbienteAgentes } from '../../agentes/_componentes/ambiente';
import { useAmbienteBases } from './ambiente';

type AgenteDaBase = UsoDaBase['agentes'][number];

/** Quem usa a base, sem os agentes arquivados. `versao` muda quando a base muda: a leitura é refeita sem piscar. */
export function useUsoDaBase(baseId: string, versao?: unknown) {
  const { api } = useAmbienteBases();
  const { dados, ...carga } = useCarregar((s) => api.uso(baseId, s), [baseId, api, versao]);
  return { ...carga, revisaoAtual: dados?.revisaoAtual?.numero ?? null, agentes: dados ? dados.agentes.filter((a) => !a.arquivado) : null };
}

/** O rascunho e a versão publicada podem estar em revisões diferentes: a frase diz as duas. Textos aprovados pelo João em 21/12. */
function situacao({ revisaoFixada: fixada, publicadaNaRevisao }: AgenteDaBase): string {
  if (publicadaNaRevisao === null) return fixada ? `revisão ${fixada.numero}, só no rascunho` : 'só no rascunho';
  if (fixada?.numero === publicadaNaRevisao) return `revisão ${publicadaNaRevisao}, publicada`;
  return `revisão ${publicadaNaRevisao} publicada, ${fixada ? `revisão ${fixada.numero} no rascunho` : 'sem a base no rascunho'}`;
}

/** Antiga no rascunho ou na versão publicada: quem já escolheu a revisão nova e não publicou ainda atende com a anterior. */
const emRevisaoAntiga = (a: AgenteDaBase, atual: number) => [a.revisaoFixada?.numero ?? null, a.publicadaNaRevisao].some((n) => n !== null && n !== atual);

/**
 * Nome e situação de cada agente. Com `raizDosAgentes`, o nome leva ao editor, e quem está em revisão antiga ganha o selo. Dentro das janelas fica
 * só o nome: um link ali faria a pessoa perder o que digitou.
 */
export function ListaDeAgentes({ agentes, raizDosAgentes, revisaoAtual = null }: { agentes: AgenteDaBase[]; raizDosAgentes?: string; revisaoAtual?: number | null }) {
  if (agentes.length === 0) return null;
  return (
    <ul className="u-break" style={{ margin: 'var(--up-space-1) 0 0', paddingLeft: 'var(--up-space-5)', listStyle: 'disc' }}>
      {agentes.map((a) => (
        <li key={a.agenteId}>
          {raizDosAgentes ? <Link className="u-link" href={`${raizDosAgentes}/${a.agenteId}`}>{a.nome}</Link> : a.nome}: {situacao(a)}
          {revisaoAtual !== null && emRevisaoAntiga(a, revisaoAtual) && <> <Selo status="pendente">Revisão antiga</Selo></>}
        </li>
      ))}
    </ul>
  );
}

/**
 * O que acontece com quem já atende quando a base é arquivada: a versão publicada guarda a revisão que usa, e o motor busca por ela sem olhar se a
 * base está arquivada (conferido em `motor/motor/infrastructure/repositorios.py` e em `uso-das-bases.integracao.spec.ts`). PROPOSTA (texto).
 */
function QuemJaEstaPublicado({ agentes }: { agentes: AgenteDaBase[] }) {
  if (!agentes.some((a) => a.publicadaNaRevisao !== null)) return null;
  return <p style={{ marginTop: 'var(--up-space-2)' }}>Agente já publicado com esta base continua respondendo com ela, mesmo arquivada.</p>;
}

/** Seção da tela da base (DEV-363, E3.2): em quais agentes ela é usada. PROPOSTA: título, selo, orientação e frases de erro. */
export function AgentesDaBase({ baseId, arquivada, versao }: { baseId: string; arquivada: boolean; versao: unknown }) {
  const { empresa } = useAmbienteBases();
  const { raiz } = useAmbienteAgentes();
  const { sessao } = useSessao();
  const { agentes, revisaoAtual, erro, carregando, recarregando, recarregar } = useUsoDaBase(baseId, versao);
  const titulo = useId();
  const podeEditar = empresa !== null || sessao.papel === 'CLIENTE_GESTOR';
  const algumAntigo = revisaoAtual !== null && (agentes ?? []).some((a) => emRevisaoAntiga(a, revisaoAtual));
  return (
    <div role="region" aria-labelledby={titulo}>
      <Cartao titulo={<span id={titulo}>Agentes que usam esta base</span>}>
        {erro ? (
          <Alerta tom="warning" acao={<Botao variante="outline-primary" tamanho="sm" icone="recarregar" onClick={recarregar} carregando={carregando || recarregando} textoCarregando="Tentando...">Tentar de novo</Botao>}>
            Não foi possível conferir quais agentes usam esta base.
          </Alerta>
        ) : !agentes ? (
          <p className="u-apoio" role="status">Conferindo quais agentes usam esta base...</p>
        ) : agentes.length === 0 ? (
          <p className="u-apoio">{arquivada ? 'Nenhum agente usa esta base.' : 'Nenhum agente usa esta base ainda.'}</p>
        ) : (
          <div className="u-stack">
            <ListaDeAgentes agentes={agentes} raizDosAgentes={raiz} revisaoAtual={revisaoAtual} />
            {arquivada ? (
              <div className="u-apoio"><QuemJaEstaPublicado agentes={agentes} /></div>
            ) : (
              algumAntigo && podeEditar && <p className="u-apoio">{`A revisão atual é a ${revisaoAtual}. Para um agente passar a usá-la, abra o agente, escolha essa revisão em Conhecimento e publique.`}</p>
            )}
          </div>
        )}
      </Cartao>
    </div>
  );
}

/** Na janela "Arquivar esta base?": quem é afetado. Não impede arquivar: se a leitura falhar, a frase diz isso. PROPOSTA (textos). */
export function AgentesAfetadosAoArquivar({ baseId }: { baseId: string }) {
  const { agentes, erro } = useUsoDaBase(baseId);
  return (
    <div className="u-help" role="status" style={{ marginTop: 'var(--up-space-4)' }}>
      {erro ? (
        <p>Não foi possível conferir quais agentes usam esta base. Você ainda pode arquivá-la.</p>
      ) : !agentes ? (
        <p>Conferindo quais agentes usam esta base...</p>
      ) : agentes.length === 0 ? (
        <p>Nenhum agente usa esta base.</p>
      ) : (
        <>
          <p>{agentes.length === 1 ? '1 agente usa esta base:' : `${agentes.length} agentes usam esta base:`}</p>
          <ListaDeAgentes agentes={agentes} />
          <QuemJaEstaPublicado agentes={agentes} />
        </>
      )}
    </div>
  );
}
