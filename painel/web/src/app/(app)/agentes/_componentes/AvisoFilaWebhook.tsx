'use client';

import { CaixaSelecao } from '@/componentes';
import type { FilaWebhook } from '../../../_api/webhooks';

/** Estado da busca da fila ao abrir a confirmacao de troca ou revogacao. */
export type EstadoFila = { situacao: 'carregando' } | { situacao: 'falhou' } | { situacao: 'pronta'; fila: FilaWebhook };

function minutosDesde(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : Math.max(0, Math.round((Date.now() - t) / 60000));
}

function textoIdade(min: number): string {
  if (min < 1) return 'há menos de 1 min';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r === 0 ? `há ${h} h` : `há ${h} h ${r} min`;
}

/** O que acontece com as mensagens na fila: quantas esperam, quantas terminam sozinhas, e a escolha de cancelar. */
export function AvisoFila({ estado, cancelar, aoMudar, ocupado, rotulo = 'Cancelar essas mensagens' }: { rotulo?: string; estado: EstadoFila | null; cancelar: boolean; aoMudar: (v: boolean) => void; ocupado: boolean }) {
  if (!estado) return null;
  if (estado.situacao === 'carregando') return <p className="u-apoio" role="status">Verificando as mensagens que aguardam resposta...</p>;
  if (estado.situacao === 'falhou') return <p className="u-apoio" role="status">Não foi possível verificar as mensagens que aguardam resposta. A ação segue sem cancelar nenhuma.</p>;
  const { pendentes, emExecucao, maisAntigaEm } = estado.fila;
  if (pendentes <= 0 && emExecucao <= 0) return null;
  const idade = minutosDesde(maisAntigaEm);
  return (
    <div className="u-stack" style={{ marginTop: 'var(--up-space-3)' }}>
      {pendentes > 0 && (
        <>
          <p>
            <strong>{pendentes === 1 ? '1 mensagem aguarda resposta' : `${pendentes} mensagens aguardam resposta`}</strong>
            {idade !== null && ` (a mais antiga ${textoIdade(idade)})`}.
          </p>
          <CaixaSelecao
            rotulo={rotulo}
            descricao="Os contatos dessas mensagens não receberão resposta."
            checked={cancelar}
            onChange={(e) => aoMudar(e.target.checked)}
            disabled={ocupado}
          />
        </>
      )}
      {emExecucao > 0 && <p className="u-apoio">{emExecucao === 1 ? '1 mensagem em resposta agora termina normalmente.' : `${emExecucao} mensagens em resposta agora terminam normalmente.`}</p>}
    </div>
  );
}
