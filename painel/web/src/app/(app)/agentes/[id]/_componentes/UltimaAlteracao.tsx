import { formatarData } from '@/lib/formatar';
import type { DetalheAgente } from '../../../../_api/agentes';

// Textos: PROPOSTA (DEV-361, 8.1; aguardam aprovação do João).
const QUEM = { EQUIPE_UPP: 'Equipe Upp', CLIENTE: 'Cliente' } as const;

function quando(iso: string): string {
  const data = new Date(iso);
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = new Date();
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const dia = data.toDateString() === hoje.toDateString() ? 'hoje' : data.toDateString() === ontem.toDateString() ? 'ontem' : `em ${formatarData(iso)}`;
  return `${dia} às ${hora}`;
}

/** De que lado veio a última alteração do rascunho, igual para o cliente e para a Upp. Nunca o nome da pessoa. */
export function UltimaAlteracao({ alteracao }: { alteracao: DetalheAgente['ultimaAlteracao'] }) {
  if (!alteracao) return null;
  return (
    <span className="u-help">
      Última alteração: {QUEM[alteracao.origem]}, {quando(alteracao.em)}
    </span>
  );
}
