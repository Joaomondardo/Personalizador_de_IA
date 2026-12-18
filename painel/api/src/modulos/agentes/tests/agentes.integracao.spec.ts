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
import { ControleVagas } from '../application/services/controle-vagas';
import { ServicoAgente } from '../application/services/servico-agente';
import { AlterarArquivamentoUseCase } from '../application/use-cases/alterar-arquivamento.use-case';
import { AlterarConhecimentoUseCase } from '../application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from '../application/use-cases/alterar-rascunho.use-case';
import { CompilarRascunhoUseCase } from '../application/use-cases/compilar-rascunho.use-case';
import { ConsultarVersoesUseCase } from '../application/use-cases/consultar-versoes.use-case';
import { ConsultasInternasUseCase } from '../application/use-cases/consultas-internas.use-case';
import { ConsultarWebhookAgenteUseCase } from '../application/use-cases/consultar-webhook-agente.use-case';
import { CriarAgenteUseCase } from '../application/use-cases/criar-agente.use-case';
import { WebhooksAgenteUseCase } from '../application/use-cases/webhooks-agente.use-case';
import { DuplicarAgenteUseCase } from '../application/use-cases/duplicar-agente.use-case';
import { ListarAgentesUseCase } from '../application/use-cases/listar-agentes.use-case';
import { ObterAgenteUseCase } from '../application/use-cases/obter-agente.use-case';
import { ObterVagasUseCase } from '../application/use-cases/obter-vagas.use-case';
import { ConferidorDestinos } from '../application/services/conferidor-destinos';
import { ObterValidacaoUseCase } from '../application/use-cases/obter-validacao.use-case';
import { ProcessarBaseRevisadaUseCase } from '../application/use-cases/processar-base-revisada.use-case';
import { PublicarAgenteUseCase } from '../application/use-cases/publicar-agente.use-case';
import { DadosEmpresaPromptUseCase } from '../application/use-cases/dados-empresa-prompt.use-case';
import { RegistrarTesteValidoUseCase } from '../application/use-cases/registrar-teste-valido.use-case';
import { RestaurarVersaoUseCase } from '../application/use-cases/restaurar-versao.use-case';
import { AgentesPrismaRepository } from '../infrastructure/repositories/agentes.prisma-repository';
import { REGRAS_PROTEGIDAS_PADRAO } from '../../perfis/domain/campos';
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const tenantSem = randomUUID();
const perfilId = randomUUID();
/** Perfil com limite de consumo baixo (1.000 por mensagem) e teto de execução ligado no mínimo, para forçar excesso na publicação. */
const perfilConsumoId = randomUUID();
const mk = (tenantId: string, papel: 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR' | 'UPP', nome: string) =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId, papel, requestId: 'teste-agentes' });
const gestorA = mk(tenantA, 'CLIENTE_GESTOR', 'Gestora A');
const leitorA = mk(tenantA, 'CLIENTE_LEITOR', 'Leitor A');
const gestorB = mk(tenantB, 'CLIENTE_GESTOR', 'Gestor B');
const uppEmA = mk(tenantA, 'UPP', 'Upp');
const gestorSem = mk(tenantSem, 'CLIENTE_GESTOR', 'Gestor sem acesso');

// Empresas: limite e acesso mutáveis (o banco guarda só a contagem de agentes).
const empresasDados = new Map<string, { acessoHabilitado: boolean; limiteAgentes: number }>([
  [tenantA, { acessoHabilitado: true, limiteAgentes: 3 }],
  [tenantB, { acessoHabilitado: true, limiteAgentes: 5 }],
  [tenantSem, { acessoHabilitado: false, limiteAgentes: 5 }],
]);
// Dados da empresa: mutáveis, para provar que mudar a empresa não muda hash nem acende "desatualizado" (P3). `nome` é o nome fantasia
// (o mesmo nas duas fontes deste fake, que só devolve o que recebeu; publicado e rascunho são separados em dados-empresa-instrucoes).
const cadastro = { nome: 'Empresa Teste', setor: 'Varejo', produtos: 'Celulares', diferenciais: 'Entrega rápida', publicoAlvo: 'Consumidores' };
const empresas = {
  vagas: async (_c: unknown, tenantId: string) => ({ tenantId, ...empresasDados.get(tenantId)! }),
  obterTenant: async (_c: unknown, id: string) => ({ id, company: 'demo', master: false, ativo: true, nome: cadastro.nome, nomeInterno: cadastro.nome, produtos: cadastro.produtos, ...empresasDados.get(id)! }),
  dadosParaInstrucoes: async () => ({
    nomeInterno: 'Nome interno',
    produtos: cadastro.produtos,
    dados: { razaoSocial: '', nomeFantasia: cadastro.nome, cnpj: '', setor: cadastro.setor, diferenciais: cadastro.diferenciais, publicoAlvo: cadastro.publicoAlvo },
  }),
} as unknown as EmpresasApi;

// Descrições do catálogo editáveis pelo teste: uma habilidade com texto de uso estático no compilador não leva a descrição ao prompt.
const descricaoDoCatalogo = new Map<string, string>();
const habilidades = {
  listar: async () =>
    ['consultar_base', 'consultar_contato'].map((chave, ordem) => ({
      chave, nome: chave, descricao: descricaoDoCatalogo.get(chave) ?? chave, tipo: 'leitura', fase: 1, implementada: true, habilitada: true, ordem,
    })),
} as unknown as HabilidadesApi;

const provedores = {
  listarDisponiveis: async () => [{ id: 'prov-1', nome: 'OpenAI', tipo: 'openai', temChave: true, urlPrecos: '', modelos: [{ id: 'gpt-5-mini', nome: 'GPT', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false }, { id: 'gpt-4.1', nome: 'GPT 4.1', raciocinio: false, esforcos: [], formatacao: false }] }],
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
let restaurar: RestaurarVersaoUseCase;
let webhooks: WebhooksAgenteUseCase;
let consultaWebhook: ConsultarWebhookAgenteUseCase;
let criarWebhooks: (ambiente: ReturnType<typeof carregarAmbiente>) => WebhooksAgenteUseCase;
/** Publicação com a política de consumo do modo pedido (o resto do ambiente é o real). */
let criarPublicar: (modo: 'sombra' | 'ativo') => PublicarAgenteUseCase;
let vagas: ObterVagasUseCase;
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

async function criarAgente(ctx = gestorA, nome = `Agente ${randomUUID().slice(0, 6)}`) {
  return criar.executar(ctx, { perfilId, nome });
}

/** Libera as vagas do tenant arquivando tudo que sobrou de testes anteriores. */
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
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, atualizado_em)
     VALUES ($1,$2,'',$3,'português do Brasil',$4,$5,$6,$7,$8,true,false,now())`,
    [perfilId, `ZZ Perfil agentes ${sufixo}`, 'Função interna secreta do perfil', JSON.stringify(REGRAS_PROTEGIDAS_PADRAO), JSON.stringify({ ...configBase(), habilidades: { ativas: ['consultar_base', 'consultar_contato'] } }), JSON.stringify(base.permissoes), JSON.stringify(base.habilidades), JSON.stringify(LIMITES_BASE)],
  );
  for (const t of [tenantA, tenantB, tenantSem]) await dono.query(`INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1,$2)`, [perfilId, t]);
  const padroesConsumo = configBase() as Record<string, unknown> & { ia: Record<string, unknown> };
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, atualizado_em)
     VALUES ($1,$2,'',$3,'português do Brasil',$4,$5,$6,$7,$8,true,false,now())`,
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
  const avaliador = new AvaliadorAgente(repo, repo, perfis, habilidades, provedores, conhecimento);
  const controle = new ControleVagas(repo, empresas);
  obter = new ObterAgenteUseCase(servico, avaliador, perfis, new DadosEmpresaPromptUseCase(empresas));
  listarUc = new ListarAgentesUseCase(servico, perfis);
  vagas = new ObterVagasUseCase(controle);
  criar = new CriarAgenteUseCase(servico, transacao, controle, perfis, auditoria, obter);
  duplicar = new DuplicarAgenteUseCase(servico, transacao, controle, auditoria, obter);
  rascunho = new AlterarRascunhoUseCase(servico, transacao, perfis, auditoria, provedores as unknown as ProvedoresApi);
  conhecimentoUc = new AlterarConhecimentoUseCase(servico, transacao, perfis, conhecimento, auditoria, obter);
  arquivamento = new AlterarArquivamentoUseCase(servico, transacao, controle, auditoria, obter);
  const estimador = new EstimadorConsumo(new CodificadorTokensGpt(), new DadosEmpresaPromptUseCase(empresas), ambiente);
  const conferidor = new ConferidorDestinos({ listarCatalogo: async () => ({ itens: [] }) } as never);
  validacao = new ObterValidacaoUseCase(servico, avaliador, estimador, perfis, conferidor);
  publicar = new PublicarAgenteUseCase(servico, avaliador, estimador, transacao, bus, perfis, empresas, auditoria, conferidor);
  versoes = new ConsultarVersoesUseCase(servico, perfis);
  restaurar = new RestaurarVersaoUseCase(servico, transacao, perfis, auditoria, obter);
  const filaRepo = new FilaPrismaRepository(prisma);
  const fila = new FilaApiService(new EnfileirarJobUseCase(filaRepo), new RegistroHandlers(), filaRepo);
  filaApi = fila;
  migrado = await migracao0025Aplicada();
  criarWebhooks = (amb) => new WebhooksAgenteUseCase(servico, transacao, auditoria, empresas, fila, amb);
  criarPublicar = (modo) =>
    new PublicarAgenteUseCase(
      servico,
      avaliador,
      new EstimadorConsumo(new CodificadorTokensGpt(), new DadosEmpresaPromptUseCase(empresas), { ...ambiente, TETO_TOKENS_MODO: modo, TETO_TOKENS_BLOQUEIO_MAXIMO: false }),
      transacao,
      bus,
      perfis,
      empresas,
      auditoria,
      conferidor,
    );
  webhooks = criarWebhooks({ ...carregarAmbiente(), MODO_DEMONSTRACAO: false });
  consultaWebhook = new ConsultarWebhookAgenteUseCase(servico, auditoria);
  baseRevisada = new ProcessarBaseRevisadaUseCase(servico, transacao, bus, auditoria);
  api = new AgentesApiService(new CompilarRascunhoUseCase(servico, avaliador), new ConsultasInternasUseCase(servico, new DadosEmpresaPromptUseCase(empresas)), new RegistrarTesteValidoUseCase(servico, avaliador, transacao, new DadosEmpresaPromptUseCase(empresas)), new DadosEmpresaPromptUseCase(empresas));
});

afterAll(async () => {
  // Versões e revisões são imutáveis: os tenants de teste ficam (nomes únicos). Perfil volta a ficar inativo.
  await dono?.query(`UPDATE agent_profiles SET ativo = false WHERE id IN ($1, $2)`, [perfilId, perfilConsumoId]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('agentes (Postgres real)', () => {
  it('cria a partir do perfil: config inicial = padrões + nome, revisão 1, rascunho, sem canal', async () => {
    const a = await criarAgente(gestorA, 'Lia Teste');
    expect(a.estado).toBe('RASCUNHO');
    expect(a.nome).toBe('Lia Teste');
    expect((a.config.identidade as { nome: string }).nome).toBe('Lia Teste');
    expect(a.revisaoRascunho).toBe(1);
    expect(a.versaoPublicada).toBeNull();
    expect(auditados).toContain('agente.criado');
    await limpar(gestorA);
  });

  it('limite atômico: N criações simultâneas com limite L dão exatamente L sucessos', async () => {
    await limpar(gestorA);
    const resultados = await Promise.allSettled(Array.from({ length: 10 }, () => criarAgente(gestorA)));
    const ok = resultados.filter((r) => r.status === 'fulfilled');
    const erros = resultados.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(3);
    expect(erros).toHaveLength(7);
    for (const e of erros) expect((e.reason as ErroAplicacao).codigo).toBe('LIMITE_ATINGIDO');
    expect(await vagas.executar(gestorA)).toMatchObject({ limite: 3, usados: 3, disponiveis: 0, acessoHabilitado: true });
  });

  it('duplicar e restaurar também respeitam o limite; arquivar libera a vaga; reduzir o limite não apaga nada', async () => {
    const lista = await repo.listar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 10 });
    const um = lista.itens[0]!.agente.id;
    expect((await falha(duplicar.executar(gestorA, um, {}))).codigo).toBe('LIMITE_ATINGIDO');
    await arquivamento.arquivar(gestorA, um);
    const copia = await duplicar.executar(gestorA, lista.itens[1]!.agente.id, { nome: 'Cópia' });
    expect(copia).toMatchObject({ estado: 'RASCUNHO', nome: 'Cópia', canal: { configurado: false }, versaoPublicada: null });
    expect((await falha(arquivamento.restaurar(gestorA, um))).codigo).toBe('LIMITE_ATINGIDO');
    empresasDados.get(tenantA)!.limiteAgentes = 1;
    expect((await vagas.executar(gestorA)).usados).toBe(3);
    expect((await repo.listar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 10 })).total).toBe(3);
    expect((await falha(criarAgente())).codigo).toBe('LIMITE_ATINGIDO');
    empresasDados.get(tenantA)!.limiteAgentes = 3;
    await limpar(gestorA);
    // Restaurar com vaga volta ao status de antes.
    const restaurado = await arquivamento.restaurar(gestorA, um);
    expect(restaurado.estado).toBe('RASCUNHO');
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
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Olá, tudo bem?' }, revisaoBase: 1 });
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
    expect((d.config.ia as { temperatura: number | null }).temperatura).toBeNull();

    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['nao-existe'] } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['foco', 'foco'] } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'ia.temperatura': 1.5 } }))).status).toBe(400);
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'regras.conduta': ['papel', 'foco'] } });
    expect((r.config.regras as { conduta: string[] }).conduta).toEqual(['foco', 'papel']);

    // Modelo sem raciocínio guarda a temperatura; trocar para modelo de raciocínio a zera; ao voltar ela não ressurge.
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.provedorId': 'prov-1', 'ia.modelo': 'gpt-4.1', 'ia.temperatura': 0.4 } });
    expect(((await obter.executar(gestorA, a.id)).config.ia as { temperatura: number | null }).temperatura).toBe(0.4);
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-5-mini' } });
    expect(((await obter.executar(gestorA, a.id)).config.ia as { temperatura: number | null }).temperatura).toBeNull();
    await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-4.1' } });
    expect(((await obter.executar(gestorA, a.id)).config.ia as { temperatura: number | null }).temperatura).toBeNull();
    const direto = await rascunho.executar(gestorA, a.id, { patch: { 'ia.modelo': 'gpt-5-mini', 'ia.temperatura': 0.9 } });
    expect((direto.config.ia as { temperatura: number | null }).temperatura).toBeNull();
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

  it('lista: o resumo do agente é o início do objetivo (vazio = nulo); campos removidos da identidade (apresentação e apelido) são desconhecidos', async () => {
    const a = await criarAgente(gestorA, 'Com resumo');
    const resumo = async () => (await listarUc.executar(gestorA, { estado: 'ATIVOS', pagina: 1, porPagina: 50 })).itens.find((i) => i.id === a.id)!.resumo;
    expect(await resumo()).toBeNull();
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': `  ${'Qualificar leads. '.repeat(20)}` } });
    const r = (await resumo())!;
    expect(r.startsWith('Qualificar leads.')).toBe(true);
    expect(Array.from(r).length).toBe(160);
    for (const campo of ['identidade.apresentacao', 'identidade.apelido']) {
      const e = await falha(rascunho.executar(gestorA, a.id, { patch: { [campo]: 'x' } }));
      expect([400, 403]).toContain(e.status);
    }
    expect((await obter.executar(gestorA, a.id)).config.identidade).toMatchObject({ nome: 'Com resumo', assinar: false });
    expect(Object.keys((await obter.executar(gestorA, a.id)).config.identidade as object).sort()).toEqual(['assinar', 'encerramento', 'nome', 'saudacao']);
    await limpar(gestorA);
  });

  it('objetivo: folha percorre rascunho, aviso, prompt, versão publicada e duplicação', async () => {
    const a = await criarAgente(gestorA, 'Com objetivo');
    expect((await obter.executar(gestorA, a.id)).config.objetivo).toEqual({ descricao: '' });
    const cod = async () => (await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'identidade')!.pendencias.map((p) => p.codigo);
    expect(await cod()).toContain('SEM_OBJETIVO');
    expect((await validacao.executar(gestorA, a.id)).podePublicar).toBeDefined();
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'x'.repeat(5001) } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 5 } }))).status).toBe(400);
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': '  Qualificar leads.  ' } });
    expect((r.config.objetivo as { descricao: string }).descricao).toBe('Qualificar leads.');
    expect(await cod()).not.toContain('SEM_OBJETIVO');
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.promptCompilado).toContain('## Objetivo do agente');
    expect(snap.promptCompilado).toContain('Qualificar leads.');
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Com objetivo' });
    expect((await api.obterVersaoPublicada(gestorA, a.id))!.config.objetivo).toEqual({ descricao: 'Qualificar leads.' });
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
    const pub = await publicar.executar(gestorA, a.id, { nota: 'Tom formal' });
    const versao = (await api.obterVersaoPublicada(gestorA, a.id))!;
    expect(versao.config.tom).toEqual({ preset: 'formal' });
    expect(versao.hash).toBe(snap.hash);
    expect(pub.hash).toBe(snap.hash);
    await limpar(gestorA);
  });

  it('saudação e encerramento (SAU-2): nascem com a sugestão do tom padrão; encerramento vazio é aceito; 120 caracteres dão 400; entram na versão e no hash', async () => {
    const a = await criarAgente(gestorA, 'Com saudação');
    const sugestao = sugerir(TOM_PADRAO);
    const det = await obter.executar(gestorA, a.id);
    expect(det.config.identidade).toMatchObject({ saudacao: sugestao.saudacao, encerramento: sugestao.encerramento });
    expect((det.config.identidade as { saudacao: string }).saudacao).toContain('{{nome}}');
    for (const campo of ['identidade.saudacao', 'identidade.encerramento']) {
      expect((await falha(rascunho.executar(gestorA, a.id, { patch: { [campo]: 'a'.repeat(120) } }))).status, campo).toBe(400);
    }
    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.encerramento': '' } });
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Com saudação' });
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

  it('comportamento: folha de texto livre percorre rascunho, validação, prompt, versão publicada, duplicar e restaurar', async () => {
    const a = await criarAgente(gestorA, 'Com comportamento');
    // A folha nasce vazia e a validação ganha a etapa nova logo depois de tom.
    expect((await obter.executar(gestorA, a.id)).config.comportamento).toEqual({ descricao: '' });
    const etapas = (await validacao.executar(gestorA, a.id)).etapas.map((e) => e.id);
    expect(etapas.slice(0, 5)).toEqual(['identidade', 'tom', 'comportamento', 'regras', 'conhecimento']);
    expect((await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'comportamento')).toMatchObject({ ok: true });

    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'x'.repeat(4001) } }))).status).toBe(400);
    expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 123 } }))).status).toBe(400);

    const roteiro = '1. Cumprimente.\n2. Entenda o problema.\n3. Colete os dados.\n4. Direcione.';
    const r = await rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': `  ${roteiro}  ` } });
    expect(r.alterado).toBe(true);
    expect((r.config.comportamento as { descricao: string }).descricao).toBe(roteiro);
    expect((await obter.executar(gestorA, a.id)).config.comportamento).toEqual({ descricao: roteiro });
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.promptCompilado).toContain('## Comportamento da conversa');
    expect(snap.promptCompilado).toContain('2. Entenda o problema.');

    // Publicado, depois alterado: "publicado com alterações pendentes" (e o teste antigo deixa de valer, sem impedir a publicação).
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Com roteiro' });
    expect((await api.obterVersaoPublicada(gestorA, a.id))!.config.comportamento).toEqual({ descricao: roteiro });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    await rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'Seja breve.' } });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO_COM_ALTERACOES', alteracoesPendentes: true, testeValido: false });
    // Tela desatualizada (outra aba ja gravou): a publicacao confere a revisao que a tela mostra e recusa.
    expect((await falha(publicar.executar(gestorA, a.id, { nota: 'Aba velha', revisaoBase: 0 }))).codigo).toBe('RASCUNHO_DESATUALIZADO');
    // O teste não é exigido: publica sem novo teste e a versão vigente passa a ser a nova.
    expect((await publicar.executar(gestorA, a.id, { nota: 'Sem novo teste' })).versao.numero).toBe(2);
    expect((await api.obterVersaoPublicada(gestorA, a.id))!.config.comportamento).toEqual({ descricao: 'Seja breve.' });

    // Duplicar leva o texto; restaurar a versão 1 devolve o roteiro.
    expect((await obter.executar(gestorA, (await duplicar.executar(gestorA, a.id, { nome: 'Cópia comportamento' })).id)).config.comportamento).toEqual({ descricao: 'Seja breve.' });
    await restaurar.executar(gestorA, a.id, 1, { confirmar: true });
    expect((await obter.executar(gestorA, a.id)).config.comportamento).toEqual({ descricao: roteiro });
    const cmp = await versoes.comparar(gestorA, a.id, 1, 1);
    expect(cmp.diferencas).toEqual([]);
    await limpar(gestorA);
  });

  it('comportamento: agente e versão gravados no formato antigo (sem a folha) mantêm teste válido e não ficam pendentes', async () => {
    const a = await criarAgente(gestorA, 'Formato antigo');
    // Simula o dado de antes da funcionalidade: rascunho sem a folha, com o hash que o formato antigo gerava (o mesmo de agora).
    const hashAntes = (await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash;
    await dono.query(`UPDATE agents SET rascunho = rascunho - 'comportamento' WHERE id = $1`, [a.id]);
    expect((await obter.executar(gestorA, a.id)).config.comportamento).toEqual({ descricao: '' });

    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(await api.registrarTesteValido(gestorA, a.id, snap.identidade)).toBe(true);
    // Compilar o formato antigo e o normalizado dá o mesmo hash: o teste gravado antes do deploy continua válido.
    expect((await api.compilarRascunho(gestorA, a.id)).hash).toBe(snap.hash);
    await publicar.executar(gestorA, a.id, { nota: 'Antigo' });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });

    // Restaurar a versão vigente não deixa pendente.
    await restaurar.executar(gestorA, a.id, 1, { confirmar: true });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });

    // Editar e desfazer volta ao hash original; a folha vazia não altera o hash do rascunho.
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Outra saudação' } });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO_COM_ALTERACOES', alteracoesPendentes: true });
    const original = (await api.obterVersaoPublicada(gestorA, a.id))!.config.objetivo.descricao;
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': original } });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    expect((await dono.query<{ rascunho_hash: string }>(`SELECT rascunho_hash FROM agents WHERE id = $1`, [a.id])).rows[0]!.rascunho_hash).toBe(hashAntes);

    // Gravar a folha vazia explicitamente tampouco cria pendência.
    await rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': '   ' } });
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    await limpar(gestorA);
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
    expect(v.etapas.find((e) => e.id === 'identidade')!.pendencias.filter((p) => p.bloqueante)).toEqual([
      expect.objectContaining({ campo: 'identidade.nome', codigo: 'NOME_INVALIDO_PARA_ASSINAR', bloqueante: true }),
    ]);

    await rascunho.executar(gestorA, a.id, { patch: { 'identidade.nome': 'Beatriz' } });
    expect((await validacao.executar(gestorA, a.id)).podePublicar).toBe(true);
    const snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.promptCompilado).toContain('O sistema já assina cada mensagem com o nome do agente');
    expect(snap.promptCompilado).not.toMatch(/[Aa]pelido/);
    await limpar(gestorA);
  });

  it('comportamento: perfil que oculta a folha dá o erro de campo não reconhecido; só leitura dá 403; a Upp edita', async () => {
    const a = await criarAgente(gestorA, 'Folha por perfil');
    const nivel = (n: string) => dono.query(`UPDATE agent_profiles SET permissoes = jsonb_set(permissoes, '{comportamento.descricao}', to_jsonb($1::text)) WHERE id = $2`, [n, perfilId]);
    try {
      await nivel('oculto');
      const oculto = await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'x' } }));
      const desconhecido = await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.campoQueNaoExiste': 'x' } }));
      expect(oculto).toMatchObject({ status: 400, codigo: 'DADOS_INVALIDOS' });
      const corpo = (e: { status: number; codigo: string; message: string; campos?: Array<{ campo: string; mensagem: string }> }) =>
        JSON.stringify({ status: e.status, codigo: e.codigo, mensagem: e.message, campos: (e.campos ?? []).map((c) => c.mensagem) });
      expect(corpo(oculto)).toBe(corpo(desconhecido));
      expect(JSON.stringify((await obter.executar(gestorA, a.id)).config)).not.toContain('comportamento');
      await nivel('leitura');
      expect((await falha(rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'x' } }))).status).toBe(403);
      expect((await obter.executar(gestorA, a.id)).config.comportamento).toEqual({ descricao: '' });
    } finally {
      await nivel('edicao');
    }
    await limpar(gestorA);
  });

  it('concorrência otimista: revisaoBase velha dá 409 RASCUNHO_DESATUALIZADO com a revisão atual', async () => {
    const a = await criarAgente();
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Um' }, revisaoBase: 1 });
    const e = await falha(rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Dois' }, revisaoBase: 1 }));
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

  it('formatação: modelo obrigatório e existente no provedor do agente bloqueia teste e publicação, na etapa respostas', async () => {
    const a = await criarAgente(gestorA, 'Formatação');
    let revisao = (await obter.executar(gestorA, a.id)).revisaoRascunho;
    const trocar = async (modelo: string | null) => {
      const r = await rascunho.executar(gestorA, a.id, { patch: { 'formatacao.modelo': modelo }, revisaoBase: revisao });
      revisao = r.revisao;
    };
    const etapa = async () => (await validacao.executar(gestorA, a.id)).etapas.find((e) => e.id === 'respostas')!;

    await trocar(null);
    let v = await validacao.executar(gestorA, a.id);
    expect(v.podePublicar).toBe(false);
    expect(v.podeTestar).toBe(false);
    expect((await etapa()).pendencias).toEqual([expect.objectContaining({ codigo: 'FORMATACAO_MODELO_OBRIGATORIO', campo: 'formatacao.modelo', bloqueante: true })]);
    // O teste (compilação do rascunho) também fica bloqueado, pela mesma pendência de opção.
    let snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.pendencias).toContainEqual({ campo: 'formatacao.modelo', motivo: 'FORMATACAO_MODELO_OBRIGATORIO' });
    expect(snap.execucao.formatacao).toBeNull();

    await trocar('modelo-que-nao-existe');
    expect((await etapa()).pendencias).toEqual([expect.objectContaining({ codigo: 'FORMATACAO_MODELO_INDISPONIVEL', bloqueante: true })]);

    // Modelo comum do MESMO provedor: sem esforço e temperatura 0 no manifesto.
    await trocar('gpt-4.1');
    v = await validacao.executar(gestorA, a.id);
    expect((await etapa()).pendencias).toEqual([]);
    expect(v.podePublicar).toBe(true);
    snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.pendencias).toEqual([]);
    expect(snap.execucao.formatacao).toMatchObject({ modelo: 'gpt-4.1', esforco: null, temperatura: 0 });
    // Modelo de raciocínio: o menor esforço, sem temperatura.
    await trocar('gpt-5-mini');
    snap = await api.compilarRascunho(gestorA, a.id);
    expect(snap.execucao.formatacao).toMatchObject({ modelo: 'gpt-5-mini', esforco: 'low', temperatura: null });
    await limpar(gestorA);
  });

  it('formatação: perfil que não deixa o cliente escolher o modelo resolve na compilação, sem pendência; com edição, a pendência vale', async () => {
    const a = await criarAgente(gestorA, 'Formatação resolvida');
    const nivel = (n: string) => dono.query(`UPDATE agent_profiles SET permissoes = jsonb_set(permissoes, '{formatacao.modelo}', to_jsonb($1::text)) WHERE id = $2`, [n, perfilId]);
    const revisao = (await obter.executar(gestorA, a.id)).revisaoRascunho;
    await rascunho.executar(gestorA, a.id, { patch: { 'formatacao.modelo': null }, revisaoBase: revisao }).catch(() => undefined);
    try {
      await nivel('leitura');
      let v = await validacao.executar(gestorA, a.id);
      expect(v.etapas.find((e) => e.id === 'respostas')!.pendencias).toEqual([]);
      let snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.pendencias).not.toContainEqual(expect.objectContaining({ motivo: 'FORMATACAO_MODELO_OBRIGATORIO' }));
      // Sem recomendado no provedor de teste, vale o modelo do próprio agente; o manifesto sempre leva um modelo do mesmo provedor.
      expect(snap.execucao.formatacao).toMatchObject({ modelo: expect.any(String) });
      const det = (await obter.executar(gestorA, a.id)).config as { ia: { modelo: string }; formatacao: { modelo: string | null } };
      expect(snap.execucao.formatacao!.modelo).toBe(det.ia.modelo);
      // O rascunho NÃO foi alterado: a folha continua vazia.
      expect(((await obter.executar(gestorA, a.id)).config as { formatacao: { modelo: string | null } }).formatacao.modelo).toBeNull();
      await nivel('edicao');
      v = await validacao.executar(gestorA, a.id);
      expect(v.etapas.find((e) => e.id === 'respostas')!.pendencias).toEqual([expect.objectContaining({ codigo: 'FORMATACAO_MODELO_OBRIGATORIO', bloqueante: true })]);
      snap = await api.compilarRascunho(gestorA, a.id);
      expect(snap.execucao.formatacao).toBeNull();
    } finally {
      await nivel('edicao');
    }
    await limpar(gestorA);
  });

  it('prompt desatualizado: publicado, rascunho igual e comportamento diferente (identidade) libera republicar, mesmo sem teste novo', async () => {
    const a = await criarAgente(gestorA, 'Prompt velho');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Primeira' });
    // Publicado, rascunho igual, mas o compilador gera outro prompt (aqui: a função do perfil mudou): sem "alterações pendentes",
    // `promptDesatualizado` avisa, o teste antigo deixa de valer e republicar continua possível depois de testar de novo.
    expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
    const perfilDoAgente = `(SELECT profile_id FROM agents WHERE id = $1)`;
    await dono.query(`UPDATE agent_profiles SET funcao = funcao || ' (ajuste de formato)' WHERE id = ${perfilDoAgente}`, [a.id]);
    try {
      const velho = await obter.executar(gestorA, a.id);
      expect(velho).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false, promptDesatualizado: true, testeValido: false });
      // Sem teste novo, republica e o aviso some.
      expect((await publicar.executar(gestorA, a.id, { nota: 'Prompt novo' })).versao.numero).toBe(2);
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
    await publicar.executar(gestorA, a.id, { nota: 'Primeira' });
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
      expect((await publicar.executar(gestorA, a.id, { nota: 'Com método' })).versao.numero).toBe(2);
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

  it('só o texto muda (descrição de habilidade com uso estático): hash completo muda, mas sem aviso, teste válido e publicar dá SEM_ALTERACOES', async () => {
    const a = await criarAgente(gestorA, 'Só redação');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Primeira' });
    try {
      descricaoDoCatalogo.set('consultar_base', 'Descrição do catálogo reescrita.');
      const depois = await api.compilarRascunho(gestorA, a.id);
      expect(depois.promptCompilado).toBe(snap.promptCompilado);
      expect(depois.identidade).toBe(snap.identidade);
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ alteracoesPendentes: false, promptDesatualizado: false, testeValido: true });
      expect((await falha(publicar.executar(gestorA, a.id, { nota: 'Nada novo' }))).codigo).toBe('SEM_ALTERACOES');
    } finally {
      descricaoDoCatalogo.clear();
    }
    await limpar(gestorA);
  });

  it('versão publicada sem marca (meta antigo) mostra o aviso de prompt desatualizado', async () => {
    const a = await criarAgente(gestorA, 'Versão sem marca');
    const snap = await api.compilarRascunho(gestorA, a.id);
    await api.registrarTesteValido(gestorA, a.id, snap.identidade);
    await publicar.executar(gestorA, a.id, { nota: 'Primeira' });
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
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Mudou durante o teste' } });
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
    await publicar.executar(gestorA, a.id, { nota: 'Primeira' });
    const antes = { ...cadastro };
    try {
      expect((await api.dadosEmpresaParaExecucao(gestorA, 'publicado')).dados).toContain('Produtos e serviços: Celulares');
      Object.assign(cadastro, { nome: 'Outro Nome', setor: 'Serviços', produtos: 'Consultoria', diferenciais: 'Atendimento 24h', publicoAlvo: 'Empresas' });
      expect((await api.compilarRascunho(gestorA, a.id)).hash).toBe(snap.hash);
      expect((await api.compilarRascunho(gestorA, a.id)).identidade).toBe(snap.identidade);
      // O teste usa o rascunho da empresa: mudá-lo deixa o agente "não testado" (EMP-4; João, 18/12, item 57). Neste fake, as duas fontes são iguais.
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

  describe('EMP-4: o indicador de "testada" considera o rascunho da empresa (João, 18/12, como dono da E5; item 57)', () => {
    const mudarEmpresa = (mudanca: Partial<typeof cadastro>) => Object.assign(cadastro, mudanca);

    it('mudar o rascunho da empresa deixa o agente "não testado" no editor, na validação e no chat; voltar ao mesmo texto volta a valer', async () => {
      const a = await criarAgente(gestorA, 'Testada com a empresa');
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
      const a = await criarAgente(gestorA, 'Empresa mudou no teste');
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
      const a = await criarAgente(gestorA, 'Publica com empresa mudada');
      const snap = await api.compilarRascunho(gestorA, a.id);
      const antes = { ...cadastro };
      try {
        await api.registrarTesteValido(gestorA, a.id, snap.identidade);
        mudarEmpresa({ nome: 'Nome novo' });
        await publicar.executar(gestorA, a.id, { nota: 'Empresa mudou' });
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
      const r = await publicar.executar(gestorA, a.id, { nota: 'Direto' });
      expect(r.versao.numero).toBe(1);
      const ev = ultimaPublicacao()!;
      // A fatia 1 do teto acrescenta o bloco `consumo` (só números e a decisão da regra; nunca texto).
      expect(ev.mudancas).toMatchObject({ versao: 1, nota: 'Direto', testada: false });
      expect(Object.keys(ev.mudancas as object).sort()).toEqual(['consumo', 'nota', 'testada', 'versao']);
      expect(JSON.stringify((ev.mudancas as { consumo: unknown }).consumo)).not.toMatch(/[A-Za-zÀ-ú]{25,}/);
      const prompt = (await api.obterVersaoPublicada(gestorA, a.id))!.promptCompilado;
      expect(JSON.stringify(ev)).not.toContain(prompt.slice(0, 80));
      expect(Object.keys(ev.mudancas as object).sort()).toEqual(['consumo', 'nota', 'testada', 'versao']);
      await limpar(gestorA);
    });

    it('publicar depois de um teste válido grava testada:true; editar depois do teste e publicar grava testada:false', async () => {
      const a = await criarAgente(gestorA, 'Teste depois edição');
      const snap = await api.compilarRascunho(gestorA, a.id);
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicar.executar(gestorA, a.id, { nota: 'Testada' });
      expect(ultimaPublicacao()?.mudancas).toMatchObject({ versao: 1, testada: true });
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Outra saudação' } });
      expect((await publicar.executar(gestorA, a.id, { nota: 'Editada sem testar' })).versao.numero).toBe(2);
      expect(ultimaPublicacao()?.mudancas).toMatchObject({ versao: 2, testada: false });
      await limpar(gestorA);
    });

    it('pendência bloqueante continua dando 400 PUBLICACAO_BLOQUEADA, com ou sem teste', async () => {
      const a = await criarAgente(gestorA, 'Bloqueado');
      await rascunho.executar(gestorA, a.id, { patch: { 'identidade.assinar': true, 'identidade.nome': '***' } });
      const sem = await falha(publicar.executar(gestorA, a.id, { nota: 'Tentativa' }));
      expect(sem).toMatchObject({ status: 400, codigo: 'PUBLICACAO_BLOQUEADA' });
      await dono.query('UPDATE agents SET teste_hash = $1, teste_em = now() WHERE id = $2', [(await api.compilarRascunho(gestorA, a.id)).identidade, a.id]);
      const com = await falha(publicar.executar(gestorA, a.id, { nota: 'Tentativa com teste' }));
      expect(com).toMatchObject({ status: 400, codigo: 'PUBLICACAO_BLOQUEADA' });
      await limpar(gestorA);
    });

    it('SEM_ALTERACOES continua valendo sem teste; restaurar e publicar sem testar funciona com testada:false', async () => {
      const a = await criarAgente(gestorA, 'Restaurar sem teste');
      await publicar.executar(gestorA, a.id, { nota: 'V1 sem teste' });
      expect((await falha(publicar.executar(gestorA, a.id, { nota: 'De novo' }))).codigo).toBe('SEM_ALTERACOES');
      await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Mudou para a V2' } });
      expect((await publicar.executar(gestorA, a.id, { nota: 'V2 sem teste' })).versao.numero).toBe(2);
      await restaurar.executar(gestorA, a.id, 1, { confirmar: true });
      expect(await obter.executar(gestorA, a.id)).toMatchObject({ testeValido: false, alteracoesPendentes: true });
      expect((await publicar.executar(gestorA, a.id, { nota: 'Volta à V1' })).versao.numero).toBe(3);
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

    const pub = await publicar.executar(gestorA, a.id, { nota: 'Primeira versão' });
    expect(pub.versao.numero).toBe(1);
    const depois = await obter.executar(gestorA, a.id);
    expect(depois).toMatchObject({ estado: 'PUBLICADO', alteracoesPendentes: false });
    expect(depois.versaoPublicada?.numero).toBe(1);
    expect(eventos.some((e) => e.nome === 'agente.publicado')).toBe(true);
    expect(eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1)?.mudancas).toMatchObject({ versao: 1, nota: 'Primeira versão', testada: true });

    // Sem nada novo, não republica.
    expect((await falha(publicar.executar(gestorA, a.id, { nota: 'De novo' }))).codigo).toBe('SEM_ALTERACOES');

    // O rascunho continua editável; mudar o hash invalida o teste e marca alterações pendentes.
    await rascunho.executar(gestorA, a.id, { patch: { 'objetivo.descricao': 'Nova saudação' } });
    const editado = await obter.executar(gestorA, a.id);
    expect(editado).toMatchObject({ estado: 'PUBLICADO_COM_ALTERACOES', alteracoesPendentes: true, testeValido: false });

    // A versão publicada não muda com a edição.
    const v1 = await api.obterVersaoPublicada(gestorA, a.id);
    expect(v1!.numero).toBe(1);
    expect((v1!.config.objetivo as { descricao: string }).descricao).not.toBe('Nova saudação');

    // Teste novo, segunda versão.
    const snap2 = await api.compilarRascunho(gestorA, a.id);
    expect(snap2.hash).not.toBe(snap.hash);
    await api.registrarTesteValido(gestorA, a.id, snap2.identidade);
    expect((await publicar.executar(gestorA, a.id, { nota: 'Segunda' })).versao.numero).toBe(2);

    // Imutabilidade: nem o dono do schema altera versão publicada.
    await expect(dono.query(`UPDATE agent_versions SET nota = 'x' WHERE agent_id = $1`, [a.id])).rejects.toThrow();

    // Restaurar a versão 1 copia para o rascunho e NÃO publica.
    await rascunho.executar(gestorA, a.id, { patch: { 'comportamento.descricao': 'Mudei' } });
    expect((await falha(restaurar.executar(gestorA, a.id, 1, {}))).codigo).toBe('CONFIRMACAO_NECESSARIA');
    const rev = await restaurar.executar(gestorA, a.id, 1, { confirmar: true });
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


  it('HIS-1: comparar versões devolve a lista por etapa do editor, com antes e depois, e quem publicou e quando (gestor e leitor)', async () => {
    const a = await criarAgente(gestorA, 'Compara por etapa');
    const publicarAgora = async (nota: string) => {
      const snap = await api.compilarRascunho(gestorA, a.id);
      await api.registrarTesteValido(gestorA, a.id, snap.identidade);
      await publicar.executar(gestorA, a.id, { nota });
    };
    await publicarAgora('Primeira');
    await rascunho.executar(gestorA, a.id, { patch: { 'tom.preset': 'formal', 'objetivo.descricao': 'Agendar visitas.' } });
    await publicarAgora('Segunda');

    const lista = await versoes.listar(gestorA, a.id);
    const v2 = lista.find((v) => v.numero === 2)!;
    for (const ctx of [gestorA, leitorA]) {
      const cmp = await versoes.comparar(ctx, a.id, 1, 2);
      expect(cmp.etapas.map((e) => e.etapa)).toEqual(['identidade', 'tom']);
      expect(cmp.etapas[0]!.mudancas).toEqual([{ campo: 'objetivo.descricao', de: '', para: 'Agendar visitas.' }]);
      expect(cmp.etapas[1]!.mudancas).toEqual([{ campo: 'tom.preset', de: 'proximo', para: 'formal' }]);
      expect(cmp.versaoB).toEqual({ numero: 2, autorNome: v2.autorNome, criadoEm: v2.criadoEm });
      expect(cmp.versaoA.numero).toBe(1);
      // A lista plana continua (a tela atual a usa) e tem as mesmas mudanças.
      expect(cmp.diferencas.map((d) => d.campo).sort()).toEqual(['objetivo.descricao', 'tom.preset']);
    }
    expect((await versoes.comparar(gestorA, a.id, 2, 2)).etapas).toEqual([]);
    expect((await falha(versoes.comparar(gestorA, a.id, 1, 9))).codigo).toBe('VERSAO_NAO_ENCONTRADA');
    await limpar(gestorA);
  });

  it('restaurar como cliente copia só o que o perfil deixa editar; oculto e somente leitura ficam como estão', async () => {
    const a = await criarAgente(gestorA, 'Restaura perfil');
    const publicarComo = async (ctx: ContextoAcesso, nota: string) => {
      const snap = await api.compilarRascunho(ctx, a.id);
      await api.registrarTesteValido(ctx, a.id, snap.identidade);
      await publicar.executar(ctx, a.id, { nota });
    };
    // Campos que o cliente não edita (ia.instrucoes oculto, problemas.mensagem somente leitura) vêm de perfil/migração: aqui
    // são gravados direto no banco, porque nenhuma conta (nem a Upp) os altera pela API.
    const forcar = (instrucao: string, problema: string, saudacao: string) =>
      dono.query(
        `UPDATE agents SET rascunho = jsonb_set(jsonb_set(jsonb_set(rascunho, '{ia,instrucoes}', $1::jsonb), '{problemas,mensagem}', to_jsonb($2::text)), '{objetivo,descricao}', to_jsonb($3::text)) WHERE id = $4`,
        [JSON.stringify({ ativas: true, texto: instrucao }), problema, saudacao, a.id],
      );
    await forcar('instrucao A', 'problema A', 'Saudação A');
    await publicarComo(gestorA, 'v1');
    await forcar('instrucao B', 'problema B', 'Saudação B');
    await publicarComo(gestorA, 'v2');

    const r = await restaurar.executar(gestorA, a.id, 1, {});
    expect(r.camposNaoRestaurados).toEqual([{ campo: 'problemas.mensagem', motivo: 'SOMENTE_LEITURA' }]);
    expect(r.camposInternosNaoRestaurados).toBe(1);
    // O nome do campo oculto não vaza na resposta do cliente.
    expect(JSON.stringify(r)).not.toMatch(/"ia":\{[^}]*"instrucoes"/);
    const raw = (await repo.obter(gestorA, a.id, {}))!.rascunho;
    expect(raw.objetivo.descricao).toBe('Saudação A');
    expect(raw.problemas.mensagem).toBe('problema B');
    expect(raw.ia.instrucoes.texto).toBe('instrucao B');
    expect(r.versaoPublicada?.numero).toBe(2);

    // A conta Upp não restaura versão de agente de cliente.
    expect((await falha(restaurar.executar(uppEmA, a.id, 1, { confirmar: true }))).status).toBe(403);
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

describe('teto de consumo na publicação (Postgres real): modo sombra ignora a confirmação, modo ativo segue igual', () => {
  /** Teto de execução do perfil de consumo (`ia.tetoTokens.valor`). */
  const TETO_DO_PERFIL = 1000;
  const CONFIRMACAO = { confirmarExcesso: true, estimativaConfirmada: 1_000_000 };
  const ultimoPublicado = () => eventosAuditados.filter((e) => e.tipo === 'agente.publicado').at(-1)!;
  const excecoesAuditadas = () => eventosAuditados.filter((e) => e.tipo === 'agente.consumo_excecao_confirmada').length;
  const consumoAuditado = () => (ultimoPublicado().mudancas as { consumo: Record<string, unknown> }).consumo;
  const novoAgente = (nome: string) => criar.executar(gestorB, { perfilId: perfilConsumoId, nome });

  it('sombra + confirmarExcesso: publica, o teto da versão fica o do perfil, a exceção não é confirmada e nada de exceção é auditado', async () => {
    const a = await novoAgente('Sombra confirma');
    const antes = excecoesAuditadas();
    const r = await criarPublicar('sombra').executar(gestorB, a.id, { nota: 'Sombra', consumo: CONFIRMACAO });
    expect(r.versao.numero).toBe(1);

    // Pré-condição: a estimativa passa do limite (senão o teste não prova nada).
    const consumo = consumoAuditado();
    expect(consumo.limite).toBe(1000);
    expect(consumo.estimativa as number).toBeGreaterThan(1000);
    expect(consumo.excesso as number).toBeGreaterThan(0);
    expect(consumo).toMatchObject({ modo: 'sombra', excecaoConfirmada: false, decisaoDaRegra: 'livre', estimativaIndisponivel: false });

    expect((await api.obterVersaoPublicada(gestorB, a.id))!.execucao.teto_tokens).toBe(TETO_DO_PERFIL);
    expect(excecoesAuditadas()).toBe(antes);
    await limpar(gestorB);
  });

  it('sombra sem confirmação: publica igual e só registra o que a regra exigiria', async () => {
    const a = await novoAgente('Sombra sem');
    await criarPublicar('sombra').executar(gestorB, a.id, { nota: 'Sombra sem' });
    expect(consumoAuditado()).toMatchObject({ modo: 'sombra', excecaoConfirmada: false, decisaoDaRegra: 'exige_confirmacao' });
    expect((await api.obterVersaoPublicada(gestorB, a.id))!.execucao.teto_tokens).toBe(TETO_DO_PERFIL);
    await limpar(gestorB);
  });

  it('ativo (inalterado): sem confirmação recusa com 409; com confirmação publica, eleva o teto e audita a exceção', async () => {
    const a = await novoAgente('Ativo confirma');
    const publicarAtivo = criarPublicar('ativo');
    const e = await falha(publicarAtivo.executar(gestorB, a.id, { nota: 'Sem confirmar' }));
    expect(e.codigo).toBe('CONSUMO_CONFIRMACAO_NECESSARIA');
    expect(e.status).toBe(409);

    const antes = excecoesAuditadas();
    await publicarAtivo.executar(gestorB, a.id, { nota: 'Confirmada', consumo: CONFIRMACAO });
    const consumo = consumoAuditado();
    expect(consumo).toMatchObject({ modo: 'ativo', excecaoConfirmada: true, decisaoDaRegra: 'livre' });
    const esperado = Math.max(TETO_DO_PERFIL, Math.ceil((consumo.estimativa as number) / 500) * 500);
    expect(esperado).toBeGreaterThan(TETO_DO_PERFIL);
    expect((await api.obterVersaoPublicada(gestorB, a.id))!.execucao.teto_tokens).toBe(esperado);
    expect(excecoesAuditadas()).toBe(antes + 1);
    await limpar(gestorB);
  });
});
