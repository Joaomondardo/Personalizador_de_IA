// Formato do rascunho/config do agente (docs/architecture.md e tarefa do Lote 0).
// É o mesmo JSON do rascunho, de agent_versions.config e dos `padroes` do perfil.
// Os vínculos de base NÃO ficam aqui: vivem em agent_knowledge_links e a versão os congela.

import { HABILIDADES_RETIRADAS } from '../../../compartilhado/domain/config-acoes';

/** As chaves 'formal', 'proximo' e 'tecnico' são as originais (dados já gravados); as outras três vieram depois. */
export type PresetTom = 'profissional' | 'proximo' | 'formal' | 'consultivo' | 'tecnico' | 'descontraido';
export type FormatoResposta = 'curta' | 'longa' | 'automatico';
/**
 * Habilidades retiradas (hoje `transferir_atendimento`, substituída por `transferir_para_equipe` e `transferir_para_atendente`): ignoradas ao
 * compilar, ao validar (sem pendência) e no manifesto novo, e descartadas em silêncio ao gravar perfil ou rascunho. A lista mora em
 * `compartilhado/domain/config-acoes.ts`, porque perfis e habilidades também a usam. Versões já publicadas não mudam (o gateway e o motor leem
 * `execucao.habilidades`, congelado na publicação).
 */
export { HABILIDADES_RETIRADAS };

export function habilidadesAtivas(ativas: readonly string[]): string[] {
  return [...new Set(ativas)].filter((h) => !HABILIDADES_RETIRADAS.includes(h)).sort();
}

export type EsforcoRaciocinio = 'low' | 'medium' | 'high';

/**
 * Memória da conversa (decisão P8): `sessao` (padrão) = o agente lembra só enquanto o atendimento está aberto;
 * `contato` = lembra do que o contato disse em atendimentos anteriores, por 30 dias desde a última mensagem.
 */
export type ModoMemoria = 'sessao' | 'contato';
export const MODOS_MEMORIA: readonly ModoMemoria[] = ['sessao', 'contato'];
export type ModoEnvio = 'imediato' | 'atraso';

export interface ConfigAgente {
  identidade: {
    nome: string;
    /** Com `true` e nome utilizável (não vazio depois de limpo), o sistema (não o modelo) assina toda mensagem enviada ao contato. */
    assinar: boolean;
  };
  tom: { preset: PresetTom; formato: FormatoResposta; exemplo: string; notas: string };
  /** Texto livre do cliente sobre como conduzir a conversa (etapas, ordem). Vazio = sem seção no prompt. */
  /** Objetivo do agente (texto livre do cliente, até 5000 caracteres após trim). Vazio = sem seção no prompt. */
  objetivo: { descricao: string };
  comportamento: { descricao: string };
  /**
   * Formatação da mensagem (segundo modelo, do MESMO provedor do agente). `modelo` é obrigatório para testar e publicar.
   * `instrucoes`: desligada (ou texto vazio) = instruções padrão do sistema. `limiteTokens`: teto técnico da resposta do agente.
   */
  formatacao: {
    modelo: string | null;
    instrucoes: { ativas: boolean; texto: string };
    limiteTokens: { ativo: boolean; valor: number };
  };
  /**
   * `acoes` (opcional): configuração das ações por chave de habilidade (ids reais, como a equipe de uma transferência). Ausente ou vazia
   * conta como ausente no hash (`configParaHash`). O formato de cada entrada é de cada ação; a validação genérica fica na PoliticaCampos.
   */
  habilidades: { ativas: string[]; acoes?: Record<string, Record<string, unknown>> };
  /** `conduta`: ids LIGADOS do catálogo de regras de conduta (padrão: todas). */
  regras: { cliente: string[]; conduta: string[] };
  ia: {
    provedorId: string | null;
    modelo: string;
    esforco: EsforcoRaciocinio | null;
    /** 0 a 1, uma casa decimal; `null` = padrão do modelo. Sempre `null` em modelo que aceita esforço de raciocínio. */
    temperatura: number | null;
    instrucoes: { ativas: boolean; texto: string };
    tetoTokens: { ativo: boolean; valor: number };
    envio: { modo: ModoEnvio; atrasoSegundos: number };
  };
  problemas: { mensagem: string };
  /** Memória da conversa. Rascunhos e versões antigas não têm a seção: valem `sessao` (ver `normalizarConfig`). */
  memoria: { modo: ModoMemoria };
}

/**
 * Folhas de permissão (`"secao.campo"`). `ia.instrucoes`, `ia.tetoTokens`, `ia.envio`, `formatacao.instrucoes` e `formatacao.limiteTokens` são uma
 * folha cada (liga/desliga e valor andam juntos). `conhecimento.bases` governa os vínculos de base.
 */
export const CAMPOS_PERMISSAO = [
  'identidade.nome',
  'identidade.assinar',
  'tom.preset',
  'tom.formato',
  'tom.exemplo',
  'tom.notas',
  'objetivo.descricao',
  'comportamento.descricao',
  'formatacao.modelo',
  'formatacao.instrucoes',
  'formatacao.limiteTokens',
  'habilidades.ativas',
  'regras.cliente',
  'regras.conduta',
  'ia.provedorId',
  'ia.modelo',
  'ia.esforco',
  'ia.temperatura',
  'ia.instrucoes',
  'ia.tetoTokens',
  'ia.envio',
  'problemas.mensagem',
  'memoria.modo',
  'conhecimento.bases',
] as const;

export type CampoPermissao = (typeof CAMPOS_PERMISSAO)[number];

/** Campos de texto com limite de caracteres no perfil (`limites`), além de `resposta.tamanhoMaximo`. */
export const CAMPOS_COM_LIMITE = [
  'identidade.nome',
  'tom.exemplo',
  'tom.notas',
  'objetivo.descricao',
  'comportamento.descricao',
  'ia.instrucoes',
  'formatacao.instrucoes',
  'problemas.mensagem',
] as const;

/** Chave de `limites` com o tamanho máximo da resposta do agente (regra protegida de objetividade). */
export const CHAVE_LIMITE_RESPOSTA = 'resposta.tamanhoMaximo';

/** Manifesto `execucao` lido pelo motor (contrato/README.md, seção 2). snake_case é do contrato. */
export interface ManifestoExecucao {
  versao_contrato: 1;
  provedor_id: string | null;
  provedor_tipo: 'openai' | 'demonstracao';
  modelo: string;
  esforco: EsforcoRaciocinio | null;
  /** 0 a 1 ou `null` (padrão do modelo). Sempre `null` quando o modelo aceita esforço de raciocínio. */
  temperatura: number | null;
  /**
   * Segundo modelo que reorganiza a resposta em mensagens (docs/arquitetura/formatacao-da-mensagem.md). `instrucoes` é o texto
   * EFETIVO (padrão do sistema ou do cliente, já neutralizado). `null` = sem segundo modelo (versões antigas).
   */
  formatacao: { modelo: string; esforco: EsforcoRaciocinio | null; temperatura: number | null; instrucoes: string } | null;
  /** Limite técnico de tokens da resposta do agente (200 a 4000) ou `null`. Não é o `teto_tokens` (consumo total). */
  limite_tokens_resposta: number | null;
  teto_tokens: number | null;
  tempo_limite_s: number;
  habilidades: string[];
  revisoes_base: string[];
  fuso: string;
  /**
   * Só presente quando a memória é por contato (`{ modo: 'contato' }`); ausente = por sessão. Assim o manifesto, e com ele o hash do
   * teste de todo agente por sessão, não muda com a chegada do campo. O motor trata ausente ou inválido como `sessao`.
   */
  memoria?: { modo: ModoMemoria };
  /**
   * LEGADO (versões publicadas antes de 15/12/2026, com a habilidade "Registrar no CRM"): os nomes das ações do CRM que a configuração liberava.
   * O compilador novo NÃO o emite; o motor ainda o lê nas versões antigas, em que `criar_card_crm` libera as ações listadas aqui.
   */
  acoes_crm?: string[];
  /**
   * Só presente (`true`) quando alguma habilidade do formato por ação está ativa (`transferir_para_equipe`, `transferir_para_atendente`,
   * `criar_card_crm`, `alterar_card_crm`, `anotar_card`, `marcar_resultado_card`): cada ação tem habilidade e configuração PRÓPRIAS. Sem o campo,
   * a versão é de antes de 15/12/2026 e o gateway e o motor seguem as regras antigas (`criar_card_crm` libera as quatro ações do CRM e
   * `transferir_atendimento` cobre equipe e atendente). Ausente em todo agente sem essas habilidades, então o manifesto (e o hash) dos demais não muda.
   */
  acoes_por_habilidade?: true;
  /**
   * Só presente quando alguma habilidade de ação está ativa (transferir, atualizar contato, CRM): os nomes das ferramentas de
   * CONSULTA ao catálogo do canal que o motor monta (`listar_equipes`, `listar_atendentes`, `listar_etiquetas`, `listar_paineis_crm`,
   * `consultar_painel_crm`). É também o marcador do formato novo das ações (parâmetros por id); manifesto sem o campo é de versão publicada
   * antes de 14/12/2026 e o motor mantém as ferramentas por chave.
   */
  ferramentas_consulta?: string[];
}
