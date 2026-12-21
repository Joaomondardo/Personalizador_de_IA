import { HABILIDADE_ALTERAR_CARD, HABILIDADE_ATUALIZAR_CONTATO, HABILIDADE_CRIAR_CARD, HABILIDADE_RESULTADO_CARD, HABILIDADE_TRANSFERIR_ATENDENTE, HABILIDADE_TRANSFERIR_EQUIPE } from '../../../../compartilhado/domain/config-acoes';
import { TONS } from '../../../../compartilhado/domain/tons';
import { etapaDoCampo } from './validacao-publicacao';

// Títulos, rótulos e texto legível do comparador por etapa (DEV-366, seção 4.1). Os rótulos dos campos que já existem são os do web
// (`ROTULO_CAMPO` em painel/web/.../_editor/vocabulario.ts); um teste confere os dois dicionários (caso 24).

/**
 * Etapas do editor do agente, na ordem da tela. Na tela, a IA e a formatação são uma etapa só (`respostas`); a validação de publicação ainda
 * separa `ia`. A revisão e a etapa da empresa não têm campos da config. `horarios` fica entre Conhecimento e Habilidades (João, 21/12): é o
 * horário da EQUIPE, do agente, independente do horário da empresa.
 */
export const ETAPAS_DO_EDITOR = ['quem', 'objetivo', 'identidade', 'tom', 'regras', 'conhecimento', 'horarios', 'habilidades', 'respostas'] as const;
export type EtapaDoEditor = (typeof ETAPAS_DO_EDITOR)[number];

/** Etapa do editor de um campo (id do C2): a da validação de publicação, com `ia` dentro de `respostas`, como na tela. */
export function etapaDoEditor(campo: string): EtapaDoEditor {
  // `etapaDoCampo` ainda não conhece a seção nova (mandaria para `ia`).
  if (campo.startsWith('horarios.')) return 'horarios';
  const etapa = etapaDoCampo(campo);
  return etapa === 'ia' || etapa === 'revisao' ? 'respostas' : etapa;
}

/** Títulos da tela (`ETAPAS` do web); um teste confere os dois (caso 24). `horarios` ainda não tem tela. */
export const TITULO_ETAPA: Readonly<Record<EtapaDoEditor, string>> = {
  quem: 'Quem é o agente',
  objetivo: 'O que o seu agente precisa conseguir?',
  identidade: 'Identidade',
  tom: 'Tom de voz',
  regras: 'Regras',
  conhecimento: 'Conhecimento',
  horarios: 'Horário da equipe',
  habilidades: 'Habilidades',
  respostas: 'Modelo de IA',
};

/**
 * Título da etapa do objetivo nos agentes da esteira, pelo id dos objetivos do catálogo (João, 21/12: igual à tela). Junta
 * `TIPO_DO_OBJETIVO` e `TITULO_DO_OBJETIVO` do web (esteira.ts); um teste confere.
 */
export const TITULO_OBJETIVO_ESTEIRA: Readonly<Record<string, string>> = {
  qualificar: 'O que o seu SDR precisa conseguir?',
  'registrar-crm': 'O que o seu SDR precisa conseguir?',
  vender: 'Como o seu Vendedor vende?',
  triagem: 'Para onde a sua Recepcionista encaminha?',
  'segunda-via': 'O que o seu Financeiro atende?',
  comprovantes: 'O que o seu Financeiro atende?',
  resolver: 'Como o seu Suporte ajuda?',
  acompanhar: 'Como o seu CS acompanha os clientes?',
  resumir: 'O que o seu Gestor acompanha?',
  'relatorio-atendimento': 'Quais relatórios o seu Gestor entrega?',
  'relatorio-agentes': 'Quais relatórios o seu Gestor entrega?',
  'relatorio-completo': 'Quais relatórios o seu Gestor entrega?',
};

/** Título da etapa para este modelo. Na do objetivo vale o primeiro objetivo da esteira, na ordem do catálogo; sem nenhum, o genérico. */
export function tituloDaEtapa(etapa: EtapaDoEditor, objetivos: ReadonlyArray<{ id: string }>): string {
  const daEsteira = etapa === 'objetivo' ? objetivos.find((o) => Object.hasOwn(TITULO_OBJETIVO_ESTEIRA, o.id)) : undefined;
  return (daEsteira && TITULO_OBJETIVO_ESTEIRA[daEsteira.id]) ?? TITULO_ETAPA[etapa];
}

export const ROTULO_CAMPO: Readonly<Record<string, string>> = {
  'identidade.nome': 'Nome do agente',
  'identidade.assinar': 'Assinar a conversa',
  'identidade.saudacao': 'Saudação',
  'identidade.encerramento': 'Encerramento',
  'tom.preset': 'Estilo de tom',
  'objetivo.id': 'Objetivo do agente',
  'objetivo.respostas': 'Perguntas sobre o objetivo',
  'formatacao.modelo': 'Modelo de formatação',
  'formatacao.instrucoes': 'Alterar instruções de formatação',
  'formatacao.limiteTokens': 'Limite de tokens por mensagem',
  'habilidades.ativas': 'Habilidades ativas',
  'habilidades.acoes': 'Configuração das habilidades de atendimento',
  'regras.conduta': 'Regras de conduta',
  'regras.cliente': 'Outras regras ou restrições',
  'ia.provedorId': 'Provedor de IA',
  'ia.modelo': 'Modelo',
  'ia.esforco': 'Nível de raciocínio',
  'ia.temperatura': 'Temperatura / nível de criatividade',
  'ia.instrucoes': 'Instruções adicionais',
  'ia.tetoTokens': 'Teto de consumo por atendimento',
  'ia.envio': 'Simular tempo de digitação',
  'problemas.mensagem': 'Mensagem quando há um problema',
  'memoria.modo': 'Memória da conversa',
  'conhecimento.bases': 'Bases de conhecimento',
  // Campos novos, ainda fora da config. "Temas a evitar" e "Sempre mencionar" vêm da especificação; os dois do horário são os da tela (João, 21/12).
  'regras.temasEvitar': 'Temas a evitar',
  'regras.informacoesMencionar': 'Sempre mencionar',
  'horarios.faixas': 'Horário da equipe',
  'horarios.mensagemFora': 'Orientação para fora do horário',
};

/** Textos do comparador que não existiam na tela. Aprovados pelo João (21/12). */
export const TEXTOS = {
  naoInformado: 'Não informado',
  semAtendimento: 'Sem atendimento',
  habilidadeIndisponivel: 'Habilidade indisponível',
  regraIndisponivel: 'Regra indisponível',
  objetivoIndisponivel: 'Objetivo indisponível',
  perguntaIndisponivel: 'Pergunta do objetivo',
  opcaoIndisponivel: 'Opção indisponível',
  respostaAlterada: 'resposta alterada',
  baseSemNome: 'Base',
  configuracaoAlterada: 'configuração alterada',
} as const;

/** Segunda a domingo; `dia` é o da faixa (0 = domingo). */
export const DIAS_DA_SEMANA = [
  { dia: 1, nome: 'Segunda' },
  { dia: 2, nome: 'Terça' },
  { dia: 3, nome: 'Quarta' },
  { dia: 4, nome: 'Quinta' },
  { dia: 5, nome: 'Sexta' },
  { dia: 6, nome: 'Sábado' },
  { dia: 0, nome: 'Domingo' },
] as const;

/** Pergunta do objetivo, com o que é preciso para mostrar a resposta: ela guarda o id da opção, não o texto. */
export interface PerguntaDoResumo {
  id: string;
  texto: string;
  tipo: 'texto' | 'sim_nao' | 'escolha' | 'multipla' | 'link';
  opcoes?: ReadonlyArray<{ id: string; texto: string }>;
}

/** Nomes que não estão na config. Só o que o papel pode ver. */
export interface CatalogosDoResumo {
  objetivos: ReadonlyArray<{ id: string; titulo: string; perguntas: readonly PerguntaDoResumo[] }>;
  nomesHabilidades: Readonly<Record<string, string>>;
  nomesProvedores: Readonly<Record<string, string>>;
}

type Registro = Record<string, unknown>;
const ehRegistro = (v: unknown): v is Registro => typeof v === 'object' && v !== null && !Array.isArray(v);

const ROTULO_ESFORCO: Readonly<Record<string, string>> = { low: 'Baixo', medium: 'Médio', high: 'Alto' };
const ROTULO_MEMORIA: Readonly<Record<string, string>> = { sessao: 'Só durante o atendimento', contato: 'Por contato, durante 30 dias' };

function faixaTemperatura(v: number): string {
  if (v <= 0.2) return 'muito restrito';
  if (v <= 0.4) return 'restrito';
  if (v <= 0.6) return 'equilibrado';
  return v <= 0.8 ? 'criativo' : 'muito criativo';
}

/** Texto de um campo escalar, a partir do valor já normalizado (`normalizarEscalar`). `null` = não preenchido. */
export function textoDoEscalar(campo: string, valor: unknown, cat: CatalogosDoResumo): string {
  if (valor === null) return TEXTOS.naoInformado;
  const chave = String(valor);
  switch (campo) {
    case 'tom.preset':
      return TONS.find((t) => t.chave === valor)?.rotulo ?? chave;
    case 'objetivo.id':
      return cat.objetivos.find((o) => o.id === valor)?.titulo ?? TEXTOS.objetivoIndisponivel;
    case 'ia.provedorId':
      return cat.nomesProvedores[chave] ?? 'Provedor selecionado';
    case 'ia.esforco':
      return ROTULO_ESFORCO[chave] ?? chave;
    case 'memoria.modo':
      return ROTULO_MEMORIA[chave] ?? chave;
    case 'ia.temperatura':
      return typeof valor === 'number' ? `${valor.toLocaleString('pt-BR')} (${faixaTemperatura(valor)})` : 'Padrão do modelo';
    case 'ia.envio':
      return valor === 0 ? 'Imediatamente' : valor === 1 ? '1 segundo' : `${chave} segundos`;
    case 'ia.tetoTokens':
      return valor === false ? 'Sem limite' : `Limite de ${chave}`;
    case 'formatacao.limiteTokens':
      return valor === false ? 'Sem limite' : `Limite de ${chave} tokens`;
    case 'ia.instrucoes':
      return valor === false ? 'Desativadas' : valor === '' ? 'Ativadas' : `Ativadas: ${chave}`;
    case 'formatacao.instrucoes':
      return valor === false ? 'Instruções padrão' : `Instruções próprias: ${chave}`;
    default:
      return typeof valor === 'boolean' ? (valor ? 'Sim' : 'Não') : chave;
  }
}

/** Configuração de uma ação (`habilidades.acoes`) em uma frase: o limite que ela põe, pelos nomes. Nunca mostra ids. */
export function textoDaAcao(habilidade: string, config: Registro): string {
  const nomes = (campo: string): string => (Array.isArray(config[campo]) ? config[campo].filter(ehRegistro).map((x) => String(x.nome ?? '')).filter(Boolean).join(', ') : '');
  const com = (prefixo: string, campo: string) => (nomes(campo) ? `${prefixo} ${nomes(campo)}` : '');
  const partes: string[] = [];
  if (habilidade === HABILIDADE_TRANSFERIR_EQUIPE || habilidade === HABILIDADE_TRANSFERIR_ATENDENTE) partes.push(nomes('destinos'));
  else if (habilidade === HABILIDADE_ALTERAR_CARD) partes.push(com('etapas', 'etapas'));
  // O limite do card novo só vale com painel e ao menos uma etapa (`criarCardTemLimite`).
  else if (habilidade === HABILIDADE_CRIAR_CARD && ehRegistro(config.painel) && nomes('etapas')) partes.push(`painel ${String(config.painel.nome ?? '')}`, com('etapas', 'etapas'));
  else if (habilidade === HABILIDADE_RESULTADO_CARD) partes.push(config.permitirPerdido === false ? 'ganho' : config.permitirGanho === false ? 'perdido' : '', com('motivos', 'motivos'));
  else if (habilidade === HABILIDADE_ATUALIZAR_CONTATO) {
    partes.push(config.permitirNome === true ? 'nome' : '', config.permitirEmail === true ? 'e-mail' : '', config.permitirAnotacao === true ? 'anotação' : '', com('etiquetas', 'etiquetas'), com('campos', 'campos'));
  }
  const limite = partes.filter(Boolean).join('; ');
  return limite ? `limitado a ${limite}` : 'sem limite';
}
