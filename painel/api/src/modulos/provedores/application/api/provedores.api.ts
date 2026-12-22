import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { ConsultaUsoProvedor } from '../ports/consulta-uso-provedor.port';
import type { ChaveEmbedding, Provedor, ProvedorDisponivel, ProvedorParaRespostaDeBase } from '../../domain/provedor';

export type {
  ChaveEmbedding,
  ModeloEmbedding,
  ModeloProvedor,
  Provedor,
  ProvedorDisponivel,
  ProvedorParaRespostaDeBase,
  TipoProvedor,
} from '../../domain/provedor';
/** Leitura da tabela de faixas do Modelo de IA (`ProvedorDisponivel.faixas`): o agente resolve a faixa escolhida em modelo e raciocínio. */
export { configDaFaixa, ehFaixa, modelosDaTabela } from '../../domain/services/faixas';
export type { ConsultaUsoProvedor } from '../ports/consulta-uso-provedor.port';

export interface ProvedoresApi {
  /** Provedor ativo; `null` se não existe ou está inativo. Sem credencial: só `temChave` (e `possuiCredencial`, igual). */
  obterAtivo(ctx: ContextoAcesso, provedorId: string, t?: TransacaoCtx): Promise<Provedor | null>;
  /**
   * Modelo e chave de embedding para ingerir uma base: OpenAI (`text-embedding-3-small`) com a chave
   * cadastrada, ou `demo-hash-v1` sem chave quando MODO_DEMONSTRACAO=true. Sem nenhum dos dois, erro.
   */
  chaveParaEmbedding(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding>;
  /**
   * Chave para a checagem de conflito das regras na publicação (DEV-364): a mesma escolha de `chaveParaEmbedding` (a da Upp quando a empresa não
   * tem), mas sem o modo de demonstração: sem chave, erro `PROVEDOR_SEM_CHAVE`; chave ilegível, `PROVEDOR_CHAVE_ILEGIVEL`.
   */
  chaveParaChecagem(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding>;
  /**
   * Provedor e modelo que respondem ao "Testar base" (mesmo provedor de `chaveParaEmbedding`; modelo `formatacao` ou o primeiro do catálogo;
   * esforço `low` e sem temperatura se for de raciocínio, senão temperatura 0). Sem chave e com MODO_DEMONSTRACAO: demonstração. `null` se não há
   * provedor utilizável. Nunca devolve nem decifra a chave: quem a lê é o motor.
   */
  provedorParaRespostaDeBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorParaRespostaDeBase | null>;
  /**
   * Chave OpenAI para a leitura de imagens e PDF escaneado por IA: a da empresa, se houver; senão, a da Upp; nunca a de outra empresa
   * (decisão do João, 21/12/2026). Com MODO_DEMONSTRACAO=true devolve `chave: null` mesmo com chave cadastrada. Sem nenhuma, erro.
   */
  chaveParaVisao(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ChaveEmbedding>;
  /** Adição: provedores ativos para o editor do cliente (o de demonstração só com MODO_DEMONSTRACAO=true). */
  listarDisponiveis(ctx: ContextoAcesso): Promise<ProvedorDisponivel[]>;
  /**
   * Adição: o módulo `agentes` registra (no `onModuleInit`) a consulta "provedor em uso", dona de `agents`.
   * Sem registro, a remoção de provedor fica bloqueada.
   */
  registrarConsultaUso(consulta: ConsultaUsoProvedor): void;
}

export const ProvedoresApi = Symbol('ProvedoresApi');
