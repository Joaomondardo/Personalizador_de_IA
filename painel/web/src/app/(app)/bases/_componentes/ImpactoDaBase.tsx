'use client';

import { useCarregar } from '@/lib/usarCarregar';
import type { UsoDaBase } from '../../../_api/bases';
import { useAmbienteBases } from './ambiente';

function resumo(n: number): string {
  if (n === 0) return 'Nenhum agente usa esta base ainda.';
  if (n === 1) return 'Esta base é usada por 1 agente. Ele continua na revisão que escolheu até você trocar. Nada muda sozinho.';
  return `Esta base é usada por ${n} agentes. Eles continuam na revisão que escolheram até você trocar. Nada muda sozinho.`;
}

/** O rascunho e a versão publicada podem estar em revisões diferentes: a frase diz as duas. */
function situacao({ revisaoFixada: fixada, publicadaNaRevisao }: UsoDaBase['agentes'][number]): string {
  if (publicadaNaRevisao === null) return fixada ? `revisão ${fixada.numero}, só no rascunho` : 'só no rascunho';
  if (fixada?.numero === publicadaNaRevisao) return `revisão ${publicadaNaRevisao}, publicada`;
  return `revisão ${publicadaNaRevisao} publicada, ${fixada ? `revisão ${fixada.numero} no rascunho` : 'sem a base no rascunho'}`;
}

/**
 * Prévia de impacto antes de salvar uma mudança na base (DEV-363, seção 4.5): quem usa a base e em que revisão. Não impede salvar: se a
 * leitura falhar, a frase diz isso e a regra (nada muda sozinho) continua valendo. Textos aprovados pelo João em 21/12 (seção 7).
 */
export function ImpactoDaBase({ baseId }: { baseId: string }) {
  const { api, empresa } = useAmbienteBases();
  const { dados, erro } = useCarregar((s) => (empresa ? Promise.resolve(null) : api.uso(baseId, s)), [baseId, api, empresa]);
  const agentes = dados?.agentes.filter((a) => !a.arquivado) ?? [];
  // A Upp não tem a rota de uso: a tela da base já diz que nada muda sozinho nos agentes publicados.
  if (empresa) return null;
  return (
    <div className="u-help" role="status" style={{ marginBottom: 'var(--up-space-4)' }}>
      {erro ? (
        <p>Não foi possível conferir quais agentes usam esta base. Nenhum agente muda de revisão sozinho.</p>
      ) : !dados ? (
        <p>Conferindo quais agentes usam esta base...</p>
      ) : (
        <>
          <p>{resumo(agentes.length)}</p>
          {agentes.length > 0 && (
            <ul style={{ margin: 'var(--up-space-1) 0 0', paddingLeft: 'var(--up-space-5)', listStyle: 'disc' }}>
              {agentes.map((a) => <li key={a.agenteId}>{a.nome}: {situacao(a)}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
