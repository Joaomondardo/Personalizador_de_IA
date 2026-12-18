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
    `INSERT INTO tenants (id, company, nome, master, ativo, acesso_habilitado, limite_agentes, produtos, atualizado_em)
     VALUES (gen_random_uuid(), $1, $2, true, true, true, 0, $3, now()) ON CONFLICT DO NOTHING RETURNING id`,
    [company, nome, produtos],
  );
  const id = r.rows[0]?.id;
  if (id) await criarRascunhoEmpresa(cliente, id, { setor });
  return r.rowCount ?? 0;
}

export const TENANTS = [
  { chave: 'upp', slug: 'upp', nome: 'Upp', master: true, limite: 0, setor: 'Tecnologia', produtos: 'Uppchannel+ e Personalizador de agentes', diferenciais: '', publicoAlvo: '' },
  {
    chave: 'alfa', slug: 'demo-alfa', nome: 'Demo Alfa Comércio', master: false, limite: 3,
    setor: 'Varejo de eletrônicos', produtos: 'Smartphones, acessórios e assistência técnica',
    diferenciais: 'Entrega no mesmo dia na capital e garantia estendida', publicoAlvo: 'Consumidores finais',
  },
  {
    chave: 'beta', slug: 'demo-beta', nome: 'Demo Beta Serviços', master: false, limite: 2,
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
  modelos: [{ id: 'demo', nome: 'Modelo de demonstração', raciocinio: false, esforcos: [], formatacao: true }],
};

// Lista de modelos homologados: configuração da Upp (tela Provedores); estes são os iniciais.
export const PROVEDOR_OPENAI = {
  chave: 'openai', nome: 'OpenAI', tipo: 'openai', urlPrecos: 'https://openai.com/api/pricing/',
  modelos: [
    { id: 'gpt-5-mini', nome: 'GPT-5 mini', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: true },
    { id: 'gpt-5', nome: 'GPT-5', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false },
  ],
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
};

export const CAMPOS_PERMISSAO = [
  'identidade.nome', 'identidade.assinar', 'identidade.saudacao', 'identidade.encerramento',
  'tom.preset',
  'objetivo.descricao',
  'comportamento.descricao',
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
export function perfis({ provedorId, modelo, esforco }) {
  const ia = (extra) => ({
    provedorId, modelo, esforco, temperatura: null,
    instrucoes: { ativas: false, texto: '' },
    tetoTokens: { ativo: false, valor: 4000 },
    envio: { modo: 'imediato', atrasoSegundos: 0 },
    ...extra,
  });
  return [
    {
      chave: 'atendimento-geral',
      nome: 'Atendimento geral',
      descricao: 'Responde dúvidas frequentes, consulta a base de conhecimento e orienta a procurar a equipe quando necessário.',
      funcao: 'Você é um assistente de atendimento ao cliente. Ajuda o contato com dúvidas gerais usando apenas a base de conhecimento e as ferramentas liberadas, e orienta a pessoa a procurar a equipe da empresa quando não tiver a resposta.',
      padroes: {
        identidade: { nome: 'Assistente', assinar: false, ...SUGESTAO_TOM.proximo },
        tom: { preset: 'proximo' },
        objetivo: { descricao: '' },
        comportamento: { descricao: '' },
        formatacao: FORMATACAO_PADRAO(),
        habilidades: { ativas: ['consultar_base'] },
        regras: { cliente: [], conduta: [...IDS_CONDUTA] },
        ia: ia({}),
        memoria: { modo: 'sessao' },
        problemas: { mensagem: 'Tive um problema para responder agora. Tente novamente em instantes ou procure a equipe pelos canais da empresa.' },
      },
      permissoes: permissoes('edicao', {
        'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto',
        'memoria.modo': 'leitura',
      }),
      habilidades: { consultar_base: 'edicao', consultar_contato: 'edicao', transferir_para_equipe: 'edicao', transferir_para_atendente: 'edicao', concluir_atendimento: 'edicao', interpretar_datas: 'leitura', atualizar_contato: 'edicao', criar_card_crm: 'edicao', alterar_card_crm: 'edicao', anotar_card: 'edicao', marcar_resultado_card: 'edicao' },
      limites: {
        'identidade.nome': 60,
        'objetivo.descricao': 5000, 'comportamento.descricao': 4000, 'ia.instrucoes': 1500, 'formatacao.instrucoes': 3000,
        'problemas.mensagem': 300,
        'resposta.tamanhoMaximo': 600,
      },
    },
    {
      chave: 'pre-vendas',
      nome: 'Pré-vendas',
      descricao: 'Qualifica interessados, apresenta produtos e serviços e orienta o contato a procurar a equipe comercial.',
      funcao: 'Você é um assistente de pré-vendas. Entende o interesse do contato, apresenta produtos e serviços usando apenas a base de conhecimento e orienta o contato a procurar a equipe comercial pelos canais da empresa quando houver interesse real.',
      padroes: {
        identidade: { nome: 'Consultor virtual', assinar: false, ...SUGESTAO_TOM.formal },
        tom: { preset: 'formal' },
        objetivo: { descricao: '' },
        comportamento: { descricao: '' },
        formatacao: FORMATACAO_PADRAO(),
        habilidades: { ativas: ['consultar_base', 'consultar_contato'] },
        regras: { cliente: [], conduta: [...IDS_CONDUTA] },
        ia: ia({ tetoTokens: { ativo: true, valor: 20000 } }),
        memoria: { modo: 'sessao' },
        problemas: { mensagem: 'Não consegui responder agora. Tente novamente em instantes ou procure a equipe comercial pelos canais da empresa.' },
      },
      permissoes: permissoes('edicao', {
        'ia.instrucoes': 'oculto', 'ia.tetoTokens': 'oculto',
        'problemas.mensagem': 'oculto',
        'memoria.modo': 'leitura',
      }),
      habilidades: { consultar_base: 'leitura', consultar_contato: 'oculto', transferir_para_equipe: 'edicao', transferir_para_atendente: 'edicao', concluir_atendimento: 'oculto', interpretar_datas: 'oculto' },
      limites: {
        'identidade.nome': 50,
        'objetivo.descricao': 5000, 'comportamento.descricao': 4000, 'ia.instrucoes': 800, 'formatacao.instrucoes': 3000,
        'problemas.mensagem': 250,
        'resposta.tamanhoMaximo': 400,
      },
    },
  ];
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
