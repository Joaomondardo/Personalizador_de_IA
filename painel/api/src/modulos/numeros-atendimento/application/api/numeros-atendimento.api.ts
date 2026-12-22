import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { ChaveFoto, ChavePeriodo, ContagemFoto, ContagemPeriodo, DimensaoFoto, DimensaoPeriodo, EstadoDosNumeros, FiltroNumeros } from '../../domain/numeros';

export { INDICADORES_INDISPONIVEIS } from '../../domain/numeros';
export type {
  ChaveFoto,
  ChavePeriodo,
  ContagemFoto,
  ContagemPeriodo,
  DimensaoFoto,
  DimensaoPeriodo,
  EstadoDosNumeros,
  FiltroNumeros,
  Frescor,
  IndicadorIndisponivel,
  MedidaTempo,
  SituacaoColeta,
  UltimaColeta,
} from '../../domain/numeros';

export interface ConsultaFoto {
  filtro?: FiltroNumeros;
  /** Sem dimensão: `grupos` vem vazio e vale o `total`. */
  agruparPor?: readonly DimensaoFoto[];
}

export interface ConsultaPeriodo {
  /** `AAAA-MM-DD` no fuso da empresa, os dois inclusos. Data inválida ou `de` depois de `ate`: `ErroValidacao`. */
  de: string;
  ate: string;
  filtro?: FiltroNumeros;
  agruparPor?: readonly DimensaoPeriodo[];
}

/**
 * CONTRATO da leitura dos números do atendimento (PR D4). Só leitura, só da empresa do contexto e só do que a coleta já gravou: nunca chama o
 * Uppchannel. Não decide quem pode ver: o acesso (GA-1) é de quem chama. Nomes de equipe, atendente e canal não ficam guardados: aqui só há ids.
 */
export interface NumerosAtendimentoApi {
  /** Hora dos números, última coleta e dia mais antigo. Leia antes de responder: sem coleta, os zeros abaixo não são números de verdade. */
  estado(ctx: ContextoAcesso): Promise<EstadoDosNumeros>;
  /** O atendimento na última foto. Vale na hora `estado().foto.coletadoEm`, não na hora da pergunta. */
  agora(ctx: ContextoAcesso, consulta?: ConsultaFoto): Promise<{ total: ContagemFoto; grupos: Array<ContagemFoto & { chave: ChaveFoto }> }>;
  /** O período, somado. Grupos em ordem de recebidos (maior primeiro); com `dia` entre as dimensões, em ordem de dia. */
  periodo(ctx: ContextoAcesso, consulta: ConsultaPeriodo): Promise<{ total: ContagemPeriodo; grupos: Array<ContagemPeriodo & { chave: ChavePeriodo }> }>;
}

export const NumerosAtendimentoApi = Symbol('NumerosAtendimentoApi');
