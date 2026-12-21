// Vocabulario do editor: etapas, rotulos dos campos, validacoes locais e texto de valores em linguagem simples.
import { rotuloAtraso, segundosDoEnvio, LIMITE_TOKENS_MAX, LIMITE_TOKENS_MIN, type EnvioConfig } from '../../../../_api/formatacao';
import type { ConfigAgente, FaixaEquipe, IdEtapa, PerfilDoAgente } from '../../../../_api/agentes';
import { descreverAcoes } from './acoes';
import { DIAS_DA_EQUIPE } from './horario-equipe';

export const ROTULO_CAMPO: Record<string, string> = {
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
  // Respostas padrão (Passo 2, 21/12/2026). PROPOSTA: rótulos para a Upp aprovar (parte 3, seções 1.3 e 1.5).
  'regras.temasEvitar': 'Temas a evitar',
  'regras.informacoesMencionar': 'Sempre mencionar',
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
  'horarios.faixas': 'Horário da equipe',
  'horarios.mensagemFora': 'Orientação para fora do horário',
};

/** Limite usado quando o perfil nao informa um para a folha (contrato da API: ate 4000 caracteres). */
export const LIMITE_PADRAO: Record<string, number> = { 'formatacao.instrucoes': 3000 };

export interface DefinicaoEtapa {
  id: IdEtapa;
  titulo: string;
  curto: string;
  descricao: string;
  /** Campos (folhas de permissao) que a etapa edita. Sem nenhum visivel, a etapa nao aparece. */
  campos: string[];
}

// Ordem da esteira por agente (DEV-361, esteira-por-agente.md, seção 1.1; PROPOSTA do Ruda, 20/12, sobre os itens 2 e 5 do retorno
// do Luciano de 19/12): o agente, depois como ele se apresenta (identidade e tom), depois a empresa, regras, base e habilidades.
// Passos 1 e 2 (G4; João, 20/12 e 21/12): "Quem é o agente" fica com o agente escolhido e o nome dele (`identidade.nome`); o objetivo e
// as perguntas dele ganham a etapa própria `objetivo`, logo depois. Só as telas mudaram: nenhum campo do rascunho mudou de nome ou de lugar.
export const ETAPAS: DefinicaoEtapa[] = [
  // DEV-364 (decisão de 18/12): "Quem é o agente" é a primeira etapa. Nome e nome curto: [PROPOSTA] da parte 3, seção 2.1.
  // PROPOSTA (descrição, G4). Antes: "O modelo da Upp que você escolheu e o que ele precisa conseguir nas conversas."
  { id: 'quem', titulo: 'Quem é o agente', curto: 'Quem é', descricao: 'O modelo da Upp que você escolheu e o nome do agente.', campos: ['identidade.nome'] },
  // PROPOSTA (título, nome curto e descrição da etapa nova, G4). O título daqui vale para os modelos fora da esteira; os agentes da esteira
  // usam o título dela (`tituloDoObjetivo`, esteira.ts). A descrição é a frase da esteira sem o "Responda com botões", que ainda não é verdade.
  { id: 'objetivo', titulo: 'O que o seu agente precisa conseguir?', curto: 'Objetivo', descricao: 'É isso que faz o agente trabalhar do jeito da sua empresa.', campos: ['objetivo.id', 'objetivo.respostas'] },
  // PROPOSTA (descrição, G4). Antes: "O nome do agente, como ele assina as mensagens, como cumprimenta e como se despede."
  { id: 'identidade', titulo: 'Identidade', curto: 'Identidade', descricao: 'Como o agente assina as mensagens, como cumprimenta e como se despede.', campos: ['identidade.assinar', 'identidade.saudacao', 'identidade.encerramento'] },
  { id: 'tom', titulo: 'Tom de voz', curto: 'Tom', descricao: 'O jeito de falar do agente.', campos: ['tom.preset'] },
  // PENDENTE (texto para a Upp): "Produtos e serviços" / "Produtos" são nomes provisórios (EMP-4, DEV-364). A etapa deixou de se chamar
  // "Sobre a empresa" para não repetir o nome da tela nova (/empresa); o id 'empresa' fica.
  { id: 'empresa', titulo: 'Produtos e serviços', curto: 'Produtos', descricao: 'O que o agente precisa saber sobre a sua empresa para responder. Vale para todos os agentes da empresa: a mudança já vale nas próximas conversas, sem precisar publicar de novo.', campos: [] },
  { id: 'regras', titulo: 'Regras', curto: 'Regras', descricao: 'O que o agente deve sempre respeitar durante a conversa.', campos: ['regras.conduta', 'regras.cliente', 'regras.temasEvitar', 'regras.informacoesMencionar'] },
  { id: 'conhecimento', titulo: 'Conhecimento', curto: 'Conhecimento', descricao: 'As bases que o agente consulta para responder com informações da sua empresa.', campos: ['conhecimento.bases'] },
  // PROPOSTA (etapa nova, PASSO 2 de 21/12; id `horarios` do contrato C2 e posição do passo 7 da esteira): o horário em que a equipe humana atende. Não tem folha de permissão: vale para quem edita o rascunho.
  { id: 'horarios', titulo: 'Horário da equipe', curto: 'Horário', descricao: 'Quando a sua equipe atende. O agente responde a qualquer hora e usa este horário para saber quando pode passar a conversa para a equipe.', campos: ['horarios.faixas', 'horarios.mensagemFora'] },
  { id: 'habilidades', titulo: 'Habilidades', curto: 'Habilidades', descricao: 'O que o agente sabe fazer durante a conversa.', campos: ['habilidades.ativas'] },
  // A IA por último (retorno do Luciano de 19/12, PROPOSTA de ordem): primeiro o que o agente é e sabe fazer, depois quem responde.
  // QA de 21/12, achado 12: a descrição citava divisão em mensagens, ritmo de envio e limites, que a conta cliente não vê nesta etapa. PROPOSTA de texto.
  { id: 'respostas', titulo: 'Modelo de IA', curto: 'Modelo de IA', descricao: 'Quem gera as respostas do agente e o que ele diz quando não consegue responder.', campos: ['ia.provedorId', 'ia.modelo', 'ia.esforco', 'ia.temperatura', 'formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens', 'ia.envio', 'ia.instrucoes', 'ia.tetoTokens', 'memoria.modo', 'problemas.mensagem'] },
];

/**
 * A etapa de IA foi incorporada a etapa 'respostas' ("IA e formatacao"). A API ainda devolve /validation com as duas ('respostas' e
 * 'ia'); esta funcao leva qualquer id vindo da API, de estado antigo ou de link antigo para a etapa que existe na tela.
 */
export function etapaDaTela(id: string): IdEtapa {
  // 'comportamento' saiu na DEV-364: link ou estado antigo cai em "Quem é o agente".
  if (id === 'comportamento') return 'quem';
  return (id === 'ia' ? 'respostas' : id) as IdEtapa;
}

/**
 * Etapa da tela onde aparece uma pendência de /validation. A etapa do objetivo pode não estar na tela deste agente
 * (`etapaObjetivoVisivel`); a pendência dela cai então em "Quem é o agente", que aparece sempre.
 */
export function etapaDaPendencia(id: string, naTela: ReadonlyArray<{ id: string }>): IdEtapa {
  const etapa = etapaDaTela(id);
  // Sem a etapa "Produtos e serviços", o conteúdo dela fica no card da base (DEV-363).
  if (etapa === 'empresa' && !naTela.some((e) => e.id === 'empresa')) return naTela.some((e) => e.id === 'conhecimento') ? 'conhecimento' : 'quem';
  return etapa === 'objetivo' && !naTela.some((e) => e.id === 'objetivo') ? 'quem' : etapa;
}

/** Campos derivados nao tem folha propria no perfil: valem o nivel de outro (a config das acoes segue `habilidades.ativas`). */
export const CAMPO_PERMISSAO: Record<string, string> = { 'habilidades.acoes': 'habilidades.ativas', 'ia.faixa': 'ia.modelo' };

/** Nomes e descricoes das habilidades de atendimento, em linguagem simples (valem sobre o que vem do catalogo). */
export const TEXTO_HABILIDADE_ACAO: Record<string, { nome: string; descricao: string }> = {
  transferir_para_equipe: { nome: 'Transferir para equipe', descricao: 'O agente passa a conversa para uma equipe do Uppchannel.' },
  transferir_para_atendente: { nome: 'Transferir para atendente', descricao: 'O agente passa a conversa para um atendente do Uppchannel.' },
  concluir_atendimento: { nome: 'Concluir atendimento', descricao: 'O agente encerra a conversa no Uppchannel quando o assunto estiver resolvido.' },
  atualizar_contato: { nome: 'Atualizar contato', descricao: 'O agente grava no cadastro do contato o que ele informar na conversa.' },
  criar_card_crm: { nome: 'Criar card no CRM', descricao: 'O agente cria um card no CRM do Uppchannel para a conversa.' },
  alterar_card_crm: { nome: 'Mover card no CRM', descricao: 'O agente move para outra etapa o card que ele criou na conversa.' },
  anotar_card: { nome: 'Anotar no card do CRM', descricao: 'O agente escreve uma anotação no card que ele criou na conversa.' },
  marcar_resultado_card: { nome: 'Marcar card como ganho ou perdido', descricao: 'O agente marca como ganho ou perdido o card que ele criou na conversa.' },
};

/**
 * Unico ponto que decide o nivel de um campo. A API ja entrega `permissoes` projetada para a conta cliente: so as folhas que
 * o perfil libera (ausente = oculto). Os campos sao
 * folhas inteiras ("ia.instrucoes", "ia.tetoTokens", "ia.envio"): os controles internos seguem o pai.
 */
export function nivelDoCampo(perfil: PerfilDoAgente, campo: string): 'oculto' | 'leitura' | 'edicao' {
  campo = CAMPO_PERMISSAO[campo] ?? campo;
  return Object.prototype.hasOwnProperty.call(perfil.permissoes, campo) ? perfil.permissoes[campo] : 'oculto';
}

export function campoVisivel(perfil: PerfilDoAgente, campo: string): boolean {
  return nivelDoCampo(perfil, campo) !== 'oculto';
}

/**
 * A etapa do objetivo (passo 2 da esteira, G4) aparece quando há o que decidir nela. PROPOSTA de regra: não aparece quando o modelo não
 * tem objetivos (ou o perfil esconde o campo), nem quando o modelo tem um objetivo só, já escolhido e sem perguntas para o cliente.
 * Nesses casos o passo 1 leva direto à etapa seguinte.
 */
export function etapaObjetivoVisivel(perfil: PerfilDoAgente, config: ConfigAgente): boolean {
  const objetivos = perfil.objetivos ?? [];
  if (objetivos.length === 0 || !campoVisivel(perfil, 'objetivo.id')) return false;
  if (objetivos.length > 1) return true;
  const unico = objetivos[0];
  // Objetivo único ainda não escolhido (ou o escolhido saiu do catálogo): a etapa aparece para o cliente escolher.
  if ((config.objetivo?.id ?? null) !== unico.id) return true;
  return unico.perguntas.length > 0 && campoVisivel(perfil, 'objetivo.respostas');
}

/** `produtosSoNaBase`: a empresa já usa os produtos da base (`CORTADO`), e a etapa "Produtos e serviços" sai do editor (DEV-363). */
export function etapaVisivel(e: DefinicaoEtapa, perfil: PerfilDoAgente, temConhecimento: boolean, temObjetivo: boolean, produtosSoNaBase = false): boolean {
  if (e.id === 'empresa' && produtosSoNaBase) return false;
  // "Sobre este agente" aparece sempre, mesmo com o objetivo oculto pelo perfil (DEV-364, seção 4.1).
  if (e.id === 'empresa' || e.id === 'quem' || e.id === 'horarios') return true;
  if (e.id === 'objetivo') return temObjetivo;
  if (e.id === 'conhecimento') return temConhecimento;
  if (e.id === 'habilidades') return e.campos.some((c) => campoVisivel(perfil, c)) || Object.keys(perfil.habilidades).length > 0;
  return e.campos.some((c) => campoVisivel(perfil, c));
}

/** Validacao local para nao enviar o que o servidor vai recusar.  */
/** Maximo de caracteres de cada item das listas de texto (igual ao padrao da API). */
const LIMITE_ITEM_LISTA = 300;
/** Mesmo limite da API para a orientação de fora do horário. */
export const LIMITE_MENSAGEM_FORA = 300;
/** Dia da semana como a API guarda no horário da equipe: 0 = domingo. */
export const NOME_DIA_EQUIPE = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export function validarCampo(campo: string, valor: unknown): string | null {
  if (campo === 'horarios.mensagemFora' && typeof valor === 'string' && valor.trim().length > LIMITE_MENSAGEM_FORA) {
    return `A orientação tem ${valor.trim().length} caracteres e o máximo é ${LIMITE_MENSAGEM_FORA}. Encurte para salvar.`;
  }
  if (campo === 'horarios.faixas' && Array.isArray(valor)) {
    const ruim = (valor as Array<{ dia: number; inicio: string; fim: string }>).find((f) => !(f.inicio < f.fim));
    if (ruim) return `Em ${NOME_DIA_EQUIPE[ruim.dia] ?? 'um dos dias'}, o fim da faixa precisa ser depois do início.`;
  }
  if (Array.isArray(valor)) {
    const i = valor.findIndex((t) => typeof t === 'string' && t.length > LIMITE_ITEM_LISTA);
    if (i >= 0) return `O item "${String(valor[i]).slice(0, 30)}..." tem ${String(valor[i]).length} caracteres e o máximo é ${LIMITE_ITEM_LISTA}. Encurte para salvar; os outros campos continuam sendo salvos.`;
  }
  if (campo === 'formatacao.limiteTokens' && valor && typeof valor === 'object') {
    const v = valor as { ativo?: boolean; valor?: number };
    if (v.ativo && !(Number.isInteger(v.valor) && (v.valor as number) >= LIMITE_TOKENS_MIN && (v.valor as number) <= LIMITE_TOKENS_MAX)) {
      return `Use um valor de ${LIMITE_TOKENS_MIN} a ${LIMITE_TOKENS_MAX.toLocaleString('pt-BR')}.`;
    }
  }
  return null;
}

export const DESCRICAO_ESFORCO: Record<string, string> = {
  low: 'Respostas mais rápidas e baratas.',
  medium: 'Equilíbrio entre rapidez e qualidade.',
  high: 'Pensa mais antes de responder. É mais lento e mais caro.',
};

/** Faixa da temperatura (0 a 1): nome curto para revisao e frase explicativa para o controle. */
export function faixaTemperatura(v: number): { curto: string; frase: string } {
  if (v <= 0.2) return { curto: 'muito restrito', frase: 'Muito restrito: o agente segue de perto o que foi configurado e quase não varia as respostas.' };
  if (v <= 0.4) return { curto: 'restrito', frase: 'Baixa criatividade, mas ainda focado no treinamento.' };
  if (v <= 0.6) return { curto: 'equilibrado', frase: 'Equilíbrio: respostas naturais, com alguma variação de uma conversa para outra.' };
  if (v <= 0.8) return { curto: 'criativo', frase: 'Criativo: o agente varia mais as palavras e traz mais ideias, com menos previsibilidade.' };
  return { curto: 'muito criativo', frase: 'Muito criativo: respostas bem variadas, com maior chance de fugir do que foi configurado.' };
}
export const TEMPERATURA_PADRAO_CONTROLE = 0.3;

/** Memória da conversa: textos das duas opções (rótulo curto, explicação e frase para listas de diferenças). */
export const MODOS_MEMORIA = ['sessao', 'contato'] as const;
export const ROTULO_MEMORIA: Record<string, string> = { sessao: 'Só durante o atendimento', contato: 'Por contato, durante 30 dias' };
export const DESCRICAO_MEMORIA: Record<string, string> = {
  sessao: 'O agente lembra da conversa enquanto ela está aberta.',
  contato: 'O agente lembra do que o contato disse em atendimentos anteriores.',
};

/** Faixa de custo do cartao do modelo (PROPOSTA de texto, aguarda aprovacao do Joao). */
export const ROTULO_CUSTO: Record<string, string> = { baixo: 'Custo baixo', medio: 'Custo médio', alto: 'Custo alto' };

export const ROTULO_ESFORCO: Record<string, string> = { low: 'Baixo', medium: 'Médio', high: 'Alto' };

/** Valor em linguagem simples para listas de diferencas. Nunca mostra JSON. */
export function descreverValor(campo: string, valor: unknown, nomes?: { habilidades?: Record<string, string>; provedores?: Record<string, string>; tons?: Record<string, string> }): string {
  if (campo === 'ia.temperatura') return typeof valor === 'number' ? `${valor.toLocaleString('pt-BR')} (${faixaTemperatura(valor).curto})` : 'Padrão do modelo';
  if (valor === null || valor === undefined || valor === '') return 'Não informado';
  if (campo === 'regras.conduta' && Array.isArray(valor)) return valor.length ? `${valor.length} ${valor.length === 1 ? 'regra ligada' : 'regras ligadas'}` : 'Nenhuma regra ligada';
  if (campo === 'identidade.assinar') return valor === true ? 'Sim' : 'Não';
  // Rótulo do tom: vem da lista da API (`catalogoTons`); o web não guarda cópia.
  if (campo === 'tom.preset') return nomes?.tons?.[String(valor)] ?? String(valor);
  if (campo === 'memoria.modo') return ROTULO_MEMORIA[String(valor)] ?? String(valor);
  if (campo === 'ia.esforco') return ROTULO_ESFORCO[String(valor)] ?? String(valor);
  if (campo === 'habilidades.ativas' && Array.isArray(valor)) return valor.length ? valor.map((k) => nomes?.habilidades?.[String(k)] ?? String(k)).join(', ') : 'Nenhuma';
  if (campo === 'habilidades.acoes') return descreverAcoes(valor);
  // As faixas por dia, na ordem da semana ("Segunda-feira: 08:00 às 12:00 e 13:00 às 18:00").
  if (campo === 'horarios.faixas' && Array.isArray(valor)) {
    const dias = DIAS_DA_EQUIPE.map(({ dia, nome }) => ({ nome, faixas: (valor as FaixaEquipe[]).filter((f) => f.dia === dia) })).filter((d) => d.faixas.length > 0);
    return dias.length ? dias.map((d) => `${d.nome}: ${d.faixas.map((f) => `${f.inicio} às ${f.fim}`).join(' e ')}`).join('; ') : 'Não informado';
  }
  if (campo === 'ia.provedorId') return nomes?.provedores?.[String(valor)] ?? 'Provedor selecionado';
  if (campo === 'conhecimento.bases' && Array.isArray(valor)) {
    return valor.length ? valor.map((b) => `${(b as { baseNome?: string }).baseNome ?? 'Base'}${(b as { numero?: number }).numero ? ` (revisão ${(b as { numero?: number }).numero})` : ''}`).join(', ') : 'Nenhuma base';
  }
  if (typeof valor === 'boolean') return valor ? 'Ativado' : 'Desativado';
  if (Array.isArray(valor)) return valor.length ? valor.map(String).join(', ') : 'Nenhum';
  if (typeof valor === 'object') {
    const o = valor as Record<string, unknown>;
    if (campo === 'ia.instrucoes') return o.ativas ? `Ativadas: ${String(o.texto ?? '')}` : 'Desativadas';
    if (campo === 'formatacao.instrucoes') return o.ativas && String(o.texto ?? '').trim() ? `Instruções próprias: ${String(o.texto)}` : 'Instruções padrão';
    if (campo === 'ia.tetoTokens') return o.ativo ? `Limite de ${String(o.valor)}` : 'Sem limite';
    if (campo === 'formatacao.limiteTokens') return o.ativo ? `Limite de ${String(o.valor)} tokens` : 'Sem limite';
    if (campo === 'ia.envio') return rotuloAtraso(segundosDoEnvio(o as unknown as EnvioConfig));
    if (campo === 'objetivo.respostas') {
      const n = Object.values(o).filter((v) => v !== null && v !== undefined && v !== '').length;
      return n === 0 ? 'Não informado' : n === 1 ? '1 pergunta respondida' : `${n} perguntas respondidas`;
    }
    return Object.values(o).map(String).join(', ');
  }
  return String(valor);
}

function igual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function lerCampo(config: ConfigAgente, campo: string): unknown {
  const [secao, nome] = campo.split('.');
  const s = (config as Record<string, Record<string, unknown> | undefined>)[secao];
  return s ? s[nome] : undefined;
}

/** Diferencas entre duas configs projetadas, na ordem das etapas. Usado no resumo da publicacao. */
export function diferencasLocais(base: ConfigAgente, atual: ConfigAgente): Array<{ campo: string; de: unknown; para: unknown }> {
  const saida: Array<{ campo: string; de: unknown; para: unknown }> = [];
  for (const e of ETAPAS) {
    for (const campo of e.campos) {
      if (campo === 'conhecimento.bases') continue;
      let de = lerCampo(base, campo);
      let para = lerCampo(atual, campo);
      if (de === undefined && para === undefined) continue;
      // Versão antiga sem a seção de memória vale "sessao": não é uma mudança.
      if (campo === 'memoria.modo') {
        de ??= 'sessao';
        para ??= 'sessao';
      }
      if (!igual(de, para)) saida.push({ campo, de: de ?? null, para: para ?? null });
    }
  }
  // A config das acoes nao e uma folha do perfil: entra no resumo junto das habilidades.
  const acoesBase = lerCampo(base, 'habilidades.acoes');
  const acoesAtual = lerCampo(atual, 'habilidades.acoes');
  if (!(acoesBase === undefined && acoesAtual === undefined) && !igual(acoesBase, acoesAtual)) saida.push({ campo: 'habilidades.acoes', de: acoesBase ?? null, para: acoesAtual ?? null });
  return saida;
}

/** Espelha a limpeza que a API faz no nome usado na assinatura: sem * _ ~ crase, quebras de linha e caracteres invisiveis. */
const CARACTERES_REMOVIDOS = /[*_~`\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g;
export function nomeLimpo(bruto: string): string {
  return bruto.replace(CARACTERES_REMOVIDOS, '').trim();
}
export function nomeTemCaracteresRemovidos(bruto: string): boolean {
  return bruto.replace(CARACTERES_REMOVIDOS, '') !== bruto;
}
