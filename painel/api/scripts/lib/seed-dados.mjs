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
  // Só do Gestor de Relatórios (GA-1). No fim da lista: a `ordem` das outras não muda no servidor. Nome, descrição e ordem são os da migração 0012.
  { chave: 'ler_atividade_agentes', nome: 'Ler o que os agentes de IA fizeram', descricao: 'Conversas atendidas, transferências, atendimentos concluídos, cards no CRM e uso de IA de cada agente.', tipo: 'leitura', fase: 1, implementada: true },
  // Só dos dois Gestores (PR D4). Nome, descrição [PROPOSTA] e ordem são os da migração 0021.
  { chave: 'ler_numeros_atendimento', nome: 'Ler os números do atendimento', descricao: 'Lê os números do atendimento que o painel copia do Uppchannel de tempos em tempos: abertos, esperando, parados, volume, concluídos e tempos, por equipe e canal.', tipo: 'leitura', fase: 1, implementada: true },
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
  // Os dois Gestores: a mesma em todos os tons (aprovada pelo João em 22/12, 00h04; a migração 0023 leva ao servidor).
  gestor: { saudacao: 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?', encerramento: '' },
  tecnico: { saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Descreva sua dúvida com detalhes e eu explico passo a passo.', encerramento: 'Espero ter explicado tudo com clareza. Se algum passo ficar com dúvida, é só chamar.' },
};

export const CAMPOS_PERMISSAO = [
  'identidade.nome', 'identidade.assinar', 'identidade.saudacao', 'identidade.encerramento',
  'tom.preset',
  'objetivo.id', 'objetivo.respostas',
  'formatacao.modelo', 'formatacao.instrucoes', 'formatacao.limiteTokens',
  'habilidades.ativas', 'regras.cliente', 'regras.conduta', 'regras.temasEvitar', 'regras.informacoesMencionar',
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
        regras: { cliente: [], conduta: [...IDS_CONDUTA], temasEvitar: [], informacoesMencionar: [] },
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
        regras: { cliente: [], conduta: [...IDS_CONDUTA], temasEvitar: [], informacoesMencionar: [] },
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

// ---------- Catálogo de agentes (E1.1, decisões de 18/12, rodada 6; esteira por agente do Ruda, 20/12) ----------
// Os 8 modelos genéricos da matriz do Ruda (docs/especificacoes/dev-361-perfis-de-agente/e1-4-matriz-campos-permissoes-agentes-upp.md) e o
// Gestor de Relatórios (ficha 009), sem nenhum dado de cliente real. Perguntas, cards e avisos seguem a esteira por agente
// (docs/especificacoes/dev-361-perfis-de-agente/esteira-por-agente.md). Entram publicados: Financeiro, SDR, Recepcionista / Triagem,
// Vendedor, Customer Success, Suporte, Gestor de Atendimento e Gestor de Relatórios. Fica em rascunho: SDR consultivo (decisão do Ruda, 21/12).

/** Obrigatórios em todo agente (18/12): nome, saudação e horário. Mesma lista de `perfis/domain/catalogo.ts`. */
export const OBRIGATORIOS_FIXOS = ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'];

// Perguntas do objetivo (Frente P, 20/12; esteira por agente, 21/12): cada uma vira um campo da etapa do objetivo (passo 2, G4).
// Tipos: 'texto' (limite padrão 300), 'sim_nao', 'escolha' (uma opção), 'multipla' (várias opções, até `maximo`) e 'link' (só http(s)).
// Opções (21/12): cada uma tem id estável (`op-1`, `op-2`... pela posição) e texto; a resposta do agente guarda o id. Opção nova entra no
// FIM da lista, para os ids das que já existem não mudarem. `PERMITE_OUTRO`: a pergunta de várias opções aceita "Outro (texto, até 60)".
// `obrigatoria`: sem resposta, o agente não publica e a criação não passa da etapa. `aviso`: o risco de deixar a opcional vazia, mostrado
// no aviso "Estou ciente" (não vai ao prompt).
const texto = (id, pergunta, extra = {}) => ({ id, texto: pergunta, tipo: 'texto', ...extra });
const simNao = (id, pergunta, extra = {}) => ({ id, texto: pergunta, tipo: 'sim_nao', ...extra });
const opcoesComId = (textos) => textos.map((t, i) => ({ id: `op-${i + 1}`, texto: t }));
const escolha = (id, pergunta, opcoes, extra = {}) => ({ id, texto: pergunta, tipo: 'escolha', opcoes: opcoesComId(opcoes), ...extra });
const multipla = (id, pergunta, opcoes, maximo, extra = {}) => ({ id, texto: pergunta, tipo: 'multipla', opcoes: opcoesComId(opcoes), maximo, ...extra });
const link = (id, pergunta, extra = {}) => ({ id, texto: pergunta, tipo: 'link', ...extra });
const OBRIGATORIA = { obrigatoria: true };
const PERMITE_OUTRO = { permiteOutro: true };
// `exige` (PR T2, "obrigatório se"): o que o objetivo exige do agente para publicar (`conhecimento.bases`, `empresa.site` ou `habilidade:<chave>`),
// cada um com a sua condição (`se`: a resposta de uma pergunta do objetivo). `obrigatorioSe` (em pergunta e card): obrigatório quando a condição vale.
/**
 * Exemplos de cada objetivo (lista "Exemplos:" da etapa do objetivo). Aprovados pelo João em 21/12 (23h53); a migração 0022 leva os mesmos ao servidor.
 * São ajuda de tela: não entram no prompt. Gestor de Atendimento e relatórios da equipe ficam sem, até a coleta dos números do atendimento.
 */
const EXEMPLOS_DO_OBJETIVO = {
  qualificar: ['Descobrir o que a pessoa procura e para quando precisa.', 'Passar o interessado para vendas com um resumo da conversa.'],
  'registrar-crm': ['Registrar no CRM o interesse e o prazo da pessoa.', 'Encaminhar para vendas com o card já criado.'],
  vender: ['Entender a necessidade antes de indicar um produto.', 'Explicar as condições oficiais e o próximo passo da compra.'],
  triagem: ['Pedido de segunda via de boleto: encaminhar para o financeiro.', 'Problema com um produto comprado: encaminhar para o suporte.'],
  'segunda-via': ['Reunir os dados de quem pede a segunda via do boleto e passar para a equipe.', 'Receber um comprovante e encaminhar para conferência.'],
  resolver: ['Orientar passo a passo um cliente que não consegue acessar o sistema.', 'Chamar um técnico quando os passos não resolverem.'],
  acompanhar: ['Tirar dúvidas de um cliente que acabou de contratar.', 'Registrar uma sugestão ou reclamação e avisar a equipe.'],
  'relatorio-agentes': ['Quantas conversas cada agente atendeu neste mês?', 'Qual agente mais transferiu para a equipe?'],
};
const objetivo = (id, titulo, descricao, perguntas = [], exemplos = EXEMPLOS_DO_OBJETIVO[id] ?? [], exige = []) => ({ id, titulo, descricao, perguntas, exemplos, ...(exige.length > 0 ? { exige } : {}) });
const SE_SITE_DO_SDR = { campo: 'empresa.site', se: { pergunta: 'fora-da-area', resposta: 'op-2' } };

/**
 * "O agente pode passar preço?" (João, 20/12). Obrigatória no SDR e no Vendedor (esteira). Nos dois casos inventar preço continua proibido
 * (regra protegida "sem-invencao").
 */
const perguntaPreco = (pergunta, extra = {}) => ({
  id: 'passa-preco',
  texto: pergunta,
  tipo: 'sim_nao',
  instrucaoSim: 'Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.',
  instrucaoNao: 'Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço.',
  ...extra,
});

/** "Em quanto tempo a equipe dá retorno?" (opcional, com aviso): Recepcionista, Financeiro, Suporte e Customer Success. */
const perguntaPrazo = (pergunta, ajuda = 'ele') => texto('prazo-retorno', pergunta, {
  limite: 60,
  aviso: `Sem isso, ${ajuda} não consegue dizer quando a pessoa terá resposta, e ela tende a mandar mensagem de novo.`,
});

const card = (id, titulo, paraQueServe, orientacoes, exemplo, obrigatorio, obrigatorioSe) => ({ id, titulo, paraQueServe, exemplo, orientacoes, obrigatorio, ...(obrigatorioSe ? { obrigatorioSe } : {}) });

// Cards da base (E3). Lista da esteira por agente (21/12), no limite do catálogo: até 4 cards, pelo menos 3 para publicar e ao menos 1
// obrigatório. Exemplos inventados. Ficam fora da base: dados da empresa ("Sobre a empresa"), horários (agente), transferência e CRM.
// Formatos: texto, pergunta e resposta, PDF, imagem e link. Arquivo nunca é obrigatório: todo card obrigatório aceita texto.
// Card "obrigatório se" da esteira (PR T2): Financeiro (juros) e Customer Success (implantação) dependem de uma resposta; no Gestor de
// Relatórios, do objetivo escolhido. O card entra com `obrigatorio: false` e a condição (`obrigatorioSe`).
const FAQ_CARD = (paraQueServe, exemplo) => card('perguntas-frequentes', 'Perguntas frequentes', paraQueServe, ['Pergunta e resposta'], exemplo, false);
const CARDS_BASE = {
  financeiro: [
    card('como-atender-pedidos', 'Como atender cada pedido', 'O passo a passo de cada pedido.',
      ['Como o cliente consegue a segunda via e a nota', 'Formas de pagamento', 'O que fazer com o comprovante', 'Quando é caso para a equipe'], 'Segunda via: pedir o CPF ou CNPJ e o mês do boleto.', true),
    card('cobranca-negociacao', 'Regras de juros, multa e parcelamento', 'O texto exato que o agente pode repetir ao cliente.',
      ['As regras, como devem ser ditas', 'O que é sempre decisão da equipe'], 'Após o vencimento, multa de 2% e juros de 1% ao mês.', false, { pergunta: 'juros-parcelamento', resposta: true }),
    FAQ_CARD('Respostas prontas para o que mais perguntam.', 'Em quanto tempo o pagamento cai?'),
  ],
  sdr: [
    card('produtos-servicos', 'Produtos e serviços', 'O que vocês vendem e para quem serve cada item.',
      ['Produto', 'Para que serve e para quem', 'Foto ou catálogo em PDF (opcional)', 'Preço (só se o agente pode passar preço)'], 'Colchão de molas: para quem quer mais firmeza.', true),
    // Só informação (18/12): cidades e link de cada unidade. Passar o contato para a unidade certa continua da Upp e do catálogo.
    card('regioes-atendidas', 'Regiões atendidas', 'Onde vocês atendem e quem cuida de cada região.',
      ['Cidades ou regiões', 'Unidade ou vendedor de cada uma', 'O que dizer a quem é de fora'], 'Atendemos a capital e a região metropolitana.', true),
    FAQ_CARD('Respostas prontas para o que mais perguntam.', 'Vocês entregam no sábado?'),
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
  vendedor: [
    card('produtos-servicos', 'Produtos e serviços', 'O que vocês vendem.',
      ['Produto ou serviço', 'Para quem serve', 'Preço (se o agente pode passar preço)', 'Link de compra de cada produto (se o cliente compra pelo link)', 'Fotos (opcional)'], 'Kit com 4 câmeras: inclui instalação; preço sob consulta.', true),
    card('condicoes-negociacao', 'Condições de compra', 'Como o cliente paga e recebe.',
      ['Pagamento e parcelamento', 'Frete e prazo', 'Garantia e troca', 'Descontos permitidos (se pode oferecer desconto)'], 'Parcelamos em até 10x sem juros no cartão.', true),
    // Depoimentos (opcional na esteira) entram aqui: o catálogo aceita até 4 cards.
    card('objecoes', 'Objeções e respostas', 'O que os clientes dizem para não comprar e como vocês respondem.',
      ['Objeção e resposta aprovada', 'Depoimentos de clientes, com autorização (opcional)', 'O que não pode prometer ou afirmar'], '"Tá caro": parcelamos em 10x sem juros.', false),
    FAQ_CARD('Respostas prontas para o que mais perguntam.', 'Vocês emitem nota fiscal?'),
  ],
  customerSuccess: [
    card('o-que-foi-contratado', 'O que o cliente contratou', 'Os produtos, planos e o que cada um inclui.',
      ['Produto ou plano', 'Para que serve', 'O que está incluído', 'Material oficial em PDF ou link (opcional)'], 'Plano Básico: relatório mensal. Plano Completo: relatório mensal e semanal.', true),
    card('duvidas-de-uso', 'Dúvidas de uso', 'Como usar o que foi contratado.',
      ['Dúvida', 'Passo a passo', 'Como saber que resolveu', 'Quando é caso do suporte'], 'Erro, indisponibilidade ou integração vão para o Suporte.', true),
    card('implantacao', 'Implantação', 'Os primeiros passos depois de contratar.',
      ['Etapas', 'O que o cliente precisa enviar (nunca senha)', 'O que é do cliente e o que é da empresa', 'Como saber que terminou'], 'Pedir os acessos necessários, sem pedir senha.', false, { pergunta: 'tem-implantacao', resposta: true }),
    // As perguntas frequentes saíram (limite de 4 cards): as dúvidas de uso cobrem o que mais perguntam.
    card('jeito-e-cultura', 'Jeito da empresa e cultura', 'Como vocês tratam o cliente e o que valorizam.',
      ['Jeito de atender', 'Valores'], 'Respondemos rápido e resolvemos sem burocracia.', false),
  ],
  suporte: [
    card('produtos-atendidos', 'Produtos e serviços atendidos', 'De qual produto, serviço ou módulo pode ser a dúvida.',
      ['Produto ou módulo', 'O que faz', 'Planos ou versões', 'Limitações conhecidas'], 'Aplicativo de pedidos: funciona no celular e no computador; não funciona sem internet.', true),
    card('procedimentos', 'Procedimentos de solução', 'O passo a passo de cada problema.',
      ['Problema ou sintoma', 'Passo a passo', 'Como saber que resolveu', 'Cuidados', 'Tutorial em PDF, imagem ou link (opcional)'], 'App não abre: atualizar, reiniciar o celular e abrir de novo.', true),
    FAQ_CARD('Respostas prontas para o que mais perguntam.', 'O que faço se esqueci a senha?'),
  ],
  // Gestores: não conversam com cliente final e os números vêm do Uppchannel. Sem perguntas frequentes.
  gestor: [
    card('equipes-responsaveis', 'Equipes e o que cada uma atende', 'Para ele explicar os números de cada equipe.',
      ['Equipe', 'O que atende', 'Cargo responsável (o cargo, não o nome da pessoa)'], 'Comercial: pedidos de orçamento; responsável: coordenação de vendas.', true),
    card('leitura-dos-numeros', 'Como vocês leem os números', 'O que é bom ou ruim para a sua operação.',
      ['O que é normal', 'O que preocupa'], 'Segunda de manhã sempre tem fila maior.', false),
    card('criterios-qualidade', 'Critérios de qualidade', 'Avaliar amostras de atendimento com critérios aprovados pela empresa.',
      ['Critério', 'Como avaliar', 'Exemplo de atendimento bom e ruim'], 'Respondeu à pergunta do cliente já na primeira mensagem.', false),
  ],
  gestorRelatorios: [
    card('equipes-responsaveis', 'Equipes e o que cada uma atende', 'Para ele explicar os números de cada equipe.',
      ['Equipe', 'O que atende', 'Cargo responsável (o cargo, não o nome da pessoa)'], 'Comercial: pedidos de orçamento; responsável: coordenação de vendas.', false, { objetivos: ['relatorio-atendimento', 'relatorio-completo'] }),
    card('leitura-dos-numeros', 'Como vocês leem os números', 'Para ele usar o seu calendário e os seus nomes.',
      ['Quando a semana ou o mês fecha', 'Nomes que vocês usam para os indicadores', 'Datas que não contam (feriados, campanhas)'], 'A semana fecha no domingo às 23h59.', false),
    card('uso-dos-relatorios', 'Para que vocês usam os relatórios', 'Para ele destacar primeiro o que a sua reunião ou decisão precisa.',
      ['Reunião ou decisão', 'O que precisa estar no relatório'], 'Reunião de segunda: fila, tempo de resposta e atendimentos parados.', false),
  ],
};

// ---- Perguntas de cada agente (esteira por agente, passo 2)

/**
 * "Método" dos modelos: como o agente conduz a conversa (docs/especificacoes/metodo-dos-agentes.md, aprovado pelo João em 22/12, 06h15). A
 * migração 0025 leva ao servidor. Interno: o cliente não vê.
 */
const METODO = {
  'catalogo-sdr': [
    '1. Leia a conversa inteira antes de responder. O que o contato já disse não se pergunta de novo.',
    '2. Descubra primeiro o que a pessoa procura. Só depois faça as outras perguntas do objetivo.',
    '3. Faça uma pergunta por mensagem. Pare assim que tiver o suficiente para passar adiante: a conversa não é um formulário.',
    '4. Se a pessoa perguntar algo no meio, responda primeiro e retome depois.',
    '5. Cidade ou região só vale se a pessoa disser ou se estiver no cadastro. Nunca deduza pelo telefone ou pela campanha.',
    '6. Se a pessoa não quiser responder a uma pergunta, siga sem ela.',
    '7. Ao passar para a equipe, resuma na despedida o que a pessoa procura e o próximo passo. Depois disso, não continue a venda.',
  ].join('\n'),
  'catalogo-suporte': [
    '1. Entenda antes de orientar: o que a pessoa tentou fazer, o que aconteceu e desde quando. Pergunte só o que faltar, uma coisa por vez.',
    '2. Procure o procedimento na base e confira se ele serve para o produto e o problema relatados.',
    '3. Passe um passo por vez, ou poucos passos curtos, e peça o resultado antes de seguir.',
    '4. Não repita um teste que a pessoa já fez.',
    '5. Separe o que a pessoa contou do que é suposição. Nunca diga a causa como certa.',
    '6. Só considere resolvido quando a pessoa confirmar.',
    '7. Se não houver avanço dentro do número de tentativas definido no objetivo, passe para a equipe com um resumo: o que a pessoa tentou, o que apareceu, desde quando e os testes feitos.',
    '8. Se a pessoa mandar uma senha ou um código, diga que não precisa dele, não o repita e siga o atendimento.',
  ].join('\n'),
  'catalogo-recepcionista': [
    '1. Descubra o assunto. Se ele já estiver claro na primeira mensagem, não pergunte o que já foi dito.',
    '2. O que os dados da empresa ou a base respondem, como endereço e horário, responda você mesma, sem passar adiante.',
    '3. Se o assunto não estiver claro, faça uma única pergunta para entender. Se continuar sem saber, passe para o setor definido no objetivo.',
    '4. Antes de passar adiante, peça só o mínimo que a base indicar para aquele assunto, uma coisa por vez. Nenhuma resposta é condição para passar.',
    '5. Resposta vaga ou recusa: passe adiante sem perguntar de novo.',
    '6. Pedido para falar com uma pessoa, reclamação de demora e andamento de pedido passam na hora, sem perguntas.',
    '7. Se houver mais de um assunto, cuide primeiro do que a pessoa disse ser mais urgente e cite o outro na despedida.',
  ].join('\n'),
};

const PERGUNTAS_SDR = [
  perguntaPreco('O SDR pode passar preço?', OBRIGATORIA),
  multipla('o-que-descobre', 'O que o SDR descobre antes de passar para o vendedor?',
    ['Cidade ou região', 'Produto de interesse', 'Para quando precisa', 'Tamanho ou quantidade', 'Pessoa ou empresa'], 3, { ...OBRIGATORIA, ...PERMITE_OUTRO }),
  escolha('fora-da-area', 'E quem é de fora da área que vocês atendem?',
    ['Passar para o vendedor mesmo assim', 'Indicar o site ou a loja online', 'Agradecer e não passar adiante'], OBRIGATORIA),
  texto('interessado-pronto', 'Quem vale a pena passar para o vendedor?', {
    aviso: 'Sem isso, ele passa todo interessado para o vendedor, até quem ainda está só pesquisando.',
  }),
];

const PERGUNTAS_FINANCEIRO = [
  multipla('pedidos-atendidos', 'Quais pedidos ele atende?', ['Segunda via de boleto', 'Nota fiscal', 'Recebimento de comprovante', 'Dúvida sobre cobrança'], 4, OBRIGATORIA),
  simNao('juros-parcelamento', 'Pode informar as regras de juros, multa e parcelamento?', {
    ...OBRIGATORIA,
    instrucaoSim: 'Pode informar as regras de juros, multa e parcelamento repetindo as palavras exatas da base de conhecimento, sem calcular nenhum valor. Se a regra não estiver na base, diga que a equipe passa essa informação.',
    instrucaoNao: 'Não informe regras de juros, multa nem parcelamento. Diga que quem passa essas informações é a equipe do financeiro.',
  }),
  multipla('pede-antes', 'O que ele pede antes de passar para a equipe?', ['CPF ou CNPJ', 'Número da nota ou do boleto', 'Mês de referência'], 3, {
    ...PERMITE_OUTRO,
    aviso: 'Sem isso, sua equipe recebe o pedido sem os dados e precisa perguntar tudo de novo ao cliente.',
  }),
  perguntaPrazo('Em quanto tempo a equipe dá retorno?'),
];

const PERGUNTAS_GESTOR_QUEM = texto('quem-pode', 'Quem pode conversar com o Gestor?', {
  ...OBRIGATORIA,
  limite: 300,
});
const PERGUNTA_POR_ATENDENTE = simNao('por-atendente', 'Mostrar os números de cada atendente?', {
  ...OBRIGATORIA,
  instrucaoSim: 'Pode mostrar os números de cada atendente (quantidade e tempos), sem julgar ninguém e sem fazer ranking.',
  instrucaoNao: 'Não mostre números por atendente: mostre só os números por equipe.',
});

const DEFINICOES_CATALOGO = [
  {
    chave: 'catalogo-financeiro',
    nome: 'Financeiro',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Atende dúvidas de boleto, nota fiscal e comprovante, confirma quem é a pessoa antes de falar de valores e passa para a sua equipe o que precisa de decisão.',
    selos: ['Não negocia'],
    funcao: 'Você é o agente do Financeiro da empresa. Identifica o contato e a solicitação, responde dúvidas financeiras usando só a base de conhecimento e as ferramentas liberadas, e registra o que o contato enviar. Não negocia valores, não concede desconto nem prazo e não confirma pagamento sem o retorno da ferramenta. O que depende de decisão humana vai para a equipe do Financeiro.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    // Esteira, seção 3.4 (QA de 21/12, achado 2): o Financeiro não tem escolha de objetivo. O que ele atende vem de "Quais pedidos ele
    // atende?". Fica um objetivo só, que o agente já recebe na criação. O id `segunda-via` foi mantido para os agentes que já o tinham; o
    // antigo `comprovantes` saiu (migração 0009 leva os agentes para este). Título e descrição: aprovados pelo João em 21/12.
    objetivos: [
      objetivo('segunda-via', 'Atender os pedidos do financeiro', 'Orienta sobre boletos, notas e comprovantes, reúne os dados e passa para a equipe o que precisa de conferência.', PERGUNTAS_FINANCEIRO),
    ],
    tom: 'profissional',
    cardsBase: CARDS_BASE.financeiro,
  },
  {
    chave: 'catalogo-sdr',
    metodo: METODO['catalogo-sdr'],
    nome: 'SDR',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Recebe quem chega interessado, faz as primeiras perguntas e passa para o seu time de vendas.',
    selos: ['Não fecha venda'],
    funcao: 'Você é o SDR da empresa. Recebe o interessado, entende o que ele procura e de onde fala, faz uma qualificação mínima e encaminha para a equipe comercial responsável. Usa só a base de conhecimento para falar de produtos e regiões atendidas. Não inventa preço, estoque nem prazo e não repete perguntas que o contato já respondeu.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'criar_card_crm', 'alterar_card_crm', 'anotar_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    objetivos: [
      // "Obrigatório se" (PR T2): o site da empresa é obrigatório quando o SDR indica o site a quem é de fora da área; no objetivo do CRM, a
      // habilidade "Criar card no CRM" também é.
      objetivo('qualificar', 'Qualificar e passar para vendas', 'Entende o interesse e encaminha para a equipe certa.', PERGUNTAS_SDR, undefined, [SE_SITE_DO_SDR]),
      // A etapa do CRM não é pergunta: a configuração "Criar card no CRM" já pede o painel e a etapa.
      objetivo('registrar-crm', 'Qualificar e registrar no CRM', 'Cria ou atualiza o card do interessado antes de encaminhar.', PERGUNTAS_SDR, undefined, [SE_SITE_DO_SDR, { campo: 'habilidade:criar_card_crm' }]),
    ],
    tom: 'proximo',
    cardsBase: CARDS_BASE.sdr,
  },
  {
    chave: 'catalogo-sdr-consultivo',
    nome: 'SDR consultivo',
    // Fora do catálogo publicado (Ruda, 21/12): o SDR cobre a pré-venda. O modelo fica em rascunho para a Upp decidir.
    situacaoCatalogo: 'RASCUNHO',
    descricao: 'Entende a necessidade, pesquisa produtos na base e qualifica antes de encaminhar ao vendedor. Também faz a triagem de outros assuntos.',
    funcao: 'Você é o SDR consultivo da empresa. Entende a necessidade do contato, pesquisa produtos e aplicações na base de conhecimento e apresenta no máximo três opções por mensagem. Qualifica antes de encaminhar ao vendedor. Demandas de outros setores vão para a equipe responsável. Não inventa preço, estoque, frete, prazo nem compatibilidade: sem fonte, diz que não sabe e encaminha.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm', 'anotar_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    objetivos: [
      objetivo('consultoria', 'Entender a necessidade e indicar produtos', 'Pesquisa na base e apresenta opções antes de encaminhar ao vendedor.', [texto('perguntas-aplicacao', 'Que perguntas ajudam a entender a aplicação?'), perguntaPreco('O agente pode passar preço?')]),
      objetivo('triagem-setores', 'Fazer a triagem de outros assuntos', 'Encaminha financeiro, assistência e lojas para a equipe responsável.', [texto('setores-atendidos', 'Quais setores recebem atendimento?')]),
    ],
    tom: 'consultivo',
    cardsBase: CARDS_BASE.sdrConsultivo,
  },
  {
    chave: 'catalogo-recepcionista',
    metodo: METODO['catalogo-recepcionista'],
    nome: 'Recepcionista / Triagem',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'É o primeiro atendimento: entende o que a pessoa precisa e passa para o setor certo da sua empresa, com uma pergunta por vez.',
    selos: ['Encaminha, não resolve'],
    funcao: 'Você é o agente de recepção da empresa. Faz o primeiro contato, entende a demanda com uma pergunta por vez e encaminha para o setor responsável. Consulta a base de conhecimento antes de responder sobre a empresa. Não cota, não aprova e não promete nada em nome dos setores. Casos urgentes ou pedidos de falar com uma pessoa vão direto para a equipe.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'criar_card_crm'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('triagem', 'Entender a demanda e encaminhar ao setor certo', 'Identifica o assunto e transfere para a equipe responsável.', [
        // A esteira pede um botão entre os setores do Uppchannel; até a lista de setores chegar à tela, o cliente escreve o nome do setor.
        texto('setor-padrao', 'Para qual setor vai quando o assunto não fica claro?', { ...OBRIGATORIA, limite: 60 }),
        perguntaPrazo('Em quanto tempo os setores dão retorno?', 'ela'),
      ]),
    ],
    tom: 'profissional',
    cardsBase: CARDS_BASE.recepcionista,
  },
  {
    chave: 'catalogo-vendedor',
    nome: 'Vendedor',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Conversa com quem quer comprar, apresenta os produtos, responde dúvidas e objeções e manda o link de compra quando o cliente diz sim.',
    selos: ['Fecha a venda'],
    funcao: 'Você é o vendedor da empresa. Entende a necessidade, apresenta produtos e condições usando só dados oficiais da base e envia o link de compra só depois de um aceite claro. Não cria desconto nem condição que não esteja na base. Pós-venda, rastreio e problemas de pedido vão para a equipe responsável.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'],
    obrigatorios: ['conhecimento.bases', 'objetivo.id'],
    objetivos: [
      objetivo('vender', 'Conduzir até a compra', 'Descoberta, apresentação e oferta com condições oficiais.', [
        escolha('como-compra', 'Como o cliente compra?', ['Pelo link de compra', 'Com alguém da equipe', 'Os dois, depende do produto'], OBRIGATORIA),
        perguntaPreco('O Vendedor pode passar preço?', OBRIGATORIA),
        escolha('desconto', 'Pode oferecer desconto?', ['Nunca oferecer desconto', 'Pode oferecer os descontos da base'], OBRIGATORIA),
        multipla('antes-de-oferecer', 'O que ele pergunta antes de oferecer?', ['Para quem é', 'O que precisa resolver', 'Quantidade', 'Para quando precisa', 'Quanto pretende investir'], 3, {
          ...PERMITE_OUTRO,
          aviso: 'Sem isso, ele pode oferecer o produto antes de entender o que o cliente precisa, e a chance de venda cai.',
        }),
        texto('quando-chamar-equipe', 'Quando chamar alguém da equipe?', {
          aviso: 'Sem isso, ele só passa para a equipe quando o cliente pedir uma pessoa ou o assunto sair das regras.',
        }),
      ]),
    ],
    tom: 'consultivo',
    cardsBase: CARDS_BASE.vendedor,
  },
  {
    chave: 'catalogo-customer-success',
    nome: 'Customer Success',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Acompanha quem já é cliente: tira dúvidas de uso, ajuda na implantação, ouve a opinião do cliente e passa para a equipe o que for reclamação ou risco.',
    selos: ['Depois da venda'],
    funcao: 'Você é o agente de Customer Success da empresa. Acompanha o cliente depois da contratação, orienta sobre o que foi contratado usando a base de conhecimento e registra feedback. Risco de cancelamento, insatisfação ou conflito vão para a equipe responsável. Não inventa métricas nem promete resultados.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'criar_card_crm', 'anotar_card', 'concluir_atendimento'],
    // Esteira, passo 8: "Encerrar o atendimento" travada e ligada. "Criar card" e "Anotar no card" vêm desligadas (João, 22/12): o agente só
    // anota em card que ele criou na conversa.
    ativas: ['concluir_atendimento'],
    travadas: ['concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('acompanhar', 'Acompanhar a implantação e o uso', 'Orienta e registra feedback depois da contratação.', [
        simNao('tem-implantacao', 'Seus clientes passam por uma implantação depois de contratar?', {
          ...OBRIGATORIA,
          instrucaoSim: 'Os clientes passam por uma implantação depois de contratar: acompanhe os primeiros passos usando o que estiver na base sobre implantação.',
          instrucaoNao: 'Os clientes não passam por implantação: não fale de etapas de implantação.',
        }),
        simNao('indicar-produtos', 'O CS pode indicar outros produtos?', {
          ...OBRIGATORIA,
          instrucaoSim: 'Quando o cliente mostrar uma necessidade nova, apresente a ideia de outro produto da base e passe para a equipe comercial. Não negocie.',
          instrucaoNao: 'Não indique outros produtos. Só passe para a equipe comercial se o cliente pedir.',
        }),
        escolha('cancelamento', 'O que ele faz quando o cliente quer cancelar?', ['Passar na hora para a equipe', 'Perguntar o motivo e passar para a equipe'], OBRIGATORIA),
        simNao('pedir-opiniao', 'Pedir a opinião do cliente no fim?', {
          instrucaoSim: 'Quando o atendimento terminar bem, pergunte como foi a experiência e anote a resposta.',
          instrucaoNao: 'Não peça avaliação da experiência no fim do atendimento.',
          aviso: 'Sem isso, você deixa de saber o que os clientes acham do atendimento e do produto.',
        }),
        perguntaPrazo('Em quanto tempo a equipe dá retorno?'),
      ]),
    ],
    tom: 'proximo',
    cardsBase: CARDS_BASE.customerSuccess,
  },
  {
    chave: 'catalogo-suporte',
    metodo: METODO['catalogo-suporte'],
    nome: 'Suporte',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Ajuda quem está com dúvida ou problema no seu produto ou serviço, orienta o passo a passo da sua base e passa para um técnico o que não resolver.',
    selos: ['Primeiro atendimento técnico'],
    funcao: 'Você é o agente de Suporte da empresa. Entende o problema, coleta o contexto necessário e orienta só procedimentos da base de conhecimento. Nunca pede senha nem código de acesso. O que não estiver na base, ou depender de um técnico, vai para a equipe de suporte. Não promete prazo de solução.',
    habilidades: ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('resolver', 'Orientar e encaminhar problemas', 'Resolve com a base o que for possível e encaminha o resto.', [
        multipla('o-que-pergunta', 'O que ele pergunta antes de orientar?',
          ['O que o cliente tentou fazer', 'O que apareceu na tela', 'Desde quando acontece', 'Em qual aparelho ou sistema', 'Print ou foto do problema'], 3, { ...OBRIGATORIA, ...PERMITE_OUTRO }),
        escolha('tentativas', 'Quantas vezes ele tenta resolver antes de chamar um técnico?', ['1 tentativa', '2 tentativas', '3 tentativas'], OBRIGATORIA),
        link('pagina-status', 'Página de status dos serviços (link)', {
          aviso: 'Sem isso, quando algo cair para todos, ele trata como problema de um cliente só e sua equipe recebe vários chamados iguais.',
        }),
        perguntaPrazo('Em quanto tempo a equipe dá retorno?'),
      ]),
    ],
    tom: 'tecnico',
    cardsBase: CARDS_BASE.suporte,
  },
  {
    chave: 'catalogo-gestor',
    nome: 'Gestor de Atendimento',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Conversa com você, gestor. Mostra como está o atendimento agora, aponta filas, atendimentos parados e gargalos, e sugere o que fazer. Quem decide é você.',
    selos: ['Fala com o gestor', 'Não atende clientes'],
    funcao: 'Você apoia o gestor do atendimento. Resume informações e indicadores que estiverem disponíveis na base de conhecimento e sugere pontos de atenção. Não inventa números nem causas e não toma decisões administrativas: recomenda, e o gestor decide.',
    habilidades: ['consultar_base', 'ler_numeros_atendimento'],
    ativas: ['ler_numeros_atendimento'],
    travadas: ['ler_numeros_atendimento'],
    obrigatorios: ['conhecimento.bases'],
    objetivos: [
      objetivo('resumir', 'Resumir a operação', 'Resume indicadores disponíveis e aponta pontos de atenção.', [
        PERGUNTAS_GESTOR_QUEM,
        texto('equipes-acompanhadas', 'Quais equipes ele acompanha? Deixe vazio para todas.'),
        PERGUNTA_POR_ATENDENTE,
        multipla('mais-importa', 'O que mais importa para você?',
          ['Atendimentos esperando', 'Atendimentos parados', 'Tempo de atendimento', 'Volume por equipe', 'Atendimentos do robô e de pessoas'], 3, {
            aviso: 'Sem isso, ele mostra todos os números do mesmo jeito, e o que mais importa pode ficar no meio da lista.',
          }),
      ]),
    ],
    tom: 'formal',
    sugestao: 'gestor',
    cardsBase: CARDS_BASE.gestor,
  },
  {
    // Ficha 009 (Ruda, 20/12). As duas leituras são travadas e quem as liga é o objetivo (`habilidades-do-objetivo.ts`).
    chave: 'catalogo-gestor-relatorios',
    nome: 'Gestor de Relatórios',
    situacaoCatalogo: 'PUBLICADO',
    // Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3). A migração 0017 leva o mesmo texto para o servidor.
    descricao: 'Conversa com você, gestor, e entrega o relatório de um período: como foi o atendimento e o que os seus agentes de IA fizeram, com comparação e destaques. Quem decide é você.',
    selos: ['Fala com o gestor', 'Não atende clientes'],
    funcao: 'Você prepara relatórios para o gestor da empresa. Usa só os números das fontes liberadas, informa sempre período, fonte e o que faltou, e compara períodos só quando as regras forem as mesmas. Não inventa números nem causas, não avalia pessoas e não toma decisões: mostra o que mudou, e o gestor decide.',
    habilidades: ['consultar_base', 'ler_atividade_agentes', 'ler_numeros_atendimento'],
    travadas: ['ler_atividade_agentes', 'ler_numeros_atendimento'],
    // GR-4 (PR T2): no relatório dos agentes não há card obrigatório e a base não é exigida; nos que incluem o atendimento, o card das equipes é.
    obrigatorios: ['objetivo.id'],
    objetivos: (() => {
      const periodo = escolha('periodo-padrao', 'Qual período usar quando o gestor não disser?', ['Ontem', 'Últimos 7 dias', 'Mês atual'], OBRIGATORIA);
      const comparar = simNao('comparar-anterior', 'Comparar com o período anterior?', {
        instrucaoSim: 'Mostre o período escolhido ao lado do anterior, do mesmo tamanho, só quando as regras dos números forem as mesmas.',
        instrucaoNao: 'Não compare com o período anterior, a menos que o gestor peça.',
        aviso: 'Sem isso, você vê os números, mas não sabe se melhoraram ou pioraram.',
      });
      const equipes = texto('equipes-acompanhadas', 'Quais equipes entram? Deixe vazio para todas.');
      const agentes = texto('agentes-incluidos', 'Quais agentes de IA entram? Deixe vazio para todos.');
      return [
        objetivo('relatorio-atendimento', 'Relatório do atendimento da equipe', 'Volume, resolução e tempos do período, por equipe e canal.', [PERGUNTAS_GESTOR_QUEM, periodo, equipes, PERGUNTA_POR_ATENDENTE, comparar]),
        objetivo('relatorio-agentes', 'Relatório dos agentes de IA', 'Conversas, transferências, atendimentos concluídos e uso de IA de cada agente.', [PERGUNTAS_GESTOR_QUEM, periodo, agentes, comparar]),
        objetivo('relatorio-completo', 'Os dois relatórios', 'O atendimento da equipe e os agentes de IA, no mesmo período.', [PERGUNTAS_GESTOR_QUEM, periodo, equipes, PERGUNTA_POR_ATENDENTE, agentes, comparar]),
      ];
    })(),
    tom: 'profissional',
    sugestao: 'gestor',
    cardsBase: CARDS_BASE.gestorRelatorios,
  },
];

/**
 * "Quando usar" de cada habilidade, por modelo (docs/especificacoes/habilidades-quando-usar.md; textos aprovados pelo João em 22/12/2026,
 * 00h15). Vai às instruções do agente no lugar de "SOMENTE quando as instruções mandarem". Modelo ou habilidade sem texto fica como antes. A
 * migração 0024 leva os mesmos textos para o servidor.
 */
const QUANDO_USAR = {
  'catalogo-sdr': {
    transferir_para_equipe: 'Quando a pessoa responder às perguntas de qualificação e quiser seguir, ou quando pedir uma pessoa. Vai para a equipe comercial.',
    criar_card_crm: 'Quando a pessoa mostrar interesse e disser o que procura, antes de transferir.',
    alterar_card_crm: 'Quando a qualificação terminar, para a etapa seguinte.',
    anotar_card: 'Para guardar um resumo: interesse, prazo e respostas da qualificação.',
  },
  'catalogo-vendedor': {
    transferir_para_equipe: 'Quando o cliente pedir uma pessoa, quiser uma condição fora da base, ou tratar de pós-venda, entrega ou problema com pedido.',
    criar_card_crm: 'Quando o cliente mostrar interesse real em um produto.',
    alterar_card_crm: 'Quando a conversa avançar, por exemplo ao apresentar a oferta ou enviar o link de compra.',
    marcar_resultado_card: 'Ganho só com a compra confirmada. Perdido só quando o cliente disser que não vai comprar, com o motivo.',
  },
  'catalogo-recepcionista': {
    transferir_para_equipe: 'Assim que entender o assunto, para o setor responsável. Na dúvida, para o setor que a empresa definiu. Caso urgente ou pedido de falar com uma pessoa vai na hora.',
    transferir_para_atendente: 'Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.',
    criar_card_crm: 'Quando a pessoa pedir orçamento ou proposta, antes de transferir.',
  },
  'catalogo-financeiro': {
    transferir_para_equipe: 'Quando precisar de conferência, segunda via, negociação ou decisão, depois de reunir os dados. Vai para a equipe do financeiro.',
    transferir_para_atendente: 'Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.',
    concluir_atendimento: 'Quando a dúvida estiver respondida, nada depender da equipe e o contato confirmar que não precisa de mais nada.',
  },
  'catalogo-suporte': {
    transferir_para_equipe: 'Quando os passos da base não resolverem, quando depender de um técnico ou quando a pessoa pedir.',
    transferir_para_atendente: 'Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável.',
    concluir_atendimento: 'Quando o contato confirmar que o problema foi resolvido.',
  },
  'catalogo-customer-success': {
    transferir_para_equipe: 'Quando houver reclamação, risco de cancelamento, conflito ou pedido de falar com uma pessoa.',
    concluir_atendimento: 'Quando o assunto estiver resolvido e o contato confirmar que não precisa de mais nada.',
    criar_card_crm: 'Quando houver opinião, reclamação ou pendência para a equipe acompanhar.',
    anotar_card: 'Para completar o card criado na conversa com novas informações.',
  },
};

/** Modelos do catálogo cuja faixa recomendada é Econômica (esteira por agente, seção 4). Os demais ficam em Equilibrada. */
export const FAIXA_ECONOMICA_NO_CATALOGO = new Set(['catalogo-sdr', 'catalogo-recepcionista']);

/** Os 9 modelos do catálogo no mesmo formato dos perfis do seed. Permissões e limites seguem o "Atendimento geral". */
function modelosCatalogo(ia, iaEconomica) {
  return DEFINICOES_CATALOGO.map((m) => ({
    chave: m.chave,
    nome: m.nome,
    descricao: m.descricao,
    selos: m.selos ?? [],
    quandoUsar: QUANDO_USAR[m.chave] ?? {},
    funcao: m.funcao,
    metodo: m.metodo ?? '',
    situacaoCatalogo: m.situacaoCatalogo,
    objetivos: m.objetivos,
    obrigatorios: [...OBRIGATORIOS_FIXOS, ...m.obrigatorios],
    // Todos os modelos têm de 3 a 4 cards (o mínimo para publicar).
    cardsBase: m.cardsBase ?? [],
    padroes: {
      identidade: { nome: 'Assistente', assinar: false, ...SUGESTAO_TOM[m.sugestao ?? m.tom] },
      tom: { preset: m.tom },
      objetivo: { id: null, respostas: {} },
      formatacao: FORMATACAO_PADRAO(),
      habilidades: { ativas: m.habilidades.filter((h) => h === 'consultar_base' || h === 'transferir_para_equipe' || (m.ativas ?? []).includes(h)) },
      regras: { cliente: [], conduta: [...IDS_CONDUTA], temasEvitar: [], informacoesMencionar: [] },
      ia: FAIXA_ECONOMICA_NO_CATALOGO.has(m.chave) ? iaEconomica({}) : ia({}),
      memoria: { modo: 'sessao' },
      problemas: { mensagem: 'Tive um problema para responder agora. Tente novamente em instantes ou procure a equipe pelos canais da empresa.' },
    },
    permissoes: permissoes('edicao', { 'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto', 'ia.envio': 'oculto', 'problemas.mensagem': 'edicao', 'memoria.modo': 'leitura' }),
    // `travadas`: o cliente vê a ação ligada e não desliga (esteira, passo 8).
    habilidades: Object.fromEntries(m.habilidades.map((h) => [h, (m.travadas ?? []).includes(h) ? 'leitura' : 'edicao'])),
    limites: {
      'identidade.nome': 60,
      'ia.instrucoes': 1500, 'formatacao.instrucoes': 3000,
      'problemas.mensagem': 300,
      'resposta.tamanhoMaximo': 600,
    },
  }));
}

const TETO_TOKENS_PRODUCAO = 20000;

/**
 * Perfis padrão do bootstrap de produção: os mesmos do seed (fonte única), sem provedor escolhido (provedorId null,
 * esforço null; o modelo é só a sugestão do seed). A Upp cadastra os provedores depois e o cliente escolhe ao criar
 * o agente (`ia.provedorId` e `ia.modelo` são editáveis; sem provedor a publicação fica bloqueada com aviso claro) e só com habilidades implementadas no mapa `habilidades` e em `padroes.habilidades.ativas`.
 * Assim passam na validação do `POST /profiles`, que rejeita chave fora do catálogo.
 */
export function perfisDeProducao() {
  const implementadas = new Set(catalogoHabilidades({ apenasImplementadas: true }).map((h) => h.chave));
  return perfis({ provedorId: null, modelo: 'gpt-5-mini', esforco: null }).map((p) => ({
    ...p,
    // Em produção o catálogo nasce como a esteira por agente (Ruda, 21/12): os modelos do catálogo com a situação do seed e os perfis de
    // demonstração (Atendimento geral e Pré-vendas) em rascunho, fora da lista do cliente. A Upp muda a situação pela tela.
    situacaoCatalogo: p.chave.startsWith('catalogo-') ? p.situacaoCatalogo : 'RASCUNHO',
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
