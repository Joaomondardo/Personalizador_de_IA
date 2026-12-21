import type { TabelaFaixas } from './services/faixas';

export type TipoProvedor = 'openai' | 'demonstracao';

export type CustoModelo = 'baixo' | 'medio' | 'alto';
export const CUSTOS_MODELO: readonly CustoModelo[] = ['baixo', 'medio', 'alto'];

export interface ModeloProvedor {
  id: string;
  nome: string;
  /** Modelo de raciocínio: aceita `esforco`. */
  raciocinio: boolean;
  esforcos: string[];
  /** Recomendado para formatar mensagens: só ordena o seletor do modelo de formatação (qualquer modelo do provedor serve). */
  formatacao: boolean;
  /**
   * Escolha simples do modelo (retorno do Luciano de 19/12): a Upp marca os modelos que a conta cliente vê como cartão. Ausente = não
   * oferece (o cliente só vê o modelo que o agente já usa e o recomendado pelo perfil).
   */
  oferecer?: boolean;
  /** Uma linha "bom para", escrita pela Upp. Vazia = o cartão não mostra a linha. */
  bomPara?: string;
  /** Faixa de custo escolhida pela Upp. `null` = sem faixa. */
  custo?: CustoModelo | null;
}

/** Nunca carrega a credencial: só se existe e os 4 finais. */
export interface Provedor {
  id: string;
  nome: string;
  tipo: TipoProvedor;
  ativo: boolean;
  modelos: ModeloProvedor[];
  faixas: TabelaFaixas | null;
  possuiCredencial: boolean;
  /** Mesmo valor de `possuiCredencial`, com o nome usado nas respostas HTTP. */
  temChave: boolean;
  credencialFinal: string | null;
  urlPrecos: string;
}

/** Visão do provedor para o editor do cliente: só o que ele precisa para escolher. */
export interface ProvedorDisponivel {
  id: string;
  nome: string;
  tipo: TipoProvedor;
  modelos: ModeloProvedor[];
  /** Tabela das 3 faixas do Modelo de IA (cada faixa aponta para um modelo e um raciocínio do provedor). `null` = sem faixas. */
  faixas: TabelaFaixas | null;
  temChave: boolean;
  /** De quem é a chave de IA: da própria empresa ou da Upp (provedor global). A tela usa para dizer para onde vai o custo. */
  origem: 'EMPRESA' | 'UPP';
  /** Só `https://`; `null` se vazia ou de outro esquema. */
  urlPrecos: string | null;
}

/** Visão da conta cliente (`/tenant/providers`): provedores da empresa e os da Upp, estes só para leitura. */
export interface ProvedorDaEmpresa {
  id: string;
  nome: string;
  tipo: TipoProvedor;
  origem: 'EMPRESA' | 'UPP';
  ativo: boolean;
  modelos: ModeloProvedor[];
  faixas: TabelaFaixas | null;
  urlPrecos: string;
  temChave: boolean;
  /** Os 4 finais da chave, só para provedor da empresa. O da Upp nunca expõe a chave nem o final. */
  credencialFinal: string | null;
  editavel: boolean;
  emUso: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Resposta da gestão da Upp (GET/POST/PATCH/DELETE /providers). Sem a credencial. */
export interface ProvedorAdmin {
  id: string;
  nome: string;
  tipo: TipoProvedor;
  ativo: boolean;
  modelos: ModeloProvedor[];
  faixas: TabelaFaixas | null;
  temChave: boolean;
  credencialFinal: string | null;
  urlPrecos: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Registro como está no banco. Só o repositório e os use cases do módulo enxergam a credencial cifrada. */
export interface ProvedorArmazenado {
  id: string;
  /** `null` = provedor global da Upp; preenchido = provedor da empresa. */
  tenantId: string | null;
  nome: string;
  tipo: TipoProvedor;
  ativo: boolean;
  credencialCifrada: string | null;
  credencialFinal: string | null;
  modelos: ModeloProvedor[];
  faixas: TabelaFaixas | null;
  urlPrecos: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/**
 * Provedor e modelo que respondem ao "Testar base": o provedor que a empresa usa para embedding (OpenAI com chave, da empresa antes da Upp,
 * ou demonstração) e o modelo recomendado do catálogo dele. Nunca carrega a credencial.
 */
export interface ProvedorParaRespostaDeBase {
  /** `null` só no modo demonstração. */
  provedorId: string | null;
  nome: string;
  tipo: TipoProvedor;
  modelo: string;
  /** Só para modelo de raciocínio: `low` se o modelo aceita, senão o primeiro esforço dele. */
  esforco: string | null;
  /** `0` para modelo comum; `null` para modelo de raciocínio. */
  temperatura: number | null;
}

export type ModeloEmbedding = 'text-embedding-3-small' | 'demo-hash-v1';

/** Chave decifrada para a ingestão. Só dentro do processo: nunca em resposta, log ou auditoria. */
export interface ChaveEmbedding {
  modelo: ModeloEmbedding;
  chave: string | null;
  /** Provedor de onde a chave saiu (só para log e para escolher a mensagem de erro; `null` na demonstração). */
  provedorId?: string | null;
  /** `true` quando a chave é da própria empresa (tenantId não nulo): só nesse caso o cliente consegue revisá-la em Provedores. */
  chaveDaEmpresa?: boolean;
}
