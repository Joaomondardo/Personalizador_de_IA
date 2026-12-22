import type { MotivoPendencia, PendenciaOpcao, StatusAgente } from '../agente';
import { limparNome } from '../../../../compartilhado/domain/assinatura';
import { pendenciaDeConfigAcao } from '../../../../compartilhado/domain/config-acoes';
import { type ConfigAgente, habilidadesAtivas } from '../config-agente';
import { objetivoExigeHorario } from '../horario-do-objetivo';
import type { PendenciaDestino } from './conferir-destinos';
import { avisoTetoTokensBaixo } from './teto-tokens';
import { pendenciasDosCards } from './cards-base-publicacao';
import { type Bloqueio, pendenciasDosObrigatorios } from './obrigatorios-publicacao';

export type { Bloqueio } from './obrigatorios-publicacao';

// Validação de publicação (spec 4.3 e 3.1). Função pura: recebe fatos já levantados (provedor, equipe,
// bases) e devolve pendências em linguagem simples, agrupadas pelas etapas do formulário guiado (4.2).

// Passos 1 e 2 da esteira (G4; João, 20/12 e 21/12): `quem` é o agente escolhido e o nome dele (`identidade.nome`); `objetivo` é a tela própria
// do objetivo e das perguntas dele, logo depois. Só as telas mudaram: nenhum campo do rascunho mudou de nome ou de lugar.
export type EtapaId = 'quem' | 'objetivo' | 'identidade' | 'regras' | 'conhecimento' | 'respostas' | 'habilidades' | 'horarios' | 'ia' | 'revisao';

export const ETAPAS: ReadonlyArray<{ id: EtapaId; titulo: string }> = [
  { id: 'quem', titulo: 'Quem é o agente' },
  { id: 'objetivo', titulo: 'Objetivo do agente' }, // Aprovado pelo João em 21/12 (título do passo 2, igual ao do editor)
  // Tom e identidade numa etapa só (E4.2; João, 22/12), com o id que já existia. Título aprovado em 22/12, igual ao do editor (textos-para-aprovar.md, seção 30).
  { id: 'identidade', titulo: 'Como o seu agente se apresenta' },
  { id: 'regras', titulo: 'Regras' },
  { id: 'conhecimento', titulo: 'Conhecimento' },
  { id: 'horarios', titulo: 'Horário da equipe' },
  { id: 'habilidades', titulo: 'Habilidades' },
  // Título da etapa nova, aprovado pelo João em 21/12: horário da equipe humana do agente (DEV-364, dev-364-horarios.md).
  { id: 'respostas', titulo: 'Formatação da mensagem' },
  { id: 'ia', titulo: 'Ajustes de IA' },
  { id: 'revisao', titulo: 'Revisão, teste e publicação' },
];

export interface PendenciaPublicacao {
  etapa: EtapaId;
  /** `null` quando o campo é interno e o cliente não o enxerga (a mensagem fica genérica). */
  campo: string | null;
  codigo: string;
  mensagem: string;
  /**
   * O que a pendência impede (contrato C3): `teste_e_publicacao` (as bloqueantes de antes) ou só a `publicacao` (o cliente testa à vontade
   * e só é barrado ao publicar). Sem o campo, é só um aviso.
   */
  bloqueia?: Bloqueio;
  referencia?: string;
}

export interface EtapaValidada {
  id: EtapaId;
  titulo: string;
  ok: boolean;
  pendencias: PendenciaPublicacao[];
}

export interface ResultadoValidacao {
  /** Nenhuma pendência com `bloqueia`. */
  podePublicar: boolean;
  /** Nenhuma pendência `teste_e_publicacao`: as que bloqueiam só a publicação deixam testar. */
  podeTestar: boolean;
  /** Indicador: existe teste do agente com o rascunho de agora (hash conferido). Não condiciona a publicação. */
  testeValido: boolean;
  etapas: EtapaValidada[];
}

export interface FatosValidacao {
  status: StatusAgente;
  config: ConfigAgente;
  /** Opções que deixaram de existir ou de ser liberadas (provedor, modelo, equipe, habilidade, base). */
  pendenciasOpcao: PendenciaOpcao[];
  /** Bases vinculadas e válidas, mas sem nenhum item pronto. */
  basesSemItemPronto: Array<{ baseId: string; nome: string }>;
  totalVinculos: number;
  /** Os dados da empresa já foram publicados alguma vez (EMP-5). Ausente = não se sabe: não gera pendência. */
  empresaPublicada?: boolean;
  canalConfigurado: boolean;
  testeValido: boolean;
  /** Obrigatórios do agente do catálogo (perfil, E1.1; ids da C2). Ausente: nenhuma pendência de obrigatório (E1.4). */
  obrigatorios?: readonly string[];
  /** Ids dos objetivos do agente do catálogo (DEV-364). Ausente: o objetivo escolhido não é conferido contra a lista. */
  objetivosCatalogo?: readonly string[];
  /**
   * Perguntas obrigatórias do objetivo escolhido que estão sem resposta válida (esteira por agente, 20/12). Cada uma bloqueia só a
   * publicação, na etapa do objetivo (passo 2 da esteira, G4). Ausente: nenhuma pendência de pergunta.
   */
  perguntasSemResposta?: ReadonlyArray<{ id: string; texto: string; motivo?: string }>;
  /**
   * Exigências do objetivo escolhido que valem agora e que o agente ainda não atende (PR T2): base de conhecimento, site da empresa ou
   * uma habilidade ligada. `rotulo` é o nome da habilidade. Ausente: nenhuma. Bloqueiam só a publicação.
   */
  exigencias?: ReadonlyArray<{ campo: string; rotulo?: string }>;
  /**
   * Respostas padrão (Passo 2, 21/12/2026): quantos "temas a evitar" o agente tem e se a transferência é válida (permitida no catálogo, ligada
   * no agente e com destino válido; ver `transferencia-valida.ts`). Com tema e sem transferência válida: `TEMAS_SEM_TRANSFERENCIA`. Ausentes:
   * a pendência não é avaliada.
   */
  temasEvitar?: number;
  transferenciaValida?: boolean;
  /** Cards da base do agente do catálogo (E3). Ausente: nenhuma pendência de card. */
  cardsBase?: ReadonlyArray<{ id: string; titulo: string; obrigatorio: boolean; motivo?: string }>;
  /** Ids dos cards com item pronto nas bases vinculadas (E3). */
  cardsPreenchidos?: readonly string[];
  /** Tamanho do prompt compilado (já calculado pelo avaliador). Ausente: o aviso de teto baixo não é avaliado. */
  promptCaracteres?: number;
  /** Resultado da conferência dos ids no Uppchannel (pendência 4.3). Ausente: nada foi conferido. */
  destinosCanal?: PendenciaDestino[];
  /**
   * Estimativa por mensagem (leitura "com ações", tokenizador real). Só serve ao aviso de `ia.tetoTokens` baixo. Ausente = indisponível:
   * esse aviso volta à conta por caracteres.
   */
  consumo?: { estimativa: number; tokensDoPrompt: number };
}

const MENSAGEM_OPCAO: Record<MotivoPendencia, string> = {
  PROVEDOR_INDISPONIVEL: 'O provedor de IA escolhido não está mais disponível. Escolha outro.',
  PROVEDOR_SEM_CHAVE: 'O provedor de IA escolhido ainda não tem chave cadastrada. Fale com a Upp.',
  MODELO_INDISPONIVEL: 'O modelo escolhido não está mais disponível. Escolha outro.',
  ESFORCO_INCOMPATIVEL: 'O nível de raciocínio escolhido não combina com o modelo. Escolha outro.',
  FORMATACAO_MODELO_OBRIGATORIO: 'Escolha o modelo de formatação das mensagens.',
  FORMATACAO_MODELO_INDISPONIVEL: 'O modelo de formatação escolhido não está mais disponível no provedor do agente. Escolha outro.',
  HABILIDADE_INDISPONIVEL: 'Uma habilidade ativa não está mais disponível. Remova-a ou fale com a Upp.',
  BASE_INDISPONIVEL: 'Uma base de conhecimento vinculada foi arquivada ou não existe mais. Remova-a para continuar.',
};

export function mensagemDaPendenciaOpcao(motivo: MotivoPendencia): string {
  return MENSAGEM_OPCAO[motivo];
}

export function etapaDoCampo(campo: string): EtapaId {
  // `ia.envio` (simular tempo de digitação) fica na etapa da formatação, não na de IA.
  if (campo === 'ia.envio' || campo === 'memoria.modo') return 'respostas';
  // O nome do agente fica no passo 1 ("Quem é o agente"); o resto da identidade e o tom são a etapa `identidade` (G4, 21/12; E4.2, 22/12).
  if (campo === 'identidade.nome') return 'quem';
  const secao = campo.split('.')[0];
  switch (secao) {
    case 'objetivo':
      return 'objetivo';
    case 'tom':
    case 'identidade':
      return 'identidade';
    case 'conhecimento':
      return 'conhecimento';
    case 'respostas':
    case 'formatacao':
      return 'respostas';
    case 'regras':
      return 'regras';
    case 'habilidades':
      return 'habilidades';
    case 'horarios':
      return 'horarios';
    default:
      return 'ia';
  }
}

export function validarPublicacao(f: FatosValidacao): ResultadoValidacao {
  const lista: PendenciaPublicacao[] = [];
  const bloqueio = (campo: string, codigo: string, mensagem: string, referencia?: string, bloqueia: Bloqueio = 'teste_e_publicacao') =>
    lista.push({ etapa: etapaDoCampo(campo), campo, codigo, mensagem, bloqueia, ...(referencia ? { referencia } : {}) });
  const aviso = (etapa: EtapaId, campo: string | null, codigo: string, mensagem: string) =>
    lista.push({ etapa, campo, codigo, mensagem });
  const obrigatorios = new Set(f.obrigatorios ?? []);
  const c = f.config;

  if (f.status === 'ARQUIVADO') {
    lista.push({ etapa: 'revisao', campo: null, codigo: 'AGENTE_ARQUIVADO', mensagem: 'Este agente está arquivado. Restaure-o para testar ou publicar.', bloqueia: 'teste_e_publicacao' });
  }

  if (!c.identidade.nome.trim()) bloqueio('identidade.nome', 'NOME_OBRIGATORIO', 'Dê um nome ao agente. É assim que ele se apresenta.', undefined, 'publicacao'); // Texto aprovado pelo João em 21/12
  // SAU-3 (João, 21/12): saudação vazia bloqueia só a publicação; o teste segue liberado. Texto aprovado pelo João em 21/12.
  if (!(c.identidade.saudacao ?? '').trim()) bloqueio('identidade.saudacao', 'SAUDACAO_OBRIGATORIA', 'Escreva a saudação que o agente usa no início da conversa.', undefined, 'publicacao');
  // EMP-5 (João, 21/12): empresa nunca publicada bloqueia só a publicação. Pendência geral (etapa revisão); `referencia: 'empresa'` leva a "Sobre a empresa". Texto aprovado pelo João em 21/12.
  if (f.empresaPublicada === false) {
    lista.push({ etapa: 'revisao', campo: null, codigo: 'EMPRESA_NAO_PUBLICADA', mensagem: 'Publique os dados da empresa antes de publicar o agente.', bloqueia: 'publicacao', referencia: 'empresa' });
  }
  if (c.identidade.nome.trim() && c.identidade.assinar === true && !limparNome(c.identidade.nome)) {
    bloqueio('identidade.nome', 'NOME_INVALIDO_PARA_ASSINAR', 'O nome do agente não pode ser só símbolos para assinar a conversa. Use letras ou números no nome.');
  }
  // Horário da equipe (DEV-364; decisão do João, 21/12): obrigatório em todo agente, com uma exceção: o Gestor de Relatórios só com
  // "Agentes de IA" (João, 21/12, 19h43; a regra mora em `horario-do-objetivo.ts`). Bloqueia só a PUBLICAÇÃO (o teste segue liberado). O agente
  // já publicado sem horário continua atendendo como sempre; a pendência só aparece na próxima publicação. Texto aprovado pelo João em 21/12 (rascunho parte 2, seção 4).
  if (objetivoExigeHorario(c.objetivo?.id) && (c.horarios?.faixas ?? []).length === 0) {
    bloqueio('horarios.faixas', 'HORARIO_NAO_DEFINIDO', 'Cadastre o horário de atendimento da equipe. O agente atende a qualquer hora e usa esse horário para avisar quando a equipe está disponível.', undefined, 'publicacao');
  }
  // Objetivo (DEV-364; passo 2 da esteira): o objetivo escolhido que saiu da lista do catálogo bloqueia só a publicação; sem escolha, o agente do catálogo
  // que exige o objetivo bloqueia só a publicação e o que não exige só avisa. Catálogo sem objetivos: nada a escolher, nenhuma pendência.
  const idObjetivo = c.objetivo?.id ?? null;
  const listaObjetivos = f.objetivosCatalogo;
  if (idObjetivo && listaObjetivos && !listaObjetivos.includes(idObjetivo)) {
    bloqueio('objetivo.id', 'OBJETIVO_INDISPONIVEL', 'O objetivo escolhido não está mais disponível. Escolha outro objetivo.', undefined, 'publicacao');
  } else if (!idObjetivo && (listaObjetivos === undefined || listaObjetivos.length > 0)) {
    if (obrigatorios.has('objetivo.id')) bloqueio('objetivo.id', 'OBJETIVO_OBRIGATORIO', 'Escolha o objetivo do agente antes de publicar.', undefined, 'publicacao');
    else aviso('objetivo', 'objetivo.id', 'SEM_OBJETIVO', 'Escolha um objetivo para o agente saber o que priorizar.');
  }
  for (const p of f.perguntasSemResposta ?? []) {
    // PR T2: a pergunta obrigatória pela condição diz o motivo (texto aprovado pelo João em 21/12).
    const porque = p.motivo ? `É obrigatória porque ${p.motivo}.` : 'É uma informação obrigatória para este agente.';
    bloqueio('objetivo.respostas', 'PERGUNTA_OBRIGATORIA', `Responda "${p.texto}" antes de continuar. ${porque}`, p.id, 'publicacao');
  }


  if (!c.ia.provedorId) bloqueio('ia.provedorId', 'PROVEDOR_OBRIGATORIO', 'Escolha o provedor de IA.');
  if (!c.ia.modelo.trim()) bloqueio('ia.modelo', 'MODELO_OBRIGATORIO', 'Escolha o modelo de IA.');

  for (const p of f.pendenciasOpcao) bloqueio(p.campo, p.motivo, mensagemDaPendenciaOpcao(p.motivo), p.referencia);

  // Obrigatórios do agente do catálogo (E1.4). Os campos com regra própria não se repetem aqui (ver `REGRA_DO_OBRIGATORIO`).
  for (const p of pendenciasDosObrigatorios([...obrigatorios], c, { totalVinculos: f.totalVinculos })) {
    bloqueio(p.campo, p.codigo, p.mensagem, undefined, p.bloqueia);
  }

  // Respostas padrão (Passo 2): o rascunho com temas e sem transferência SALVA; a pendência bloqueia só a publicação (o teste segue liberado).
  // Religar a transferência com destino válido a resolve. Textos aprovados pelo João em 21/12 (docs/rascunhos/textos-para-aprovacao-upp-parte-3.md, 1.6).
  if ((f.temasEvitar ?? 0) > 0 && f.transferenciaValida === false) {
    bloqueio('regras.temasEvitar', 'TEMAS_SEM_TRANSFERENCIA', 'Os temas a evitar precisam da transferência de atendimento. Ligue a transferência ou apague os temas.', undefined, 'publicacao');
  }

  // Exigências do objetivo escolhido (PR T2, "obrigatório se"). Textos aprovados pelo João em 21/12.
  for (const e of f.exigencias ?? []) {
    if (e.campo === 'conhecimento.bases') bloqueio('conhecimento.bases', 'EXIGENCIA_DO_OBJETIVO', 'Este objetivo precisa de uma base de conhecimento. Vincule uma antes de publicar.', undefined, 'publicacao');
    else if (e.campo === 'empresa.site') {
      lista.push({ etapa: 'conhecimento', campo: null, codigo: 'EXIGENCIA_DO_OBJETIVO', mensagem: 'Este objetivo precisa do site da empresa. Preencha o Site em "Sobre a empresa" antes de publicar.', bloqueia: 'publicacao', referencia: 'empresa.site' });
    } else if (e.campo.startsWith('habilidade:')) {
      bloqueio('habilidades.ativas', 'EXIGENCIA_DO_OBJETIVO', `Este objetivo precisa da habilidade "${e.rotulo ?? e.campo.slice('habilidade:'.length)}" ligada. Ligue-a antes de publicar.`, e.campo.slice('habilidade:'.length), 'publicacao');
    }
  }

  // Card obrigatório da base sem item pronto (E3): bloqueia só a publicação; o teste continua liberado, como nos outros obrigatórios.
  for (const p of pendenciasDosCards(f.cardsBase ?? [], f.cardsPreenchidos ?? [])) {
    bloqueio(p.campo, p.codigo, p.mensagem, p.referencia, p.bloqueia);
  }

  for (const b of f.basesSemItemPronto) {
    bloqueio('conhecimento.bases', 'BASE_SEM_ITEM_PRONTO', `A base "${b.nome}" ainda não tem nenhum item pronto. Aguarde o processamento ou adicione conteúdo.`, b.baseId);
  }

  const ativas = new Set(c.habilidades.ativas);
  if (f.totalVinculos > 0 && !ativas.has('consultar_base')) {
    aviso('conhecimento', 'habilidades.ativas', 'BASE_SEM_HABILIDADE', 'Há bases vinculadas, mas a habilidade de consultar a base está desligada: o agente não vai usá-las.');
  }
  if (ativas.has('consultar_base') && f.totalVinculos === 0 && !obrigatorios.has('conhecimento.bases')) {
    aviso('conhecimento', 'conhecimento.bases', 'SEM_BASES', 'O agente pode consultar a base, mas nenhuma base está vinculada.');
  }
  // Habilidade ativa com configuração fora do formato bloqueia testar e publicar. Configuração ausente (ou vazia) NÃO bloqueia: a habilidade
  // roda sem limite, como no rascunho antigo que ainda a lista sem configurá-la (ver `pendenciaDeConfigAcao`).
  for (const chave of habilidadesAtivas(c.habilidades.ativas)) {
    const pendencia = pendenciaDeConfigAcao(chave, c.habilidades.acoes?.[chave]);
    if (pendencia) bloqueio('habilidades.acoes', pendencia.codigo, pendencia.mensagem, chave);
  }
  // Destino que sumiu do Uppchannel bloqueia; canal que não respondeu é só aviso (ver `conferir-destinos.ts`).
  for (const d of f.destinosCanal ?? []) {
    lista.push({ etapa: 'habilidades', campo: 'habilidades.acoes', codigo: d.codigo, mensagem: d.mensagem, ...(d.bloqueante ? { bloqueia: 'teste_e_publicacao' as const } : {}), referencia: d.habilidade });
  }
  // Aviso, nunca bloqueio: é uma estimativa do mínimo de tokens para uma resposta (ver `teto-tokens.ts`).
  const avisoTeto = f.promptCaracteres === undefined
    ? null
    : avisoTetoTokensBaixo(c, f.promptCaracteres, f.consumo ? { tokensDoPrompt: f.consumo.tokensDoPrompt, minimo: f.consumo.estimativa } : undefined);
  if (avisoTeto) aviso('ia', 'ia.tetoTokens', 'TETO_TOKENS_BAIXO', avisoTeto);
  // Aviso, nunca bloqueio (QA de 21/12, achado 9): sem a mensagem, nada é enviado ao contato quando o agente falha. Texto aprovado pelo João em 21/12.
  if (!c.problemas.mensagem.trim()) {
    aviso(etapaDoCampo('problemas.mensagem'), 'problemas.mensagem', 'SEM_MENSAGEM_DE_PROBLEMA', 'Sem esta mensagem, a pessoa fica sem resposta quando o agente não consegue responder.');
  }
  if (!f.canalConfigurado) {
    aviso('revisao', null, 'SEM_CANAL', 'O endereço do webhook ainda não foi gerado: o agente só responderá conversas reais depois disso. Na lista de agentes, abra o menu "..." do cartão dele e escolha "Webhook".');
  }

  const etapas: EtapaValidada[] = ETAPAS.map((e) => {
    const pendencias = lista.filter((p) => p.etapa === e.id);
    return { id: e.id, titulo: e.titulo, ok: !pendencias.some(bloqueiaPublicacao), pendencias };
  });
  return { podePublicar: !lista.some(bloqueiaPublicacao), podeTestar: !lista.some(bloqueiaTeste), testeValido: f.testeValido, etapas };
}

/** A pendência impede publicar (qualquer valor de `bloqueia`). */
export function bloqueiaPublicacao(p: Pick<PendenciaPublicacao, 'bloqueia'>): boolean {
  return p.bloqueia !== undefined;
}

/** A pendência impede também o teste. */
export function bloqueiaTeste(p: Pick<PendenciaPublicacao, 'bloqueia'>): boolean {
  return p.bloqueia === 'teste_e_publicacao';
}
