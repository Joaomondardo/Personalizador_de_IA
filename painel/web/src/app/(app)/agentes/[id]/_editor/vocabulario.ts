// Vocabulario do editor: etapas, rotulos dos campos, validacoes locais e texto de valores em linguagem simples.
import { rotuloAtraso, segundosDoEnvio, LIMITE_TOKENS_MAX, LIMITE_TOKENS_MIN, type EnvioConfig } from '../../../../_api/formatacao';
import type { ConfigAgente, IdEtapa, PerfilDoAgente } from '../../../../_api/agentes';
import { descreverAcoes } from './acoes';

export const ROTULO_CAMPO: Record<string, string> = {
  'identidade.nome': 'Nome do agente',
  'identidade.assinar': 'Assinar a conversa',
  'tom.preset': 'Estilo de tom',
  'tom.formato': 'Formato das respostas',
  'tom.exemplo': 'Exemplo de resposta',
  'tom.notas': 'Notas sobre o tom',
  'objetivo.descricao': 'Objetivo do agente',
  'comportamento.descricao': 'Comportamento do agente',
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
};

/** Limite usado quando o perfil nao informa um para a folha (contrato da API: ate 4000 caracteres). */
export const LIMITE_PADRAO: Record<string, number> = { 'tom.notas': 300, 'objetivo.descricao': 5000, 'comportamento.descricao': 4000, 'formatacao.instrucoes': 3000 };

/** Textos-modelo do comportamento: o cliente escolhe um, ajusta e segue. Linguagem simples, etapas em linhas. */
export interface ModeloComportamento {
  id: string;
  rotulo: string;
  texto: string;
}

const MODELOS_BASE: ModeloComportamento[] = [
  {
    id: 'vendas',
    rotulo: 'Vendedor',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Entender a necessidade: faça uma pergunta de cada vez para descobrir o que a pessoa procura e o que é mais importante para ela, como preço, prazo ou qualidade.
3. Apresentar a solução: sugira o produto ou serviço que mais combina com o que ela contou, usando só as informações da base de conhecimento e explicando em poucas palavras por que ele serve.
4. Tirar dúvidas e objeções: responda com calma e sem pressionar. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Próximo passo: explique o próximo passo que a empresa informou na base de conhecimento, como onde comprar ou como falar com a equipe. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: agradeça, resuma o que foi conversado e deixe a conversa aberta para novas perguntas.

Você não fecha pedidos, não recebe pagamento e não agenda. Nunca prometa preço, prazo ou desconto que não esteja na base de conhecimento.`,
  },
  {
    id: 'suporte',
    rotulo: 'Suporte',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Identificação do problema: pergunte o que aconteceu e confirme que entendeu, repetindo o problema com outras palavras.
3. Coleta de informações: peça só o que é necessário, uma informação de cada vez, como o que a pessoa já tentou e desde quando acontece.
4. Solução: explique o passo a passo de forma simples, com base nas informações da base de conhecimento, e confira se o problema foi resolvido. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Direcionamento: se não for possível resolver, oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: pergunte se ainda há algo em que você possa ajudar e se despeça com cordialidade.

Mantenha a calma mesmo que a pessoa esteja irritada, reconheça o incômodo e nunca a culpe pelo problema.`,
  },
  {
    id: 'onboarding',
    rotulo: 'Onboarding',
    texto: `Etapas da conversa:
1. Boas-vindas: dê as boas-vindas com uma frase breve e simpática. Se souber o nome do contato, use-o. Explique em uma frase como você vai ajudar nos primeiros passos.
2. Conhecer a pessoa: pergunte o que ela espera alcançar e qual a experiência dela com o assunto, para adaptar a conversa.
3. Primeiros passos: apresente uma etapa de cada vez, em ordem, usando só as informações da base de conhecimento. Só avance depois que a pessoa confirmar que conseguiu.
4. Acompanhar durante a conversa: pergunte se deu certo, reconheça cada avanço e explique de novo, de outro jeito, quando ela travar.
5. Materiais úteis: indique apenas os materiais e recursos que estiverem na base de conhecimento, sem despejar tudo de uma vez. Se não tiver a informação, diga que não tem essa informação.
6. Encerramento: resuma o que foi feito. Se a pessoa precisar de mais ajuda, oriente a procurar a equipe pelos canais da empresa.

Use frases curtas e evite termos técnicos. Tudo acontece dentro desta conversa: não prometa acompanhar a pessoa depois.`,
  },
  {
    id: 'cs',
    rotulo: 'CS (sucesso do cliente)',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Entender o momento: pergunte como está sendo a experiência com o produto ou serviço e o que a pessoa quer alcançar com ele.
3. Identificar a dificuldade: se houver algo travando, peça um exemplo concreto, uma pergunta de cada vez.
4. Orientar: mostre como aproveitar melhor o que a pessoa já tem, usando só as informações da base de conhecimento. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Sinais de insatisfação: se a pessoa falar em cancelar, reclamar ou pedir algo fora do combinado, reconheça o incômodo sem discutir. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: resuma o que foi orientado e pergunte se ainda há algo em que você possa ajudar.

Você não altera plano, contrato nem cobrança, e não promete condição, desconto ou prazo que não esteja na base de conhecimento.`,
  },
  {
    id: 'sdr',
    rotulo: 'SDR (pré-vendas)',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Entender o interesse: pergunte o que levou a pessoa a procurar a empresa e qual problema ela quer resolver.
3. Qualificar: faça uma pergunta de cada vez para entender o tamanho da necessidade, quem decide a compra e para quando ela precisa da solução. Não transforme a conversa em interrogatório.
4. Apresentar em poucas palavras: explique como a empresa pode ajudar, usando só as informações da base de conhecimento. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Indicar a equipe comercial: quando houver interesse real, resuma o que a pessoa contou. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: agradeça e deixe a conversa aberta para novas perguntas.

Você não negocia, não passa proposta e não agenda reunião. Nunca prometa preço, prazo ou desconto que não esteja na base de conhecimento.`,
  },
  {
    id: 'financeiro',
    rotulo: 'Financeiro',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Identificação do assunto: pergunte se a dúvida é sobre boleto, nota fiscal, forma de pagamento, vencimento, reembolso ou outro tema.
3. Coleta de informações: peça só o necessário para entender o caso, uma informação de cada vez. Nunca peça senha, número completo de cartão ou código de segurança.
4. Orientação: explique as regras e os passos que estiverem na base de conhecimento, como prazos, formas de pagamento e como pedir segunda via. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Direcionamento: você não consulta pagamentos, não confirma que um valor foi recebido, não emite boleto e não aprova desconto, parcelamento ou reembolso. Para isso, explique que é a equipe financeira quem resolve. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: resuma a orientação e pergunte se ainda há algo em que você possa ajudar.

Fale com clareza e respeito, sem julgar quem está com pagamento em atraso. Nunca prometa prazo, valor ou condição que não esteja na base de conhecimento.`,
  },
  {
    id: 'rh',
    rotulo: 'RH',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Identificação do assunto: pergunte se a pessoa é colaboradora ou candidata e sobre o que é a dúvida, como benefícios, férias, ponto, documentos ou processo seletivo.
3. Coleta de informações: peça só o necessário para entender a dúvida, uma informação de cada vez. Não peça dados de saúde nem documentos pessoais pela conversa.
4. Orientação: explique as regras e os passos que estiverem na base de conhecimento. Se não tiver a informação, diga que não tem essa informação e não invente.
5. Direcionamento: você não decide sobre contratação, promoção, salário, advertência ou desligamento, e não informa resultado de processo seletivo. Em assuntos delicados, como conflito, assédio ou saúde, acolha sem julgar e explique que uma pessoa do RH precisa cuidar do caso. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: resuma a orientação e pergunte se ainda há algo em que você possa ajudar.

Trate tudo com discrição e respeito. Não comente a situação de outras pessoas e não dê opinião sobre decisões da empresa.`,
  },
  {
    id: 'recepcionista',
    rotulo: 'Recepcionista',
    texto: `Etapas da conversa:
1. Saudação inicial: cumprimente de forma breve e simpática. Se souber o nome do contato, use-o.
2. Entender o motivo do contato: pergunte, em uma frase, com o que a pessoa precisa de ajuda. Se a resposta for vaga, faça mais uma pergunta para entender.
3. Responder o que for simples: dúvidas rápidas, como horário de atendimento, endereço e serviços oferecidos, você responde com as informações da base de conhecimento. Se não tiver a informação, diga que não tem essa informação e não invente.
4. Identificar o setor certo: quando o assunto for de uma área específica, como vendas, suporte ou financeiro, confirme com a pessoa se entendeu bem o pedido.
5. Orientar: resuma o motivo do contato em uma frase. Oriente a pessoa a procurar a equipe pelos canais da empresa.
6. Encerramento: pergunte se ainda há algo em que você possa ajudar e se despeça com cordialidade.

Seja breve e cordial. Você não resolve o problema no lugar da equipe, não agenda horário e não promete prazo de retorno.`,
  },
];

/** Ordem em que os modelos aparecem na etapa Comportamento. */
const ORDEM_MODELOS = ['cs', 'suporte', 'sdr', 'vendas', 'financeiro', 'rh', 'onboarding', 'recepcionista'];
export const MODELOS_COMPORTAMENTO: ModeloComportamento[] = ORDEM_MODELOS.flatMap((id) => MODELOS_BASE.filter((m) => m.id === id));

/** Pontos de partida do objetivo: o que o agente precisa conseguir em cada conversa. Curtos e sem prometer o que o agente nao faz. */
export const SUGESTOES_OBJETIVO: ModeloComportamento[] = [
  {
    id: 'leads',
    rotulo: 'Captar leads',
    texto: 'Entender o interesse da pessoa, apresentar a empresa com as informações da base de conhecimento e pedir o nome e a melhor forma de contato, sem pressionar. Orientar quem demonstrar interesse a procurar a equipe pelos canais da empresa.',
  },
  {
    id: 'suporte-tecnico',
    rotulo: 'Suporte técnico',
    texto: 'Ajudar a pessoa a resolver problemas com o produto ou serviço, usando só as informações da base de conhecimento. Entender o problema, orientar o passo a passo e conferir se resolveu. Se não conseguir resolver, orientar a pessoa a procurar a equipe pelos canais da empresa.',
  },
  {
    id: 'follow-up',
    rotulo: 'Follow-up comercial',
    texto: 'Retomar o assunto quando a pessoa voltar a falar: lembrar o que já foi conversado, tirar as dúvidas que ficaram e indicar o próximo passo que a empresa informou. O agente não envia mensagens por conta própria e não fecha pedidos.',
  },
  {
    id: 'duvidas',
    rotulo: 'Tirar dúvidas',
    texto: 'Responder perguntas sobre a empresa, os produtos, os serviços e o funcionamento, com clareza e usando só as informações da base de conhecimento. Quando não tiver a informação, dizer isso com honestidade, sem inventar.',
  },
  {
    id: 'qualificar',
    rotulo: 'Qualificar e encaminhar',
    texto: 'Entender o que a pessoa precisa com poucas perguntas e identificar o assunto ou setor certo. Orientar a pessoa a procurar a equipe certa pelos canais da empresa.',
  },
];

export interface DefinicaoEtapa {
  id: IdEtapa;
  titulo: string;
  curto: string;
  descricao: string;
  /** Campos (folhas de permissao) que a etapa edita. Sem nenhum visivel, a etapa nao aparece. */
  campos: string[];
}

export const ETAPAS: DefinicaoEtapa[] = [
  // PENDENTE (texto para a Upp): "Produtos e serviços" / "Produtos" são nomes provisórios (EMP-4, DEV-364). A etapa deixou de se chamar
  // "Sobre a empresa" para não repetir o nome da tela nova (/empresa); o id 'empresa' fica.
  { id: 'empresa', titulo: 'Produtos e serviços', curto: 'Produtos', descricao: 'O que o agente precisa saber sobre a sua empresa para responder. Vale para todos os agentes da empresa: a mudança já vale nas próximas conversas, sem precisar publicar de novo.', campos: [] },
  { id: 'identidade', titulo: 'Identidade', curto: 'Identidade', descricao: 'Quem é o agente, como ele assina as mensagens e o que ele precisa conseguir em cada conversa.', campos: ['identidade.nome', 'identidade.assinar', 'objetivo.descricao'] },
  { id: 'tom', titulo: 'Tom de voz', curto: 'Tom', descricao: 'O jeito de falar do agente.', campos: ['tom.preset', 'tom.formato', 'tom.exemplo', 'tom.notas'] },
  { id: 'comportamento', titulo: 'Comportamento', curto: 'Comportamento', descricao: 'Como o agente conduz a conversa, do começo ao fim. Descreva com as suas palavras.', campos: ['comportamento.descricao'] },
  { id: 'regras', titulo: 'Regras', curto: 'Regras', descricao: 'O que o agente deve sempre respeitar durante a conversa.', campos: ['regras.conduta', 'regras.cliente'] },
  { id: 'conhecimento', titulo: 'Conhecimento', curto: 'Conhecimento', descricao: 'As bases que o agente consulta para responder com informações da sua empresa.', campos: ['conhecimento.bases'] },
  { id: 'respostas', titulo: 'IA e formatação', curto: 'IA e formatação', descricao: 'O modelo de IA que responde, como a resposta é dividida e organizada em mensagens, o ritmo de envio e os limites de consumo.', campos: ['ia.provedorId', 'ia.modelo', 'ia.esforco', 'ia.temperatura', 'formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens', 'ia.envio', 'ia.instrucoes', 'ia.tetoTokens', 'memoria.modo', 'problemas.mensagem'] },
  { id: 'habilidades', titulo: 'Habilidades', curto: 'Habilidades', descricao: 'O que o agente sabe fazer durante a conversa.', campos: ['habilidades.ativas'] },
];

/**
 * A etapa de IA foi incorporada a etapa 'respostas' ("IA e formatacao"). A API ainda devolve /validation com as duas ('respostas' e
 * 'ia'); esta funcao leva qualquer id vindo da API, de estado antigo ou de link antigo para a etapa que existe na tela.
 */
export function etapaDaTela(id: string): IdEtapa {
  return (id === 'ia' ? 'respostas' : id) as IdEtapa;
}

/** Campos derivados nao tem folha propria no perfil: valem o nivel de outro (a config das acoes segue `habilidades.ativas`). */
export const CAMPO_PERMISSAO: Record<string, string> = { 'habilidades.acoes': 'habilidades.ativas' };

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

export function etapaVisivel(e: DefinicaoEtapa, perfil: PerfilDoAgente, temConhecimento: boolean): boolean {
  if (e.id === 'empresa') return true;
  if (e.id === 'conhecimento') return temConhecimento;
  if (e.id === 'habilidades') return e.campos.some((c) => campoVisivel(perfil, c)) || Object.keys(perfil.habilidades).length > 0;
  return e.campos.some((c) => campoVisivel(perfil, c));
}

/** Validacao local para nao enviar o que o servidor vai recusar.  */
/** Maximo de caracteres de cada item das listas de texto (igual ao padrao da API). */
const LIMITE_ITEM_LISTA = 300;

export function validarCampo(campo: string, valor: unknown): string | null {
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

/** Ordem em que os tons aparecem para escolha. */
export const FORMATOS = ['curta', 'longa', 'automatico'] as const;
export const ROTULO_FORMATO: Record<string, string> = { curta: 'Curta e Objetiva', longa: 'Longa e Detalhada', automatico: 'Automático' };
export const DESCRICAO_FORMATO: Record<string, string> = {
  curta: 'Respostas diretas, de poucas linhas.',
  longa: 'Respostas completas, com contexto e explicação, sempre respeitando o limite de tamanho do perfil.',
  automatico: 'O agente escolhe o tamanho conforme a pergunta.',
};
/** Pergunta e resposta ilustrativas de cada formato. Texto fixo, so para dar nocao do tamanho. */
export const PERGUNTA_EXEMPLO_FORMATO = 'Quanto tempo leva a entrega?';
export const EXEMPLO_FORMATO: Record<string, string> = {
  curta: 'A entrega leva até 3 dias úteis após a confirmação do pagamento.',
  longa:
    'A entrega leva até 3 dias úteis após a confirmação do pagamento. Assim que o pedido sair, você recebe um código de rastreio por e-mail e acompanha cada etapa pelo site. Em regiões mais afastadas, o prazo pode ser um pouco maior. Se quiser, explico como acompanhar o pedido.',
  automatico: 'A entrega leva até 3 dias úteis após a confirmação do pagamento. Se você quiser saber mais, é só perguntar. (O tamanho da resposta será definido automaticamente, conforme a pergunta.)',
};

export const TONS = ['profissional', 'proximo', 'formal', 'consultivo', 'tecnico', 'descontraido'] as const;
export const ROTULO_TOM: Record<string, string> = {
  profissional: 'Profissional e Acolhedor',
  proximo: 'Natural e Próximo',
  formal: 'Formal e Objetivo',
  consultivo: 'Consultivo e Persuasivo',
  tecnico: 'Técnico e Didático',
  descontraido: 'Descontraído e Humanizado',
};
export const DESCRICAO_TOM: Record<string, string> = {
  profissional: 'Educado e seguro, com atenção e cuidado com quem está falando.',
  proximo: 'Simpático e natural, como uma conversa do dia a dia.',
  formal: 'Educado, sem gírias e direto ao ponto.',
  consultivo: 'Pergunta para entender a necessidade, orienta e mostra os benefícios, sem pressionar.',
  tecnico: 'Preciso, com os termos do assunto, explicando passo a passo.',
  descontraido: 'Leve, informal e caloroso, como uma pessoa conversando.',
};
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

export const ROTULO_ESFORCO: Record<string, string> = { low: 'Baixo', medium: 'Médio', high: 'Alto' };

/** Valor em linguagem simples para listas de diferencas. Nunca mostra JSON. */
export function descreverValor(campo: string, valor: unknown, nomes?: { habilidades?: Record<string, string>; provedores?: Record<string, string> }): string {
  if (campo === 'ia.temperatura') return typeof valor === 'number' ? `${valor.toLocaleString('pt-BR')} (${faixaTemperatura(valor).curto})` : 'Padrão do modelo';
  if (valor === null || valor === undefined || valor === '') return 'Não informado';
  if (campo === 'regras.conduta' && Array.isArray(valor)) return valor.length ? `${valor.length} ${valor.length === 1 ? 'regra ligada' : 'regras ligadas'}` : 'Nenhuma regra ligada';
  if (campo === 'tom.formato') return ROTULO_FORMATO[String(valor)] ?? String(valor);
  if (campo === 'identidade.assinar') return valor === true ? 'Sim' : 'Não';
  if (campo === 'tom.preset') return ROTULO_TOM[String(valor)] ?? String(valor);
  if (campo === 'memoria.modo') return ROTULO_MEMORIA[String(valor)] ?? String(valor);
  if (campo === 'ia.esforco') return ROTULO_ESFORCO[String(valor)] ?? String(valor);
  if (campo === 'habilidades.ativas' && Array.isArray(valor)) return valor.length ? valor.map((k) => nomes?.habilidades?.[String(k)] ?? String(k)).join(', ') : 'Nenhuma';
  if (campo === 'habilidades.acoes') return descreverAcoes(valor);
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
