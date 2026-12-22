import type { CardBaseAgente } from '../../../_api/agentes';

/** O selo do card, igual no editor do agente e na tela da base. Item processando ou com erro não conta para publicar. PROPOSTA: "Processando" e "Erro no conteúdo". */
export function situacaoDoCard(c: CardBaseAgente): { status: 'concluido' | 'pendente' | 'inativo' | 'erro' | 'info'; rotulo: string } {
  if (c.preenchido) return { status: 'concluido', rotulo: 'Com conteúdo' };
  if ((c.itensProcessando ?? 0) > 0) return { status: 'info', rotulo: 'Processando' };
  if ((c.itensComErro ?? []).length > 0) return { status: 'erro', rotulo: 'Erro no conteúdo' };
  return c.obrigatorio ? { status: 'pendente', rotulo: 'Falta preencher' } : { status: 'inativo', rotulo: 'Sem conteúdo' };
}
