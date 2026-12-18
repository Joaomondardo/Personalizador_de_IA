export type TipoProvedor = 'openai' | 'demonstracao';

export interface ModeloProvedor {
  id: string;
  nome: string;
  /** Modelo de raciocínio: aceita `esforco`. */
  raciocinio: boolean;
  esforcos: string[];
  /** Recomendado para formatar mensagens: só ordena o seletor do modelo de formatação (qualquer modelo do provedor serve). */
  formatacao: boolean;
}

/** Nunca carrega a credencial: só se existe e os 4 finais. */
export interface Provedor {
  id: string;
  nome: string;
  tipo: TipoProvedor;
  ativo: boolean;
  modelos: ModeloProvedor[];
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
  temChave: boolean;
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
}
