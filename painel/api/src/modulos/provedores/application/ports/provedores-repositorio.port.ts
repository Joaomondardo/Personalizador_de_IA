import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { ModeloProvedor, ProvedorArmazenado, TipoProvedor } from '../../domain/provedor';
import type { TabelaFaixas } from '../../domain/services/faixas';

export interface NovoProvedor {
  nome: string;
  tipo: TipoProvedor;
  credencialCifrada: string | null;
  credencialFinal: string | null;
  modelos: ModeloProvedor[];
  faixas: TabelaFaixas | null;
  urlPrecos: string;
}

export interface AlteracaoProvedor {
  nome?: string;
  ativo?: boolean;
  /** `null` apaga a credencial. */
  credencialCifrada?: string | null;
  credencialFinal?: string | null;
  modelos?: ModeloProvedor[];
  /** `null` apaga a tabela de faixas. */
  faixas?: TabelaFaixas | null;
  urlPrecos?: string;
}

export interface ProvedoresRepositorio {
  listar(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorArmazenado[]>;
  /** Só ativos, do mais antigo ao mais novo. */
  listarAtivos(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorArmazenado[]>;
  obter(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<ProvedorArmazenado | null>;
  criar(ctx: ContextoAcesso, dados: NovoProvedor, t?: TransacaoCtx): Promise<ProvedorArmazenado>;
  atualizar(ctx: ContextoAcesso, id: string, dados: AlteracaoProvedor, t?: TransacaoCtx): Promise<ProvedorArmazenado | null>;
}

export const PROVEDORES_REPOSITORIO = Symbol('PROVEDORES_REPOSITORIO');
