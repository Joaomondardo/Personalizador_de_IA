// Esteira de criação do agente. Fonte: docs/especificacoes/dev-361-perfis-de-agente/esteira-por-agente.md (PROPOSTA do Ruda, validada em
// 20/12; seção 1.4, aviso "Estou ciente"). As pendências do que falta decidir ficam em pendencias-esteira-por-agente.md (G1 e G2).
// Fase 2 (21/12): o risco das perguntas opcionais vem do catálogo (campo `aviso` da pergunta, que a Upp edita). Os riscos dos dados da
// empresa, dos cards e das ações continuam aqui, na tela.
import type { CardBaseAgente, ConfigAgente, IdEtapa, PerfilDoAgente, PerguntaObjetivo } from '../../../../_api/agentes';
import type { DadosEmpresa } from '../../../../_api/empresas';
import { nivelDoCampo } from './vocabulario';

/** Os agentes do catálogo que têm texto de aviso. Agente fora desta lista (ex.: um perfil de demonstração) não recebe aviso. */
export type TipoAgente = 'sdr' | 'vendedor' | 'recepcionista' | 'financeiro' | 'suporte' | 'cs' | 'gestor-atendimento' | 'gestor-relatorios';

/** O tipo sai dos ids dos objetivos do catálogo (seed-dados.mjs), que não mudam quando a Upp troca o nome do modelo. */
const TIPO_DO_OBJETIVO: Readonly<Record<string, TipoAgente>> = {
  qualificar: 'sdr',
  'registrar-crm': 'sdr',
  vender: 'vendedor',
  triagem: 'recepcionista',
  'segunda-via': 'financeiro',
  comprovantes: 'financeiro',
  resolver: 'suporte',
  acompanhar: 'cs',
  resumir: 'gestor-atendimento',
  'relatorio-atendimento': 'gestor-relatorios',
  'relatorio-agentes': 'gestor-relatorios',
  'relatorio-completo': 'gestor-relatorios',
};

export function tipoDoAgente(perfil: { objetivos?: ReadonlyArray<{ id: string }> }): TipoAgente | null {
  for (const o of perfil.objetivos ?? []) {
    const tipo = TIPO_DO_OBJETIVO[o.id];
    if (tipo) return tipo;
  }
  return null;
}

// ---------------------------------------------------------------- passos 1 e 2 (G4; João, 20/12 e 21/12)

/**
 * Título do passo 2 (a etapa do objetivo) de cada agente da esteira (seção 3, "Passo 2" de cada agente). PROPOSTA de regra: o agente da
 * esteira usa o título dela; modelo fora da esteira (SDR consultivo, Pré-vendas, Atendimento geral) usa o genérico de `ETAPAS`.
 * O Gestor de Relatórios entrou no catálogo com a migração 0008 (esteira, seção 3.8).
 */
const TITULO_DO_OBJETIVO: Readonly<Record<TipoAgente, string>> = {
  sdr: 'O que o seu SDR precisa conseguir?',
  vendedor: 'Como o seu Vendedor vende?',
  recepcionista: 'Para onde a sua Recepcionista encaminha?',
  financeiro: 'O que o seu Financeiro atende?',
  suporte: 'Como o seu Suporte ajuda?',
  cs: 'Como o seu CS acompanha os clientes?',
  'gestor-atendimento': 'O que o seu Gestor acompanha?',
  'gestor-relatorios': 'Quais relatórios o seu Gestor entrega?',
};

/** `null` = modelo fora da esteira: vale o título genérico da etapa. */
export function tituloDoObjetivo(perfil: { objetivos?: ReadonlyArray<{ id: string }> }): string | null {
  const tipo = tipoDoAgente(perfil);
  return tipo ? TITULO_DO_OBJETIVO[tipo] : null;
}

/**
 * Dica do campo "Nome do agente" no passo 1 (esteira, seção 2, passo 1). PROPOSTA de texto. Os Gestores (de Atendimento e de
 * Relatórios) não falam com clientes: quem conversa com eles é a própria empresa. Sem modelo escolhido (o diálogo de criação antes da escolha), vale a dica dos demais.
 */
export const DICA_NOME = 'É o nome que o cliente vê no WhatsApp.';
export const DICA_NOME_GESTOR = 'É o nome que aparece quando você conversa com ele.';
export function dicaDoNome(perfil?: { objetivos?: ReadonlyArray<{ id: string }> } | null): string {
  const tipo = perfil ? tipoDoAgente(perfil) : null;
  return tipo === 'gestor-atendimento' || tipo === 'gestor-relatorios' ? DICA_NOME_GESTOR : DICA_NOME;
}

/** Um campo vazio que gera aviso ao tentar avançar: o nome do campo e o risco, no formato "Campo: risco". */
export interface ItemAviso {
  /** Única no agente: guarda o "Estou ciente". */
  chave: string;
  etapa: IdEtapa;
  rotulo: string;
  risco: string;
  /** Onde se preenche, quando não é na própria etapa (os dados da empresa ficam na tela Sobre a empresa). */
  link?: { href: string; rotulo: string };
}

// ---------------------------------------------------------------- empresa (tela Sobre a empresa)

type CampoEmpresaComAviso = 'publicoAlvo' | 'diferenciais' | 'horarioCanais' | 'horario' | 'canais';

const ROTULO_EMPRESA: Record<CampoEmpresaComAviso, string> = {
  publicoAlvo: 'Público-alvo',
  diferenciais: 'Diferenciais',
  horarioCanais: 'Horário de funcionamento e canais',
  horario: 'Horário de funcionamento',
  canais: 'Canais de contato',
};

/** Seção 3 da esteira, passo 4 de cada agente. Gestores: nenhum (não falam com clientes). */
const AVISOS_EMPRESA: Readonly<Partial<Record<TipoAgente, Partial<Record<CampoEmpresaComAviso, string>>>>> = {
  sdr: {
    publicoAlvo: 'Sem isso, seu agente pode não interpretar e qualificar corretamente seus leads.',
    diferenciais: 'Sem isso, ele não tem como dizer por que escolher vocês, e o interessado pode esfriar antes de chegar ao vendedor.',
    horarioCanais: 'Se pedirem endereço, telefone ou horário, ele não vai saber responder.',
  },
  vendedor: {
    publicoAlvo: 'Sem isso, seu agente pode não entender quem é o cliente ideal e oferecer o produto errado.',
    diferenciais: 'Sem isso, ele não tem como mostrar por que comprar com vocês, e o "tá caro" fica mais difícil de contornar.',
    horarioCanais: 'Se o cliente pedir endereço, telefone ou horário da loja, ele não vai saber responder.',
  },
  recepcionista: {
    horario: 'Se perguntarem que horas a empresa abre, ela não vai saber responder.',
    canais: 'Se perguntarem o endereço ou o telefone, ela não vai saber responder. Essas são das perguntas que mais chegam na recepção.',
  },
  financeiro: {
    canais: 'Se o cliente pedir um e-mail para mandar o comprovante ou o endereço da empresa, ele não vai saber responder.',
  },
  suporte: {
    canais: 'Se o cliente pedir outro canal de suporte, como e-mail ou telefone, ele não vai saber responder.',
  },
  cs: {
    diferenciais: 'Sem isso, ele não consegue lembrar ao cliente o valor do que ele contratou quando estiver em dúvida se continua.',
    canais: 'Se o cliente pedir outro canal, como e-mail ou telefone, ele não vai saber responder.',
  },
};

const temTexto = (v: string | undefined | null) => Boolean(v && v.trim());

function temHorario(d: DadosEmpresa): boolean {
  return Boolean(d.horario?.dias?.some((dia) => dia.aberto && dia.periodos.length > 0));
}

function temCanal(d: DadosEmpresa): boolean {
  const c = d.canais;
  if (!c) return false;
  const e = c.endereco;
  return [c.telefone, c.whatsapp, c.email, c.site, c.instagram, c.facebook, c.tiktok, c.linkedin].some(temTexto) || Boolean(e && (temTexto(e.rua) || temTexto(e.cidade))) || (c.outras ?? []).some((o) => temTexto(o.link));
}

function campoEmpresaVazio(campo: CampoEmpresaComAviso, d: DadosEmpresa): boolean {
  if (campo === 'publicoAlvo') return !temTexto(d.publicoAlvo);
  if (campo === 'diferenciais') return !temTexto(d.diferenciais);
  if (campo === 'horario') return !temHorario(d);
  if (campo === 'canais') return !temCanal(d);
  return !temHorario(d) || !temCanal(d);
}

// ---------------------------------------------------------------- base de conhecimento (cards recomendados)

const FAQ = 'perguntas-frequentes';

/** Card recomendado sem conteúdo (esteira, passo 6). `null` = o card não gera aviso (ex.: "Critérios de qualidade", GA-4). */
const LEITURA_NUMEROS = 'leitura-dos-numeros';
const AVISOS_CARD: Readonly<Partial<Record<TipoAgente, Readonly<Record<string, string | null>>>>> = {
  sdr: { [FAQ]: 'Ele vai passar para o vendedor dúvidas simples que poderia responder sozinho.' },
  vendedor: {
    objecoes: 'Sem respostas aprovadas, ele contorna objeções com argumentos genéricos e pode perder a venda no "vou pensar".',
    [FAQ]: 'Ele vai passar para a equipe dúvidas simples que poderia responder sozinho.',
  },
  recepcionista: {
    'o-que-perguntar': 'Sem isso, ela passa a pessoa só com o assunto, e o setor precisa perguntar o resto.',
    [FAQ]: 'Ela vai passar para um setor dúvidas simples que poderia responder sozinha.',
  },
  financeiro: {
    // Na esteira é obrigatório quando o agente pode informar juros (passo 2); o catálogo não tem card que dependa de resposta.
    'cobranca-negociacao': 'Sem as regras escritas, ele não tem o que repetir quando o cliente perguntar de juros, multa ou parcelamento, e passa para a equipe.',
    [FAQ]: 'Ele vai passar para a equipe dúvidas simples que poderia responder sozinho.',
  },
  suporte: { [FAQ]: 'Ele vai passar para um técnico dúvidas simples que poderia responder sozinho.' },
  cs: {
    implantacao: 'Se seus clientes passam por implantação, sem isso ele não consegue orientar os primeiros passos depois de contratar.',
    'jeito-e-cultura': 'Sem isso, ele atende de um jeito genérico, sem o jeito da sua empresa de cuidar do cliente.',
  },
  'gestor-atendimento': {
    [LEITURA_NUMEROS]: 'Sem isso, ele mostra os números sem dizer o que é normal ou preocupante para a sua operação.',
    'criterios-qualidade': null,
  },
  'gestor-relatorios': {
    [LEITURA_NUMEROS]: 'Sem isso, ele pode fechar a semana num dia diferente do seu e contar feriado ou campanha como um dia normal.',
    'uso-dos-relatorios': 'Sem isso, ele destaca os números na ordem padrão, e o que a sua reunião precisa pode ficar no meio do relatório.',
  },
};

const AVISO_CARD_PADRAO = 'Sem isso, o agente responde com menos informação sobre esse assunto.';

// ---------------------------------------------------------------- habilidades recomendadas (desligadas)

const HAB_VER_CONTATO = 'consultar_contato';
const HAB_ENCERRAR = 'concluir_atendimento';
const HAB_CARD_CRM = 'criar_card_crm';
const HAB_ANOTAR = 'anotar_card';

const AVISO_CONTATO = 'Desligado, ele pode pedir de novo o nome de quem já é cliente.';
const AVISO_ENCERRAR = 'Desligado, conversas já resolvidas ficam abertas na sua fila.';

const AVISOS_HABILIDADE: Readonly<Partial<Record<TipoAgente, Readonly<Record<string, string>>>>> = {
  sdr: { [HAB_VER_CONTATO]: 'Desligado, ele pode perguntar de novo o nome de quem já é contato.' },
  vendedor: { [HAB_VER_CONTATO]: AVISO_CONTATO, [HAB_CARD_CRM]: 'Desligado, você fica sem registro das vendas e negociações que ele conduziu.' },
  recepcionista: { [HAB_VER_CONTATO]: 'Desligado, ela pode perguntar de novo o nome de quem já é cliente.', [HAB_ENCERRAR]: 'Desligado, conversas que não precisaram de setor ficam abertas na sua fila.' },
  financeiro: { [HAB_VER_CONTATO]: AVISO_CONTATO, [HAB_ENCERRAR]: AVISO_ENCERRAR },
  suporte: { [HAB_VER_CONTATO]: AVISO_CONTATO, [HAB_ENCERRAR]: AVISO_ENCERRAR },
  cs: { [HAB_VER_CONTATO]: AVISO_CONTATO, [HAB_ENCERRAR]: AVISO_ENCERRAR, [HAB_ANOTAR]: 'Desligado, a opinião e as pendências do cliente não ficam registradas.' },
};

/** SDR com o objetivo "Registrar o interessado no CRM": o card no CRM é o que o objetivo pede (seção 3.1, passo 8). */
const AVISO_SDR_CRM = 'O objetivo escolhido é registrar o interessado no CRM, mas esta ação está desligada: o interessado não vai para o CRM.';

// ---------------------------------------------------------------- montagem

export interface EntradaAvisos {
  perfil: PerfilDoAgente;
  config: ConfigAgente;
  cards: CardBaseAgente[];
  /** Rascunho dos dados da empresa (o que a pessoa vê na tela Sobre a empresa). `null` = não carregou: sem aviso da empresa. */
  empresa: DadosEmpresa | null;
  nomeHabilidade: (chave: string) => string;
}

/** A pergunta opcional tem resposta (o "Não" do sim ou não conta; lista vazia, texto em branco e opção que saiu da lista, não). */
function perguntaRespondida(p: PerguntaObjetivo, v: unknown): boolean {
  if (p.tipo === 'sim_nao') return typeof v === 'boolean';
  if (p.tipo === 'multipla') return Array.isArray(v) && v.some((x) => typeof x === 'string' && (p.opcoes ?? []).includes(x));
  if (typeof v !== 'string' || !v.trim()) return false;
  return p.tipo === 'texto' || (p.opcoes ?? []).includes(v.trim());
}

/** Os campos vazios que geram aviso, na ordem das etapas. Recalcula a cada mudança: campo preenchido sai da lista. */
export function itensDeAviso({ perfil, config, cards, empresa, nomeHabilidade }: EntradaAvisos): ItemAviso[] {
  const itens: ItemAviso[] = [];

  // Perguntas opcionais do objetivo escolhido com o risco escrito pela Upp no catálogo (vale para qualquer agente, inclusive os novos).
  // O aviso é da etapa do objetivo (passo 2, G4), onde as perguntas ficam.
  const objetivo = (perfil.objetivos ?? []).find((o) => o.id === config.objetivo?.id);
  const respostas = config.objetivo?.respostas ?? {};
  if (nivelDoCampo(perfil, 'objetivo.respostas') === 'edicao') {
    for (const p of objetivo?.perguntas ?? []) {
      if (!p.obrigatoria && p.aviso && !perguntaRespondida(p, respostas[p.id])) itens.push({ chave: `pergunta.${p.id}`, etapa: 'objetivo', rotulo: p.texto, risco: p.aviso });
    }
  }

  const tipo = tipoDoAgente(perfil);
  if (!tipo) return itens;

  const doEmpresa = AVISOS_EMPRESA[tipo];
  if (doEmpresa && empresa) {
    for (const [campo, risco] of Object.entries(doEmpresa) as Array<[CampoEmpresaComAviso, string]>) {
      if (campoEmpresaVazio(campo, empresa)) itens.push({ chave: `empresa.${campo}`, etapa: 'empresa', rotulo: ROTULO_EMPRESA[campo], risco, link: { href: '/empresa', rotulo: 'Abrir Sobre a empresa' } });
    }
  }

  const doCard = AVISOS_CARD[tipo] ?? {};
  for (const c of cards) {
    if (c.obrigatorio || c.preenchido) continue;
    const risco = c.id in doCard ? doCard[c.id] : AVISO_CARD_PADRAO;
    if (risco) itens.push({ chave: `card.${c.id}`, etapa: 'conhecimento', rotulo: c.titulo, risco });
  }

  const ativas = config.habilidades?.ativas ?? [];
  const podeLigar = (chave: string) => perfil.habilidades[chave] === 'edicao';
  for (const [chave, risco] of Object.entries(AVISOS_HABILIDADE[tipo] ?? {})) {
    if (podeLigar(chave) && !ativas.includes(chave)) itens.push({ chave: `habilidade.${chave}`, etapa: 'habilidades', rotulo: nomeHabilidade(chave), risco });
  }
  if (tipo === 'sdr' && config.objetivo?.id === 'registrar-crm' && podeLigar(HAB_CARD_CRM) && !ativas.includes(HAB_CARD_CRM)) {
    itens.push({ chave: `habilidade.${HAB_CARD_CRM}`, etapa: 'habilidades', rotulo: nomeHabilidade(HAB_CARD_CRM), risco: AVISO_SDR_CRM });
  }
  return itens;
}

// ---------------------------------------------------------------- "Estou ciente"

/**
 * Fase 1: o "Estou ciente" fica guardado neste navegador, por agente (para não pedir de novo a cada vez que a tela abre). O registro de
 * quem clicou e quando (G2) é da fase 2, no servidor. Sem acesso ao armazenamento (modo privado, bloqueio), vale enquanto a tela estiver aberta.
 */
const prefixo = (agenteId: string) => `esteira-ciente:${agenteId}`;

export function lerCiencia(agenteId: string): string[] {
  try {
    const bruto = window.localStorage.getItem(prefixo(agenteId));
    const lista: unknown = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function gravarCiencia(agenteId: string, chaves: string[]): void {
  try {
    window.localStorage.setItem(prefixo(agenteId), JSON.stringify(chaves));
  } catch {
    // Sem armazenamento: a ciência vale até fechar a tela.
  }
}
