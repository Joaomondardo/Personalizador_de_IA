// Dados da empresa com rascunho e versões próprios (DEV-364, EMP-2; docs/especificacoes/dev-364-dados-empresa.md, seção 2).
// Os seis campos de texto da especificação. `produtos` fica em `tenants` até a E3; `nome` saiu.
// Frente H, item 1: o horário de funcionamento da empresa volta, estruturado (`horario`, `compartilhado/domain/horario-empresa.ts`).
import type { CanaisEmpresa } from '../../../compartilhado/domain/canais-empresa';
import type { HorarioEmpresa } from '../../../compartilhado/domain/horario-empresa';

export const CAMPOS_DADOS_EMPRESA_V2 = ['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo'] as const;
export type CampoDadosEmpresaV2 = (typeof CAMPOS_DADOS_EMPRESA_V2)[number];
export type TextosDadosEmpresa = Record<CampoDadosEmpresaV2, string>;
/** `horario`: `null` = não informado (o agente diz que não sabe). `canais` (Frente H, item 2): `null` = nenhum canal informado. */
export type DadosEmpresa = TextosDadosEmpresa & { horario: HorarioEmpresa | null; canais: CanaisEmpresa | null };

export const DADOS_EMPRESA_VAZIOS: Readonly<DadosEmpresa> = Object.freeze({
  razaoSocial: '',
  nomeFantasia: '',
  cnpj: '',
  setor: '',
  diferenciais: '',
  publicoAlvo: '',
  horario: null,
  canais: null,
});

/** Limites dos campos (especificação, seção 3; razão social e nome fantasia herdam os do antigo `nome`). */
export const LIMITES_DADOS_EMPRESA: Readonly<Record<CampoDadosEmpresaV2, number>> = Object.freeze({
  razaoSocial: 120,
  nomeFantasia: 120,
  cnpj: 18,
  setor: 200,
  diferenciais: 2000,
  publicoAlvo: 1000,
});

/** Um rascunho por empresa. `revisao` sobe a cada gravação: é o controle de quem salvou por último. */
export interface RascunhoEmpresa {
  tenantId: string;
  dados: DadosEmpresa;
  hash: string;
  revisao: number;
  atualizadoEm: Date;
  atualizadoPorNome: string | null;
}

/** Versão publicada: imutável no banco (UPDATE e DELETE recusados). */
export interface VersaoEmpresa {
  id: string;
  tenantId: string;
  numero: number;
  dados: DadosEmpresa;
  hash: string;
  nota: string;
  autorId: string;
  autorNome: string;
  criadoEm: Date;
}
