// Dados iniciais (seed de desenvolvimento e bootstrap de produção). Sem I/O, salvo as funções que recebem um cliente pg.
import { createHash } from 'node:crypto';

/** UUID determinístico a partir de um nome: o seed reaplicado cai sempre nas mesmas linhas. */
export function idFixo(nome) {
  const h = createHash('sha256').update(`personalizador-seed:${nome}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Id das empresas de DEMONSTRAÇÃO do seed (derivado do nome; só existem em desenvolvimento e teste).
 * A conta Upp não tem id conhecido de antemão: o banco gera na criação e ela é achada por `master` (`idDaContaUpp`).
 */
export function idDoTenant(chave) {
  if (chave === 'upp') throw new Error('A conta Upp não tem id fixo: use idDaContaUpp(cliente).');
  return idFixo(`tenant:${chave}`);
}

/** Id da conta Upp, lido do banco. O índice único `tenants_um_master` garante que existe no máximo uma. `null` se ainda não foi criada. */
export async function idDaContaUpp(cliente) {
  const { rows } = await cliente.query('SELECT id FROM tenants WHERE master');
  if (rows.length > 1) throw new Error(`Esperava no máximo uma conta Upp e há ${rows.length}.`);
  return rows[0]?.id ?? null;
}

/** Campos dos dados da empresa, na ordem do hash (DEV-364). Espelha CAMPOS_DADOS_EMPRESA_V2 da API (teste em dados-empresa.spec.ts). */
export const CAMPOS_DADOS_EMPRESA = ['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo'];

/** Mesmo cálculo de hashDadosEmpresa da API: sha256 dos pares [campo, valor] na ordem fixa. */
export function hashDadosEmpresa(dados) {
  return createHash('sha256').update(JSON.stringify(CAMPOS_DADOS_EMPRESA.map((c) => [c, dados[c] ?? '']))).digest('hex');
}

/**
 * Cria o rascunho dos dados da empresa se ainda não existir, com o que já existe no cadastro (como a API faz ao criar uma empresa).
 * Sem versão publicada: a publicação exige razão social, nome fantasia e CNPJ válido e fica com a pessoa; até lá o nome mostrado é
 * o nome interno da conta. Devolve quantas linhas criou (0 ou 1).
 */
export async function criarRascunhoEmpresa(cliente, tenantId, { setor = '', diferenciais = '', publicoAlvo = '' } = {}) {
  const dados = { razaoSocial: '', nomeFantasia: '', cnpj: '', setor, diferenciais, publicoAlvo };
  const r = await cliente.query(
    `INSERT INTO empresa_rascunhos (tenant_id, razao_social, nome_fantasia, cnpj, setor, diferenciais, publico_alvo, hash)
     VALUES ($1, '', '', '', $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [tenantId, setor, diferenciais, publicoAlvo, hashDadosEmpresa(dados)],
  );
  return r.rowCount ?? 0;
}

/** Cria a conta Upp (e o rascunho dos dados dela) se ainda não existir (id gerado pelo banco). Devolve quantas contas criou (0 ou 1). */
export async function criarContaUpp(cliente, { nome = 'Upp', company = 'upp', setor = '', produtos = '' } = {}) {
  const r = await cliente.query(
    `INSERT INTO tenants (id, company, nome, master, ativo, acesso_habilitado, produtos, atualizado_em)
     VALUES (gen_random_uuid(), $1, $2, true, true, true, $3, now()) ON CONFLICT DO NOTHING RETURNING id`,
    [company, nome, produtos],
  );
  const id = r.rows[0]?.id;
  if (id) await criarRascunhoEmpresa(cliente, id, { setor });
  return r.rowCount ?? 0;
}

export const TENANTS = [
  { chave: 'upp', slug: 'upp', nome: 'Upp', master: true, setor: 'Tecnologia', produtos: 'Uppchannel+ e Personalizador de agentes', diferenciais: '', publicoAlvo: '' },
  {
    chave: 'alfa', slug: 'demo-alfa', nome: 'Demo Alfa Comércio', master: false,
    setor: 'Varejo de eletrônicos', produtos: 'Smartphones, acessórios e assistência técnica',
    diferenciais: 'Entrega no mesmo dia na capital e garantia estendida', publicoAlvo: 'Consumidores finais',
  },
  {
    chave: 'beta', slug: 'demo-beta', nome: 'Demo Beta Serviços', master: false,
    setor: 'Serviços de contabilidade', produtos: 'Abertura de empresa, folha de pagamento e consultoria fiscal',
    diferenciais: 'Atendimento dedicado e relatórios mensais simplificados', publicoAlvo: 'Pequenas e médias empresas',
  },
];

export const EQUIPES = [
  { chave: 'alfa-comercial', tenant: 'alfa', nome: 'Comercial', uppchannelId: 'demo-alfa-comercial' },
  { chave: 'alfa-suporte', tenant: 'alfa', nome: 'Suporte', uppchannelId: 'demo-alfa-suporte' },
  { chave: 'beta-atendimento', tenant: 'beta', nome: 'Atendimento', uppchannelId: 'demo-beta-atendimento' },
  { chave: 'beta-financeiro', tenant: 'beta', nome: 'Financeiro', uppchannelId: 'demo-beta-financeiro' },
];

// Catálogo da spec 5.4. Fase 1 implementada; fase 2 (escrita) ainda não.
export const HABILIDADES = [
  { chave: 'consultar_base', nome: 'Consultar base de conhecimento', descricao: 'Busca trechos nas bases de conhecimento do agente para responder com informação da empresa.', tipo: 'leitura', fase: 1, implementada: true },
  { chave: 'consultar_contato', nome: 'Consultar informações do contato', descricao: 'Lê o nome e o telefone do contato da conversa.', tipo: 'leitura', fase: 1, implementada: true },
  { chave: 'transferir_para_equipe', nome: 'Transferir para equipe', descricao: 'Passa a conversa para uma equipe da empresa, depois de uma despedida escrita pelo agente. Pode ser limitada a algumas equipes.', tipo: 'acao_atendimento', fase: 1, implementada: true },
  { chave: 'transferir_para_atendente', nome: 'Transferir para atendente', descricao: 'Passa a conversa para um atendente da empresa, depois de uma despedida escrita pelo agente. Pode ser limitada a alguns atendentes.', tipo: 'acao_atendimento', fase: 1, implementada: true },
  { chave: 'concluir_atendimento', nome: 'Concluir atendimento', descricao: 'Encerra a conversa depois de uma despedida escrita pelo agente.', tipo: 'acao_atendimento', fase: 1, implementada: true },
  { chave: 'interpretar_datas', nome: 'Interpretar datas e horas', descricao: 'Entende expressões como "amanhã às 15h" a partir do horário da conversa.', tipo: 'leitura', fase: 1, implementada: true },
  { chave: 'atualizar_contato', nome: 'Atualizar dados do contato', descricao: 'Grava no contato o nome, o e-mail, a anotação, uma etiqueta ou um campo personalizado, só entre o que estiver liberado na configuração.', tipo: 'escrita', fase: 1, implementada: true },
  { chave: 'criar_card_crm', nome: 'Criar card no CRM', descricao: 'Cria um card no CRM da empresa para a conversa. Pode ser limitado a um painel e a algumas etapas.', tipo: 'escrita', fase: 1, implementada: true },
  { chave: 'alterar_card_crm', nome: 'Mover card no CRM', descricao: 'Move para outra etapa o card que o agente criou na conversa. Pode ser limitado a algumas etapas.', tipo: 'escrita', fase: 1, implementada: true },
  { chave: 'anotar_card', nome: 'Anotar no card do CRM', descricao: 'Registra uma anotação no card que o agente criou na conversa.', tipo: 'escrita', fase: 1, implementada: true },
  { chave: 'marcar_resultado_card', nome: 'Marcar card como ganho ou perdido', descricao: 'Marca como ganho ou perdido o card que o agente criou na conversa; na perda, informa o motivo. Os motivos podem ser limitados.', tipo: 'escrita', fase: 1, implementada: true },
  { chave: 'consultar_mcp', nome: 'Consultar servidor MCP', descricao: 'Consulta informações em um servidor MCP autorizado.', tipo: 'leitura', fase: 2, implementada: false },
  { chave: 'acionar_api', nome: 'Acionar API', descricao: 'Chama uma API externa previamente autorizada.', tipo: 'escrita', fase: 2, implementada: false },
  // Legada (versões e rascunhos antigos): substituída por `transferir_para_equipe` e `transferir_para_atendente`. Fora da escolha do cliente e da Upp.
  { chave: 'gerir_sequencia', nome: 'Adicionar ou remover contato de sequência autorizada', descricao: 'Inclui ou retira o contato de uma sequência de mensagens autorizada.', tipo: 'escrita', fase: 2, implementada: false },
  { chave: 'programar_followup', nome: 'Programar follow-up por ausência de resposta', descricao: 'Agenda um acompanhamento quando o contato para de responder.', tipo: 'escrita', fase: 2, implementada: false },
  { chave: 'acionar_fluxo_chatbot', nome: 'Acionar fluxo de chatbot', descricao: 'Dispara um fluxo de chatbot existente.', tipo: 'escrita', fase: 2, implementada: false },
];

/**
 * Catálogo com a `ordem` do catálogo completo. `apenasImplementadas` (produção) deixa de fora as habilidades
 * ainda sem código: a Upp não deve liberá-las, e a rotina de bootstrap pode ser repetida quando passarem a existir.
 */
export function catalogoHabilidades({ apenasImplementadas = false } = {}) {
  return HABILIDADES.map((h, i) => ({ ...h, ordem: i + 1 })).filter((h) => !apenasImplementadas || h.implementada);
}

/** Configurações globais com os mesmos valores padrão que o código assume quando a linha não existe. */
export const SETTINGS_PADRAO = [
  { chave: 'motor.tempo_limite_s', valor: 60 },
  // Cota diária de mensagens do chat de teste por empresa (SEC-04).
  { chave: 'teste.cota_diaria_mensagens', valor: 200 },
  // Teto de mensagens aceitas por minuto por empresa, somando todos os webhooks de agente (qualquer IP).
  { chave: 'webhook.teto_por_minuto_empresa', valor: 300 },
  // Por quantos dias cada tipo de registro fica guardado antes da limpeza automática. Mesmos valores que o projeto anterior
  // gravava por migração (0035_rastro_e_retencao, linha 142; iguais ao padrão do código em modulos/retencao/domain/prazos.ts).
  { chave: 'retencao.dias', valor: { rastro: 90, testeMensagens: 30, consumo: 365, acoes: 365, auditoria: 365 } },
];

// As quatro regras protegidas padrão da spec 5.6.
export const REGRAS_PROTEGIDAS = [
  { id: 'idioma', texto: 'Responder em português do Brasil, salvo se o perfil definir outro idioma.', visivelCliente: true },
  { id: 'objetividade', texto: 'Dar respostas curtas e objetivas, dentro do limite de tamanho do perfil.', visivelCliente: true },
  { id: 'sem-invencao', texto: 'Não inventar dados: preço, prazo, horário, cadastro ou política só vêm da base de conhecimento, de uma ferramenta ou da configuração. Sem a informação, dizer que não sabe e orientar a pessoa a procurar a equipe da empresa pelos canais de atendimento.', visivelCliente: false },
  { id: 'sem-falso-sucesso', texto: 'Nunca afirmar que uma ação foi feita sem o retorno de sucesso da ferramenta.', visivelCliente: false },
];

export const PROVEDOR_DEMONSTRACAO = {
  chave: 'demonstracao', nome: 'Demonstração', tipo: 'demonstracao', urlPrecos: '',
  // Três modelos simulados, um por faixa (Frente F): o motor em demonstração não chama modelo nenhum, então o id só serve para a tabela de faixas.
  modelos: [
    { id: 'demo', nome: 'Modelo de demonstração', raciocinio: false, esforcos: [], formatacao: true },
    { id: 'demo-economico', nome: 'Modelo de demonstração (econômico)', raciocinio: false, esforcos: [], formatacao: false },
    { id: 'demo-avancado', nome: 'Modelo de demonstração (avançado)', raciocinio: false, esforcos: [], formatacao: false },
  ],
  faixas: {
    economica: { modelo: 'demo-economico', esforco: null },
    equilibrada: { modelo: 'demo', esforco: null },
    avancada: { modelo: 'demo-avancado', esforco: null },
  },
};

// Lista de modelos homologados: configuração da Upp (tela Provedores); estes são os iniciais.
export const PROVEDOR_OPENAI = {
  chave: 'openai', nome: 'OpenAI', tipo: 'openai', urlPrecos: 'https://openai.com/api/pricing/',
  modelos: [
    { id: 'gpt-5-mini', nome: 'GPT-5 mini', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: true },
    { id: 'gpt-5', nome: 'GPT-5', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false },
  ],
  // Tabela de faixas (Frente F): a Upp muda na tela do provedor. Aqui, só com os modelos do seed; a migração 0006 preenche luna/sol no servidor.
  faixas: {
    economica: { modelo: 'gpt-5-mini', esforco: 'low' },
    equilibrada: { modelo: 'gpt-5-mini', esforco: 'medium' },
    avancada: { modelo: 'gpt-5', esforco: 'medium' },
  },
};

// Catálogo de regras de conduta (ids): igual a `compartilhado/domain/regras-conduta.ts` (um teste compara os dois).
export const IDS_CONDUTA = ['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes'];

/** Formatação da mensagem neutra: sem modelo (o cliente escolhe), instruções padrão do sistema, sem limite de tokens. */
const FORMATACAO_PADRAO = () => ({ modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } });

// Saudação e encerramento padrão de cada perfil: a sugestão do tom do perfil, igual a `sugerir(tom)` em
// `compartilhado/domain/sugestoes-tom.ts` (um teste compara os dois). Marcadores {{nome}} e {{empresa}} ficam como estão.
const SUGESTAO_TOM = {
  proximo: { saudacao: 'Oi! Aqui é {{nome}}, da {{empresa}}. Me conta, como posso te ajudar?', encerramento: 'Valeu por falar com a gente! Qualquer coisa, é só chamar.' },
  formal: { saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?', encerramento: 'A {{empresa}} agradece o contato. Até logo.' },
  // Tons usados pelos modelos do catálogo (E1.1).
  profissional: { saudacao: 'Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer atender você. Como posso ajudar?', encerramento: 'Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!' },
  consultivo: { saudacao: 'Olá! Eu sou {{nome}}, da {{empresa}}. Me conta o que você precisa, que eu te ajudo a achar a melhor opção.', encerramento: 'Agradeço a conversa! Se surgir outra dúvida ou se quiser comparar opções, é só chamar.' },
  tecnico: { saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Descreva sua dúvida com detalhes e eu explico passo a passo.', encerramento: 'Espero ter explicado tudo com clareza. Se algum passo ficar com dúvida, é só chamar.' },
};

export const CAMPOS_PERMISSAO = [
  'identidade.nome', 'identidade.assinar', 'identidade.saudacao', 'identidade.encerramento',
  'tom.preset',
  'objetivo.id', 'objetivo.respostas',
  'formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens',
  'habilidades.ativas', 'regras.cliente', 'regras.conduta',
  'ia.provedorId', 'ia.modelo', 'ia.esforco', 'ia.temperatura', 'ia.instrucoes', 'ia.tetoTokens', 'ia.envio',
  'problemas.mensagem',
  'memoria.modo',
  'conhecimento.bases',
];


function permissoes(base, excecoes) {
  const mapa = Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, base]));
  return { ...mapa, ...excecoes };
}

/** Perfis de demonstração: o primeiro libera quase tudo; o segundo oculta mais campos (o cliente edita o que vê, a partir do texto padrão; a única exceção é `memoria.modo`, que fica só em leitura: quem muda é a Upp). */
export function perfis({ provedorId, modelo, esforco, economico = { modelo, esforco } }) {
  const ia = (extra) => ({
    provedorId, modelo, esforco, temperatura: null,
    instrucoes: { ativas: false, texto: '' },
    tetoTokens: { ativo: false, valor: 4000 },
    envio: { modo: 'imediato', atrasoSegundos: 0 },
    ...extra,
  });
  // Faixa recomendada Econômica (esteira, seção 4): SDR e Recepcionista / Triagem começam no modelo e raciocínio da faixa mais barata.
  const iaEconomica = (extra) => ia({ modelo: economico.modelo, esforco: economico.esforco, ...extra });
  return [
    {
      chave: 'atendimento-geral',
      nome: 'Atendimento geral',
      // Perfil de demonstração (e2e e desenvolvimento): publicado no catálogo.
      situacaoCatalogo: 'PUBLICADO',
      descricao: 'Responde dúvidas frequentes, consulta a base de conhecimento e orienta a procurar a equipe quando necessário.',
      funcao: 'Você é um assistente de atendimento ao cliente. Ajuda o contato com dúvidas gerais usando apenas a base de conhecimento e as ferramentas liberadas, e orienta a pessoa a procurar a equipe da empresa quando não tiver a resposta.',
      padroes: {
        identidade: { nome: 'Assistente', assinar: false, ...SUGESTAO_TOM.proximo },
        tom: { preset: 'proximo' },
        objetivo: { id: null, respostas: {} },
        formatacao: FORMATACAO_PADRAO(),
        habilidades: { ativas: ['consultar_base'] },
        regras: { cliente: [], conduta: [...IDS_CONDUTA] },
        ia: ia({}),
        memoria: { modo: 'sessao' },
        problemas: { mensagem: 'Tive um problema para responder agora. Tente novamente em instantes ou procure a equipe pelos canais da empresa.' },
      },
      permissoes: permissoes('edicao', {
        'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto', 'ia.envio': 'oculto', 'problemas.mensagem': 'edicao',
        'memoria.modo': 'leitura',
      }),
      habilidades: { consultar_base: 'edicao', consultar_contato: 'edicao', transferir_para_equipe: 'edicao', transferir_para_atendente: 'edicao', concluir_atendimento: 'edicao', interpretar_datas: 'leitura', atualizar_contato: 'edicao', criar_card_crm: 'edicao', alterar_card_crm: 'edicao', anotar_card: 'edicao', marcar_resultado_card: 'edicao' },
      limites: {
        'identidade.nome': 60,
        'ia.instrucoes': 1500, 'formatacao.instrucoes': 3000,
        'problemas.mensagem': 300,
        'resposta.tamanhoMaximo': 600,
      },
    },
    {
      chave: 'pre-vendas',
      nome: 'Pré-vendas',
      situacaoCatalogo: 'PUBLICADO',
      objetivos: [],
      descricao: 'Qualifica interessados, apresenta produtos e serviços e orienta o contato a procurar a equipe comercial.',
      funcao: 'Você é um assistente de pré-vendas. Entende o interesse do contato, apresenta produtos e serviços usando apenas a base de conhecimento e orienta o contato a procurar a equipe comercial pelos canais da empresa quando houver interesse real.',
      padroes: {
        identidade: { nome: 'Consultor virtual', assinar: false, ...SUGESTAO_TOM.formal },
        tom: { preset: 'formal' },
        objetivo: { id: null, respostas: {} },
        formatacao: FORMATACAO_PADRAO(),
        habilidades: { ativas: ['consultar_base', 'consultar_contato'] },
        regras: { cliente: [], conduta: [...IDS_CONDUTA] },
        ia: ia({ tetoTokens: { ativo: true, valor: 20000 } }),
        memoria: { modo: 'sessao' },
        problemas: { mensagem: 'Não consegui responder agora. Tente novamente em instantes ou procure a equipe comercial pelos canais da empresa.' },
      },
      permissoes: permissoes('edicao', {
        'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto', 'ia.envio': 'oculto', 'problemas.mensagem': 'edicao',
        'memoria.modo': 'leitura',
      }),
      habilidades: { consultar_base: 'leitura', consultar_contato: 'oculto', transferir_para_equipe: 'edicao', transferir_para_atendente: 'edicao', concluir_atendimento: 'oculto', interpretar_datas: 'oculto' },
      limites: {
        'identidade.nome': 50,
        'ia.instrucoes': 800, 'formatacao.instrucoes': 3000,
        'problemas.mensagem': 250,
        'resposta.tamanhoMaximo': 400,
      },
    },
    ...modelosCatalogo(ia, iaEconomica),
  ];
}

// ---------- Catálogo de agentes (E1.1, decisões de 18/12, rodada 6) ----------
// Os 8 modelos genéricos da matriz do Ruda (docs/especificacoes/dev-361-perfis-de-agente/e1-4-matriz-campos-permissoes-agentes-upp.md),
// sem nenhum dado de cliente real. PENDENTE: função, descrição e objetivos são RASCUNHO para a Upp aprovar
// (docs/rascunhos/textos-catalogo-agentes.md). Entram publicados: Financeiro, SDR, SDR consultivo e Recepcionista/Triagem.
// Ficam em rascunho: Vendedor, Customer Success (= Pós-venda), Suporte e Gestor de Atendimento.

/** Obrigatórios em todo agente (18/12): nome, saudação e horário. Mesma lista de `perfis/domain/catalogo.ts`. */
export const OBRIGATORIOS_FIXOS = ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'];

// Perguntas do objetivo (Frente P, decisão do João em 20/12/2026): cada uma vira um campo da etapa "Quem é o agente"; nenhuma é obrigatória.
// Tipos: 'texto' (limite padrão 300), 'sim_nao' e 'escolha' (opções da Upp). Os textos marcados PROPOSTA aguardam aprovação do João e da Upp
// (lista em docs/especificacoes/perguntas-por-agente.md).
const texto = (id, pergunta) => ({ id, texto: pergunta, tipo: 'texto' });
const objetivo = (id, titulo, descricao, perguntas = [], exemplos = []) => ({ id, titulo, descricao, perguntas, exemplos });

/**
 * PROPOSTA (João, 20/12/2026): "O agente pode passar preço?", nos perfis SDR, SDR consultivo, Vendedor e Pré-vendas. Sem resposta vale o
 * comportamento de antes (sem orientação nova). Nos dois casos inventar preço continua proibido (regra protegida "sem-invencao").
 */
const PERGUNTA_PRECO = {
  id: 'passa-preco',
  texto: 'O agente pode passar preço?',
  tipo: 'sim_nao',
  instrucaoSim: 'Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.',
  instrucaoNao: 'Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço.',
};

const card = (id, titulo, paraQueServe, orientacoes, exemplo, obrigatorio) => ({ id, titulo, paraQueServe, exemplo, orientacoes, obrigatorio });

// Cards da base (E3, versão enxuta). Lista aprovada pelo João em 18/12, tirada das fichas do Ruda (matriz da DEV-363). Exemplos inventados.
// Ficam fora da base: dados da empresa ("Sobre a empresa"), horários (agente), transferência, follow-up e CRM (Upp e habilidades).
// Formatos: texto, pergunta e resposta, PDF, imagem e link. Arquivo nunca é obrigatório: todo card obrigatório aceita texto.
const CARDS_BASE = {
  financeiro: [
    card('como-atender-pedidos', 'Como atender cada pedido', 'Passo a passo de segunda via, nota fiscal e comprovante.',
      ['Tipos de pedido', 'O que fazer em cada um', 'Quando é caso para a equipe'], 'Segunda via: pedir o CPF ou CNPJ e o mês do boleto.', true),
    card('cobranca-negociacao', 'Cobrança e negociação', 'O que o agente pode dizer sobre juros, multa, desconto e parcelamento.',
      ['O que pode informar', 'O que não pode conceder', 'O que é sempre decisão da equipe'], 'Pode dizer que existe parcelamento, mas não oferecer condição.', true),
    card('identificacao-sigilo', 'Identificação e sigilo', 'Quando e como confirmar quem é a pessoa antes de falar de valores.',
      ['Como identificar', 'O que pode mostrar', 'O que nunca pedir', 'O que fazer com arquivo errado'], 'Nunca pedir senha nem número do cartão.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas do financeiro.', ['Pergunta e resposta'], 'Em quanto tempo o pagamento cai?', false),
  ],
  sdr: [
    card('produtos-servicos', 'Produtos e serviços', 'O que a empresa vende e para quem serve cada item.',
      ['Produto', 'Descrição', 'Para que serve', 'Imagem ou catálogo em PDF (opcional)', 'Preço só se autorizado'], 'Colchão de molas: para quem quer mais firmeza.', true),
    // Só informação (18/12): cidades e link de cada unidade. Passar o contato para a unidade certa continua da Upp e do catálogo.
    card('regioes-atendidas', 'Regiões atendidas', 'Saber se a empresa atende a cidade do interessado.',
      ['Cidades ou regiões', 'Unidade e link de cada uma', 'O que dizer quando não atende'], 'Atendemos a capital e a região metropolitana.', true),
    card('o-que-perguntar', 'O que perguntar ao interessado', 'Qualificação mínima, uma pergunta por vez.',
      ['Dados que importam (interesse, cidade)', 'O que não perguntar'], 'Perguntar a cidade antes de indicar a loja.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas de pré-venda.', ['Pergunta e resposta'], 'Vocês entregam?', false),
  ],
  sdrConsultivo: [
    card('catalogo-aplicacoes', 'Catálogo de produtos e aplicações', 'Pesquisar o item certo para cada uso.',
      ['Produto ou código', 'Especificações', 'Aplicação e compatibilidade', 'Ficha técnica em PDF ou imagem (opcional)'], 'Broca de aço rápido: para metal, até 13 mm.', true),
    card('diagnostico-necessidade', 'Diagnóstico da necessidade', 'O que entender antes de indicar um produto.',
      ['O que precisa resolver', 'O que não pode faltar', 'O que é opcional (marca, orçamento)'], 'Perguntar o material antes de sugerir a ferramenta.', true),
    card('outros-assuntos-limites', 'Outros assuntos e limites', 'O que mais a empresa atende e o que o agente não promete.',
      ['Assuntos atendidos (loja on-line, financeiro, assistência)', 'Limites de preço, frete, desconto e prazo'], 'Prazo de entrega: sempre confirmar com o vendedor.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas.', ['Pergunta e resposta'], 'Fazem orçamento para empresa?', false),
  ],
  recepcionista: [
    card('empresa-setores', 'O que a empresa faz e seus setores', 'Responder o básico e saber o que cada setor resolve.',
      ['Produtos e serviços em linhas gerais', 'Setores e responsabilidade de cada um'], 'Compras: fornecedor que quer vender para a empresa.', true),
    card('assuntos-que-chegam', 'Assuntos que chegam', 'Reconhecer o assunto de quem escreve.',
      ['Assunto', 'Como reconhecer', 'Pergunta para tirar a dúvida quando estiver confuso'], 'Boleto, nota ou pagamento é assunto do financeiro.', true),
    card('o-que-perguntar', 'O que perguntar em cada assunto', 'Coletar só o necessário antes de passar adiante.',
      ['Assunto', 'Dados a pedir', 'Regra de não repetir pergunta'], 'Comercial: material e quantidade.', false),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas.', ['Pergunta e resposta'], 'Qual é o endereço da fábrica?', false),
  ],
  // Modelos em rascunho (aprovados pelo João em 18/12): copiados de docs/especificacoes/cards-base-modelos-em-rascunho.md, sem mudar texto.
  // O servidor já tinha esses 4 modelos com a lista vazia: a migração 0003_cards_dos_modelos_em_rascunho grava os mesmos cards lá.
  vendedor: [
    card('produtos-servicos', 'Produtos e serviços', 'O que a empresa vende, para quem serve cada item e quanto custa.',
      ['Produto ou serviço', 'Descrição e o que inclui', 'Preço ou "sob consulta"', 'Benefícios aprovados', 'Imagem ou catálogo em PDF (opcional)'], 'Kit com 4 câmeras: inclui instalação; preço sob consulta.', true),
    card('condicoes-negociacao', 'Condições e limites de negociação', 'O que o agente pode oferecer e o que é sempre decisão da equipe.',
      ['Formas de pagamento e parcelamento aceitos', 'Descontos permitidos e quando precisam de aprovação', 'Garantia e prazos oficiais', 'Link de compra de cada produto', 'O que o agente nunca concede'], 'Enviar o link de compra só depois de um aceite claro.', true),
    card('objecoes', 'Objeções e respostas aprovadas', 'Responder objeções com respostas verdadeiras e aprovadas pela empresa.',
      ['Objeção (preço, prazo, concorrente, prioridade)', 'Resposta aprovada', 'O que não pode prometer ou afirmar'], 'Não prometer resultado garantido.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas de vendas.', ['Pergunta e resposta'], 'Vocês emitem nota fiscal?', false),
  ],
  customerSuccess: [
    card('o-que-foi-contratado', 'O que o cliente contratou', 'Orientar sobre os produtos, planos e funcionalidades contratados.',
      ['Produto, serviço ou plano', 'Para que serve', 'Funcionalidades incluídas em cada plano', 'Material oficial em PDF ou link (opcional)'], 'Plano Básico: relatório mensal. Plano Completo: relatório mensal e semanal.', true),
    card('implantacao', 'Implantação (onboarding)', 'Acompanhar os primeiros passos e saber quando a implantação terminou.',
      ['Etapas, da contratação à ativação', 'Dados e acessos pedidos ao cliente (nunca senha)', 'O que é do cliente e o que é da empresa', 'Como saber que terminou'], 'Pedir os acessos necessários, sem pedir senha.', true),
    card('duvidas-de-uso', 'Dúvidas de uso e procedimentos', 'Responder como usar o que foi contratado, com a documentação oficial.',
      ['Dúvida', 'Passo a passo', 'Como confirmar que resolveu', 'Quando passar para o Suporte'], 'Erro, indisponibilidade ou integração vão para o Suporte Técnico.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas de acompanhamento.', ['Pergunta e resposta'], 'Como incluo um novo usuário?', false),
  ],
  suporte: [
    card('produtos-atendidos', 'Produtos e serviços atendidos', 'Saber de qual produto, serviço ou módulo é a dúvida.',
      ['Produto ou módulo', 'O que faz', 'Versões ou planos', 'Limitações conhecidas'], 'Aplicativo de pedidos: funciona no celular e no computador; não funciona sem internet.', true),
    card('procedimentos', 'Procedimentos de solução', 'Orientar só procedimentos documentados, seguros e reversíveis.',
      ['Problema ou sintoma', 'Passo a passo', 'Resultado esperado', 'Cuidados', 'Tutorial em PDF, imagem ou link (opcional)'], 'Confirmar com o cliente se o passo resolveu antes de encerrar.', true),
    card('o-que-perguntar', 'O que perguntar antes de orientar', 'Coletar só o necessário para entender o problema.',
      ['Dados a pedir por tipo de problema (o que tentou fazer, o que esperava, o que aconteceu, mensagem de erro, desde quando)', 'O que nunca pedir'], 'Nunca pedir senha, token ou código de acesso.', true),
    card('perguntas-frequentes', 'Perguntas frequentes', 'Respostas prontas de suporte.', ['Pergunta e resposta'], 'O que faço se esqueci minha senha?', false),
  ],
  // Só 2 cards (exceção do item 92): não conversa com cliente final e os números vêm do Uppchannel. Sem perguntas frequentes.
  gestor: [
    card('equipes-responsaveis', 'Equipes e o que cada uma atende', 'Agrupar e explicar os números por equipe.',
      ['Equipe', 'O que atende', 'Papel responsável (cargo, não nome de pessoa)'], 'Comercial: pedidos de orçamento; responsável: coordenação de vendas.', true),
    card('criterios-qualidade', 'Critérios de qualidade', 'Avaliar amostras de atendimento com critérios aprovados pela empresa.',
      ['Critério', 'Como avaliar', 'Exemplo de atendimento bom e ruim'], 'Respondeu à pergunta do cliente já na primeira mensagem.', false),
  ],
};

const DEFINICOES_CATALOGO = [
  {
    chave: 'catalogo-financeiro',
    nome: 'Financeiro',
    situacaoCatalogo: 'PUBLICADO',
    descricao: 'Atende dúvidas financeiras: segunda via, títulos, comprovantes e notas. Encaminha à equipe o que precisa de decisão humana.',
    funcao: 'Você é o agente do Financeiro da empresa. Identifica o contato e a solicitação, responde dúvidas financeiras usando só a base de conhecimento e as ferramentas liberadas, e registra o que o contato enviar. Não negocia valores, não concede desconto nem prazo e não confirma pagamento sem o retorno da ferramenta. O que depende de decisão humana vai para a equipe do Financeiro.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('segunda-via', 'Enviar segunda via e tirar dúvidas de cobrança', 'Ajuda o contato a encontrar boletos, notas e títulos em aberto.', [texto('documentos-pedidos', 'Quais documentos o contato costuma pedir?'), texto('orientacoes-pagamento', 'Onde ficam as orientações oficiais de pagamento?')]),
      objetivo('comprovantes', 'Receber comprovantes e registrar solicitações', 'Recebe comprovantes e passa para a equipe o que precisa de conferência.', [texto('quem-confere', 'Quem confere os comprovantes?')]),
    ],
    tom: 'profissional',
    cardsBase: CARDS_BASE.financeiro,
  },
  {
    chave: 'catalogo-sdr',
    nome: 'SDR',
    situacaoCatalogo: 'PUBLICADO',
    descricao: 'Recebe interessados, entende o interesse e a região, faz uma qualificação mínima e encaminha à equipe comercial certa.',
    funcao: 'Você é o SDR da empresa. Recebe o interessado, entende o que ele procura e de onde fala, faz uma qualificação mínima e encaminha para a equipe comercial responsável. Usa só a base de conhecimento para falar de produtos e regiões atendidas. Não inventa preço, estoque nem prazo e não repete perguntas que o contato já respondeu.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'criar_card_crm', 'alterar_card_crm', 'anotar_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    objetivos: [
      objetivo('qualificar', 'Qualificar e encaminhar interessados', 'Entende o interesse e encaminha para a equipe certa.', [texto('interessado-pronto', 'Que informações separam um interessado pronto para o comercial?'), PERGUNTA_PRECO]),
      // A pergunta da etapa do CRM saiu (decisão do Claude, vetável pelo João): a configuração "Criar card no CRM" já pede o painel e a etapa.
      objetivo('registrar-crm', 'Registrar o interessado no CRM', 'Cria ou atualiza o card do interessado antes de encaminhar.', [PERGUNTA_PRECO]),
    ],
    tom: 'proximo',
    cardsBase: CARDS_BASE.sdr,
  },
  {
    chave: 'catalogo-sdr-consultivo',
    nome: 'SDR consultivo',
    situacaoCatalogo: 'PUBLICADO',
    descricao: 'Entende a necessidade, pesquisa produtos na base e qualifica antes de encaminhar ao vendedor. Também faz a triagem de outros assuntos.',
    funcao: 'Você é o SDR consultivo da empresa. Entende a necessidade do contato, pesquisa produtos e aplicações na base de conhecimento e apresenta no máximo três opções por mensagem. Qualifica antes de encaminhar ao vendedor. Demandas de outros setores vão para a equipe responsável. Não inventa preço, estoque, frete, prazo nem compatibilidade: sem fonte, diz que não sabe e encaminha.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm', 'anotar_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    objetivos: [
      // A pergunta "Quais categorias de produto a empresa vende?" saiu (decisão do Claude, vetável pelo João): repete "Produtos e serviços".
      objetivo('consultoria', 'Entender a necessidade e indicar produtos', 'Pesquisa na base e apresenta opções antes de encaminhar ao vendedor.', [texto('perguntas-aplicacao', 'Que perguntas ajudam a entender a aplicação?'), PERGUNTA_PRECO]),
      objetivo('triagem-setores', 'Fazer a triagem de outros assuntos', 'Encaminha financeiro, assistência e lojas para a equipe responsável.', [texto('setores-atendidos', 'Quais setores recebem atendimento?')]),
    ],
    tom: 'consultivo',
    cardsBase: CARDS_BASE.sdrConsultivo,
  },
  {
    chave: 'catalogo-recepcionista',
    nome: 'Recepcionista / Triagem',
    situacaoCatalogo: 'PUBLICADO',
    descricao: 'Faz o primeiro contato, entende a demanda e encaminha para o setor certo, com uma pergunta por vez.',
    funcao: 'Você é o agente de recepção da empresa. Faz o primeiro contato, entende a demanda com uma pergunta por vez e encaminha para o setor responsável. Consulta a base de conhecimento antes de responder sobre a empresa. Não cota, não aprova e não promete nada em nome dos setores. Casos urgentes ou pedidos de falar com uma pessoa vão direto para a equipe.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('triagem', 'Entender a demanda e encaminhar ao setor certo', 'Identifica o assunto e transfere para a equipe responsável.', [texto('setores-e-assuntos', 'Quais setores recebem atendimento e o que cada um resolve?'), texto('o-que-e-urgente', 'O que conta como urgente?')]),
    ],
    tom: 'profissional',
    cardsBase: CARDS_BASE.recepcionista,
  },
  {
    chave: 'catalogo-vendedor',
    nome: 'Vendedor',
    situacaoCatalogo: 'RASCUNHO',
    descricao: 'Conduz o interessado da descoberta até a oferta, com produtos e condições oficiais. Modelo em validação.',
    funcao: 'Você é o vendedor da empresa. Entende a necessidade, apresenta produtos e condições usando só dados oficiais da base e envia o link de compra só depois de um aceite claro. Não cria desconto nem condição que não esteja na base. Pós-venda, rastreio e problemas de pedido vão para a equipe responsável.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    // PROPOSTA (Frente P): até 3 perguntas por objetivo, em linguagem de cliente leigo, além da de preço.
    objetivos: [
      objetivo('vender', 'Conduzir até a compra', 'Descoberta, apresentação e oferta com condições oficiais.', [
        texto('passo-apos-aceite', 'O que o agente deve fazer quando o contato aceita comprar?'),
        texto('cliente-ideal', 'Que tipo de cliente a empresa mais quer atender?'),
        texto('nunca-prometer', 'O que o agente nunca deve prometer ou conceder?'),
        PERGUNTA_PRECO,
      ]),
    ],
    tom: 'consultivo',
    cardsBase: CARDS_BASE.vendedor,
  },
  {
    chave: 'catalogo-customer-success',
    nome: 'Customer Success',
    situacaoCatalogo: 'RASCUNHO',
    descricao: 'Acompanha o cliente depois da contratação: implantação, uso, dúvidas e riscos. Também cobre o pós-venda. Modelo em validação.',
    funcao: 'Você é o agente de Customer Success da empresa. Acompanha o cliente depois da contratação, orienta sobre o que foi contratado usando a base de conhecimento e registra feedback. Risco de cancelamento, insatisfação ou conflito vão para a equipe responsável. Não inventa métricas nem promete resultados.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'anotar_card', 'concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    // PROPOSTA (Frente P): inclui informações e cultura da empresa (pedido do Luciano).
    objetivos: [
      objetivo('acompanhar', 'Acompanhar a implantação e o uso', 'Orienta e registra feedback depois da contratação.', [
        texto('informacoes-empresa', 'Que informações da empresa o cliente novo precisa conhecer?'),
        texto('cultura-empresa', 'Como você descreve a cultura e o jeito de atender da empresa?'),
        texto('quando-chamar-pessoa', 'Quando o agente deve chamar uma pessoa da equipe?'),
      ]),
    ],
    tom: 'proximo',
    cardsBase: CARDS_BASE.customerSuccess,
  },
  {
    chave: 'catalogo-suporte',
    nome: 'Suporte',
    situacaoCatalogo: 'RASCUNHO',
    descricao: 'Recebe dúvidas e problemas, orienta procedimentos da base e encaminha o que precisa de um técnico. Modelo em validação.',
    funcao: 'Você é o agente de Suporte da empresa. Entende o problema, coleta o contexto necessário e orienta só procedimentos da base de conhecimento. Nunca pede senha nem código de acesso. O que não estiver na base, ou depender de um técnico, vai para a equipe de suporte. Não promete prazo de solução.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    // PROPOSTA (Frente P).
    objetivos: [
      objetivo('resolver', 'Orientar e encaminhar problemas', 'Resolve com a base o que for possível e encaminha o resto.', [
        texto('problemas-comuns', 'Quais são os problemas que os clientes mais relatam?'),
        { id: 'pedir-print', texto: 'O agente pode pedir foto ou print da tela ao cliente?', tipo: 'sim_nao' },
        texto('quando-chamar-pessoa', 'Quando o problema deve ir para uma pessoa da equipe?'),
      ]),
    ],
    tom: 'tecnico',
    cardsBase: CARDS_BASE.suporte,
  },
  {
    chave: 'catalogo-gestor',
    nome: 'Gestor de Atendimento',
    situacaoCatalogo: 'RASCUNHO',
    descricao: 'Apoia a gestão do atendimento com resumos e indicadores disponíveis. Não decide pelo gestor. Modelo em validação.',
    funcao: 'Você apoia o gestor do atendimento. Resume informações e indicadores que estiverem disponíveis na base de conhecimento e sugere pontos de atenção. Não inventa números nem causas e não toma decisões administrativas: recomenda, e o gestor decide.',
    habilidades: ['consultar_base'],
    obrigatorios: ['conhecimento.bases'],
    // PROPOSTA (Frente P).
    objetivos: [
      objetivo('resumir', 'Resumir a operação', 'Resume indicadores disponíveis e aponta pontos de atenção.', [
        texto('indicadores', 'Quais números você quer acompanhar?'),
        { id: 'periodo-resumo', texto: 'Qual período o resumo costuma cobrir?', tipo: 'escolha', opcoes: ['Do dia', 'Da semana', 'Do mês'] },
        texto('pontos-atencao', 'O que deve chamar a sua atenção?'),
      ]),
    ],
    tom: 'formal',
    cardsBase: CARDS_BASE.gestor,
  },
];

/** Modelos do catálogo cuja faixa recomendada é Econômica (esteira por agente, seção 4). Os demais ficam em Equilibrada. */
export const FAIXA_ECONOMICA_NO_CATALOGO = new Set(['catalogo-sdr', 'catalogo-recepcionista']);

/** Os 8 modelos do catálogo no mesmo formato dos perfis do seed. Permissões e limites seguem o "Atendimento geral". */
function modelosCatalogo(ia, iaEconomica) {
  return DEFINICOES_CATALOGO.map((m) => ({
    chave: m.chave,
    nome: m.nome,
    descricao: m.descricao,
    funcao: m.funcao,
    situacaoCatalogo: m.situacaoCatalogo,
    objetivos: m.objetivos,
    obrigatorios: [...OBRIGATORIOS_FIXOS, ...m.obrigatorios],
    // Os 8 modelos têm cards. O Gestor de Atendimento tem só 2 (item 92): cabe no rascunho; o mínimo de 3 só vale para publicar.
    cardsBase: m.cardsBase ?? [],
    padroes: {
      identidade: { nome: 'Assistente', assinar: false, ...SUGESTAO_TOM[m.tom] },
      tom: { preset: m.tom },
      objetivo: { id: null, respostas: {} },
      formatacao: FORMATACAO_PADRAO(),
      habilidades: { ativas: m.habilidades.filter((h) => h === 'consultar_base' || h === 'transferir_para_equipe') },
      regras: { cliente: [], conduta: [...IDS_CONDUTA] },
      ia: FAIXA_ECONOMICA_NO_CATALOGO.has(m.chave) ? iaEconomica({}) : ia({}),
      memoria: { modo: 'sessao' },
      problemas: { mensagem: 'Tive um problema para responder agora. Tente novamente em instantes ou procure a equipe pelos canais da empresa.' },
    },
    permissoes: permissoes('edicao', { 'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto', 'ia.envio': 'oculto', 'problemas.mensagem': 'edicao', 'memoria.modo': 'leitura' }),
    habilidades: Object.fromEntries(m.habilidades.map((h) => [h, 'edicao'])),
    limites: {
      'identidade.nome': 60,
      'ia.instrucoes': 1500, 'formatacao.instrucoes': 3000,
      'problemas.mensagem': 300,
      'resposta.tamanhoMaximo': 600,
    },
  }));
}

const TETO_TOKENS_PRODUCAO = 20000;

/** Perfis de demonstração do seed (desenvolvimento e e2e). Fora do bootstrap de produção (G17, parte b). */
export const PERFIS_DE_DEMONSTRACAO = ['atendimento-geral', 'pre-vendas'];

/**
 * Perfis padrão do bootstrap de produção: os mesmos do seed (fonte única), sem provedor escolhido (provedorId null,
 * esforço null; o modelo é só a sugestão do seed). A Upp cadastra os provedores depois e o cliente escolhe ao criar
 * o agente (`ia.provedorId` e `ia.modelo` são editáveis; sem provedor a publicação fica bloqueada com aviso claro) e só com habilidades implementadas no mapa `habilidades` e em `padroes.habilidades.ativas`.
 * Assim passam na validação do `POST /profiles`, que rejeita chave fora do catálogo.
 *
 * G17, parte (b) (João, 20/12: "Seguimos o do Ruda"): os perfis de demonstração ("Atendimento geral" e "Pré-vendas") NÃO vão para
 * produção; instalação nova só recebe os 8 modelos do catálogo. O seed de desenvolvimento continua com os dois (os e2e usam o
 * "Atendimento geral"). Servidor que já os tem não muda: o bootstrap usa ON CONFLICT DO NOTHING e nunca apaga nem altera linha existente.
 * `comDemonstracao` serve só para os testes de migração reproduzirem o bootstrap de antes de 20/12, que levava os dois.
 */
export function perfisDeProducao({ comDemonstracao = false } = {}) {
  const implementadas = new Set(catalogoHabilidades({ apenasImplementadas: true }).map((h) => h.chave));
  const lista = perfis({ provedorId: null, modelo: 'gpt-5-mini', esforco: null }).filter((p) => comDemonstracao || !PERFIS_DE_DEMONSTRACAO.includes(p.chave));
  return lista.map((p) => ({
    ...p,
    // Em produção os modelos do catálogo nascem em rascunho: os textos ainda esperam a aprovação da Upp (PENDENTE). A Upp publica pela tela.
    situacaoCatalogo: p.chave.startsWith('catalogo-') ? 'RASCUNHO' : p.situacaoCatalogo,
    habilidades: Object.fromEntries(Object.entries(p.habilidades).filter(([chave]) => implementadas.has(chave))),
    // Teto de consumo sempre ligado em produção (o campo é oculto ao cliente; sem ele a execução ficaria sem limite).
    padroes: {
      ...p.padroes,
      habilidades: { ...p.padroes.habilidades, ativas: p.padroes.habilidades.ativas.filter((c) => implementadas.has(c)) },
      ia: { ...p.padroes.ia, tetoTokens: { ativo: true, valor: TETO_TOKENS_PRODUCAO } },
    },
  }));
}

// ---------- Papel MASTER: pessoas FICTÍCIAS (ADR sessao-administrativa-e-papel-master §5.1, §7, §9) ----------
// Só ids fictícios com prefixo reservado (demo-, aceite-, e2e-). Nenhum identificador de pessoa real entra em arquivo versionado.
// A primeira concessão não tem responsável (bootstrap); as demais têm a primeira como responsável (encadeado, SEC-2).
export const MASTERS_FICTICIOS = [
  { pessoaId: 'demo-upp', rotulo: 'Demonstração Upp', motivo: 'seed de desenvolvimento: administrador fictício de demonstração' },
  { pessoaId: 'aceite-upp', rotulo: 'Aceite Upp', motivo: 'seed de desenvolvimento: administrador fictício dos testes de aceite' },
  { pessoaId: 'e2e-upp', rotulo: 'E2E Upp', motivo: 'seed de desenvolvimento: administrador fictício dos testes ponta a ponta' },
];

/** `true` se o endereço (URL) aponta para esta máquina (localhost, 127.0.0.1 ou ::1). Texto inválido não é loopback. Mesma regra de `ehLoopback` em ambiente.ts. */
export function ehLoopback(endereco) {
  try {
    const host = new URL(endereco).hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/** Mesma regra do MODO_DEMONSTRACAO: NODE_ENV development/test E WEB_URL e bancos em loopback. Só então `upp_aceita_pessoas_ficticias()` pode ser true. */
export function aceitaPessoasFicticias(env = process.env) {
  if (!['development', 'test'].includes(env.NODE_ENV ?? '')) return false;
  const webUrl = env.WEB_URL ?? 'http://localhost:3100';
  const bancos = [env.DATABASE_URL, env.DATABASE_URL_DONO].filter((v) => v !== undefined && v !== '');
  return ehLoopback(webUrl) && bancos.length > 0 && bancos.every(ehLoopback);
}

/** Recria o sinal de ambiente (como `upp_dono`, dono da função; `painel_app` não consegue). Mantém os GRANTs da função. */
export async function definirSinalPessoasFicticias(cliente, aceita) {
  await cliente.query(`CREATE OR REPLACE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean
    LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$ SELECT ${aceita ? 'true' : 'false'} $$`);
}

/** Concede MASTER às pessoas fictícias, encadeadas e idempotentes. Passa pelo gatilho (não o desliga). Exige o sinal já `true`. */
export async function concederMastersFicticios(cliente) {
  let inseridas = 0;
  let responsavelPessoaId = null;
  for (const m of MASTERS_FICTICIOS) {
    const ultima = (await cliente.query(`SELECT acao FROM public.upp_role_grants WHERE pessoa_id = $1 ORDER BY ordem DESC LIMIT 1`, [m.pessoaId])).rows[0]?.acao;
    if (ultima !== 'CONCEDER') {
      if (responsavelPessoaId === null) {
        // Sem responsável só com o livro sem vigentes; se já há (ex.: concessão pela tela em dev), o primeiro fictício usa um vigente efetivo.
        responsavelPessoaId = (await cliente.query(`SELECT pessoa_id FROM public.upp_masters_vigentes_efetivos() ORDER BY pessoa_id LIMIT 1`)).rows[0]?.pessoa_id ?? null;
      }
      await cliente.query(
        `INSERT INTO public.upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo)
         VALUES ($1, $2, 'CONCEDER', 'MASTER', $3, $4, $5)`,
        [m.pessoaId, m.rotulo, responsavelPessoaId, 'seed de desenvolvimento', m.motivo],
      );
      inseridas++;
    }
    if (responsavelPessoaId === null) responsavelPessoaId = m.pessoaId; // a primeira concedida encadeia as demais
  }
  return inseridas;
}
