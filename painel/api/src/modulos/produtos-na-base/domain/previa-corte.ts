import { createHash } from 'node:crypto';

export type CodigoBloqueio = 'BASE_ARQUIVADA' | 'ITEM_NAO_PRONTO' | 'AGENTE_SEM_A_BASE' | 'AGENTE_EM_REVISAO_ANTERIOR';

export interface BloqueioCorte {
  codigo: CodigoBloqueio;
  agenteId?: string;
  agenteNome?: string;
  orientacao: string;
}

/** Efeito do corte que a Upp precisa ver, mas que não o impede. */
export interface AvisoCorte {
  codigo: 'AGENTE_SEM_O_CARD';
  agenteId: string;
  agenteNome: string;
  orientacao: string;
}

export interface SituacaoVinculo {
  vinculada: boolean;
  numeroRevisao: number | null;
}

export interface AgenteNaPrevia {
  agenteId: string;
  nome: string;
  status: string;
  publicada: SituacaoVinculo;
  rascunho: SituacaoVinculo;
}

export interface PreviaCorte {
  pronto: boolean;
  /** Resumo do que foi visto: se algo mudar até o corte, ele é recusado. */
  assinatura: string;
  bloqueios: BloqueioCorte[];
  avisos: AvisoCorte[];
  /** Agentes com o card de produtos. */
  agentes: AgenteNaPrevia[];
}

export interface RevisaoVista {
  id: string;
  numero: number;
  itemPronto: boolean;
}

export interface EntradaPrevia {
  /** Revisão da linha da tabela: qualquer ação da Upp muda a assinatura. */
  revisaoDaLinha: number;
  baseId: string;
  baseArquivada: boolean;
  revisaoAtualId: string;
  itemId: string | null;
  itemPronto: boolean;
  numeroDaCopia: number;
  agentes: Array<{ agenteId: string; nome: string; status: string; versaoPublicadaId: string | null; publicada: RevisaoVista | null; rascunho: RevisaoVista | null }>;
  /** Agentes publicados sem o card de produtos: hoje leem o texto do cadastro e deixam de receber. Entram na assinatura. */
  publicadosSemCard: Array<{ agenteId: string; nome: string }>;
}

const vinculo = (r: RevisaoVista | null): SituacaoVinculo => ({ vinculada: r !== null, numeroRevisao: r?.numero ?? null });

/** Orientações: textos aprovados pelo João em 21/12 (docs/especificacoes/dev-363-produtos-na-base.md, seções 4.6 e 7). */
function bloqueioDoAgente(agente: EntradaPrevia['agentes'][number], numeroDaCopia: number): BloqueioCorte | null {
  // Agente só com rascunho é informação: ele ainda não responde ninguém.
  if (agente.versaoPublicadaId === null) return null;
  const quem = { agenteId: agente.agenteId, agenteNome: agente.nome };
  if (!agente.publicada) return { codigo: 'AGENTE_SEM_A_BASE', ...quem, orientacao: `Vincule a revisão ${numeroDaCopia} da base ao agente e publique.` };
  if (agente.publicada.numero < numeroDaCopia) {
    return { codigo: 'AGENTE_EM_REVISAO_ANTERIOR', ...quem, orientacao: `O agente está publicado na revisão ${agente.publicada.numero}. Escolha a revisão ${numeroDaCopia} e publique.` };
  }
  if (!agente.publicada.itemPronto) {
    return { codigo: 'ITEM_NAO_PRONTO', ...quem, orientacao: `O texto não está pronto na revisão ${agente.publicada.numero}, em que o agente está publicado. Escolha uma revisão com o texto pronto e publique.` };
  }
  return null;
}

export function montarPreviaCorte(e: EntradaPrevia): PreviaCorte {
  const bloqueios: BloqueioCorte[] = [];
  if (e.baseArquivada) bloqueios.push({ codigo: 'BASE_ARQUIVADA', orientacao: 'Restaure a base de produtos e serviços.' });
  if (!e.itemPronto) bloqueios.push({ codigo: 'ITEM_NAO_PRONTO', orientacao: 'Espere o texto ficar pronto na base. Se deu erro, reprocesse o item.' });
  for (const agente of e.agentes) {
    const bloqueio = bloqueioDoAgente(agente, e.numeroDaCopia);
    if (bloqueio) bloqueios.push(bloqueio);
  }
  return {
    pronto: bloqueios.length === 0,
    assinatura: createHash('sha256').update(JSON.stringify(e), 'utf8').digest('hex'),
    bloqueios,
    avisos: e.publicadosSemCard.map(({ agenteId, nome }) => ({
      codigo: 'AGENTE_SEM_O_CARD',
      agenteId,
      agenteNome: nome,
      orientacao: 'Este agente não tem o card Produtos e serviços. Depois da mudança, ele deixa de receber os produtos do cadastro da empresa.',
    })),
    agentes: e.agentes.map((a) => ({ agenteId: a.agenteId, nome: a.nome, status: a.status, publicada: vinculo(a.publicada), rascunho: vinculo(a.rascunho) })),
  };
}
