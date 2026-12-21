// Formato do rascunho/config do agente (docs/architecture.md e tarefa do Lote 0).
// É o mesmo JSON do rascunho, de agent_versions.config e dos `padroes` do perfil.
// Os vínculos de base NÃO ficam aqui: vivem em agent_knowledge_links e a versão os congela.
import type { FaixaHorario } from '../../../compartilhado/domain/horario';

/** As chaves 'formal', 'proximo' e 'tecnico' são as originais (dados já gravados); as outras três vieram depois. */
export type PresetTom = 'profissional' | 'proximo' | 'formal' | 'consultivo' | 'tecnico' | 'descontraido';
export function habilidadesAtivas(ativas: readonly string[]): string[] {
  return [...new Set(ativas)].sort();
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
    /**
     * Orientação de saudação e de encerramento ao agente (não é mensagem fixa; SAU-2, DEV-364). Guardam os marcadores `{{nome}}` e
     * `{{empresa}}` como escritos. Limite fixo de 119 caracteres cada, contado no texto como escrito, que não vem do perfil
     * (`LIMITE_FIXO_TEXTO` em perfis/domain/campos.ts). O encerramento pode ficar vazio (João, 18/12; respostas, seção 5.4, item 38).
     */
    saudacao: string;
    encerramento: string;
  };
  /** Só o estilo de tom. `exemplo`, `formato` e `notas` saíram no TOM-2 (DEV-362; João, 18/12). */
  tom: { preset: PresetTom };
  /**
   * Objetivo do agente ("Quem é o agente", DEV-364 E4.1). `id`: o objetivo escolhido na lista do agente do catálogo (`null` = nenhum).
   * `respostas`: respostas do cliente às perguntas do objetivo escolhido (Frente P, 20/12/2026), por id da pergunta: texto curto, a opção
   * escolhida, verdadeiro/falso (sim ou não) ou a lista das opções marcadas (várias opções). Pergunta sem resposta não tem chave. O antigo `descricao` ("Detalhes do objetivo") saiu:
   * o texto foi para o início de `regras.cliente` (`moverDetalhesDoObjetivo`).
   * O antigo `comportamento` saiu (P17): como conduzir a conversa vem do método da Upp no catálogo e das habilidades ligadas.
   */
  objetivo: { id: string | null; respostas: Record<string, string | boolean | string[]> };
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
  /**
   * `conduta`: ids LIGADOS do catálogo de regras de conduta (padrão: todas). `temasEvitar` ("Temas a evitar") e `informacoesMencionar`
   * ("Sempre mencionar") são as listas das Respostas padrão (Passo 2, 21/12/2026): até 50 itens, 300 caracteres por item (ou o limite do perfil).
   */
  regras: { cliente: string[]; conduta: string[]; temasEvitar?: string[]; informacoesMencionar?: string[] };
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
  /** Memória da conversa. Sem a seção vale `sessao` (ver `normalizarConfig`). */
  memoria: { modo: ModoMemoria };
  /**
   * Horário da EQUIPE humana (DEV-364, dev-364-horarios.md). O agente atende 24 horas sempre: o horário só orienta a transferência e o que
   * o agente diz sobre a equipe. `faixas`: por dia (0 = domingo), várias por dia, fuso de Brasília, sem feriados, já juntadas ao salvar.
   * `mensagemFora`: orientação do cliente ao agente para quando a equipe está fora (não é texto fixo ao contato). Independe do horário da
   * empresa ("Sobre a empresa"), que só informa o funcionamento.
   */
  horarios: { faixas: FaixaHorario[]; mensagemFora: string };
}

/**
 * Folhas de permissão (`"secao.campo"`). `ia.instrucoes`, `ia.tetoTokens`, `ia.envio`, `formatacao.instrucoes` e `formatacao.limiteTokens` são uma
 * folha cada (liga/desliga e valor andam juntos). `conhecimento.bases` governa os vínculos de base.
 */
export const CAMPOS_PERMISSAO = [
  'identidade.nome',
  'identidade.assinar',
  'identidade.saudacao',
  'identidade.encerramento',
  'tom.preset',
  'objetivo.id',
  'objetivo.respostas',
  'formatacao.modelo',
  'formatacao.instrucoes',
  'formatacao.limiteTokens',
  'habilidades.ativas',
  'regras.cliente',
  'regras.conduta',
  'regras.temasEvitar',
  'regras.informacoesMencionar',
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

/** Campos de texto com limite de caracteres no perfil (`limites`), além de `resposta.tamanhoMaximo`. Saudação e encerramento não entram: o limite deles é fixo. */
export const CAMPOS_COM_LIMITE = [
  'identidade.nome',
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
   * EFETIVO (padrão do sistema ou do cliente, já neutralizado). `null` = sem segundo modelo.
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
   * Só presente quando o agente tem horário da equipe cadastrado (`horarios.faixas` não vazio): as faixas, em horário de Brasília. O
   * motor usa para a regra da transferência fora do horário; ausente = sem horário, nada muda. A `versao_contrato` não sobe (contrato/README.md).
   */
  horario?: { faixas: FaixaHorario[] };
  /**
   * Só presente quando alguma habilidade de ação está ativa (transferir, atualizar contato, CRM): os nomes das ferramentas de
   * CONSULTA ao catálogo do canal que o motor monta (`listar_equipes`, `listar_atendentes`, `listar_etiquetas`, `listar_paineis_crm`,
   * `consultar_painel_crm`). É por elas que o agente obtém os ids que as ações recebem.
   */
  ferramentas_consulta?: string[];
  /**
   * Resultados que `marcar_resultado_card` libera, quando a configuração restringe (`permitirGanho` ou `permitirPerdido` false). Ausente = os dois:
   * o motor monta a ferramenta só com o que está aqui. Restrição restaurada em 18/12/2026 (João); o gateway confere de novo.
   */
  resultados_card?: Array<'ganho' | 'perdido'>;
}
