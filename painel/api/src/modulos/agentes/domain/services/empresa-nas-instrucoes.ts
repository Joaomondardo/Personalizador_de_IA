// Dados da empresa nas instruções do agente (DEV-364, EMP-4; docs/especificacoes/dev-364-dados-empresa.md, seção 5).
// Quem chama escolhe a fonte: o atendimento real lê a versão PUBLICADA; a conversa de teste lê o RASCUNHO. Aqui só se decide o que entra.
import type { CanaisEmpresa } from '../../../../compartilhado/domain/canais-empresa';
import type { HorarioEmpresa } from '../../../../compartilhado/domain/horario-empresa';
import type { EmpresaParaCompilar } from './prompt-compiler';

/** Os dados de uma fonte (versão publicada ou rascunho). O CNPJ pode vir junto, mas nunca passa daqui. */
export interface DadosDaFonte {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj?: string;
  setor: string;
  diferenciais: string;
  publicoAlvo: string;
  /** Horário de funcionamento (Frente H). Ausente ou `null` = não informado. */
  horario?: HorarioEmpresa | null;
  /** Canais de contato (Frente H, item 2). Ausente ou `null` = nenhum. */
  canais?: CanaisEmpresa | null;
}

export interface OrigemDadosEmpresa {
  /** Nome interno da conta (`tenants.nome`), definido pela Upp na criação. */
  nomeInterno: string;
  /** Produtos e serviços: ainda em `tenants`, sem rascunho nem versão (até a E3). Vale nos dois modos. */
  produtos: string;
  /** Versão publicada (atendimento) ou rascunho (teste). `null` antes da 1ª publicação (atendimento) ou sem rascunho. */
  dados: DadosDaFonte | null;
}

/**
 * Nome da empresa nas instruções: o nome fantasia da fonte ou, sem ele, o nome interno da conta (antes da 1ª publicação no atendimento;
 * rascunho com o nome fantasia em branco no teste). É o ÚNICO lugar que decide esse nome: a linha "Empresa:" usa este valor, e o marcador
 * `{{empresa}}` da saudação e do encerramento (SAU-4, ainda não feito) deve usar este mesmo valor.
 */
export function nomeDaEmpresaNasInstrucoes(origem: OrigemDadosEmpresa): string {
  return origem.dados?.nomeFantasia.trim() || origem.nomeInterno;
}

/** O que vai para `montarDadosEmpresaDoPrompt`. Sem fonte, só o nome interno e os produtos. `null` = empresa fora do contexto. */
export function empresaParaInstrucoes(origem: OrigemDadosEmpresa | null): EmpresaParaCompilar | null {
  if (!origem) return null;
  const d = origem.dados;
  return {
    nome: nomeDaEmpresaNasInstrucoes(origem),
    razaoSocial: d?.razaoSocial ?? '',
    setor: d?.setor ?? '',
    produtos: origem.produtos,
    diferenciais: d?.diferenciais ?? '',
    publicoAlvo: d?.publicoAlvo ?? '',
    horario: d?.horario ?? null,
    canais: d?.canais ?? null,
  };
}
