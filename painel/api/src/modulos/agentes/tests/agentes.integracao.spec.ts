import { randomUUID } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../compartilhado/domain/erros';
import { sugerir } from '../../../compartilhado/domain/sugestoes-tom';
import { TOM_PADRAO } from '../../../compartilhado/domain/tons';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { EventBus } from '../../../compartilhado/infrastructure/event-bus';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { migracao0025Aplicada } from '../../../compartilhado/tests/migracao-0025';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { ConhecimentoApi } from '../../conhecimento/application/api/conhecimento.api';
import type { EmpresasApi } from '../../empresas/application/api/empresas.api';
import type { HabilidadesApi } from '../../habilidades/application/api/habilidades.api';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import { PerfisApiService } from '../../perfis/application/api/perfis-api.service';
import { ObterPerfilDisponivelUseCase } from '../../perfis/application/use-cases/obter-perfil-disponivel.use-case';
import { PerfisPrismaRepository } from '../../perfis/infrastructure/repositories/perfis.prisma-repository';
import { configBase, LIMITES_BASE, perfilBase } from '../../perfis/tests/fixtures';
import type { ProvedoresApi } from '../../provedores/application/api/provedores.api';
import { AgentesApiService } from '../application/api/agentes-api.service';
import { AvaliadorAgente } from '../application/services/avaliador-agente';
import { EstimadorConsumo } from '../application/services/estimador-consumo';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';
import { ControleAcesso } from '../application/services/controle-acesso';
import { ServicoAgente } from '../application/services/servico-agente';
import { AlterarArquivamentoUseCase } from '../application/use-cases/alterar-arquivamento.use-case';
import { AlterarConhecimentoUseCase } from '../application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from '../application/use-cases/alterar-rascunho.use-case';
import { CompilarRascunhoUseCase } from '../application/use-cases/compilar-rascunho.use-case';
import { serializarDetalheVersao, serializarVersao } from '../presentation/schemas/serializadores';
import { ConsultarVersoesUseCase } from '../application/use-cases/consultar-versoes.use-case';
import { ConsultasInternasUseCase } from '../application/use-cases/consultas-internas.use-case';
import { ConsultarWebhookAgenteUseCase } from '../application/use-cases/consultar-webhook-agente.use-case';
import { CriarAgenteUseCase } from '../application/use-cases/criar-agente.use-case';
import { WebhooksAgenteUseCase } from '../application/use-cases/webhooks-agente.use-case';
import { DuplicarAgenteUseCase } from '../application/use-cases/duplicar-agente.use-case';
import { ListarAgentesUseCase } from '../application/use-cases/listar-agentes.use-case';
import { ObterAgenteUseCase } from '../application/use-cases/obter-agente.use-case';
import { ObterAcessoUseCase } from '../application/use-cases/obter-acesso.use-case';
import { ChecagemConflitoService } from '../application/services/checagem-conflito.service';
import { ConferidorDestinos } from '../application/services/conferidor-destinos';
import { ObterValidacaoUseCase } from '../application/use-cases/obter-validacao.use-case';
import { RevisaoFinalUseCase } from '../application/use-cases/revisao-final.use-case';
import { ProcessarBaseRevisadaUseCase } from '../application/use-cases/processar-base-revisada.use-case';
import { PublicarAgenteUseCase } from '../application/use-cases/publicar-agente.use-case';
import { DadosEmpresaPromptUseCase } from '../application/use-cases/dados-empresa-prompt.use-case';
import { RegistrarTesteValidoUseCase } from '../application/use-cases/registrar-teste-valido.use-case';
import { RestaurarVersaoUseCase } from '../application/use-cases/restaurar-versao.use-case';
import { VerificadorConflitosDemonstracao } from '../infrastructure/adapters/verificador-conflitos.demonstracao';
import { AgentesPrismaRepository } from '../infrastructure/repositories/agentes.prisma-repository';
import { ChecagensConflitoPrismaRepository } from '../infrastructure/repositories/checagens-conflito.prisma-repository';
import { REGRAS_PROTEGIDAS_PADRAO } from '../../perfis/domain/campos';
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const tenantSem = randomUUID();
const perfilId = randomUUID();
/** Perfil antigo, com os limites de consumo que saíram ainda gravados (1.000 por mensagem), e teto de execução ligado no mínimo. */
const perfilConsumoId = randomUUID();
const mk = (tenantId: string, papel: 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR' | 'UPP', nome: string) =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId, papel, requestId: 'teste-agentes' });
const gestorA = mk(tenantA, 'CLIENTE_GESTOR', 'Gestora A');
const leitorA = mk(tenantA, 'CLIENTE_LEITOR', 'Leitor A');
const gestorB = mk(tenantB, 'CLIENTE_GESTOR', 'Gestor B');
const uppEmA = mk(tenantA, 'UPP', 'Upp');
const gestorSem = mk(tenantSem, 'CLIENTE_GESTOR', 'Gestor sem acesso');

// Empresas: liberação do acesso mutável. Sem limite de agentes desde 18/12 (rodada 6).
const empresasDados = new Map<string, { acessoHabilitado: boolean }>([
  [tenantA, { acessoHabilitado: true }],
  [tenantB, { acessoHabilitado: true }],
  [tenantSem, { acessoHabilitado: false }],
]);
// Dados da empresa: mutáveis, para provar que mudar a empresa não muda hash nem acende "desatualizado" (P3). `nome` é o nome fantasia
// (o mesmo nas duas fontes deste fake, que só devolve o que recebeu; publicado e rascunho são separados em dados-empresa-instrucoes).
const cadastro = { nome: 'Empresa Teste', setor: 'Varejo', produtos: 'Celulares', diferenciais: 'Entrega rápida', publicoAlvo: 'Consumidores' };
/** Rascunho da empresa diferente do publicado, só para a revisão final. */
let diferenciaisDoRascunho: string | null = null;
const empresas = {
  acesso: async (_c: unknown, tenantId: string) => ({ tenantId, ...empresasDados.get(tenantId)! }),
  obterTenant: async (_c: unknown, id: string) => ({ id, company: 'demo', master: false, ativo: true, nome: cadastro.nome, nomeInterno: cadastro.nome, produtos: cadastro.produtos, ...empresasDados.get(id)! }),
  dadosParaInstrucoes: async (_c: unknown, _t: string, fonte: 'publicado' | 'rascunho') => ({
    nomeInterno: 'Nome interno',
    produtos: cadastro.produtos,
    dados: { razaoSocial: '', nomeFantasia: cadastro.nome, cnpj: '', setor: cadastro.setor, diferenciais: (fonte === 'rascunho' ? diferenciaisDoRascunho : null) ?? cadastro.diferenciais, publicoAlvo: cadastro.publicoAlvo },
  }),
} as unknown as EmpresasApi;

// Descrições do catálogo editáveis pelo teste: uma habilidade com texto de uso estático no compilador não leva a descrição ao prompt.
const descricaoDoCatalogo = new Map<string, string>();
/** Habilidades a mais que um teste liga no catálogo da empresa (ex.: `criar_card_crm`); o teste esvazia ao terminar. */
const habilidadesExtras: string[] = [];
const habilidades = {
  listar: async () =>
    ['consultar_base', 'consultar_contato', ...habilidadesExtras].map((chave, ordem) => ({
      chave, nome: chave, descricao: descricaoDoCatalogo.get(chave) ?? chave, tipo: 'leitura', fase: 1, implementada: true, habilitada: true, ordem,
    })),
} as unknown as HabilidadesApi;

const provedores = {
  listarDisponiveis: async () => [{ id: 'prov-1', nome: 'OpenAI', tipo: 'openai', temChave: true, urlPrecos: '', modelos: [{ id: 'gpt-5-mini', nome: 'GPT', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false, oferecer: true }, { id: 'gpt-4.1', nome: 'GPT 4.1', raciocinio: false, esforcos: [], formatacao: false, oferecer: true }, { id: 'gpt-5-nano', nome: 'GPT nano', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false, oferecer: false }, { id: 'gpt-5-turbo', nome: 'GPT turbo', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false, oferecer: false }],
    // Tabela de faixas (Frente F). O gpt-5-turbo só vale por ela: a Upp não o marcou para oferecer.
    faixas: { economica: { modelo: 'gpt-4.1', esforco: null }, equilibrada: { modelo: 'gpt-5-mini', esforco: 'medium' }, avancada: { modelo: 'gpt-5-turbo', esforco: 'high' } } }],
  registrarConsultaUso: () => undefined,
} as unknown as ProvedoresApi;

// Conhecimento: bases em memória (as linhas reais existem no banco por causa da FK dos vínculos).
interface BaseFalsa { baseId: string; nome: string; revisoes: Array<{ id: string; numero: number }>; arquivada: boolean }
const bases = new Map<string, BaseFalsa>();
const atual = (b: BaseFalsa) => b.revisoes[b.revisoes.length - 1]!;
const conhecimento = {
  validarRevisoes: async (_c: unknown, vs: Array<{ baseId: string; revisaoId: string }>) =>
    vs.map((v) => {
      const b = bases.get(v.baseId);
      const rev = b?.revisoes.some((r) => r.id === v.revisaoId) ?? false;
      const motivo = !b ? 'BASE_INEXISTENTE' : b.arquivada ? 'BASE_ARQUIVADA' : !rev ? 'REVISAO_INEXISTENTE' : null;
      return { ...v, baseExiste: !!b, baseArquivada: !!b?.arquivada, revisaoPertenceABase: rev, valido: motivo === null, motivo };
    }),
  revisoesDoRascunho: async (_c: unknown, vs: Array<{ baseId: string; revisaoId: string }>) =>
    vs.flatMap((v) => {
      const b = bases.get(v.baseId);
      const r = b?.revisoes.find((x) => x.id === v.revisaoId);
      return b && r ? [{ baseId: b.baseId, baseNome: b.nome, revisaoId: r.id, numero: r.numero, modeloEmbedding: 'demo-hash-v1', baseArquivada: b.arquivada, revisaoAtualId: atual(b).id, desatualizada: atual(b).id !== r.id }] : [];
    }),
  listarParaSelecao: async () =>
    [...bases.values()].filter((b) => !b.arquivada).map((b) => ({ baseId: b.baseId, nome: b.nome, descricao: '', tipo: 'MISTA', revisaoAtualId: atual(b).id, numeroRevisao: atual(b).numero, quantidadeItens: 1, itensProntos: 1, tamanhoBytes: 10, disponibilidade: 'disponivel', atualizadoEm: new Date() })),
} as unknown as ConhecimentoApi;

const auditados: string[] = [];
/** Evento inteiro (resumo e mudanças), para provar que o caminho do webhook nunca vai para a auditoria. */
const eventosAuditados: Array<{ tipo: string; resumo?: string; mudancas?: unknown }> = [];
const auditoria: AuditoriaApi = { registrar: async (_c, e) => void (auditados.push(e.tipo), eventosAuditados.push(e)), listar: async () => ({ itens: [], proximoCursor: null }) };
const eventos: EventoDominio[] = [];

let prisma: PrismaService;
let dono: pg.Client;
let repo: AgentesPrismaRepository;
let criar: CriarAgenteUseCase;
let duplicar: DuplicarAgenteUseCase;
let obter: ObterAgenteUseCase;
let listarUc: ListarAgentesUseCase;
let rascunho: AlterarRascunhoUseCase;
let conhecimentoUc: AlterarConhecimentoUseCase;
let arquivamento: AlterarArquivamentoUseCase;
let validacao: ObterValidacaoUseCase;
let publicar: PublicarAgenteUseCase;
let versoes: ConsultarVersoesUseCase;
let revisaoFinal: RevisaoFinalUseCase;
let restaurar: RestaurarVersaoUseCase;
let webhooks: WebhooksAgenteUseCase;
let consultaWebhook: ConsultarWebhookAgenteUseCase;
let criarWebhooks: (ambiente: ReturnType<typeof carregarAmbiente>) => WebhooksAgenteUseCase;
let acesso: ObterAcessoUseCase;
let baseRevisada: ProcessarBaseRevisadaUseCase;
let api: AgentesApiService;
let filaApi: FilaApiService;
let servicoAgente: ServicoAgente;
/** As migrações 0024/0025 estão aplicadas neste banco? Sem elas, os casos de cancelamento da fila ficam PULADOS. */
let migrado = false;

const falha = async (p: Promise<unknown>): Promise<ErroAplicacao> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ErroAplicacao);
    return e as ErroAplicacao;
  }
  throw new Error('esperava erro');
};

/** Publica e restaura como a tela faz: com a revisão do rascunho que está valendo. As recusas por revisão têm testes próprios. */
const revisaoAtual = (ctx: ContextoAcesso, agenteId: string) => repo.contarRevisoesRascunho(ctx, agenteId);
const publicarNaRevisaoAtual = async (ctx: ContextoAcesso, agenteId: string, nota: string) =>
  publicar.executar(ctx, agenteId, { nota, revisaoBase: await revisaoAtual(ctx, agenteId) });
const restaurarNaRevisaoAtual = async (ctx: ContextoAcesso, agenteId: string, numero: number, entrada: { confirmar?: boolean }) =>
  restaurar.executar(ctx, agenteId, numero, { ...entrada, revisaoBase: await revisaoAtual(ctx, agenteId) });

async function novoBase(tenantId: string, nome: string): Promise<BaseFalsa> {
  const baseId = randomUUID();
  const revId = randomUUID();
  await dono.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, revisao_atual_id, atualizado_em) VALUES ($1,$2,$3,NULL,now())`, [baseId, tenantId, nome]);
  const autor = randomUUID();
  await dono.query(`INSERT INTO knowledge_revisions (id, base_id, tenant_id, numero, modelo_embedding, autor_id) VALUES ($1,$2,$3,1,'demo-hash-v1',$4)`, [revId, baseId, tenantId, autor]);
  await dono.query(`UPDATE knowledge_bases SET revisao_atual_id = $1 WHERE id = $2`, [revId, baseId]);
  const b = { baseId, nome, revisoes: [{ id: revId, numero: 1 }], arquivada: false };
  bases.set(baseId, b);
  return b;
}

/** Grava no rascunho direto no banco: temperatura, memória e formatação são só da Upp, e nenhuma conta as altera pelo detalhe do cliente. */
const gravarNoRascunho = (agenteId: string, caminho: string, valor: unknown) =>
  dono.query(`UPDATE agents SET rascunho = jsonb_set(rascunho, $1::text[], $2::jsonb) WHERE id = $3`, [caminho.split('.'), JSON.stringify(valor), agenteId]);

/** Cria o agente como a criação o entrega: o nome dado no passo 1 já é o nome do agente (`identidade.nome`) e o nome da lista (G4, 21/12). */
async function criarAgente(ctx = gestorA, nome = `Agente ${randomUUID().slice(0, 6)}`, opcoes: { perfil?: string } = {}) {
  const agente = await criar.executar(ctx, { perfilId: opcoes.perfil ?? perfilId, nome });
  // Publicar exige o horário da equipe (PASSO 2 de 21/12): o agente de teste nasce com segunda a sexta, 08:00 às 18:00.
  await gravarNoRascunho(agente.id, 'horarios', { faixas: [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: '08:00', fim: '18:00' })), mensagemFora: '' });
  return agente;
}

/** Arquiva tudo que sobrou de testes anteriores no tenant. */
async function limpar(ctx: ContextoAcesso) {
  const p = await repo.listar(ctx.paraTenant(ctx.tenantId!), { estado: 'ATIVOS', pagina: 1, porPagina: 100 });
  for (const { agente } of p.itens) await arquivamento.arquivar(ctx, agente.id);
}

beforeAll(async () => {
  const ambiente = carregarAmbiente();
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b'], [tenantSem, 'sem']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1,$2,$3,now())`, [id, `teste-agentes-${n}-${sufixo}`, `Teste agentes ${n}`]);
  }
  const base = perfilBase({ 'ia.instrucoes': 'oculto', 'problemas.mensagem': 'leitura' });
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, situacao_catalogo, atualizado_em)
     VALUES ($1,$2,'',$3,'português do Brasil',$4,$5,$6,$7,$8,true,false,'PUBLICADO',now())`,
    [perfilId, `ZZ Perfil agentes ${sufixo}`, 'Função interna secreta do perfil', JSON.stringify(REGRAS_PROTEGIDAS_PADRAO), JSON.stringify({ ...configBase(), habilidades: { ativas: ['consultar_base', 'consultar_contato'] } }), JSON.stringify(base.permissoes), JSON.stringify(base.habilidades), JSON.stringify(LIMITES_BASE)],
  );
  for (const t of [tenantA, tenantB, tenantSem]) await dono.query(`INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1,$2)`, [perfilId, t]);
  const padroesConsumo = configBase() as Record<string, unknown> & { ia: Record<string, unknown> };
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, situacao_catalogo, atualizado_em)
     VALUES ($1,$2,'',$3,'português do Brasil',$4,$5,$6,$7,$8,true,false,'PUBLICADO',now())`,
    [
      perfilConsumoId,
      `ZZ Perfil consumo ${sufixo}`,
      'Função interna do perfil de consumo',
      JSON.stringify(REGRAS_PROTEGIDAS_PADRAO),
      JSON.stringify({ ...padroesConsumo, habilidades: { ativas: ['consultar_base', 'consultar_contato'] }, ia: { ...padroesConsumo.ia, tetoTokens: { ativo: true, valor: 1000 } } }),
      JSON.stringify(base.permissoes),
      JSON.stringify(base.habilidades),
      JSON.stringify({ ...LIMITES_BASE, 'consumo.limitePorMensagem': 1000, 'consumo.maximoAbsoluto': 50_000 }),
    ],
  );
  await dono.query(`INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1,$2)`, [perfilConsumoId, tenantB]);

  repo = new AgentesPrismaRepository(prisma);
  const transacao = new TransacaoPrisma(prisma);
  const emissor = new EventEmitter2({ wildcard: true, delimiter: '.' });
  emissor.onAny((_n, e) => void eventos.push(e as EventoDominio));
  const bus = new EventBus(emissor);
  const perfis = new PerfisApiService(new ObterPerfilDisponivelUseCase(new PerfisPrismaRepository(prisma)));
  const servico = new ServicoAgente(repo, perfis, conhecimento);
  servicoAgente = servico;
  const avaliador = new AvaliadorAgente(repo, repo, perfis, habilidades, provedores, conhecimento, empresas);
  const controle = new ControleAcesso(empresas);
  obter = new ObterAgenteUseCase(servico, avaliador, perfis, new DadosEmpresaPromptUseCase(empresas));
  listarUc = new ListarAgentesUseCase(servico, perfis);
  acesso = new ObterAcessoUseCase(controle);
  criar = new CriarAgenteUseCase(servico, transacao, controle, perfis, auditoria, habilidades, obter);
  duplicar = new DuplicarAgenteUseCase(servico, transacao, controle, auditoria, obter);
  rascunho = new AlterarRascunhoUseCase(servico, transacao, perfis, auditoria, provedores as unknown as ProvedoresApi, habilidades);
  conhecimentoUc = new AlterarConhecimentoUseCase(servico, transacao, perfis, conhecimento, auditoria, obter);
  arquivamento = new AlterarArquivamentoUseCase(servico, transacao, controle, auditoria, obter);
  const estimador = new EstimadorConsumo(new CodificadorTokensGpt(), new DadosEmpresaPromptUseCase(empresas));
  const conferidor = new ConferidorDestinos({ listarCatalogo: async () => ({ itens: [] }) } as never);
  validacao = new ObterValidacaoUseCase(servico, avaliador, estimador, perfis, conferidor);
  const checagem = new ChecagemConflitoService(new VerificadorConflitosDemonstracao(), new ChecagensConflitoPrismaRepository(prisma), carregarAmbiente());
  publicar = new PublicarAgenteUseCase(servico, avaliador, estimador, transacao, bus, perfis, empresas, auditoria, conferidor, checagem);
  versoes = new ConsultarVersoesUseCase(servico, perfis, habilidades, provedores);
  revisaoFinal = new RevisaoFinalUseCase(servico, avaliador, validacao, versoes, empresas, checagem);
  restaurar = new RestaurarVersaoUseCase(servico, transacao, perfis, auditoria, obter);
  const filaRepo = new FilaPrismaRepository(prisma);
  const fila = new FilaApiService(new EnfileirarJobUseCase(filaRepo), new RegistroHandlers(), filaRepo);
  filaApi = fila;
  migrado = await migracao0025Aplicada();
  criarWebhooks = (amb) => new WebhooksAgenteUseCase(servico, transacao, auditoria, empresas, fila, amb);
  webhooks = criarWebhooks({ ...carregarAmbiente(), MODO_DEMONSTRACAO: false });
  consultaWebhook = new ConsultarWebhookAgenteUseCase(servico, auditoria);
  baseRevisada = new ProcessarBaseRevisadaUseCase(servico, transacao, bus, auditoria);
  api = new AgentesApiService(new CompilarRascunhoUseCase(servico, avaliador), new ConsultasInternasUseCase(servico, new DadosEmpresaPromptUseCase(empresas), perfis), new RegistrarTesteValidoUseCase(servico, avaliador, transacao, new DadosEmpresaPromptUseCase(empresas)), new DadosEmpresaPromptUseCase(empresas));
});

afterAll(async () => {
  // Versões e revisões são imutáveis: os tenants de teste ficam (nomes únicos). Perfil volta a ficar inativo.
  await dono?.query(`UPDATE agent_profiles SET ativo = false WHERE id IN ($1, $2)`, [perfilId, perfilConsumoId]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('agentes (Postgres real)', () => {
  it('cria a partir do perfil: config inicial = padrões + o nome dado no passo 1 (nome do agente e da lista, G4), revisão 1, rascunho, sem canal', async () => {
    const a = await criarAgente(gestorA, '  Lia Teste  ');
    expect(a.estado).toBe('RASCUNHO');
    expect(a.nome).toBe('Lia Teste');
    // G4 (João, 21/12): o nome digitado na criação é o nome do agente, uma vez só. Substitui o "nasce vazio" de 19/12.
    expect((a.config.identidade as { nome: string }).nome).toBe('Lia Teste');
    // Com o nome dado, o passo 1 não tem pendência de nome.
    const passo1 = (await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'quem')!;
    expect(passo1.pendencias.map((p) => p.codigo)).not.toContain('NOME_OBRIGATORIO');
    expect(a.revisaoRascunho).toBe(1);
    expect(a.versaoPublicada).toBeNull();
    expect(auditados).toContain('agente.criado');
    await limpar(gestorA);
  });

  it('sem limite de agentes (18/12): criações simultâneas passam todas; acesso liberado', async () => {
    await limpar(gestorA);
    const resultados = await Promise.allSettled(Array.from({ length: 6 }, () => criarAgente(gestorA)));
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(6);
    expect((await repo.listar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 10 })).total).toBe(6);
    expect(await acesso.executar(gestorA)).toEqual({ acessoHabilitado: true });
    await limpar(gestorA);
  });

  it('dois do mesmo modelo pelo Duplicar; arquivar e restaurar sem vaga', async () => {
    const um = await criarAgente(gestorA, 'SDR equipe 1');
    const copia = await duplicar.executar(gestorA, um.id, { nome: 'SDR equipe 2' });
    expect(copia).toMatchObject({ estado: 'RASCUNHO', nome: 'SDR equipe 2', canal: { configurado: false }, versaoPublicada: null });
    await arquivamento.arquivar(gestorA, um.id);
    const restaurado = await arquivamento.restaurar(gestorA, um.id);
    expect(restaurado.estado).toBe('RASCUNHO');
    await limpar(gestorA);
  });

  it('catálogo: modelo em rascunho não cria agente, mas o agente que já nasceu dele continua funcionando', async () => {
    const a = await criarAgente(gestorA, 'Antes do rascunho');
    await dono.query(`UPDATE agent_profiles SET situacao_catalogo = 'RASCUNHO' WHERE id = $1`, [perfilId]);
    try {
      const e = await falha(criarAgente(gestorA));
      expect(e.codigo).toBe('PERFIL_NAO_ENCONTRADO');
      expect((await obter.executar(gestorA, a.id)).id).toBe(a.id);
      expect((await duplicar.executar(gestorA, a.id, { nome: 'Cópia do rascunho' })).estado).toBe('RASCUNHO');
    } finally {
      await dono.query(`UPDATE agent_profiles SET situacao_catalogo = 'PUBLICADO' WHERE id = $1`, [perfilId]);
    }
    await limpar(gestorA);
  });

  it('empresa sem acesso habilitado não cria nada', async () => {
    const e = await falha(criarAgente(gestorSem));
    expect(e.codigo).toBe('ACESSO_NAO_HABILITADO');
    expect(e.status).toBe(403);
    expect((await dono.query(`SELECT count(*)::int AS n FROM agents WHERE tenant_id = $1`, [tenantSem])).rows[0].n).toBe(0);
  });

  it('RLS e escopo: outra empresa recebe 404; leitor não escreve; Upp enxerga a empresa ativa [título legado: papéis sem sessão no produto hoje]', async () => {
    const a = await criarAgente();
    expect((await falha(obter.executar(gestorB, a.id))).status).toBe(404);
    expect((await falha(rascunho.executar(gestorB, a.id, { patch: { 'identidade.nome': 'X' } }))).status).toBe(404);
    expect((await falha(rascunho.executar(leitorA, a.id, { patch: { 'identidade.nome': 'X' } }))).status).toBe(403);
    expect((await obter.executar(leitorA, a.id)).id).toBe(a.id);
    expect((await obter.executar(uppEmA, a.id)).id).toBe(a.id);
    // Mesmo repetindo o id direto no repositório com o contexto errado, nada volta.
    expect(await repo.obter(gestorB, a.id, {})).toBeNull();
    await limpar(gestorA);
  });

  it('rascunho: campo oculto e somente leitura dão 403 com a lista [título legado: para o cliente o campo oculto virou 400 "Campo não reconhecido", SEC-08]; limite dá 400; cada alteração gera revisão', async () => {
    const a = await criarAgente();
    const oculto = await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.instrucoes': { ativas: true, texto: 'x' } } }));
    // SEC-08: para o cliente, campo OCULTO é indistinguível de campo desconhecido (mesmo status, código, mensagem e forma).
    const desconhecido = await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.campoQueNaoExiste': 'x' } }));
    expect(oculto).toMatchObject({ status: 400, codigo: 'DADOS_INVALIDOS' });
    const corpo = (e: { status: number; codigo: string; message: string; campos?: Array<{ campo: string; mensagem: string }> }) =>
      JSON.stringify({ status: e.status, codigo: e.codigo, mensagem: e.message, campos: (e.campos ?? []).map((c) => c.mensagem) });
    expect(corpo(oculto)).toBe(corpo(desconhecido));
    expect(JSON.stringify(oculto)).not.toMatch(/OCULTO|BLOQUEADO|bloquead/i);
    // A conta Upp não edita agente de cliente: 403, nunca o motivo real do campo.
    const emUpp = await falha(rascunho.executar(uppEmA, a.id, { patch: { 'ia.campoQueNaoExiste': 'x' } }));
    expect(emUpp.status).toBe(403);
    const leitura = await falha(rascunho.executar(gestorA, a.id, { patch: { 'problemas.mensagem': 'x' } }));
    expect(leitura.status).toBe(403);
    const longo = await falha(rascunho.executar(gestorA, a.id, { patch: { 'identidade.nome': 'N'.repeat(40) } }));
    expect(longo.status).toBe(400);
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Olá, tudo bem?' }, revisaoBase: 1 });
    expect(r.revisao).toBe(2);
    expect(auditados).toContain('agente.rascunho_alterado');
    // Nada vazou: o cliente não vê campo oculto, nem a função do perfil, nem regra interna.
    const det = await obter.executar(gestorA, a.id);
    const json = JSON.stringify(det);
    expect(json).not.toContain('Função interna secreta');
    expect(JSON.stringify((det.config as { ia: unknown }).ia)).not.toContain('instrucoes');
    // A Upp enxerga o campo oculto.
    expect(JSON.stringify(((await obter.executar(uppEmA, a.id)).config as { ia: unknown }).ia)).toContain('instrucoes');
    // O texto padrão da formatação vai em `constantes`; a folha de formatação é editável para o cliente.
    expect(det.constantes.instrucoesFormatacaoPadrao).toContain('WhatsApp');
    await limpar(gestorA);
  });

  it('conduta e temperatura: catálogo no detalhe, recusas, e temperatura zerada em modelo de raciocínio (inclusive na troca)', async () => {
    const a = await criarAgente(gestorA, 'Conduta e temp');
    const d = await obter.executar(gestorA, a.id);
    expect(d.catalogoConduta.map((r) => r.id)).toEqual(['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes']);
    expect(d.catalogoConduta.every((r) => r.texto.length > 10)).toBe(true);
    expect((d.config.regras as { conduta: string[] }).conduta).toEqual(d.catalogoConduta.map((r) => r.id));
    // A temperatura é só da Upp: o cliente nem recebe o campo.
    expect(d.config.ia).not.toHaveProperty('temperatura');

    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['nao-existe'] } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['foco', 'foco'] } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.temperatura': 1.5 } }))).status).toBe(400);
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['papel', 'foco'] } });
    expect((r.config.regras as { conduta: string[] }).conduta).toEqual(['foco', 'papel']);

    // Temperatura é só da Upp (retorno do Luciano de 19/12): o cliente não a edita, mas a troca de modelo continua zerando-a quando o modelo raciocina.
    expect(await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.temperatura': 0.4 } }))).toMatchObject({ status: 400, codigo: 'DADOS_INVALIDOS' });
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-4.1' } });
    await gravarNoRascunho(a.id, 'ia.temperatura', 0.4);
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.temperatura).toBe(0.4);
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-5-mini' } });
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.temperatura).toBeNull();
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-4.1' } });
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.temperatura).toBeNull();
    await limpar(gestorA);
  });

  it('troca para modelo sem raciocínio zera o esforço mesmo que o cliente não edite esforço', async () => {
    const a = await criarAgente(gestorA, 'Troca esforco');
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-5-mini', 'ia.esforco': 'high' } });
    expect(((await obter.executar(gestorA, a.id)).config.ia as { esforco: string | null }).esforco).toBe('high');
    // Troca só o modelo: o esforço antigo não pode sobrar.
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-4.1' } });
    expect((r.config.ia as { esforco: string | null }).esforco).toBeNull();
    await limpar(gestorA);
  });

  it('SDR (QA de 21/12, achado 3): escolher "registrar no CRM" liga "Criar card no CRM"; voltar para outro objetivo não desliga', async () => {
    const a = await criarAgente(gestorA, 'SDR com CRM');
    const ativas = async () => ((await obter.executar(gestorA, a.id)).config.habilidades as { ativas: string[] }).ativas;
    const objetivos = ['qualificar', 'registrar-crm'].map((id) => ({ id, titulo: id, descricao: 'x', perguntas: [], exemplos: [] }));
    const antes = (await dono.query(`SELECT habilidades FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].habilidades;
    await dono.query(`UPDATE agent_profiles SET objetivos = $2, habilidades = habilidades || '{"criar_card_crm":"edicao"}'::jsonb WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    habilidadesExtras.push('criar_card_crm');
    try {
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      expect(await ativas()).not.toContain('criar_card_crm');
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'registrar-crm' } });
      expect(await ativas()).toContain('criar_card_crm');
      // Voltar não desliga: não dá para saber se foi o cliente que ligou.
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      expect(await ativas()).toContain('criar_card_crm');
      // O cliente desliga à mão e isso vale: gravar outra coisa com o mesmo objetivo não religa.
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'registrar-crm' } });
      const semCard = (await ativas()).filter((h) => h !== 'criar_card_crm');
      await rascunho.executar(gestorA, a.id, { patch: { 'habilidades.ativas': semCard } });
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'registrar-crm', 'identidade.saudacao': 'Olá!' } });
      expect(await ativas()).toEqual(semCard);
      // Perfil que trava a ação (só leitura): o objetivo não a liga.
      await dono.query(`UPDATE agent_profiles SET habilidades = habilidades || '{"criar_card_crm":"leitura"}'::jsonb WHERE id = $1`, [perfilId]);
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'registrar-crm' } });
      expect(await ativas()).toEqual(semCard);
    } finally {
      habilidadesExtras.length = 0;
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb, habilidades = $2 WHERE id = $1`, [perfilId, JSON.stringify(antes)]);
    }
  });

  it('mensagem de problema em branco volta ao texto padrão do modelo; com texto, vale o texto (QA de 21/12, achado 9)', async () => {
    const a = await criarAgente(gestorA, 'Mensagem de problema');
    const mensagem = async () => ((await obter.executar(gestorA, a.id)).config.problemas as { mensagem: string }).mensagem;
    const padrao = (await dono.query(`SELECT padroes->'problemas'->>'mensagem' AS m FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].m as string;
    expect(padrao.trim()).not.toBe('');
    // Neste perfil de teste a mensagem é somente leitura: aqui o cliente pode editá-la, como nos perfis do catálogo (permissão 'edicao').
    await dono.query(`UPDATE agent_profiles SET permissoes = permissoes || '{"problemas.mensagem":"edicao"}'::jsonb WHERE id = $1`, [perfilId]);
    try {
      await rascunho.executar(gestorA, a.id, { patch: { 'problemas.mensagem': 'Tive um problema aqui. Já volto.' } });
      expect(await mensagem()).toBe('Tive um problema aqui. Já volto.');
      const r = await rascunho.executar(gestorA, a.id, { patch: { 'problemas.mensagem': '   ' } });
      expect((r.config.problemas as { mensagem: string }).mensagem).toBe(padrao.trim());
      expect(await mensagem()).toBe(padrao.trim());
    } finally {
      await dono.query(`UPDATE agent_profiles SET permissoes = permissoes || '{"problemas.mensagem":"leitura"}'::jsonb WHERE id = $1`, [perfilId]);
    }
  });

  it('lista: sem objetivo escolhido, o resumo é a descrição do modelo do catálogo (QA de 21/12, achado 14)', async () => {
    const a = await criarAgente(gestorA, 'Sem objetivo');
    const resumo = async () => (await listarUc.executar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 50 })).itens.find((i) => i.id === a.id)!.resumo;
    expect(await resumo()).toBeNull();
    const objetivos = [{ id: 'qualificar', titulo: 'Qualificar leads', descricao: 'x', perguntas: [], exemplos: [] }];
    await dono.query(`UPDATE agent_profiles SET descricao = '  Recebe interessados e encaminha.  ', objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    try {
      expect(await resumo()).toBe('Recebe interessados e encaminha.');
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      expect(await resumo()).toBe('Qualificar leads');
    } finally {
      await dono.query(`UPDATE agent_profiles SET descricao = '', objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
    }
  });

  it('lista: o resumo do agente é o título do objetivo escolhido (vazio = nulo); campos removidos da identidade (apresentação e apelido) são desconhecidos', async () => {
    const a = await criarAgente(gestorA, 'Com resumo');
    const resumo = async () => (await listarUc.executar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 50 })).itens.find((i) => i.id === a.id)!.resumo;
    expect(await resumo()).toBeNull();
    const objetivos = [{ id: 'qualificar', titulo: `${'Qualificar leads. '.repeat(15)}`, descricao: 'x', perguntas: [], exemplos: [] }];
    await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    try {
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      const r = (await resumo())!;
      expect(r.startsWith('Qualificar leads.')).toBe(true);
      expect(Array.from(r).length).toBe(160);
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
    }
    for (const campo of ['identidade.apresentacao', 'identidade.apelido']) {
      const e = await falha(rascunho.executar(gestorA, a.id, { patch: { [campo]: 'x' } }));
      expect([400, 403]).toContain(e.status);
    }
    expect((await obter.executar(gestorA, a.id)).config.identidade).toMatchObject({ nome: 'Com resumo', assinar: false });
    expect(Object.keys((await obter.executar(gestorA, a.id)).config.identidade as object).sort()).toEqual(['assinar', 'encerramento', 'nome', 'saudacao']);
    await limpar(gestorA);
  });

  it('objetivo: as respostas às perguntas percorrem rascunho, prompt e versão publicada (Frente P)', async () => {
    const a = await criarAgente(gestorA, 'Com objetivo');
    expect((await obter.executar(gestorA, a.id)).config.objetivo).toEqual({ id: null, respostas: {} });
    const objetivos = [
      {
        id: 'qualificar',
        titulo: 'Qualificar contatos',
        descricao: 'Entende o interesse.',
        perguntas: [
          { id: 'foco', texto: 'Quem o agente deve priorizar?', tipo: 'texto' },
          { id: 'passa-preco', texto: 'O agente pode passar preço?', tipo: 'sim_nao', instrucaoSim: 'Informe só preços da base.', instrucaoNao: 'Não informe preço.' },
          { id: 'periodo', texto: 'Qual período?', tipo: 'escolha', opcoes: ['Dia', 'Semana'] },
        ],
        exemplos: [],
      },
    ];
    await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    try {
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar' } });
      const patch = (respostas: unknown) => rascunho.executar(gestorA, a.id, { patch: { 'objetivo.respostas': respostas } });
      // Validação: limite do texto (300 por padrão), tipo errado, escolha fora da lista, pergunta que não existe.
      expect((await falha(patch({ foco: 'x'.repeat(301) }))).status).toBe(400);
      expect((await falha(patch({ 'passa-preco': 'sim' }))).status).toBe(400);
      expect((await falha(patch({ periodo: 'Ano' }))).status).toBe(400);
      expect((await falha(patch({ inventada: 'x' }))).status).toBe(400);
      const r = await patch({ foco: '  Quem pede orçamento.  ', 'passa-preco': false, periodo: 'Dia' });
      expect((r.config.objetivo as { respostas: unknown }).respostas).toEqual({ foco: 'Quem pede orçamento.', 'passa-preco': false, periodo: 'op-1' }); // a opção é guardada pelo id (21/12)
      const snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.promptCompilado).toContain('## Objetivo do agente');
      expect(snap.promptCompilado).toContain('Resposta: Quem pede orçamento.');
      expect(snap.promptCompilado).toContain('O agente pode passar preço? Resposta: Não');
      expect(snap.promptCompilado).toContain('Não informe preço.');
      expect(snap.promptCompilado).not.toContain('Informe só preços da base.');
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicarNaRevisaoAtual(gestorA, a.id, 'Com objetivo');
      const publicada = (await api.obterVersaoPublicada(gestorA, a.id))!;
      expect(publicada.config.objetivo).toEqual({ id: 'qualificar', respostas: { foco: 'Quem pede orçamento.', 'passa-preco': false, periodo: 'op-1' } });
      // O gateway confere o acesso dos Gestores (GA-1) pelas respostas da versão publicada, nunca pelas do rascunho.
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.respostas': { foco: 'Mudou só no rascunho.', 'passa-preco': false, periodo: 'op-1' } } });
      expect((await api.obterSnapshotParaAcao(gestorA, publicada.versaoId, 'producao'))!.respostas).toEqual({ foco: 'Quem pede orçamento.', 'passa-preco': false, periodo: 'op-1' });
      // O cliente não vê as orientações da Upp (instrucaoSim/Nao) no perfil que recebe.
      expect(JSON.stringify((await obter.executar(gestorA, a.id)).perfil)).not.toContain('Informe só preços da base.');
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
    }
    await limpar(gestorA);
  });

  it('PR T2: "obrigatório se" em pergunta, card e objetivo; /validation segue a resposta de agora (verdadeiro e falso)', async () => {
    const a = await criarAgente(gestorA, 'Obrigatório se');
    const objetivos = [
      {
        id: 'cobrar',
        titulo: 'Cobrar',
        descricao: 'x',
        exemplos: [],
        perguntas: [
          { id: 'juros', texto: 'Pode informar os juros?', tipo: 'sim_nao' },
          { id: 'detalhe', texto: 'Qual a regra?', tipo: 'texto', obrigatoriaSe: { pergunta: 'juros', resposta: true } },
          { id: 'fora', texto: 'E quem é de fora?', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'Passar' }, { id: 'op-2', texto: 'Indicar o site' }] },
        ],
        exige: [{ campo: 'empresa.site', se: { pergunta: 'fora', resposta: 'op-2' } }],
      },
      { id: 'relatorio', titulo: 'Relatório', descricao: 'x', exemplos: [], perguntas: [] },
    ];
    const card = (id: string, obrigatorioSe: unknown) => ({ id, titulo: `Card ${id}`, paraQueServe: 'x', exemplo: 'x', orientacoes: [], obrigatorio: false, obrigatorioSe });
    const cardsAntes = (await dono.query(`SELECT cards_base FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].cards_base;
    await dono.query(`UPDATE agent_profiles SET objetivos = $2, cards_base = $3 WHERE id = $1`, [
      perfilId,
      JSON.stringify(objetivos),
      JSON.stringify([card('card-juros', { pergunta: 'juros', resposta: true }), card('card-relatorio', { objetivos: ['relatorio'] })]),
    ]);
    const pendencias = async () =>
      (await validacao.executar(gestorA, a.id)).etapas.flatMap((e) => e.pendencias.map((p) => `${e.id}:${p.codigo}:${p.referencia ?? ''}:${p.bloqueia ?? ''}`)).filter((p) => /PERGUNTA_OBRIGATORIA|CARD_BASE_OBRIGATORIO|EXIGENCIA_DO_OBJETIVO/.test(p));
    const patch = (p: Record<string, unknown>) => rascunho.executar(gestorA, a.id, { patch: p });
    try {
      await patch({ 'objetivo.id': 'cobrar' });
      // Tudo falso: nada obrigatório.
      await patch({ 'objetivo.respostas': { juros: false, fora: 'op-1' } });
      expect(await pendencias()).toEqual([]);
      // Juros = Sim: a pergunta "detalhe" e o card do juros viram obrigatórios.
      await patch({ 'objetivo.respostas': { juros: true, fora: 'op-1' } });
      expect(await pendencias()).toEqual([
        'objetivo:PERGUNTA_OBRIGATORIA:detalhe:publicacao',
        'conhecimento:CARD_BASE_OBRIGATORIO:card-juros:publicacao',
      ]);
      // A pergunta respondida sai; o card continua (sem base).
      await patch({ 'objetivo.respostas': { juros: true, detalhe: '2% ao mês', fora: 'op-1' } });
      expect(await pendencias()).toEqual(['conhecimento:CARD_BASE_OBRIGATORIO:card-juros:publicacao']);
      // "Indicar o site" com a empresa sem site: a exigência do objetivo.
      await patch({ 'objetivo.respostas': { juros: false, fora: 'op-2' } });
      expect(await pendencias()).toEqual(['conhecimento:EXIGENCIA_DO_OBJETIVO:empresa.site:publicacao']);
      expect((await validacao.executar(gestorA, a.id)).podePublicar).toBe(false);
      // Outro objetivo: só o card que depende dele.
      await patch({ 'objetivo.id': 'relatorio' });
      expect(await pendencias()).toEqual(['conhecimento:CARD_BASE_OBRIGATORIO:card-relatorio:publicacao']);
      // O detalhe do agente leva o nível de agora e a condição, para a tela recalcular.
      const cards = (await obter.executar(gestorA, a.id)).conhecimento!.cards;
      expect(cards.map((c) => [c.id, c.obrigatorio, c.obrigatorioSe])).toEqual([
        ['card-juros', false, { pergunta: 'juros', resposta: true }],
        ['card-relatorio', true, { objetivos: ['relatorio'] }],
      ]);
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb, cards_base = $2 WHERE id = $1`, [perfilId, JSON.stringify(cardsAntes)]);
    }
    await limpar(gestorA);
  });

  it('Passo 2: temas a evitar salvam sempre; sem transferência válida a pendência TEMAS_SEM_TRANSFERENCIA trava só a publicação', async () => {
    const a = await criarAgente(gestorA, 'Respostas padrão');
    const antes = (await dono.query(`SELECT habilidades FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].habilidades;
    const patch = (p: Record<string, unknown>) => rascunho.executar(gestorA, a.id, { patch: p });
    const ativas = async () => ((await obter.executar(gestorA, a.id)).config.habilidades as { ativas: string[] }).ativas;
    const achar = async () => {
      const v = await validacao.executar(gestorA, a.id);
      return { v, p: v.etapas.flatMap((e) => e.pendencias.map((x) => ({ ...x }))).filter((x) => x.codigo === 'TEMAS_SEM_TRANSFERENCIA') };
    };
    habilidadesExtras.push('transferir_para_equipe');
    await dono.query(`UPDATE agent_profiles SET habilidades = habilidades || '{"transferir_para_equipe":"edicao"}'::jsonb WHERE id = $1`, [perfilId]);
    try {
      // Sem temas: nada.
      expect((await achar()).p).toEqual([]);
      // Temas com a transferência desligada: o rascunho SALVA e a pendência aparece só na publicação.
      const r = await patch({ 'regras.temasEvitar': ['Negociação de dívida', 'Cancelamento'], 'regras.informacoesMencionar': ['Frete grátis acima de R$ 200'] });
      expect((r.config.regras as { temasEvitar: string[] }).temasEvitar).toEqual(['Negociação de dívida', 'Cancelamento']);
      const sem = await achar();
      expect(sem.p).toEqual([expect.objectContaining({ etapa: 'regras', campo: 'regras.temasEvitar', bloqueia: 'publicacao' })]);
      expect(sem.v.podePublicar).toBe(false);
      expect(sem.v.podeTestar).toBe(true);
      // Religar a transferência resolve.
      await patch({ 'habilidades.ativas': [...(await ativas()), 'transferir_para_equipe'] });
      expect((await achar()).p).toEqual([]);
      // Desligar de novo traz a pendência de volta; apagar os temas também a resolve.
      await patch({ 'habilidades.ativas': (await ativas()).filter((h) => h !== 'transferir_para_equipe') });
      expect((await achar()).p).toHaveLength(1);
      await patch({ 'regras.temasEvitar': [] });
      expect((await achar()).p).toEqual([]);
      // Limites: 50 itens e 300 caracteres por item.
      expect((await patch({ 'regras.temasEvitar': Array.from({ length: 50 }, (_, i) => `Tema ${i}`) })).config.regras).toBeDefined();
      expect((await falha(patch({ 'regras.temasEvitar': Array.from({ length: 51 }, (_, i) => `Tema ${i}`) }))).status).toBe(400);
      expect((await falha(patch({ 'regras.informacoesMencionar': ['x'.repeat(301)] }))).status).toBe(400);
      expect((await patch({ 'regras.informacoesMencionar': ['x'.repeat(300)] })).config.regras).toBeDefined();
    } finally {
      habilidadesExtras.length = 0;
      await dono.query(`UPDATE agent_profiles SET habilidades = $2 WHERE id = $1`, [perfilId, JSON.stringify(antes)]);
    }
    await limpar(gestorA);
  });

  it('Passo 2: o campo "Temas a evitar" some ou fica só de leitura para o cliente conforme o perfil, e herda o nível de "regras.cliente" sem migração', async () => {
    const a = await criarAgente(gestorA, 'Temas e permissão');
    const antes = (await dono.query(`SELECT permissoes FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].permissoes;
    const com = (nivel: string | null) => {
      const p = { ...antes } as Record<string, string>;
      delete p['regras.temasEvitar'];
      delete p['regras.informacoesMencionar'];
      if (nivel) { p['regras.temasEvitar'] = nivel; p['regras.informacoesMencionar'] = nivel; }
      return JSON.stringify(p);
    };
    const patch = (p: Record<string, unknown>) => rascunho.executar(gestorA, a.id, { patch: p });
    try {
      // Perfil antigo, sem as chaves novas: vale o nível de "regras.cliente" (edição no perfil de teste).
      await dono.query(`UPDATE agent_profiles SET permissoes = $2 WHERE id = $1`, [perfilId, com(null)]);
      expect((await patch({ 'regras.informacoesMencionar': ['Garantia de 12 meses'] })).config.regras).toBeDefined();
      for (const nivel of ['leitura', 'oculto']) {
        await dono.query(`UPDATE agent_profiles SET permissoes = $2 WHERE id = $1`, [perfilId, com(nivel)]);
        const e = await falha(patch({ 'regras.temasEvitar': ['Política'] }));
        expect([400, 403]).toContain(e.status);
      }
    } finally {
      await dono.query(`UPDATE agent_profiles SET permissoes = $2 WHERE id = $1`, [perfilId, JSON.stringify(antes)]);
    }
    await limpar(gestorA);
  });

  it('PR T1: link, id de opção e "Outro" são conferidos ao gravar o rascunho; a resposta segue valendo com o texto novo da opção', async () => {
    const a = await criarAgente(gestorA, 'Respostas por id');
    const pergunta = (opcaoTexto: string) => [
      {
        id: 'resolver',
        titulo: 'Orientar',
        descricao: 'x',
        exemplos: [],
        perguntas: [
          { id: 'pagina-status', texto: 'Página de status dos serviços (link)', tipo: 'link' },
          { id: 'periodo', texto: 'Qual período?', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'Dia' }, { id: 'op-2', texto: opcaoTexto }] },
          { id: 'pergunta-antes', texto: 'O que ele pergunta antes?', tipo: 'multipla', opcoes: [{ id: 'op-1', texto: 'Quando' }, { id: 'op-2', texto: 'Onde' }], maximo: 2, permiteOutro: true },
        ],
      },
    ];
    await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(pergunta('Semana'))]);
    try {
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'resolver' } });
      const patch = (respostas: unknown) => rascunho.executar(gestorA, a.id, { patch: { 'objetivo.respostas': respostas } });
      const linkInvalido = await falha(patch({ 'pagina-status': 'status da empresa' }));
      expect(linkInvalido.status).toBe(400);
      expect(JSON.stringify(linkInvalido)).toContain('Informe um link completo, começando com http:// ou https://.');
      expect((await falha(patch({ 'pagina-status': 'ftp://status.exemplo.com.br' }))).status).toBe(400);
      expect((await falha(patch({ periodo: 'op-9' }))).status).toBe(400);
      expect((await falha(patch({ 'pergunta-antes': ['op-7'] }))).status).toBe(400);
      expect((await falha(patch({ 'pergunta-antes': [`outro:${'x'.repeat(61)}`] }))).status).toBe(400);
      expect((await falha(patch({ 'pergunta-antes': ['op-1', 'op-2', 'outro:Mais um'] }))).status).toBe(400); // o "Outro" conta para o máximo
      // Nada foi gravado nas recusas.
      expect((await obter.executar(gestorA, a.id)).config.objetivo).toEqual({ id: 'resolver', respostas: {} });

      const r = await patch({ 'pagina-status': 'https://status.exemplo.com.br', periodo: 'op-2', 'pergunta-antes': ['op-2', `outro:${'y'.repeat(60)}`] });
      expect((r.config.objetivo as { respostas: unknown }).respostas).toEqual({
        'pagina-status': 'https://status.exemplo.com.br',
        periodo: 'op-2',
        'pergunta-antes': ['op-2', `outro:${'y'.repeat(60)}`],
      });
      // A Upp troca o texto da opção: a resposta continua valendo e o prompt usa o texto novo.
      await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(pergunta('Semana inteira'))]);
      const snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.promptCompilado).toContain('Qual período? Resposta: Semana inteira');
      expect(snap.promptCompilado).toContain('https://status.exemplo.com.br');
      expect(snap.promptCompilado).toContain('y'.repeat(60));
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
    }
    await limpar(gestorA);
  });

  it('versão publicada com mensagem de problema vazia: a leitura traz o texto padrão ATUAL do modelo, sem mudar versões, snapshots nem revisões', async () => {
    const a = await criarAgente(gestorA, 'Versão antiga');
    // Agente publicado antes do PR #50: a versão guardou a mensagem vazia. Hoje o editor não deixa salvar vazio; aqui o rascunho é esvaziado
    // direto no banco, antes de publicar, como estava nos agentes antigos (agent_versions é imutável e não é tocada).
    await dono.query(`UPDATE agents SET rascunho = jsonb_set(rascunho, '{problemas,mensagem}', '"  "'::jsonb) WHERE id = $1`, [a.id]);
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Sem mensagem de problema');
    const marca = async () => {
      const r = await dono.query(
        `SELECT (SELECT md5(coalesce(string_agg(v::text, '|' ORDER BY v.id), '')) FROM agent_versions v WHERE v.agent_id = $1) AS versoes,
                (SELECT md5(coalesce(string_agg(s::text, '|' ORDER BY s.id), '')) FROM test_snapshots s WHERE s.agent_id = $1) AS snapshots,
                (SELECT md5(coalesce(string_agg(d::text, '|' ORDER BY d.id), '')) FROM draft_revisions d WHERE d.agent_id = $1) AS revisoes,
                (SELECT count(*)::int FROM agent_versions v WHERE v.agent_id = $1) AS n`,
        [a.id],
      );
      return r.rows[0];
    };
    const antes = await marca();
    expect(antes.n).toBe(1);
    const padraoOriginal = (await dono.query(`SELECT padroes->'problemas'->>'mensagem' AS m FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].m as string;
    try {
      const v = (await api.obterVersaoPublicada(gestorA, a.id))!;
      expect(v.config.problemas.mensagem.trim()).toBe('');
      expect(v.problemaPadraoDoModelo).toBe(padraoOriginal.trim());
      // O texto é o padrão ATUAL do modelo: a Upp muda o perfil e o próximo atendimento já usa o novo, sem republicar.
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', '"  Outro padrão do modelo.  "'::jsonb) WHERE id = $1`, [perfilId]);
      expect((await api.obterVersaoPublicada(gestorA, a.id))!.problemaPadraoDoModelo).toBe('Outro padrão do modelo.');
      // Modelo sem texto padrão: nulo (o atendimento usa o texto fixo).
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', '"   "'::jsonb) WHERE id = $1`, [perfilId]);
      expect((await api.obterVersaoPublicada(gestorA, a.id))!.problemaPadraoDoModelo).toBeNull();
    } finally {
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', to_jsonb($2::text)) WHERE id = $1`, [perfilId, padraoOriginal]);
    }
    expect(await marca()).toEqual(antes);
    await limpar(gestorA);
  });

  it('problemaPadraoDoModelo (chat de teste): texto ATUAL do modelo do agente, sem espaços nas pontas; nulo sem texto, sem agente ou de outra empresa', async () => {
    const a = await criarAgente(gestorA, 'Padrão no teste');
    const padraoOriginal = (await dono.query(`SELECT padroes->'problemas'->>'mensagem' AS m FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].m as string;
    try {
      expect(await api.problemaPadraoDoModelo(gestorA, a.id)).toBe(padraoOriginal.trim());
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', '"  Outro padrão do modelo.  "'::jsonb) WHERE id = $1`, [perfilId]);
      expect(await api.problemaPadraoDoModelo(gestorA, a.id)).toBe('Outro padrão do modelo.');
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', '"   "'::jsonb) WHERE id = $1`, [perfilId]);
      expect(await api.problemaPadraoDoModelo(gestorA, a.id)).toBeNull();
    } finally {
      await dono.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{problemas,mensagem}', to_jsonb($2::text)) WHERE id = $1`, [perfilId, padraoOriginal]);
    }
    expect(await api.problemaPadraoDoModelo(gestorA, randomUUID())).toBeNull();
    expect(await api.problemaPadraoDoModelo(gestorB, a.id)).toBeNull();
    await limpar(gestorA);
  });

  it('tom (TOM-2): só tom.preset; preset válido grava, inválido e os campos removidos dão 400; publicar guarda o tom na versão e no hash', async () => {
    const a = await criarAgente(gestorA, 'Só o tom');
    expect((await obter.executar(gestorA, a.id)).config.tom).toEqual({ preset: 'proximo' });
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'informal' } }))).status).toBe(400);
    // Campo que saiu, enviado por cliente de API antigo: 400, como o `csat` no SAU-1 (João, 18/12).
    for (const [campo, valor] of [['tom.exemplo', 'Claro!'], ['tom.formato', 'curta'], ['tom.notas', 'Sem gírias.']] as const) {
      const erro = await falha(rascunho.executar(gestorA, a.id, { patch: { [campo]: valor } }));
      expect(erro.status, campo).toBe(400);
    }
    const antes = await api.compilarRascunho(gestorA, a.id);
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'formal' } });
    expect(r.config.tom).toEqual({ preset: 'formal' });
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.hash).not.toBe(antes.hash);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    const pub = await publicarNaRevisaoAtual(gestorA, a.id, 'Tom formal');
    const versao = (await api.obterVersaoPublicada(gestorA, a.id))!;
    expect(versao.config.tom).toEqual({ preset: 'formal' });
    expect(versao.hash).toBe(snap.hash);
    expect(pub.hash).toBe(snap.hash);
    await limpar(gestorA);
  });

  it('saudação e encerramento (SAU-2): nascem com a sugestão do tom padrão; encerramento vazio é aceito; 151 caracteres dão 400; entram na versão e no hash', async () => {
    const a = await criarAgente(gestorA, 'Com saudação');
    const sugestao = sugerir(TOM_PADRAO);
    const det = await obter.executar(gestorA, a.id);
    expect(det.config.identidade).toMatchObject({ saudacao: sugestao.saudacao, encerramento: sugestao.encerramento });
    expect((det.config.identidade as { saudacao: string }).saudacao).toContain('{{nome}}');
    for (const campo of ['identidade.saudacao', 'identidade.encerramento']) {
      expect((await falha(rascunho.executar(gestorA, a.id, { patch: { [campo]: 'a'.repeat(151) } }))).status, campo).toBe(400);
    }
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.encerramento': '' } });
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Com saudação');
    expect((await api.obterVersaoPublicada(gestorA, a.id))!.config.identidade).toMatchObject({ saudacao: sugestao.saudacao, encerramento: '' });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    const hashDe = async () => (await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash;
    const hashPublicado = await hashDe();
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Olá! Sou {{nome}}, da {{empresa}}.' } });
    expect(await hashDe()).not.toBe(hashPublicado);
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO_COM_ALTERACOES', alteracoesPendentes: true });
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': sugestao.saudacao } });
    expect(await hashDe()).toBe(hashPublicado);
    await limpar(gestorA);
  });

  it('quem é o agente: escolhe o objetivo da lista do catálogo, as respostas seguem as perguntas e o comportamento saiu (DEV-364)', async () => {
    const a = await criarAgente(gestorA, 'Quem é o agente');
    const det = await obter.executar(gestorA, a.id);
    expect(det.config.objetivo).toEqual({ id: null, respostas: {} });
    expect(det.config).not.toHaveProperty('comportamento');
    expect((await validacao.executar(gestorA, a.id)).etapas.map((e) => e.id).slice(0, 6)).toEqual(['quem', 'objetivo', 'identidade', 'regras', 'conhecimento', 'horarios']);

    // O campo saiu: patch com ele é campo desconhecido.
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'x' } }))).status).toBe(400);
    // Perfil sem objetivos: nenhum id vale.
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualquer' } }))).codigo).toBe('OBJETIVO_INVALIDO');
    // O campo "Detalhes do objetivo" saiu: patch com ele é campo desconhecido.
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'x' } }))).status).toBe(400);
    // Sem objetivo no perfil, nenhuma pergunta existe.
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.respostas': { foco: 'x' } } }))).status).toBe(400);

    // Com a lista no catálogo: escolhe um id da lista; o título e a descrição do catálogo vão ao prompt sem o delimitador do cliente.
    const objetivos = [{ id: 'qualificar', titulo: 'Qualificar contatos', descricao: 'Entende o interesse e passa para a equipe.', perguntas: [{ id: 'foco', texto: 'Quem priorizar?', tipo: 'texto', limite: 300 }], exemplos: [] }];
    await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    try {
      expect((await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'objetivo')!.pendencias.map((p) => p.codigo)).toEqual(['SEM_OBJETIVO']);
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'qualificar', 'objetivo.respostas': { foco: 'Priorize quem já é cliente.' } } });
      const snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.promptCompilado).toContain('Objetivo escolhido: Qualificar contatos');
      expect(snap.promptCompilado).toContain('Priorize quem já é cliente.');
      expect(snap.promptCompilado).not.toContain('## Comportamento da conversa');
      expect((await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'objetivo')!.pendencias).toEqual([]);

      // Objetivo retirado do catálogo: bloqueia só a publicação.
      await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify([{ ...objetivos[0], id: 'outro' }])]);
      const quem = (await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'objetivo')!;
      expect(quem.pendencias).toEqual([expect.objectContaining({ campo: 'objetivo.id', codigo: 'OBJETIVO_INDISPONIVEL', bloqueia: 'publicacao' })]);
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
    }
    await limpar(gestorA);
  });

  it('quem é o agente: rascunho gravado antes da mudança, com comportamento, carrega e compila sem ele', async () => {
    // Sem horário da equipe, como o agente gravado antes dele: o hash gravado na criação tem de bater com o de depois de editar e desfazer.
    const a = await criar.executar(gestorA, { perfilId, nome: 'Formato antigo' });
    const hashAntes = (await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash;
    await dono.query(`UPDATE agents SET rascunho = rascunho || '{"comportamento":{"descricao":"Roteiro antigo"}}'::jsonb WHERE id = $1`, [a.id]);
    expect((await obter.executar(gestorA, a.id)).config).not.toHaveProperty('comportamento');
    expect((await api.compilarRascunho(gestorA, a.id)).promptCompilado).not.toContain('Roteiro antigo');

    // Editar e desfazer volta ao hash de antes: o comportamento antigo não entra no hash.
    const original = ((await obter.executar(gestorA, a.id)).config.identidade as { saudacao: string }).saudacao;
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Algo' } });
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': original } });
    expect((await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash).toBe(hashAntes);
    await limpar(gestorA);
  });

  it('horário da equipe: faixas juntadas ao salvar com aviso, publicar sem horário bloqueia só a publicação, e o agente sem horário mantém o hash', async () => {
    // Agente sem horário, como os gravados antes dele: o hash da criação continua o mesmo depois de editar e desfazer o horário.
    const a = await criar.executar(gestorA, { perfilId, nome: 'Horário da equipe' });
    const hashSem = (await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash;
    expect((await obter.executar(gestorA, a.id)).config.horarios).toEqual({ faixas: [], mensagemFora: '' });

    // Sem faixas: bloqueia SÓ a publicação, na etapa do horário; o teste segue liberado. O aviso é da conta, que não decide o horário da empresa.
    const antes = await validacao.executar(gestorA, a.id);
    expect(antes.podeTestar).toBe(true);
    expect(antes.podePublicar).toBe(false);
    expect(antes.etapas.find((e) => e.id === 'horarios')!.pendencias).toEqual([expect.objectContaining({ campo: 'horarios.faixas', codigo: 'HORARIO_NAO_DEFINIDO', bloqueia: 'publicacao' })]);
    expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Sem horário'))).codigo).toBe('PUBLICACAO_BLOQUEADA');

    // Faixas que se sobrepõem ou se encostam viram uma só; o servidor devolve os dias juntados para a tela avisar.
    const r = await rascunho.executar(gestorA, a.id, {
      patch: {
        'horarios.faixas': [
          { dia: 1, inicio: '13:00', fim: '18:00' },
          { dia: 1, inicio: '08:00', fim: '12:00' },
          { dia: 1, inicio: '12:00', fim: '13:00' },
          { dia: 2, inicio: '22:00', fim: '24:00' },
        ],
        'horarios.mensagemFora': '  Voltamos amanhã.  ',
      },
    });
    expect(r.diasComFaixasJuntadas).toEqual([1]);
    expect(r.config.horarios).toEqual({
      faixas: [
        { dia: 1, inicio: '08:00', fim: '18:00' },
        { dia: 2, inicio: '22:00', fim: '24:00' },
      ],
      mensagemFora: 'Voltamos amanhã.',
    });

    // Limites e formato: 29 faixas, orientação com mais de 300 caracteres, faixa invertida.
    const muitas = Array.from({ length: 29 }, (_, i) => ({ dia: i % 7, inicio: `0${i % 5}:00`, fim: `0${i % 5}:30` })).map((f, i) => ({ ...f, inicio: `${String(i % 24).padStart(2, '0')}:00`, fim: `${String(i % 24).padStart(2, '0')}:30`, dia: Math.floor(i / 7) % 7 }));
    expect([400, 422]).toContain((await falha(rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [...muitas, ...muitas.map((f) => ({ ...f, dia: (f.dia + 4) % 7 }))].slice(0, 40) } }))).status);
    expect([400, 422]).toContain((await falha(rascunho.executar(gestorA, a.id, { patch: { 'horarios.mensagemFora': 'x'.repeat(301) } }))).status);
    expect([400, 422]).toContain((await falha(rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [{ dia: 1, inicio: '18:00', fim: '08:00' }] } }))).status);

    // Conta somente leitura não altera o horário.
    expect((await falha(rascunho.executar(leitorA, a.id, { patch: { 'horarios.mensagemFora': 'Outra' } }))).status).toBe(403);

    // Com horário, publica; apagar o horário volta ao hash de antes.
    const depois = await validacao.executar(gestorA, a.id);
    expect(depois.etapas.find((e) => e.id === 'horarios')!.pendencias.filter((p) => p.bloqueia)).toEqual([]);
    await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [], 'horarios.mensagemFora': '' } });
    expect((await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash).toBe(hashSem);
    await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [{ dia: 1, inicio: '08:00', fim: '18:00' }] } });
    const pub = await publicarNaRevisaoAtual(gestorA, a.id, 'Com horário');
    expect(pub.versao.numero).toBe(1);

    // Comparador por etapa (DEV-366): o horário não tem folha no perfil e mesmo assim aparece, com os dois campos, para quem vê o agente.
    await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [{ dia: 1, inicio: '08:00', fim: '17:00' }], 'horarios.mensagemFora': 'Voltamos amanhã.' } });
    await publicarNaRevisaoAtual(gestorA, a.id, 'Horário menor');
    for (const ctx of [gestorA, leitorA]) {
      const { etapas } = await versoes.comparar(ctx, a.id, 1, 2);
      expect(etapas.map((e) => [e.etapa, e.titulo, e.mudancas.map((m) => [m.campo, m.tipo])])).toEqual([
        ['horarios', 'Horário da equipe', [['horarios.faixas', 'editado'], ['horarios.mensagemFora', 'adicionado']]],
      ]);
    }
    const resumoV2 = (await versoes.obter(gestorA, a.id, 2)).resumo;
    expect(resumoV2.find((e) => e.etapa === 'horarios')!.itens.map((i) => i.valor.texto)).toEqual(['1 dia com atendimento', 'Voltamos amanhã.']);
    await limpar(gestorA);
  });

  it('Gestor de Relatórios só com "Agentes de IA" publica sem horário; trocar o objetivo volta a exigir, e o horário preenchido fica', async () => {
    const objetivos = ['relatorio-atendimento', 'relatorio-agentes', 'relatorio-completo'].map((id) => ({ id, titulo: id, descricao: 'x', perguntas: [], exemplos: [] }));
    await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
    try {
      const a = await criar.executar(gestorA, { perfilId, nome: 'Gestor sem horário' });
      const escolher = (id: string) => rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': id } });
      const pendencias = async () => (await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'horarios')!.pendencias.map((p) => p.codigo);
      const obrigatorio = async () => (await obter.executar(gestorA, a.id)).horarioEquipeObrigatorio;

      for (const id of ['relatorio-atendimento', 'relatorio-completo']) {
        await escolher(id);
        expect([id, await pendencias(), await obrigatorio()]).toEqual([id, ['HORARIO_NAO_DEFINIDO'], true]);
        expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Sem horário'))).codigo).toBe('PUBLICACAO_BLOQUEADA');
      }
      await escolher('relatorio-agentes');
      expect([await pendencias(), await obrigatorio()]).toEqual([[], false]);
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Só agentes de IA')).versao.numero).toBe(1);
      expect((await obter.executar(gestorA, a.id)).promptDesatualizado).toBe(false);

      // Outro objetivo volta a exigir, mesmo com uma versão já publicada sem horário.
      await escolher('relatorio-completo');
      expect([await pendencias(), await obrigatorio()]).toEqual([['HORARIO_NAO_DEFINIDO'], true]);
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Os dois'))).codigo).toBe('PUBLICACAO_BLOQUEADA');

      // Horário preenchido não é apagado pela troca de objetivo.
      const faixas = [{ dia: 1, inicio: '08:00', fim: '18:00' }];
      await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': faixas, 'horarios.mensagemFora': 'Voltamos amanhã.' } });
      for (const id of ['relatorio-agentes', 'relatorio-atendimento']) {
        await escolher(id);
        expect((await obter.executar(gestorA, a.id)).config.horarios).toEqual({ faixas, mensagemFora: 'Voltamos amanhã.' });
      }
      expect(await pendencias()).toEqual([]);
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
      await limpar(gestorA);
    }
  });

  it('Gestores: o detalhe diz que ele conversa com o gestor e traz as sugestões próprias, mesmo com o objetivo oculto; o texto do agente não muda (E4.2)', async () => {
    const a = await criarAgente(gestorA, 'Vira gestor');
    const antes = await obter.executar(gestorA, a.id);
    expect(antes.conversaComGestor).toBe(false);
    expect(new Set(antes.catalogoTons.map((t) => t.saudacao)).size).toBe(6);
    const permissoes = (await dono.query(`SELECT permissoes FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0]!.permissoes;
    await dono.query(`UPDATE agent_profiles SET objetivos = $2, permissoes = $3 WHERE id = $1`, [perfilId, JSON.stringify([{ id: 'resumir', titulo: 'Resumir', descricao: '', perguntas: [], exemplos: [] }]), JSON.stringify({ ...permissoes, 'objetivo.id': 'oculto' })]);
    try {
      const det = await obter.executar(gestorA, a.id);
      expect(det.conversaComGestor).toBe(true);
      expect(det.perfil.objetivos).toEqual([]);
      expect(new Set(det.catalogoTons.map((t) => `${t.saudacao}|${t.encerramento}`))).toEqual(new Set(['Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?|']));
      expect(det.config.identidade).toEqual(antes.config.identidade);
      const revisao = await revisaoFinal.executar(gestorA, a.id);
      expect(revisao.etapas.find((e) => e.etapa === 'identidade')!.resumo.map((i) => i.campo)).not.toContain('identidade.assinar');
    } finally {
      await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb, permissoes = $2 WHERE id = $1`, [perfilId, JSON.stringify(permissoes)]);
      await limpar(gestorA);
    }
  });

  it('assinar: grava no rascunho, nome só de símbolos bloqueia, apelido removido é campo desconhecido, e o prompt reflete a folha', async () => {
    const a = await criarAgente(gestorA, 'Com assinatura');
    const det = await obter.executar(gestorA, a.id);
    expect(det.config.identidade).toMatchObject({ assinar: false });
    expect(det.config.identidade).not.toHaveProperty('apelido');

    const desconhecido = await falha(rascunho.executar(gestorA, a.id, { patch: { 'identidade.apelido': 'Beatriz' } }));
    expect([400, 403]).toContain(desconhecido.status);

    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.assinar': true, 'identidade.nome': '***' } });
    const v = await validacao.executar(gestorA, a.id);
    expect(v.podePublicar).toBe(false);
    expect(v.etapas.find((e) => e.id === 'quem')!.pendencias.filter((p) => p.bloqueia)).toEqual([
      expect.objectContaining({ campo: 'identidade.nome', codigo: 'NOME_INVALIDO_PARA_ASSINAR', bloqueia: 'teste_e_publicacao' }),
    ]);

    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.nome': 'Beatriz' } });
    expect((await validacao.executar(gestorA, a.id)).podePublicar).toBe(true);
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.promptCompilado).toContain('O sistema já assina cada mensagem com o nome do agente');
    expect(snap.promptCompilado).not.toMatch(/[Aa]pelido/);
    await limpar(gestorA);
  });

  it('objetivo.id: perfil que oculta a folha dá o erro de campo não reconhecido; só leitura dá 403', async () => {
    const a = await criarAgente(gestorA, 'Folha por perfil');
    const nivel = (n: string) => dono.query(`UPDATE agent_profiles SET permissoes = jsonb_set(permissoes, '{objetivo.id}', to_jsonb($1::text)) WHERE id = $2`, [n, perfilId]);
    try {
      await nivel('oculto');
      const oculto = await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'x' } }));
      const desconhecido = await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.campoQueNaoExiste': 'x' } }));
      expect(oculto).toMatchObject({ status: 400, codigo: 'DADOS_INVALIDOS' });
      const corpo = (e: { status: number; codigo: string; message: string; campos?: Array<{ campo: string; mensagem: string }> }) =>
        JSON.stringify({ status: e.status, codigo: e.codigo, mensagem: e.message, campos: (e.campos ?? []).map((c) => c.mensagem) });
      expect(corpo(oculto)).toBe(corpo(desconhecido));
      expect((await obter.executar(gestorA, a.id)).config.objetivo).not.toHaveProperty('id');
      await nivel('leitura');
      expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': 'x' } }))).status).toBe(403);
      expect((await obter.executar(gestorA, a.id)).config.objetivo).toMatchObject({ id: null });
    } finally {
      await nivel('edicao');
    }
    await limpar(gestorA);
  });

  it('objetivo.id: perfil gravado antes da folha nova herda o nível do texto do objetivo', async () => {
    const a = await criarAgente(gestorA, 'Perfil antigo');
    const antes = (await dono.query(`SELECT permissoes FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0].permissoes;
    try {
      await dono.query(`UPDATE agent_profiles SET permissoes = (permissoes - 'objetivo.id') || '{"objetivo.descricao":"leitura"}'::jsonb WHERE id = $1`, [perfilId]);
      expect((await obter.executar(gestorA, a.id)).perfil.permissoes['objetivo.id']).toBe('leitura');
      expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': null } }))).status).toBe(403);
    } finally {
      await dono.query(`UPDATE agent_profiles SET permissoes = $1::jsonb WHERE id = $2`, [JSON.stringify(antes), perfilId]);
    }
    await limpar(gestorA);
  });

  it('concorrência otimista: revisaoBase velha dá 409 RASCUNHO_DESATUALIZADO com a revisão atual', async () => {
    const a = await criarAgente();
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Um' }, revisaoBase: 1 });
    const e = await falha(rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Dois' }, revisaoBase: 1 }));
    expect(e).toMatchObject({ status: 409, codigo: 'RASCUNHO_DESATUALIZADO', detalhes: { revisaoAtual: 2 } });
    await limpar(gestorA);
  });

  it('conhecimento: vincula a revisão atual, bloqueia base de outra empresa e sinaliza revisão nova sem trocar a fixada', async () => {
    const a = await criarAgente();
    const base = await novoBase(tenantA, 'Manual');
    const alheia = await novoBase(tenantB, 'Alheia');
    const r = await conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: base.baseId }] });
    expect(r.agente.conhecimento!.vinculos).toHaveLength(1);
    expect((await falha(conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: base.baseId }, { baseId: base.baseId }] }))).status).toBe(400);
    // Base de outra empresa: o conhecimento (real) diz que não existe; aqui o dublê só conhece o que está em `bases`.
    bases.delete(alheia.baseId);
    expect((await falha(conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: base.baseId }, { baseId: alheia.baseId }] }))).status).toBe(400);

    const fixada = base.revisoes[0]!.id;
    const nova = { id: randomUUID(), numero: 2 };
    await dono.query(`INSERT INTO knowledge_revisions (id, base_id, tenant_id, numero, modelo_embedding, autor_id) VALUES ($1,$2,$3,2,'demo-hash-v1',$4)`, [nova.id, base.baseId, tenantA, randomUUID()]);
    base.revisoes.push(nova);
    await baseRevisada.executar({ tenantId: tenantA, baseId: base.baseId, revisaoId: nova.id, numero: 2, motivo: 'ITEM_ALTERADO', arquivada: false } as never);
    const det = await obter.executar(gestorA, a.id);
    expect(det.alertasBase.length).toBeGreaterThan(0);
    expect(det.conhecimento!.vinculos[0]!.revisaoId).toBe(fixada);
    expect(eventos.some((e) => e.nome === 'agente.alerta_base')).toBe(true);

    // Base arquivada: bloqueia a publicação até remover o vínculo.
    base.arquivada = true;
    await baseRevisada.executar({ tenantId: tenantA, baseId: base.baseId, revisaoId: null, numero: null, motivo: 'ARQUIVADA', arquivada: true } as never);
    const v = await validacao.executar(gestorA, a.id);
    expect(v.podePublicar).toBe(false);
    await conhecimentoUc.executar(gestorA, a.id, { vinculos: [] });
    await limpar(gestorA);
  });

  it('formatação: o cliente não escolhe o modelo; vazio ou que o provedor não tem é resolvido na compilação, sem pendência e sem mexer no rascunho', async () => {
    const a = await criarAgente(gestorA, 'Formatação');
    for (const modelo of [null, 'modelo-que-nao-existe']) {
      await gravarNoRascunho(a.id, 'formatacao.modelo', modelo);
      const v = await validacao.executar(gestorA, a.id);
      expect(v.etapas.find((e) => e.id === 'respostas')!.pendencias).toEqual([]);
      expect(v).toMatchObject({ podePublicar: true, podeTestar: true });
      const snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.pendencias).toEqual([]);
      // Sem recomendado no provedor de teste, vale o modelo do próprio agente.
      expect(snap.execucao.formatacao).toMatchObject({ modelo: snap.execucao.modelo });
      expect((await repo.obter(gestorA, a.id, {}))!.rascunho.formatacao.modelo).toBe(modelo);
    }
    // Modelo comum do mesmo provedor: sem esforço e temperatura 0 no manifesto. Modelo de raciocínio: o menor esforço, sem temperatura.
    await gravarNoRascunho(a.id, 'formatacao.modelo', 'gpt-4.1');
    expect((await api.compilarRascunho(gestorA, a.id)).execucao.formatacao).toMatchObject({ modelo: 'gpt-4.1', esforco: null, temperatura: 0 });
    await gravarNoRascunho(a.id, 'formatacao.modelo', 'gpt-5-mini');
    expect((await api.compilarRascunho(gestorA, a.id)).execucao.formatacao).toMatchObject({ modelo: 'gpt-5-mini', esforco: 'low', temperatura: null });
    await limpar(gestorA);
  });

  it('escolha simples do modelo: o cliente só troca para um modelo oferecido; o que o agente já usa e o recomendado do perfil sempre valem', async () => {
    const a = await criarAgente(gestorA, 'Escolha do modelo');
    // O detalhe leva o recomendado do perfil (padrões), para o selo "Recomendado".
    expect(a.iaRecomendada).toEqual({ provedorId: 'prov-1', modelo: 'gpt-5-mini', esforco: 'medium' });
    // Modelo que a Upp não marcou: recusado, e o rascunho não muda.
    const recusa = await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-5-nano' } }));
    expect(recusa).toMatchObject({ status: 400, codigo: 'MODELO_NAO_OFERECIDO' });
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.modelo).toBe('gpt-5-mini');
    // Oferecido: passa, e o nível de raciocínio vai junto.
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-4.1', 'ia.esforco': null } });
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.modelo).toBe('gpt-4.1');
    // O que o agente já usa não é recusado mesmo se a Upp tirar a marca; o recomendado do perfil também não.
    await gravarNoRascunho(a.id, 'ia.modelo', 'gpt-5-nano');
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.esforco': 'high' } });
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-5-nano' } });
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-5-mini' } });
    await limpar(gestorA);
  });

  it('faixa do Modelo de IA: ia.faixa grava modelo e raciocínio da tabela do provedor, inclusive um modelo que a Upp não marcou para oferecer', async () => {
    const a = await criarAgente(gestorA, 'Faixa do modelo');
    const ia = async () => (await repo.obter(gestorA, a.id, {}))!.rascunho.ia;
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.faixa': 'avancada' } });
    expect(await ia()).toMatchObject({ provedorId: 'prov-1', modelo: 'gpt-5-turbo', esforco: 'high' });
    // Modelo sem raciocínio: o raciocínio e a temperatura saem.
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.faixa': 'economica' } });
    expect(await ia()).toMatchObject({ modelo: 'gpt-4.1', esforco: null });
    // Sem mandar o provedor, vale o que o agente já usa.
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.faixa': 'equilibrada' } });
    expect(await ia()).toMatchObject({ provedorId: 'prov-1', modelo: 'gpt-5-mini', esforco: 'medium' });
    // Fora da faixa, o modelo da tabela também vale (é a escolha por faixa); um modelo que nem a tabela nem a Upp oferecem segue recusado.
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-5-turbo' } });
    const recusa = await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-5-nano' } }));
    expect(recusa).toMatchObject({ status: 400, codigo: 'MODELO_NAO_OFERECIDO' });
    await limpar(gestorA);
  });

  it('faixa do Modelo de IA: faixa que não existe é recusada, e o rascunho não muda', async () => {
    const a = await criarAgente(gestorA, 'Faixa inválida');
    for (const faixa of ['premium', null, 3]) {
      expect(await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.faixa': faixa } }))).toMatchObject({ status: 400, codigo: 'FAIXA_INVALIDA' });
    }
    expect(await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-que-nao-existe', 'ia.faixa': 'economica' } }))).toMatchObject({ status: 400, codigo: 'FAIXA_INDISPONIVEL' });
    expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.modelo).toBe('gpt-5-mini');
    await limpar(gestorA);
  });

  it('faixa do Modelo de IA: vale mesmo se o perfil esconde o raciocínio do cliente, mas não se o perfil trava o modelo', async () => {
    const a = await criarAgente(gestorA, 'Faixa e perfil');
    const nivel = (campo: string, n: string) => dono.query(`UPDATE agent_profiles SET permissoes = jsonb_set(permissoes, ARRAY[$1::text], to_jsonb($2::text)) WHERE id = $3`, [campo, n, perfilId]);
    try {
      await nivel('ia.esforco', 'oculto');
      await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.faixa': 'avancada' } });
      expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia).toMatchObject({ modelo: 'gpt-5-turbo', esforco: 'high' });
      await nivel('ia.modelo', 'leitura');
      const recusa = await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.faixa': 'economica' } }));
      expect(recusa).toMatchObject({ status: 403, codigo: 'CAMPO_BLOQUEADO' });
      expect((await repo.obter(gestorA, a.id, {}))!.rascunho.ia.modelo).toBe('gpt-5-turbo');
    } finally {
      await nivel('ia.esforco', 'edicao');
      await nivel('ia.modelo', 'edicao');
    }
    await limpar(gestorA);
  });

  it('prompt desatualizado: publicado, rascunho igual e comportamento diferente (identidade) libera republicar, mesmo sem teste novo', async () => {
    const a = await criarAgente(gestorA, 'Prompt velho');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    // Publicado, rascunho igual, mas o compilador gera outro prompt (aqui: a função do perfil mudou): sem "alterações pendentes",
    // `promptDesatualizado` avisa, o teste antigo deixa de valer e republicar continua possível depois de testar de novo.
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
    const perfilDoAgente = `(SELECT profile_id FROM agents WHERE id = $1)`;
    await dono.query(`UPDATE agent_profiles SET funcao = funcao || ' (ajuste de formato)' WHERE id = ${perfilDoAgente}`, [a.id]);
    try {
      const velho = await obter.executar(gestorA, a.id);
      expect(velho).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false, promptDesatualizado: true, testeValido: false });
      // Sem teste novo, republica e o aviso some.
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Prompt novo')).versao.numero).toBe(2);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: false });
    } finally {
      await dono.query(`UPDATE agent_profiles SET funcao = replace(funcao, ' (ajuste de formato)', '') WHERE id = ${perfilDoAgente}`, [a.id]);
    }
    await limpar(gestorA);
  });

  it('CA-6 (método do perfil): preencher o método avisa os publicados, republica sem exigir novo teste e não mexe na versão publicada; alterar de novo avisa de novo; vazio não avisa', async () => {
    const SENTINELA = `SENTINELA-METODO-${randomUUID()}`;
    const a = await criarAgente(gestorA, 'Método do perfil');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    const publicado = (await versoes.obter(uppEmA, a.id, 1)).promptCompilado;
    expect(publicado).not.toContain('## Método do perfil');
    // Método vazio (padrão): nenhum aviso.
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
    const definir = (m: string) => dono.query(`UPDATE agent_profiles SET metodo = $1 WHERE id = (SELECT profile_id FROM agents WHERE id = $2)`, [m, a.id]);
    try {
      await definir(`${SENTINELA} passo 1`);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false, promptDesatualizado: true, testeValido: false });
      // A versão publicada segue com o prompt antigo (sem o método) até republicar.
      expect((await versoes.obter(uppEmA, a.id, 1)).promptCompilado).toBe(publicado);
      const snap2 = await api.compilarRascunho(gestorA, a.id);
      expect(snap2.promptCompilado).toContain(`${SENTINELA} passo 1`);
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Com método')).versao.numero).toBe(2);
      expect((await versoes.obter(uppEmA, a.id, 2)).promptCompilado).toContain(`${SENTINELA} passo 1`);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: false });
      // Alterar o método de novo: aviso de novo.
      await definir(`${SENTINELA} passo 1 e passo 2`);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ promptDesatualizado: true, testeValido: false });
      // Limpar o método: o prompt volta a ser o da versão 1, mas a versão publicada (2) tinha método, então ainda há aviso.
      await definir('');
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ promptDesatualizado: true });
    } finally {
      await dono.query(`UPDATE agent_profiles SET metodo = '' WHERE id = $1`, [perfilId]);
    }
    await limpar(gestorA);
  });

  it('cartão do catálogo (descrição e selos do perfil, PR D5): trocar o texto não acende "Publique de novo", não invalida o teste e não muda o prompt', async () => {
    const a = await criarAgente(gestorA, 'Cartão do catálogo');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    const cartaoAntes = (await dono.query(`SELECT descricao, selos FROM agent_profiles WHERE id = (SELECT profile_id FROM agents WHERE id = $1)`, [a.id])).rows[0];
    try {
      await dono.query(
        `UPDATE agent_profiles SET descricao = 'Cartão novo, escrito pela Upp.', selos = '["Selo novo", "Outro selo"]'::jsonb WHERE id = (SELECT profile_id FROM agents WHERE id = $1)`,
        [a.id],
      );
      const depois = await api.compilarRascunho(gestorA, a.id);
      expect(depois.promptCompilado).toBe(snap.promptCompilado);
      expect(depois.hash).toBe(snap.hash);
      expect(depois.identidade).toBe(snap.identidade);
      expect(depois.promptCompilado).not.toContain('Cartão novo');
      expect(depois.promptCompilado).not.toContain('Selo novo');
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Nada novo'))).codigo).toBe('SEM_ALTERACOES');
    } finally {
      await dono.query(`UPDATE agent_profiles SET descricao = $2, selos = $3::jsonb WHERE id = (SELECT profile_id FROM agents WHERE id = $1)`, [a.id, cartaoAntes.descricao, JSON.stringify(cartaoAntes.selos)]);
    }
    await limpar(gestorA);
  });

  it('só o texto muda (descrição de habilidade com uso estático): hash completo muda, mas sem aviso, teste válido e publicar dá SEM_ALTERACOES', async () => {
    const a = await criarAgente(gestorA, 'Só redação');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    try {
      descricaoDoCatalogo.set('consultar_base', 'Descrição do catálogo reescrita.');
      const depois = await api.compilarRascunho(gestorA, a.id);
      expect(depois.promptCompilado).toBe(snap.promptCompilado);
      expect(depois.identidade).toBe(snap.identidade);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Nada novo'))).codigo).toBe('SEM_ALTERACOES');
    } finally {
      descricaoDoCatalogo.clear();
    }
    await limpar(gestorA);
  });

  it('versão publicada sem marca (meta antigo) mostra o aviso de prompt desatualizado', async () => {
    const a = await criarAgente(gestorA, 'Versão sem marca');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ promptDesatualizado: false });
    // Simula a versão gravada antes da identidade existir (o meta só tinha o hash do rascunho). A versão é imutável (trigger), então entra
    // uma linha nova, igual à publicada mas sem a marca, e passa a ser a vigente.
    const antigaId = randomUUID();
    await dono.query(
      `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, origem, autor_id, autor_nome)
       SELECT $2, agent_id, tenant_id, 2, config #- '{meta,formatoVersao}' #- '{meta,identidade}', prompt_compilado, execucao, hash, 'Sem marca', origem, autor_id, autor_nome
       FROM agent_versions WHERE agent_id = $1 AND numero = 1`,
      [a.id, antigaId],
    );
    await dono.query(`UPDATE agents SET versao_publicada_id = $1 WHERE id = $2`, [antigaId, a.id]);
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: true });
    await limpar(gestorA);
  });

  it('teste_hash antigo (hash completo do texto) não vale: testeValido é false até testar de novo', async () => {
    const a = await criarAgente(gestorA, 'Teste antigo');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await dono.query(`UPDATE agents SET teste_hash = $1, teste_em = now() WHERE id = $2`, [snap.hash, a.id]);
    expect((await obter.executar(gestorA, a.id)).testeValido).toBe(false);
    expect(await api.testeValidoPara(gestorA, a.id, snap.identidade)).toBe(false);
    expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade)).toBe(true);
    expect((await obter.executar(gestorA, a.id)).testeValido).toBe(true);
    await limpar(gestorA);
  });

  it('registrarTesteValido com a identidade de um rascunho que mudou durante o teste devolve false e não marca', async () => {
    const a = await criarAgente(gestorA, 'Mudou no teste');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Mudou durante o teste' } });
    expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade)).toBe(false);
    expect((await obter.executar(gestorA, a.id)).testeValido).toBe(false);
    await limpar(gestorA);
  });

  it('P3: editar os dados da empresa não muda o hash nem acende "desatualizado", e os dados atuais chegam por dadosEmpresaParaExecucao', async () => {
    const a = await criarAgente(gestorA, 'Empresa editada');
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.promptCompilado).not.toContain('Celulares');
    expect(snap.promptCompilado).toContain('{{DADOS_EMPRESA_ATUAIS}}');
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
    const antes = { ...cadastro };
    try {
      expect((await api.dadosEmpresaParaExecucao(gestorA, 'publicado')).dados).toContain('Produtos e serviços: Celulares');
      Object.assign(cadastro, { nome: 'Outro Nome', setor: 'Serviços', produtos: 'Consultoria', diferenciais: 'Atendimento 24h', publicoAlvo: 'Empresas' });
      expect((await api.compilarRascunho(gestorA, a.id)).hash).toBe(snap.hash);
      expect((await api.compilarRascunho(gestorA, a.id)).identidade).toBe(snap.identidade);
      // O teste usa o rascunho da empresa: mudá-lo deixa o agente "não testado" (EMP-4; João, 18/12, item 56). Neste fake, as duas fontes são iguais.
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: false });
      const atual = await api.dadosEmpresaParaExecucao(gestorA, 'publicado');
      expect(atual.dados).toContain('Empresa: Outro Nome');
      expect(atual.dados).toContain('Consultoria');
      expect(atual.dados).not.toContain('Celulares');
      expect(atual.publicoAlvo).toContain('Empresas');
    } finally {
      Object.assign(cadastro, antes);
    }
    await limpar(gestorA);
  });

  describe('EMP-4: o indicador de "testada" considera o rascunho da empresa (João, 18/12, como dono da E5; item 56)', () => {
    const mudarEmpresa = (mudanca: Partial<typeof cadastro>) => Object.assign(cadastro, mudanca);

    it('mudar o rascunho da empresa deixa o agente "não testado" no editor, na validação e no chat; voltar ao mesmo texto volta a valer', async () => {
      const a = await criarAgente(gestorA, 'Testada c/ empresa');
      const snap = await api.compilarRascunho(gestorA, a.id);
      const antes = { ...cadastro };
      try {
        expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade)).toBe(true);
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(true);
        expect((await validacao.executar(gestorA, a.id)).testeValido).toBe(true);
        expect(await api.testeValidoPara(gestorA, a.id, snap.identidade)).toBe(true);

        mudarEmpresa({ setor: 'Serviços' });
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(false);
        expect((await validacao.executar(gestorA, a.id)).testeValido).toBe(false);
        expect(await api.testeValidoPara(gestorA, a.id, snap.identidade)).toBe(false);
        // O rascunho do agente não mudou: a identidade de comportamento continua a mesma.
        expect((await api.compilarRascunho(gestorA, a.id)).identidade).toBe(snap.identidade);

        mudarEmpresa({ setor: antes.setor });
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(true);
      } finally {
        mudarEmpresa(antes);
      }
      await limpar(gestorA);
    });

    it('testar de novo depois de mudar a empresa marca como testada com a empresa nova', async () => {
      const a = await criarAgente(gestorA, 'Testada de novo');
      const snap = await api.compilarRascunho(gestorA, a.id);
      const antes = { ...cadastro };
      try {
        await api.registrarTesteValido(gestorA, a.id, snap.identidade);
        mudarEmpresa({ diferenciais: 'Outro diferencial' });
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(false);
        expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade, undefined, await api.impressaoEmpresaDoTeste(gestorA))).toBe(true);
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(true);
      } finally {
        mudarEmpresa(antes);
      }
      await limpar(gestorA);
    });

    it('empresa mudada durante o teste: registrarTesteValido com a impressão de antes devolve false e não marca', async () => {
      const a = await criarAgente(gestorA, 'Empresa mudou');
      const snap = await api.compilarRascunho(gestorA, a.id);
      const antes = { ...cadastro };
      try {
        const impressao = await api.impressaoEmpresaDoTeste(gestorA);
        mudarEmpresa({ publicoAlvo: 'Outro público' });
        expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade, undefined, impressao)).toBe(false);
        expect((await obter.executar(gestorA, a.id)).testeValido).toBe(false);
      } finally {
        mudarEmpresa(antes);
      }
      await limpar(gestorA);
    });

    it('publicar grava testada:false na auditoria quando a empresa mudou depois do teste', async () => {
      const a = await criarAgente(gestorA, 'Publica c/ mudança');
      const snap = await api.compilarRascunho(gestorA, a.id);
      const antes = { ...cadastro };
      try {
        await api.registrarTesteValido(gestorA, a.id, snap.identidade);
        mudarEmpresa({ nome: 'Nome novo' });
        await publicarNaRevisaoAtual(gestorA, a.id, 'Empresa mudou');
        const evento = eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1);
        expect(evento?.mudancas).toMatchObject({ testada: false });
      } finally {
        mudarEmpresa(antes);
      }
      await limpar(gestorA);
    });
  });

  describe('publicar sem exigir teste (o teste é só indicador; a auditoria grava testada)', () => {
    const ultimaPublicacao = () => eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1);

    it('primeira publicação sem nenhum teste: versão 1, auditoria testada:false e só versao, nota e testada (sem conteúdo de prompt)', async () => {
      const a = await criarAgente(gestorA, 'Sem teste nenhum');
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ testeValido: false });
      const r = await publicarNaRevisaoAtual(gestorA, a.id, 'Direto');
      expect(r.versao.numero).toBe(1);
      const ev = ultimaPublicacao()!;
      // O bloco `consumo` é só medida (números e códigos; nunca texto).
      expect(ev.mudancas).toMatchObject({ versao: 1, nota: 'Direto', testada: false });
      expect(Object.keys(ev.mudancas as object).sort()).toEqual(['checagem', 'conflitoConfirmado', 'consumo', 'nota', 'testada', 'versao']);
      expect(JSON.stringify((ev.mudancas as { consumo: unknown }).consumo)).not.toMatch(/[A-Za-zÀ-ú]{25,}/);
      const prompt = (await api.obterVersaoPublicada(gestorA, a.id))!.promptCompilado;
      expect(JSON.stringify(ev)).not.toContain(prompt.slice(0, 80));
      expect(Object.keys(ev.mudancas as object).sort()).toEqual(['checagem', 'conflitoConfirmado', 'consumo', 'nota', 'testada', 'versao']);
      await limpar(gestorA);
    });

    it('publicar depois de um teste válido grava testada:true; editar depois do teste e publicar grava testada:false', async () => {
      const a = await criarAgente(gestorA, 'Teste depois edição');
      const snap = await api.compilarRascunho(gestorA, a.id);
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicarNaRevisaoAtual(gestorA, a.id, 'Testada');
      expect(ultimaPublicacao()?.mudancas).toMatchObject({ versao: 1, testada: true });
      await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Outra saudação' } });
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Editada sem testar')).versao.numero).toBe(2);
      expect(ultimaPublicacao()?.mudancas).toMatchObject({ versao: 2, testada: false });
      await limpar(gestorA);
    });

    it('pendência bloqueante continua dando 400 PUBLICACAO_BLOQUEADA, com ou sem teste', async () => {
      const a = await criarAgente(gestorA, 'Bloqueado');
      await rascunho.executar(gestorA, a.id, { patch: { 'identidade.assinar': true, 'identidade.nome': '***' } });
      const sem = await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Tentativa'));
      expect(sem).toMatchObject({ status: 400, codigo: 'PUBLICACAO_BLOQUEADA' });
      await dono.query('UPDATE agents SET teste_hash = $1, teste_em = now() WHERE id = $2', [(await api.compilarRascunho(gestorA, a.id)).identidade, a.id]);
      const com = await falha(publicarNaRevisaoAtual(gestorA, a.id, 'Tentativa com teste'));
      expect(com).toMatchObject({ status: 400, codigo: 'PUBLICACAO_BLOQUEADA' });
      await limpar(gestorA);
    });

    it('SEM_ALTERACOES continua valendo sem teste; restaurar e publicar sem testar funciona com testada:false', async () => {
      const a = await criarAgente(gestorA, 'Restaurar sem teste');
      await publicarNaRevisaoAtual(gestorA, a.id, 'V1 sem teste');
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'De novo'))).codigo).toBe('SEM_ALTERACOES');
      await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Mudou para a V2' } });
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'V2 sem teste')).versao.numero).toBe(2);
      await restaurarNaRevisaoAtual(gestorA, a.id, 1, { confirmar: true });
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ testeValido: false, alteracoesPendentes: true });
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Volta à V1')).versao.numero).toBe(3);
      expect(ultimaPublicacao()?.mudancas).toMatchObject({ versao: 3, testada: false });
      await limpar(gestorA);
    });
  });

  it('publicação: o teste é indicador (testada na auditoria); cria versão imutável; rascunho segue editável; restaurar não publica', async () => {
    const a = await criarAgente(gestorA, 'Publicável');
    expect((await validacao.executar(gestorA, a.id)).podePublicar).toBe(true);

    // Teste de outro hash não vale.
    expect(await api.registrarTesteValido(gestorA, a.id, 'hash-que-nao-e-do-rascunho')).toBe(false);
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect((await api.compilarRascunho(gestorA, a.id)).hash).toBe(snap.hash);
    expect(snap.execucao.formatacao).toMatchObject({ modelo: 'gpt-5-mini', esforco: 'low', temperatura: null });
    expect(snap.execucao.limite_tokens_resposta).toBeNull();
    expect(await api.testeValidoPara(gestorA, a.id, snap.identidade)).toBe(false);
    expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade)).toBe(true);
    expect((await obter.executar(gestorA, a.id)).testeValido).toBe(true);
    // Leitura para o chat de teste: vale só para o hash gravado, e não vaza para outra empresa.
    expect(await api.testeValidoPara(gestorA, a.id, snap.identidade)).toBe(true);
    expect(await api.testeValidoPara(gestorA, a.id, 'outro-hash')).toBe(false);
    expect(await api.testeValidoPara(gestorB, a.id, snap.identidade)).toBe(false);

    const pub = await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira versão');
    expect(pub.versao.numero).toBe(1);
    const depois = await obter.executar(gestorA, a.id);
    expect(depois).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    expect(depois.versaoPublicada?.numero).toBe(1);
    expect(eventos.some((e) => e.nome === 'agente.publicado')).toBe(true);
    expect(eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1)?.mudancas).toMatchObject({ versao: 1, nota: 'Primeira versão', testada: true });

    // Sem nada novo, não republica.
    expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'De novo'))).codigo).toBe('SEM_ALTERACOES');

    // O rascunho continua editável; mudar o hash invalida o teste e marca alterações pendentes.
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Nova saudação' } });
    const editado = await obter.executar(gestorA, a.id);
    expect(editado).toMatchObject({ estado: 'PUBLICADO_COM_ALTERACOES', alteracoesPendentes: true, testeValido: false });

    // A versão publicada não muda com a edição.
    const v1 = await api.obterVersaoPublicada(gestorA, a.id);
    expect(v1!.numero).toBe(1);
    expect((v1!.config.identidade as { saudacao: string }).saudacao).not.toBe('Nova saudação');

    // Teste novo, segunda versão.
    const snap2 = await api.compilarRascunho(gestorA, a.id);
    expect(snap2.hash).not.toBe(snap.hash);
    await api.registrarTesteValido(gestorA, a.id, snap2.identidade);
    expect((await publicarNaRevisaoAtual(gestorA, a.id, 'Segunda')).versao.numero).toBe(2);

    // Imutabilidade: nem o dono do schema altera versão publicada.
    await expect(dono.query(`UPDATE agent_versions SET nota = 'x' WHERE agent_id = $1`, [a.id])).rejects.toThrow();

    // Restaurar a versão 1 copia para o rascunho e NÃO publica.
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.saudacao': 'Mudei' } });
    expect((await falha(restaurarNaRevisaoAtual(gestorA, a.id, 1, {}))).codigo).toBe('CONFIRMACAO_NECESSARIA');
    const rev = await restaurarNaRevisaoAtual(gestorA, a.id, 1, { confirmar: true });
    expect(rev.versaoPublicada?.numero).toBe(2);
    expect((rev.config.objetivo as { descricao: string }).descricao).not.toBe('Nova saudação');
    expect(rev.testeValido).toBe(false);
    const lista = await versoes.listar(gestorA, a.id);
    expect(lista.map((v) => v.numero)).toEqual([2, 1]);
    expect(lista.find((v) => v.vigente)?.numero).toBe(2);
    // Prompt compilado só para a Upp.
    expect((await versoes.obter(gestorA, a.id, 2)).promptCompilado).toBeNull();
    expect((await versoes.obter(uppEmA, a.id, 2)).promptCompilado).toContain('# REGRAS PROTEGIDAS');
    expect((await versoes.revisoesDoRascunho(gestorA, a.id)).length).toBeGreaterThan(3);

    // Snapshot de ação: produção pela versão; teste devolve null (quem responde é o TesteApi).
    const v2 = await api.obterVersaoPublicada(gestorA, a.id);
    expect(Object.prototype.hasOwnProperty.call((await api.obterSnapshotParaAcao(gestorA, v2!.versaoId, 'producao'))!, 'assinatura')).toBe(true);
    expect(await api.obterSnapshotParaAcao(gestorA, v2!.versaoId, 'producao')).toMatchObject({ snapshotId: v2!.versaoId, agenteId: a.id, modo: 'producao', canalTipo: CANAL_UPPCHANNEL });
    // O atendimento lê envio e problemas da versão publicada sem tocar nas tabelas do módulo.
    expect(v2!.config.ia.envio).toEqual({ modo: expect.any(String), atrasoSegundos: expect.any(Number) });
    expect(v2!.config.problemas).toHaveProperty('mensagem');
    expect(await api.obterSnapshotParaAcao(gestorA, v2!.versaoId, 'teste')).toBeNull();
    expect(await api.obterSnapshotParaAcao(gestorB, v2!.versaoId, 'producao')).toBeNull();
    await limpar(gestorA);
  });


  describe('revisão final (DEV-366): GET /agents/:id/review', () => {
    const daEtapa = (r: Awaited<ReturnType<RevisaoFinalUseCase['executar']>>, etapa: string) => r.etapas.find((e) => e.etapa === etapa)!;

    it('primeira publicação: todas as etapas novas, com resumo e sem mudanças; depois de publicar, igual (casos 32 e 33)', async () => {
      const a = await criarAgente(gestorA, 'Revisão primeira');
      const antes = await revisaoFinal.executar(gestorA, a.id);
      expect(antes).toMatchObject({ rascunhoRevisao: await revisaoAtual(gestorA, a.id), vigente: null, estado: 'primeira_publicacao', comportamentoMudou: true, soOrdemMudou: false, empresa: { situacao: 'publicada', podeEditar: true } });
      expect(antes.etapas[0]!.etapa).toBe('quem');
      expect(antes.etapas.every((e) => e.situacao === 'nova' && e.mudancas.length === 0 && e.resumo.length > 0)).toBe(true);
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      const depois = await revisaoFinal.executar(gestorA, a.id);
      expect(depois).toMatchObject({ vigente: { numero: 1 }, estado: 'igual', comportamentoMudou: false, soOrdemMudou: false });
      expect(depois.etapas.every((e) => e.situacao === 'igual' && e.mudancas.length === 0)).toBe(true);
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'De novo'))).codigo).toBe('SEM_ALTERACOES');
      await limpar(gestorA);
    });

    it('alterado: só a etapa que mudou traz mudanças, e a pendência vai na etapa dela (caso 34); leitor vê o mesmo, sem editar', async () => {
      const a = await criarAgente(gestorA, 'Revisão alterada');
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      await rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'formal', 'horarios.faixas': [] } });
      const r = await revisaoFinal.executar(gestorA, a.id);
      expect(r.estado).toBe('alterado');
      expect(r.etapas.filter((e) => e.situacao === 'alterada').map((e) => [e.etapa, e.mudancas.map((m) => m.campo)])).toEqual([['identidade', ['tom.preset']], ['horarios', ['horarios.faixas']]]);
      expect(daEtapa(r, 'horarios').pendencias.some((p) => p.bloqueia === 'publicacao')).toBe(true);
      expect(daEtapa(r, 'identidade').pendencias).toEqual([]);
      const leitor = await revisaoFinal.executar(leitorA, a.id);
      expect(leitor.etapas.map((e) => e.mudancas)).toEqual(r.etapas.map((e) => e.mudancas));
      expect(leitor.etapas.flatMap((e) => e.resumo).some((i) => i.editavel)).toBe(false);
      expect(leitor.empresa.podeEditar).toBe(false);
      await limpar(gestorA);
    });

    it('só a ordem mudou: nenhuma mudança e soOrdemMudou; campo oculto que mudou não é chamado de ordem nem aparece (casos 11 e 12)', async () => {
      const a = await criarAgente(gestorA, 'Revisão ordem');
      await rascunho.executar(gestorA, a.id, { patch: { 'regras.cliente': ['Regra um', 'Regra dois'] } });
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      await rascunho.executar(gestorA, a.id, { patch: { 'regras.cliente': ['Regra dois', 'Regra um'] } });
      const ordem = await revisaoFinal.executar(gestorA, a.id);
      expect(ordem).toMatchObject({ estado: 'alterado', comportamentoMudou: true, soOrdemMudou: true });
      expect(ordem.etapas.flatMap((e) => e.mudancas)).toEqual([]);
      await publicarNaRevisaoAtual(gestorA, a.id, 'Segunda');
      await gravarNoRascunho(a.id, 'ia.instrucoes', { ativas: true, texto: 'Texto interno da Upp' });
      const oculto = await revisaoFinal.executar(gestorA, a.id);
      expect(oculto).toMatchObject({ comportamentoMudou: true, soOrdemMudou: false });
      expect(JSON.stringify(oculto)).not.toMatch(/Texto interno|ia\.instrucoes/);
      await limpar(gestorA);
    });

    it('bases: troca de revisão, revisão mais nova e base arquivada (casos 26, 30 e 31)', async () => {
      const a = await criarAgente(gestorA, 'Revisão bases');
      const b = await novoBase(tenantA, 'Catálogo');
      await conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: b.baseId }] });
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      expect(daEtapa(await revisaoFinal.executar(gestorA, a.id), 'conhecimento').bases).toEqual([]);
      const r2 = randomUUID();
      await dono.query(`INSERT INTO knowledge_revisions (id, base_id, tenant_id, numero, modelo_embedding, autor_id) VALUES ($1,$2,$3,2,'demo-hash-v1',$4)`, [r2, b.baseId, tenantA, randomUUID()]);
      b.revisoes.push({ id: r2, numero: 2 });
      expect(daEtapa(await revisaoFinal.executar(gestorA, a.id), 'conhecimento').bases).toEqual([{ baseId: b.baseId, nome: 'Catálogo', situacao: 'REVISAO_NOVA' }]);
      await conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: b.baseId, revisaoId: r2 }] });
      const trocou = daEtapa(await revisaoFinal.executar(gestorA, a.id), 'conhecimento');
      expect(trocou.mudancas[0]!.itens).toEqual([{ tipo: 'editado', texto: 'Catálogo: revisão 1 → revisão 2' }]);
      b.arquivada = true;
      const arquivada = daEtapa(await revisaoFinal.executar(gestorA, a.id), 'conhecimento');
      expect(arquivada.bases).toEqual([{ baseId: b.baseId, nome: 'Catálogo', situacao: 'BASE_ARQUIVADA' }]);
      expect(arquivada.pendencias.some((p) => p.bloqueia)).toBe(true);
      await limpar(gestorA);
    });

    it('instruções antigas (formato 2, aviso "Publique de novo"): os campos não mudaram, mas o estado é alterado e a publicação é aceita', async () => {
      const a = await criarAgente(gestorA, 'Revisão formato 2');
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      expect((await revisaoFinal.executar(gestorA, a.id)).estado).toBe('igual');
      const v2 = randomUUID();
      await dono.query(
        `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, origem, autor_id, autor_nome)
         SELECT $2, agent_id, tenant_id, 2, jsonb_set(config, '{meta,formatoVersao}', '2'), prompt_compilado, execucao, hash, 'Formato 2', origem, autor_id, autor_nome
         FROM agent_versions WHERE agent_id = $1 AND numero = 1`,
        [a.id, v2],
      );
      await dono.query('UPDATE agents SET versao_publicada_id = $2 WHERE id = $1', [a.id, v2]);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: true });
      const r = await revisaoFinal.executar(gestorA, a.id);
      expect(r).toMatchObject({ vigente: { numero: 2 }, estado: 'alterado', comportamentoMudou: true, soOrdemMudou: false });
      expect(r.etapas.flatMap((e) => e.mudancas)).toEqual([]);
      expect(r.etapas.flatMap((e) => e.pendencias).filter((p) => p.bloqueia)).toEqual([]);
      expect((await publicarNaRevisaoAtual(gestorA, a.id, 'De novo')).versao.numero).toBe(3);
      expect((await revisaoFinal.executar(gestorA, a.id)).estado).toBe('igual');
      await limpar(gestorA);
    });

    it('só o nome da base mudou: a API não aceita publicar, então o estado é igual', async () => {
      const a = await criarAgente(gestorA, 'Revisão nome da base');
      const b = await novoBase(tenantA, 'Nome antigo');
      await conhecimentoUc.executar(gestorA, a.id, { vinculos: [{ baseId: b.baseId }] });
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      b.nome = 'Nome novo';
      expect((await falha(publicarNaRevisaoAtual(gestorA, a.id, 'De novo'))).codigo).toBe('SEM_ALTERACOES');
      expect(await revisaoFinal.executar(gestorA, a.id)).toMatchObject({ estado: 'igual', comportamentoMudou: false });
      await limpar(gestorA);
    });

    it('Gestor de Relatórios só com "Agentes de IA", sem horário: a revisão não traz pendência de horário; com "Os dois relatórios", traz', async () => {
      const objetivos = ['relatorio-agentes', 'relatorio-completo'].map((id) => ({ id, titulo: id, descricao: 'x', perguntas: [], exemplos: [] }));
      await dono.query(`UPDATE agent_profiles SET objetivos = $2 WHERE id = $1`, [perfilId, JSON.stringify(objetivos)]);
      try {
        const a = await criar.executar(gestorA, { perfilId, nome: 'Revisão do Gestor' });
        const codigos = async (id: string) => {
          await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.id': id } });
          const r = await revisaoFinal.executar(gestorA, a.id);
          return [...r.pendencias, ...r.etapas.flatMap((e) => e.pendencias)].filter((p) => p.bloqueia).map((p) => p.codigo);
        };
        const temHorario = async () => (await revisaoFinal.executar(gestorA, a.id)).etapas.some((e) => e.etapa === 'horarios');
        await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [] } });
        // Objetivo que não exige horário e nada preenchido: a etapa nem aparece (João, 21/12). Preenchida, aparece.
        expect(await codigos('relatorio-agentes')).toEqual([]);
        expect(await temHorario()).toBe(false);
        await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [{ dia: 1, inicio: '08:00', fim: '18:00' }] } });
        expect(await temHorario()).toBe(true);
        // Apagar o horário de uma versão publicada é mudança: continua à vista.
        await publicarNaRevisaoAtual(gestorA, a.id, 'Com horário');
        await rascunho.executar(gestorA, a.id, { patch: { 'horarios.faixas': [] } });
        expect(await temHorario()).toBe(true);
        expect(await codigos('relatorio-completo')).toEqual(['HORARIO_NAO_DEFINIDO']);
        expect(await temHorario()).toBe(true);
      } finally {
        await dono.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [perfilId]);
        await limpar(gestorA);
      }
    });

    it('empresa com alterações não publicadas (caso 38); agente de outra empresa não existe aqui', async () => {
      const a = await criarAgente(gestorA, 'Revisão empresa');
      diferenciaisDoRascunho = 'Outro diferencial';
      try {
        expect((await revisaoFinal.executar(gestorA, a.id)).empresa).toEqual({ situacao: 'alteracoes_nao_publicadas', podeEditar: true });
      } finally {
        diferenciaisDoRascunho = null;
      }
      expect((await falha(revisaoFinal.executar(gestorB, a.id))).codigo).toBe('AGENTE_NAO_ENCONTRADO');
      await limpar(gestorA);
    });

    it('restaurar a versão 1: a revisão mostra o que muda em relação à vigente (caso 41)', async () => {
      const a = await criarAgente(gestorA, 'Revisão restaurada');
      await publicarNaRevisaoAtual(gestorA, a.id, 'Primeira');
      await rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'formal' } });
      await publicarNaRevisaoAtual(gestorA, a.id, 'Segunda');
      await restaurarNaRevisaoAtual(gestorA, a.id, 1, { confirmar: true });
      const r = await revisaoFinal.executar(gestorA, a.id);
      expect(r.vigente!.numero).toBe(2);
      expect(daEtapa(r, 'identidade').mudancas[0]).toMatchObject({ antes: { bruto: 'formal' }, depois: { bruto: 'proximo' } });
      await limpar(gestorA);
    });
  });

  it('HIS-1: comparar versões devolve a lista por etapa do editor, com antes e depois, e quem publicou e quando (gestor e leitor)', async () => {
    const a = await criarAgente(gestorA, 'Compara por etapa');
    const publicarAgora = async (nota: string) => {
      const snap = await api.compilarRascunho(gestorA, a.id);
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicarNaRevisaoAtual(gestorA, a.id, nota);
    };
    await publicarAgora('Primeira');
    await rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'formal', 'identidade.saudacao': 'Agendar visitas.' } });
    await publicarAgora('Segunda');

    const lista = await versoes.listar(gestorA, a.id);
    const v2 = lista.find((v) => v.numero === 2)!;
    // A lista já diz o que mudou em cada versão (E6.1), igual à comparação e só com o nome das etapas; a primeira não tem anterior.
    for (const ctx of [gestorA, leitorA, uppEmA]) {
      const daLista = (await versoes.listar(ctx, a.id)).map(serializarVersao);
      expect(daLista.map((v) => [v.numero, v.mudou])).toEqual([[2, [{ etapa: 'identidade', titulo: 'Como o seu agente se apresenta' }]], [1, null]]);
      expect(JSON.stringify(daLista)).not.toMatch(/Agendar visitas|tom\.preset|"config"/);
    }
    for (const ctx of [gestorA, leitorA]) {
      const cmp = await versoes.comparar(ctx, a.id, 1, 2);
      expect(cmp.etapas.map((e) => e.etapa)).toEqual(['identidade']);
      expect(cmp.etapas[0]!.titulo).toBe('Como o seu agente se apresenta');
      expect(cmp.etapas[0]!.mudancas).toEqual([
        { campo: 'tom.preset', rotulo: 'Estilo de tom', tipo: 'editado', antes: { texto: 'Natural e Próximo', bruto: 'proximo' }, depois: { texto: 'Formal e Objetivo', bruto: 'formal' }, de: 'proximo', para: 'formal' },
        { campo: 'identidade.saudacao', rotulo: 'Saudação', tipo: 'editado', antes: { texto: expect.any(String), bruto: expect.any(String) }, depois: { texto: 'Agendar visitas.', bruto: 'Agendar visitas.' }, de: expect.any(String), para: 'Agendar visitas.' },
      ]);
      expect(cmp.versaoB).toEqual({ numero: 2, autorNome: v2.autorNome, criadoEm: v2.criadoEm });
      expect(cmp.versaoA.numero).toBe(1);
      // A lista plana saiu (DEV-366, pergunta 6): as telas leem só `etapas`.
      expect(cmp).not.toHaveProperty('diferencas');
    }
    expect((await versoes.comparar(gestorA, a.id, 2, 2)).etapas).toEqual([]);
    expect((await falha(versoes.comparar(gestorA, a.id, 1, 9))).codigo).toBe('VERSAO_NAO_ENCONTRADA');
    await limpar(gestorA);
  });

  it('comparador por etapa: resumo da versão, e campo oculto sem valor, rótulo nem contagem para o cliente (casos 12, 14, 18 e 39)', async () => {
    const a = await criarAgente(gestorA, 'Resumo por etapa');
    const publicarAgora = async (nota: string) => {
      const snap = await api.compilarRascunho(gestorA, a.id);
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicarNaRevisaoAtual(gestorA, a.id, nota);
    };
    await publicarAgora('Primeira');
    // `ia.instrucoes` é oculto neste perfil: só a Upp vê que mudou.
    await gravarNoRascunho(a.id, 'ia.instrucoes', { ativas: true, texto: 'Texto interno da Upp' });
    await publicarAgora('Segunda');

    const v1 = serializarDetalheVersao(await versoes.obter(gestorA, a.id, 1));
    expect(v1.resumo[0]).toEqual({ etapa: 'quem', titulo: 'Quem é o agente', itens: [{ campo: 'identidade.nome', rotulo: 'Nome do agente', valor: { texto: 'Resumo por etapa', bruto: 'Resumo por etapa' }, editavel: true }] });

    // Na lista, a mudança oculta não vira etapa para o cliente (E6.1): a versão 2 fica sem mudança visível; a Upp vê a etapa.
    for (const ctx of [gestorA, leitorA]) expect((await versoes.listar(ctx, a.id)).map((v) => v.mudou)).toEqual([[], null]);
    expect((await versoes.listar(uppEmA, a.id))[0]!.mudou!.map((e) => e.etapa)).toEqual(['respostas']);

    const itemDe = (v: { resumo: Array<{ itens: Array<{ campo: string; editavel: boolean }> }> }, campo: string) => v.resumo.flatMap((e) => e.itens).find((i) => i.campo === campo);
    const doGestor = await versoes.comparar(gestorA, a.id, 1, 2);
    expect(doGestor.etapas).toEqual([]);
    expect(await versoes.comparar(leitorA, a.id, 1, 2)).toEqual(doGestor);
    for (const ctx of [gestorA, leitorA]) {
      const v2 = await versoes.obter(ctx, a.id, 2);
      expect(JSON.stringify([v2, await versoes.comparar(ctx, a.id, 1, 2)])).not.toMatch(/Texto interno|Instruções adicionais|ia\.instrucoes/);
      expect(itemDe(v2, 'problemas.mensagem')).toMatchObject({ editavel: false });
      expect(itemDe(v2, 'tom.preset')).toMatchObject({ editavel: ctx === gestorA });
    }
    const daUpp = await versoes.comparar(uppEmA, a.id, 1, 2);
    expect(daUpp.etapas.flatMap((e) => e.mudancas.map((m) => [e.etapa, m.campo, m.depois?.texto]))).toEqual([['respostas', 'ia.instrucoes', 'Ativadas: Texto interno da Upp']]);
    await limpar(gestorA);
  });

  it('restaurar como cliente copia só o que o perfil deixa editar; oculto e somente leitura ficam como estão', async () => {
    const a = await criarAgente(gestorA, 'Restaura perfil');
    const publicarComo = async (ctx: ContextoAcesso, nota: string) => {
      const snap = await api.compilarRascunho(ctx, a.id);
      await api.registrarTesteValido(ctx, a.id, snap.identidade);
      await publicarNaRevisaoAtual(ctx, a.id, nota);
    };
    // Campos que o cliente não edita (ia.instrucoes oculto, problemas.mensagem somente leitura) vêm de perfil/migração: aqui
    // são gravados direto no banco, porque nenhuma conta (nem a Upp) os altera pela API.
    const forcar = (instrucao: string, problema: string, saudacao: string) =>
      dono.query(
        `UPDATE agents SET rascunho = jsonb_set(jsonb_set(jsonb_set(rascunho, '{ia,instrucoes}', $1::jsonb), '{problemas,mensagem}', to_jsonb($2::text)), '{identidade,saudacao}', to_jsonb($3::text)) WHERE id = $4`,
        [JSON.stringify({ ativas: true, texto: instrucao }), problema, saudacao, a.id],
      );
    await forcar('instrucao A', 'problema A', 'Saudação A');
    await publicarComo(gestorA, 'v1');
    await forcar('instrucao B', 'problema B', 'Saudação B');
    await publicarComo(gestorA, 'v2');

    const r = await restaurarNaRevisaoAtual(gestorA, a.id, 1, {});
    expect(r.camposNaoRestaurados).toEqual([{ campo: 'problemas.mensagem', motivo: 'SOMENTE_LEITURA' }]);
    expect(r.camposInternosNaoRestaurados).toBe(1);
    // O nome do campo oculto não vaza na resposta do cliente.
    expect(JSON.stringify(r)).not.toMatch(/"ia":\{[^}]*"instrucoes"/);
    const raw = (await repo.obter(gestorA, a.id, {}))!.rascunho;
    expect(raw.identidade.saudacao).toBe('Saudação A');
    expect(raw.problemas.mensagem).toBe('problema B');
    expect(raw.ia.instrucoes.texto).toBe('instrucao B');
    expect(r.versaoPublicada?.numero).toBe(2);

    // A conta Upp não restaura versão de agente de cliente.
    expect((await falha(restaurarNaRevisaoAtual(uppEmA, a.id, 1, { confirmar: true }))).status).toBe(403);
    await limpar(gestorA);
  });

  it('o setting motor.tempo_limite_s chega ao manifesto (lido dentro do contexto da empresa)', async () => {
    const a = await criarAgente();
    const antes = (await dono.query(`SELECT valor FROM settings WHERE chave = 'motor.tempo_limite_s'`)).rows[0]?.valor;
    try {
      await dono.query(`INSERT INTO settings (chave, valor, atualizado_em) VALUES ('motor.tempo_limite_s', '47'::jsonb, now()) ON CONFLICT (chave) DO UPDATE SET valor = '47'::jsonb`);
      expect((await api.compilarRascunho(gestorA, a.id)).execucao.tempo_limite_s).toBe(47);
    } finally {
      if (antes === undefined) await dono.query(`DELETE FROM settings WHERE chave = 'motor.tempo_limite_s'`);
      else await dono.query(`UPDATE settings SET valor = $1::jsonb WHERE chave = 'motor.tempo_limite_s'`, [JSON.stringify(antes)]);
    }
    await limpar(gestorA);
  });

  it('webhook por agente pela rota da Upp: o gestor recebe 403 nela; não há segredo; gerar de novo troca o caminho e invalida o anterior; revogação; outra empresa = 404', async () => {
    const a1 = await criarAgente();
    expect((await falha(webhooks.gerar(gestorA, tenantA, a1.id, {}))).status).toBe(403);
    const g = await webhooks.gerar(uppEmA, tenantA, a1.id, {});
    expect(g.caminho).toMatch(/^\/webhooks\/agent\/[0-9a-f-]{36}$/);
    // A resposta só tem o caminho e a contagem da fila cancelada (0 sem `cancelarFila`): nenhum segredo é criado nem devolvido.
    expect(Object.keys(g)).toEqual(['caminho', 'filaCancelada']);
    expect(g.filaCancelada).toBe(0);
    const linha = (await dono.query('SELECT webhook_id FROM agents WHERE id = $1', [a1.id])).rows[0];
    expect(g.caminho.endsWith(linha.webhook_id)).toBe(true);
    // Nem o caminho nem o webhookId vão para a auditoria.
    expect(JSON.stringify(eventosAuditados)).not.toContain(linha.webhook_id);
    const resolvido = await api.obterAgentePorWebhook(ContextoAcesso.sistema('t'), linha.webhook_id);
    expect(resolvido).toMatchObject({ agenteId: a1.id, tenantId: tenantA, status: 'RASCUNHO', versaoPublicadaId: null, canalTipo: CANAL_UPPCHANNEL });
    expect(resolvido).not.toHaveProperty('webhookSegredoHash');

    // Gerar de novo troca o caminho; o antigo deixa de valer.
    const r1 = await webhooks.gerar(uppEmA, tenantA, a1.id, {});
    expect(r1.caminho).not.toBe(g.caminho);
    expect(await api.obterAgentePorWebhook(ContextoAcesso.sistema('t'), linha.webhook_id)).toBeNull();
    expect(await api.obterAgentePorWebhook(ContextoAcesso.sistema('t'), r1.caminho.split('/').pop() as string)).toMatchObject({ agenteId: a1.id });
    expect(JSON.stringify(eventosAuditados)).not.toContain(r1.caminho.split('/').pop() as string);

    const lista = await webhooks.listar(uppEmA, tenantA);
    expect(lista.find((x) => x.agenteId === a1.id)).toMatchObject({ webhookConfigurado: true, canalTipo: CANAL_UPPCHANNEL, caminho: r1.caminho });
    // Agente de A pedido na empresa B: 404 (nunca vaza), e a Upp não gera para agente arquivado nem inexistente.
    expect((await falha(webhooks.gerar(uppEmA, tenantB, a1.id, {}))).status).toBe(404);

    await webhooks.revogar(uppEmA, tenantA, a1.id);
    expect((await webhooks.listar(uppEmA, tenantA)).find((x) => x.agenteId === a1.id)).toMatchObject({ webhookConfigurado: false, caminho: null });
    await limpar(gestorA);
  });

  it('webhook pelo gestor: gera e troca no escopo da própria empresa, com auditoria do gestor e sem o caminho; leitor 403; Upp 403; outra empresa 404', async (c) => {
    if (!migrado) c.skip();
    const a = await criarAgente();
    const ultima = (tipo: string) => [...eventosAuditados].reverse().find((e) => (e as { tipo: string }).tipo === tipo) as { mudancas: Record<string, unknown> };
    expect((await falha(webhooks.gerarDaEmpresa(leitorA, a.id, {}))).status).toBe(403);
    expect((await falha(webhooks.gerarDaEmpresa(uppEmA, a.id, {}))).status).toBe(403);
    expect((await falha(webhooks.resumoDaFilaDaEmpresa(leitorA, a.id))).status).toBe(403);
    // Gestor de outra empresa: o agente não existe para ele.
    expect((await falha(webhooks.gerarDaEmpresa(gestorB, a.id, {}))).status).toBe(404);
    expect((await falha(webhooks.resumoDaFilaDaEmpresa(gestorB, a.id))).status).toBe(404);

    const g = await webhooks.gerarDaEmpresa(gestorA, a.id, {});
    expect(g.caminho).toMatch(/^\/webhooks\/agent\/[0-9a-f-]{36}$/);
    expect(ultima('agente.webhook_gerado').mudancas).toMatchObject({ endereco: true });
    const t = await webhooks.gerarDaEmpresa(gestorA, a.id, { cancelarFila: false });
    expect(t.caminho).not.toBe(g.caminho);
    expect(ultima('agente.webhook_rotacionado').mudancas).toMatchObject({ cancelouFila: false });
    const c2 = await webhooks.gerarDaEmpresa(gestorA, a.id, { cancelarFila: true });
    expect(c2.caminho).not.toBe(t.caminho);
    expect(ultima('agente.webhook_rotacionado').mudancas).toMatchObject({ cancelouFila: true });
    expect(await webhooks.resumoDaFilaDaEmpresa(gestorA, a.id)).toEqual({ pendentes: 0, emExecucao: 0, maisAntigaEm: null });
    // O caminho nunca chega à auditoria.
    const texto = JSON.stringify(eventosAuditados);
    for (const x of [g, t, c2]) expect(texto).not.toContain(x.caminho.split('/').pop() as string);
    // Revogar segue só com a Upp: o gestor não tem como (a rota nem existe para ele; o caso de uso recusa).
    expect((await falha(webhooks.revogar(gestorA, tenantA, a.id))).status).toBe(403);
    await limpar(gestorA);
  });

  it('webhook visível ao gestor: vê o caminho; leitor 403; outra empresa 404; sem webhook não traz caminho; auditoria amostrada e sem o caminho; detalhe só traz o booleano', async () => {
    const a = await criarAgente();
    const vazio = await consultaWebhook.executar(gestorA, a.id);
    expect(vazio).toMatchObject({ configurado: false, caminho: null, geradoEm: null, canalTipo: CANAL_UPPCHANNEL });

    const g = await webhooks.gerar(uppEmA, tenantA, a.id, {});
    const visto = await consultaWebhook.executar(gestorA, a.id);
    expect(visto).toMatchObject({ configurado: true, caminho: g.caminho, canalTipo: CANAL_UPPCHANNEL });
    expect(visto.geradoEm).toBeInstanceOf(Date);

    expect((await falha(consultaWebhook.executar(leitorA, a.id))).status).toBe(403);
    expect((await falha(consultaWebhook.executar(gestorB, a.id))).status).toBe(404);

    // Auditoria: uma por pessoa+agente na janela (a 2ª consulta não grava), e nunca com o caminho.
    await consultaWebhook.executar(gestorA, a.id);
    const consultas = () => eventosAuditados.filter((e) => (e as { tipo: string; entidadeId?: string }).tipo === 'agente.webhook_consultado' && (e as { entidadeId?: string }).entidadeId === a.id);
    expect(consultas()).toHaveLength(1);
    expect(JSON.stringify(consultas())).not.toContain(g.caminho.split('/').pop() as string);
    // Outra pessoa da mesma empresa conta à parte.
    const outroGestor = mk(tenantA, 'CLIENTE_GESTOR', 'Outro gestor A');
    await consultaWebhook.executar(outroGestor, a.id);
    expect(consultas()).toHaveLength(2);

    // O caminho não aparece em nenhuma outra resposta ao cliente: só o booleano.
    const detalhe = JSON.stringify(await obter.executar(gestorA, a.id));
    expect(detalhe).not.toContain(g.caminho.split('/').pop() as string);
    expect(detalhe).toContain('"configurado":true');
    await limpar(gestorA);
  });

  it('SEC-07: o canal simulado só pode ser escolhido com MODO_DEMONSTRACAO', async () => {
    const a = await criarAgente();
    const recusa = await falha(webhooks.gerar(uppEmA, tenantA, a.id, { canalTipo: 'simulado' }));
    expect(recusa).toMatchObject({ status: 400, codigo: 'DADOS_INVALIDOS' });
    const comDemonstracao = criarWebhooks({ ...carregarAmbiente(), MODO_DEMONSTRACAO: true });
    await comDemonstracao.gerar(uppEmA, tenantA, a.id, { canalTipo: 'simulado' });
    expect((await webhooks.listar(uppEmA, tenantA)).find((x) => x.agenteId === a.id)).toMatchObject({ canalTipo: 'simulado' });
    await limpar(gestorA);
  });

  describe('webhook: cancelar a fila ao trocar ou revogar', () => {
    const TIPOS = { processar: 'atendimento.processar_mensagem', responder: 'atendimento.responder_mensagem', envio: 'canais.enviar_mensagem' } as const;
    const ctxJobA = () => ContextoAcesso.doJob(tenantA, randomUUID());
    const dentroDeUmaHora = new Date(Date.now() + 3_600_000);
    /** Jobs com a chave e o tipo reais da cadeia, mas só executáveis daqui a uma hora: nenhum worker os leva durante o teste. */
    async function enfileirarCadeia(agenteId: string) {
      const ids: string[] = [];
      for (const tipo of Object.values(TIPOS)) {
        const j = await filaApi.enfileirar(ctxJobA(), {
          tipo,
          payload: { agenteId, conversaId: 'c-1', mensagem: { texto: 'Texto sigiloso do contato' }, contato: { nome: 'Ana Sigilosa' } },
          camposSensiveis: ['mensagem', 'contato'],
          executarApos: dentroDeUmaHora,
          agenteId,
        });
        ids.push(j.id);
      }
      return ids;
    }
    const statusDe = async (ids: string[]) => (await dono.query('SELECT status FROM jobs WHERE id = ANY($1) ORDER BY tipo', [ids])).rows.map((r) => r.status as string);
    const apagar = (ids: string[]) => dono.query('DELETE FROM jobs WHERE id = ANY($1)', [ids]);
    const ultimaAuditoria = (tipo: string) => [...eventosAuditados].reverse().find((e) => (e as { tipo: string }).tipo === tipo) as { mudancas: Record<string, unknown> };
    const caso = (nome: string, fn: () => Promise<void>) =>
      it(nome, async (c) => {
        if (!migrado) c.skip();
        await fn();
      });

    caso('sem cancelarFila nada é cancelado; com cancelarFila só a fila do agente é cancelada, na mesma operação, e a auditoria leva só contagens', async () => {
      const a1 = await criarAgente();
      const a2 = await criarAgente();
      await webhooks.gerar(uppEmA, tenantA, a1.id, {});
      const jobs1 = await enfileirarCadeia(a1.id);
      const jobs2 = await enfileirarCadeia(a2.id);
      try {
        const sem = await webhooks.gerar(uppEmA, tenantA, a1.id, {});
        expect(sem.filaCancelada).toBe(0);
        expect(await statusDe(jobs1)).toEqual(['PENDENTE', 'PENDENTE', 'PENDENTE']);
        expect(ultimaAuditoria('agente.webhook_rotacionado').mudancas).toMatchObject({ cancelouFila: false });

        const com = await webhooks.gerar(uppEmA, tenantA, a1.id, { cancelarFila: true });
        expect(com.filaCancelada).toBe(3);
        expect(await statusDe(jobs1)).toEqual(['CANCELADO', 'CANCELADO', 'CANCELADO']);
        expect(await statusDe(jobs2)).toEqual(['PENDENTE', 'PENDENTE', 'PENDENTE']);
        const mudancas = ultimaAuditoria('agente.webhook_rotacionado').mudancas;
        expect(mudancas).toMatchObject({ cancelouFila: true, cancelados: { processar: 1, responder: 1, envio: 1 }, emExecucao: 0 });
        const texto = JSON.stringify(eventosAuditados);
        expect(texto).not.toContain('Texto sigiloso');
        expect(texto).not.toContain('Ana Sigilosa');
        // O texto dos cancelados também foi apagado do payload.
        const sobra = (await dono.query('SELECT payload FROM jobs WHERE id = ANY($1)', [jobs1])).rows.map((r) => JSON.stringify(r.payload)).join('');
        expect(sobra).not.toContain('Texto sigiloso');
      } finally {
        await apagar([...jobs1, ...jobs2]);
        await limpar(gestorA);
      }
    });

    caso('o que já está EXECUTANDO não é tocado e só é contado', async () => {
      const a = await criarAgente();
      await webhooks.gerar(uppEmA, tenantA, a.id, {});
      const jobs = await enfileirarCadeia(a.id);
      await dono.query("UPDATE jobs SET status = 'EXECUTANDO' WHERE id = $1", [jobs[0]]);
      try {
        const r = await webhooks.gerar(uppEmA, tenantA, a.id, { cancelarFila: true });
        expect(r.filaCancelada).toBe(2);
        expect((await dono.query('SELECT status FROM jobs WHERE id = $1', [jobs[0]])).rows[0].status).toBe('EXECUTANDO');
        expect(ultimaAuditoria('agente.webhook_rotacionado').mudancas).toMatchObject({ emExecucao: 1 });
      } finally {
        await apagar(jobs);
        await limpar(gestorA);
      }
    });

    caso('revogar com cancelarFila cancela a fila; sem o pedido a fila fica', async () => {
      const a = await criarAgente();
      await webhooks.gerar(uppEmA, tenantA, a.id, {});
      const jobs = await enfileirarCadeia(a.id);
      try {
        await webhooks.revogar(uppEmA, tenantA, a.id);
        expect(await statusDe(jobs)).toEqual(['PENDENTE', 'PENDENTE', 'PENDENTE']);
        expect(ultimaAuditoria('agente.webhook_revogado').mudancas).toMatchObject({ cancelouFila: false });
        await webhooks.gerar(uppEmA, tenantA, a.id, {});
        await webhooks.revogar(uppEmA, tenantA, a.id, { cancelarFila: true });
        expect(await statusDe(jobs)).toEqual(['CANCELADO', 'CANCELADO', 'CANCELADO']);
        expect(ultimaAuditoria('agente.webhook_revogado').mudancas).toMatchObject({ cancelouFila: true, cancelados: { processar: 1, responder: 1, envio: 1 } });
      } finally {
        await apagar(jobs);
        await limpar(gestorA);
      }
    });

    caso('rollback: se a troca falha depois do cancelamento, o caminho antigo continua e a fila fica como estava', async () => {
      const a = await criarAgente();
      const g = await webhooks.gerar(uppEmA, tenantA, a.id, {});
      const jobs = await enfileirarCadeia(a.id);
      const auditoriaQueFalha: AuditoriaApi = { ...auditoria, registrar: async () => { throw new Error('auditoria indisponível'); } };
      const filaRepo = new FilaPrismaRepository(prisma);
      const comFalha = new WebhooksAgenteUseCase(servicoAgente, new TransacaoPrisma(prisma), auditoriaQueFalha, empresas, new FilaApiService(new EnfileirarJobUseCase(filaRepo), new RegistroHandlers(), filaRepo), carregarAmbiente());
      try {
        await expect(comFalha.gerar(uppEmA, tenantA, a.id, { cancelarFila: true })).rejects.toThrow('auditoria indisponível');
        expect(await statusDe(jobs)).toEqual(['PENDENTE', 'PENDENTE', 'PENDENTE']);
        const atual = (await dono.query('SELECT webhook_id FROM agents WHERE id = $1', [a.id])).rows[0].webhook_id as string;
        expect(g.caminho.endsWith(atual)).toBe(true);
      } finally {
        await apagar(jobs);
        await limpar(gestorA);
      }
    });

    caso('GET da fila: pendentes, em execução e o mais antigo; outra empresa = 404; só a Upp', async () => {
      const a = await criarAgente();
      expect(await webhooks.resumoDaFila(uppEmA, tenantA, a.id)).toEqual({ pendentes: 0, emExecucao: 0, maisAntigaEm: null });
      const jobs = await enfileirarCadeia(a.id);
      await dono.query("UPDATE jobs SET status = 'EXECUTANDO' WHERE id = $1", [jobs[2]]);
      try {
        const r = await webhooks.resumoDaFila(uppEmA, tenantA, a.id);
        expect(r).toMatchObject({ pendentes: 2, emExecucao: 1 });
        expect(r.maisAntigaEm).toBeInstanceOf(Date);
        expect((await falha(webhooks.resumoDaFila(uppEmA, tenantB, a.id))).status).toBe(404);
        expect((await falha(webhooks.resumoDaFila(gestorA, tenantA, a.id))).status).toBe(403);
      } finally {
        await apagar(jobs);
        await limpar(gestorA);
      }
    });
  });

  it('provedor em uso: referenciado por agente não arquivado', async () => {
    const a = await criarAgente();
    const global = ContextoAcesso.sistema('teste-provedor');
    expect(await repo.provedorEmUso(global, 'prov-1')).toBe(true);
    expect(await repo.provedorEmUso(global, 'prov-nunca')).toBe(false);
    // Conta cliente: só os agentes da própria empresa contam (o provedor da empresa B não é bloqueado por A).
    expect(await repo.provedorEmUso(gestorA, 'prov-1')).toBe(true);
    expect(await repo.provedorEmUso(gestorA, 'prov-nunca')).toBe(false);
    expect(await repo.provedorEmUso(gestorB, 'prov-1')).toBe(false);
    await arquivamento.arquivar(gestorA, a.id);
    await limpar(gestorA);
  });
});

describe('publicação sem limite de consumo (Postgres real)', () => {
  /** Teto de execução do perfil de consumo (`ia.tetoTokens.valor`). */
  const TETO_DO_PERFIL = 1000;

  it('perfil com o limite antigo gravado e estimativa acima dele: sem aviso, publica direto, o teto do perfil fica igual e só a medida é auditada', async () => {
    const a = await criarAgente(gestorB, 'Sem limite', { perfil: perfilConsumoId });
    const codigos = (await validacao.executar(gestorB, a.id)).etapas.flatMap((e) => e.pendencias).map((p) => p.codigo);
    expect(codigos.filter((c) => c.startsWith('CONSUMO_'))).toEqual([]);

    const r = await publicarNaRevisaoAtual(gestorB, a.id, 'Sem limite');
    expect(r.versao.numero).toBe(1);
    const { consumo } = eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1)!.mudancas as { consumo: Record<string, unknown> };
    // Pré-condição: a estimativa passa do limite antigo (senão o teste não prova nada).
    expect(consumo.estimativa as number).toBeGreaterThan(1000);
    expect(Object.keys(consumo).sort()).toEqual(['estimativa', 'estimativaIndisponivel', 'estimativaSimples', 'metodo', 'versaoEstimador']);
    expect(eventosAuditados.filter((e) => e.tipo === 'agente.consumo_excecao_confirmada')).toEqual([]);
    expect((await api.obterVersaoPublicada(gestorB, a.id))!.execucao.teto_tokens).toBe(TETO_DO_PERFIL);
    await limpar(gestorB);
  });
});
