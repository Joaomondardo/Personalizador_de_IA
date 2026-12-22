'use client';

import { ListaDeAgentes, useUsoDaBase } from './AgentesDaBase';

function resumo(n: number): string {
  if (n === 0) return 'Nenhum agente usa esta base ainda.';
  if (n === 1) return 'Esta base é usada por 1 agente. Ele continua na revisão que escolheu até você trocar. Nada muda sozinho.';
  return `Esta base é usada por ${n} agentes. Eles continuam na revisão que escolheram até você trocar. Nada muda sozinho.`;
}

/**
 * Prévia de impacto antes de salvar uma mudança na base (DEV-363, seção 4.5): quem usa a base e em que revisão, para o cliente e para a Upp na
 * empresa aberta. Não impede salvar: se a leitura falhar, a frase diz isso e a regra (nada muda sozinho) continua valendo. Textos aprovados pelo
 * João em 21/12 (seção 7).
 */
export function ImpactoDaBase({ baseId }: { baseId: string }) {
  const { agentes, erro } = useUsoDaBase(baseId);
  return (
    <div className="u-help" role="status" style={{ marginBottom: 'var(--up-space-4)' }}>
      {erro ? (
        <p>Não foi possível conferir quais agentes usam esta base. Nenhum agente muda de revisão sozinho.</p>
      ) : !agentes ? (
        <p>Conferindo quais agentes usam esta base...</p>
      ) : (
        <>
          <p>{resumo(agentes.length)}</p>
          <ListaDeAgentes agentes={agentes} />
        </>
      )}
    </div>
  );
}
