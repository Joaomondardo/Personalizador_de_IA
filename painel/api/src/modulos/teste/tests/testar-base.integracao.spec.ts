import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { ConhecimentoApi, EstadoBaseParaTeste } from '../../conhecimento/application/api/conhecimento.api';
import type { SaidaMotorConsultaBase } from '../../execucao/domain/consulta-base';
import { ExecucaoApiService } from '../../execucao/application/api/execucao-api.service';
import { ErroMotor, type MotorPort } from '../../execucao/application/ports/motor.port';
import { ConsultarBaseUseCase } from '../../execucao/application/use-cases/consultar-base.use-case';
import { TokenAuditPrismaRepository } from '../../execucao/infrastructure/repositories/token-audit.prisma-repository';
import type { ProvedorParaRespostaDeBase, ProvedoresApi } from '../../provedores/application/api/provedores.api';
import { ObterEstadoTesteBaseUseCase } from '../application/use-cases/obter-estado-teste-base.use-case';
import { TestarBaseUseCase } from '../application/use-cases/testar-base.use-case';
import { LimitePorMinuto } from '../domain/services/limite-por-minuto';
import { TestePrismaRepository } from '../infrastructure/repositories/teste.prisma-repository';
import { perguntaBaseSchema } from '../presentation/schemas/teste-base.schema';

const mensagensDeLog: string[] = [];
Logger.overrideLogger(false);

const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const baseA = randomUUID();
const revisaoA = randomUUID();
const itemA = randomUUID();
const gestor = (tenantId: string) => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'teste-base' });

/** Texto que nunca pode aparecer em banco, log nem auditoria. */
const PERGUNTA = `Qual o prazo de entrega ${sufixo}?`;
const TEXTO_TRECHO = `Entregamos em 5 dias úteis ${sufixo}.`;
const RESPOSTA = `O prazo é de 5 dias úteis ${sufixo}.`;

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;
let repoTokens: TokenAuditPrismaRepository;

const estadoPronto = (mudar: Partial<EstadoBaseParaTeste> = {}): EstadoBaseParaTeste => ({
  baseId: baseA, arquivada: false, revisaoAtualId: revisaoA, modeloEmbedding: 'text-embedding-3-small', itens: { prontos: 3, processando: 1, comErro: 1 }, ...mudar,
});
const provedorOpenai: ProvedorParaRespostaDeBase = { provedorId: randomUUID(), nome: 'OpenAI da empresa', tipo: 'openai', modelo: 'gpt-5-mini', esforco: 'low', temperatura: null };

const saidaOk = (mudar: Partial<SaidaMotorConsultaBase> = {}): SaidaMotorConsultaBase => ({
  status: 'ok',
  encontrou: true,
  resposta: RESPOSTA,
  trechos: [
    { itemId: itemA, tipo: 'faq', nome: 'Prazos', texto: TEXTO_TRECHO, similaridade: 0.82, faixa: 'alta', usado: true },
    { itemId: null, tipo: 'documento', nome: 'Manual', texto: 'Outro texto', similaridade: 0.1, faixa: 'baixa', usado: false },
  ],
  modeloEmbedding: 'text-embedding-3-small',
  consumo: { modelo: 'gpt-5-mini', tokensEntrada: 900, tokensSaida: 60, chamadasModelo: 1, duracaoMs: 1200 },
  codigoFalha: null,
  demonstracao: false,
  ...mudar,
});

interface Opcoes {
  estado?: EstadoBaseParaTeste | Error;
  provedor?: ProvedorParaRespostaDeBase | null;
  cota?: number;
  motor?: () => Promise<SaidaMotorConsultaBase>;
}

function montar(o: Opcoes = {}) {
  const conhecimento = {
    estadoParaTeste: vi.fn(async () => {
      if (o.estado instanceof Error) throw o.estado;
      return o.estado ?? estadoPronto();
    }),
  };
  const provedores = { provedorParaRespostaDeBase: vi.fn(async () => (o.provedor === undefined ? provedorOpenai : o.provedor)) };
  const motor = { consultarBase: vi.fn(async (_entrada: unknown, _requestId?: string) => (o.motor ? o.motor() : saidaOk())), executar: vi.fn(), saude: vi.fn() };
  const execucao = new ExecucaoApiService({} as never, new ConsultarBaseUseCase(motor as unknown as MotorPort, repoTokens), repoTokens, motor as unknown as MotorPort);
  const auditoria = { registrar: vi.fn(async (_ctx: unknown, _evento: unknown) => undefined) };
  const repoReal = new TestePrismaRepository(prisma);
  // Cota por teste sem mexer na linha global de `settings` (a API de desenvolvimento usa o mesmo banco).
  const repo = o.cota === undefined ? repoReal : Object.assign(Object.create(repoReal) as TestePrismaRepository, { cotaDiariaPerguntasBase: async () => o.cota as number });
  const testar = new TestarBaseUseCase(conhecimento as unknown as ConhecimentoApi, provedores as unknown as ProvedoresApi, execucao, auditoria as never, repo, travas);
  const estado = new ObterEstadoTesteBaseUseCase(conhecimento as unknown as ConhecimentoApi, provedores as unknown as ProvedoresApi, execucao, repo);
  return { conhecimento, provedores, motor, auditoria, testar, estado };
}

const linhasDeConsumo = async (tenantId: string) => (await dono.query('SELECT * FROM token_audits WHERE tenant_id = $1 ORDER BY criado_em', [tenantId])).rows;

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  travas = new TravaPostgres(carregarAmbiente());
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  repoTokens = new TokenAuditPrismaRepository(prisma);
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-base-${n}-${sufixo}`, `Teste base ${n}`]);
  }
  // Espiona toda saída de log do processo durante os testes (a varredura procura a pergunta, a resposta e o texto do trecho).
  for (const nivel of ['log', 'error', 'warn', 'debug', 'verbose'] as const) {
    vi.spyOn(Logger.prototype, nivel).mockImplementation((...args: unknown[]) => void mensagensDeLog.push(JSON.stringify(args)));
  }
});

afterAll(async () => {
  vi.restoreAllMocks();
  await dono?.query('SET session_replication_role = replica');
  await dono?.query('DELETE FROM token_audits WHERE tenant_id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

describe('Testar base: validação da pergunta', () => {
  it('corpo estrito: tira as pontas, aceita 1 a 500 e recusa vazio, só espaços, longo demais e campo extra', () => {
    expect(perguntaBaseSchema.parse({ pergunta: '  oi  ' })).toEqual({ pergunta: 'oi' });
    expect(perguntaBaseSchema.safeParse({ pergunta: 'a'.repeat(500) }).success).toBe(true);
    for (const ruim of [{ pergunta: '' }, { pergunta: '   ' }, { pergunta: 'a'.repeat(501) }, {}, { pergunta: 'x', extra: 1 }, { pergunta: 3 }]) {
      expect(perguntaBaseSchema.safeParse(ruim).success).toBe(false);
    }
  });
});

describe('Testar base: pergunta respondida (Postgres real, motor falso)', () => {
  it('devolve a resposta e os trechos, grava UMA linha de consumo teste_base sem agente e audita só ids e números', async () => {
    const ctx = gestor(tenantA);
    const m = montar({ cota: 100 });
    const r = await m.testar.executar(ctx, baseA, PERGUNTA);

    expect(r).toEqual({
      encontrou: true,
      resposta: RESPOSTA,
      trechos: [
        { itemId: itemA, nome: 'Prazos', tipo: 'faq', texto: TEXTO_TRECHO, similaridade: 0.82, faixa: 'alta', usado: true },
        { itemId: null, nome: 'Manual', tipo: 'documento', texto: 'Outro texto', similaridade: 0.1, faixa: 'baixa', usado: false },
      ],
      modelo: { provedor: 'OpenAI da empresa', resposta: 'gpt-5-mini', embedding: 'text-embedding-3-small' },
      consumo: { tokensEntrada: 900, tokensSaida: 60, chamadasModelo: 1, duracaoMs: 1200 },
      demonstracao: false,
      restanteHoje: expect.any(Number),
    });
    // O motor recebe o provedor e os parâmetros do catálogo, nunca chave; a revisão é a atual da base.
    expect(m.motor.consultarBase).toHaveBeenCalledTimes(1);
    expect(m.motor.consultarBase.mock.calls[0]?.[0]).toEqual({
      tenantId: tenantA, baseId: baseA, revisaoId: revisaoA, pergunta: PERGUNTA, provedorId: provedorOpenai.provedorId, provedorTipo: 'openai', modelo: 'gpt-5-mini',
      esforco: 'low', temperatura: null, limiteTokensResposta: 400, tempoLimiteS: 30,
    });

    const linhas = await linhasDeConsumo(tenantA);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      agent_id: null, snapshot_id: null, origem: 'teste_base', base_id: baseA, modo: 'TESTE', modelo: 'gpt-5-mini', tokens_entrada: 900, tokens_saida: 60, chamadas_modelo: 1,
      status: 'ok', codigo_falha: null, demonstracao: false,
    });

    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
    const evento = (m.auditoria.registrar.mock.calls[0] as unknown[])[1];
    expect(evento).toMatchObject({
      tipo: 'base.testada', entidade: 'knowledge_base', entidadeId: baseA,
      mudancas: { revisaoId: revisaoA, status: 'ok', encontrou: true, trechosUsados: 1, trechosDescartados: 1, tokensEntrada: 900, tokensSaida: 60, duracaoMs: 1200, codigoFalha: null },
    });
  });

  it('nada do texto vai a banco, log nem auditoria (varredura)', async () => {
    const m = montar({ cota: 100 });
    await m.testar.executar(gestor(tenantA), baseA, PERGUNTA);
    // A varredura só vale se o log da consulta foi mesmo capturado.
    expect(mensagensDeLog.some((l) => l.includes('consulta_base'))).toBe(true);
    const procurado = [PERGUNTA, RESPOSTA, TEXTO_TRECHO, sufixo];
    const tudo = JSON.stringify([await linhasDeConsumo(tenantA), mensagensDeLog, m.auditoria.registrar.mock.calls]);
    for (const p of procurado) expect(tudo).not.toContain(p);
    // O texto também não chega às tabelas de auditoria da empresa.
    expect((await dono.query('SELECT count(*)::int AS n FROM audit_logs WHERE tenant_id = $1 AND mudancas::text LIKE $2', [tenantA, `%${sufixo}%`])).rows[0].n).toBe(0);
  });

  it('sem trecho acima do corte: resposta fixa do motor, sem chamada ao modelo, linha com o modelo de embedding', async () => {
    const m = montar({
      cota: 100,
      motor: async () => saidaOk({ encontrou: false, resposta: 'Não encontrei nada sobre isso nesta base.', trechos: [{ itemId: itemA, tipo: 'faq', nome: 'Prazos', texto: 'x', similaridade: 0.05, faixa: 'baixa', usado: false }], consumo: { modelo: 'demo-hash-v1', tokensEntrada: 0, tokensSaida: 0, chamadasModelo: 0, duracaoMs: 30 }, modeloEmbedding: 'demo-hash-v1' }),
    });
    const ctx = gestor(tenantB);
    const r = await m.testar.executar(ctx, baseA, PERGUNTA);
    expect(r).toMatchObject({ encontrou: false, resposta: 'Não encontrei nada sobre isso nesta base.', modelo: { resposta: null, embedding: 'demo-hash-v1' } });
    expect(r.trechos).toHaveLength(1);
    expect((await linhasDeConsumo(tenantB))[0]).toMatchObject({ modelo: 'demo-hash-v1', chamadas_modelo: 0, origem: 'teste_base' });
  });
});

describe('Testar base: recusas antes de qualquer custo', () => {
  it('base de outra empresa ou inexistente: 404 sem chamar provedor nem motor', async () => {
    const { ErroNaoEncontrado } = await import('../../../compartilhado/domain/erros');
    const m = montar({ estado: new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA') });
    await expect(m.testar.executar(gestor(tenantA), randomUUID(), PERGUNTA)).rejects.toMatchObject({ status: 404, codigo: 'BASE_NAO_ENCONTRADA' });
    expect(m.motor.consultarBase).not.toHaveBeenCalled();
    expect(m.provedores.provedorParaRespostaDeBase).not.toHaveBeenCalled();
  });

  it('sem itens prontos (ou sem revisão): 409 BASE_SEM_ITENS_PRONTOS com a contagem, sem motor e sem linha de consumo', async () => {
    const ctx = gestor(tenantA);
    const antes = (await linhasDeConsumo(tenantA)).length;
    for (const estado of [estadoPronto({ itens: { prontos: 0, processando: 2, comErro: 1 } }), estadoPronto({ revisaoAtualId: null, modeloEmbedding: null, itens: { prontos: 0, processando: 0, comErro: 0 } })]) {
      const m = montar({ estado });
      await expect(m.testar.executar(ctx, baseA, PERGUNTA)).rejects.toMatchObject({ status: 409, codigo: 'BASE_SEM_ITENS_PRONTOS', detalhes: { itens: estado.itens } });
      expect(m.motor.consultarBase).not.toHaveBeenCalled();
    }
    expect((await linhasDeConsumo(tenantA)).length).toBe(antes);
  });

  it('sem provedor com chave: 409 PROVEDOR_SEM_CHAVE sem motor', async () => {
    const m = montar({ provedor: null });
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 409, codigo: 'PROVEDOR_SEM_CHAVE' });
    expect(m.motor.consultarBase).not.toHaveBeenCalled();
  });

  it('demonstração com revisão OpenAI: 409 BASE_REPROCESSAR sem motor; com revisão de demonstração funciona', async () => {
    const demo: ProvedorParaRespostaDeBase = { provedorId: null, nome: 'Demonstração', tipo: 'demonstracao', modelo: 'demonstracao', esforco: null, temperatura: null };
    const ruim = montar({ provedor: demo });
    await expect(ruim.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 409, codigo: 'BASE_REPROCESSAR' });
    expect(ruim.motor.consultarBase).not.toHaveBeenCalled();
    const bom = montar({ provedor: demo, estado: estadoPronto({ modeloEmbedding: 'demo-hash-v1' }), cota: 100 });
    await bom.testar.executar(gestor(tenantA), baseA, PERGUNTA);
    expect(bom.motor.consultarBase.mock.calls[0]?.[0]).toMatchObject({ provedorId: null, provedorTipo: 'demonstracao' });
  });

  it('cota diária esgotada: 429 COTA_TESTE_BASE_ATINGIDA sem motor (conta também a falha do provedor, não a de infraestrutura)', async () => {
    const ctx = gestor(tenantB);
    const usadas = await repoTokens.contarTesteDeBaseHoje(ctx, tenantB);
    const m = montar({ cota: usadas + 2 });
    await m.testar.executar(ctx, baseA, PERGUNTA);
    // Falha do provedor conta na cota (tem custo no provedor).
    const provedor = montar({ cota: usadas + 2, motor: async () => saidaOk({ status: 'falha', encontrou: false, resposta: '', trechos: [], codigoFalha: 'erro_provedor' }) });
    await expect(provedor.testar.executar(gestor(tenantB), baseA, PERGUNTA)).rejects.toMatchObject({ status: 503 });
    expect(await repoTokens.contarTesteDeBaseHoje(ctx, tenantB)).toBe(usadas + 2);
    // Falha de infraestrutura (motor fora do ar) grava a linha, mas não conta.
    const fora = montar({ cota: usadas + 3, motor: async () => { throw new ErroMotor('INDISPONIVEL', 'O motor está fora do ar.'); } });
    await expect(fora.testar.executar(gestor(tenantB), baseA, PERGUNTA)).rejects.toMatchObject({ status: 503, codigo: 'CONSULTA_FALHOU' });
    expect(await repoTokens.contarTesteDeBaseHoje(ctx, tenantB)).toBe(usadas + 2);
    const m2 = montar({ cota: usadas + 2 });
    await expect(m2.testar.executar(gestor(tenantB), baseA, PERGUNTA)).rejects.toMatchObject({ status: 429, codigo: 'COTA_TESTE_BASE_ATINGIDA', detalhes: { limiteDiario: usadas + 2, restanteHoje: 0 } });
    expect(m2.motor.consultarBase).not.toHaveBeenCalled();
  });

  it('11ª pergunta no mesmo minuto: 429 LIMITE_POR_MINUTO com aguardarSegundos; a recusada não custa nada', async () => {
    const ctx = gestor(tenantA);
    const m = montar({ cota: 1_000_000 });
    for (let i = 0; i < 10; i++) await m.testar.executar(ctx, baseA, PERGUNTA);
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).rejects.toMatchObject({ status: 429, codigo: 'LIMITE_POR_MINUTO', detalhes: { limitePorMinuto: 10, aguardarSegundos: expect.any(Number) } });
    expect(m.motor.consultarBase).toHaveBeenCalledTimes(10);
    // Outro usuário da mesma empresa não é afetado.
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).resolves.toBeDefined();
  });

  it('janela deslizante: libera depois de um minuto e informa a espera', () => {
    let agora = 1_000;
    const l = new LimitePorMinuto(2, 60_000, () => agora);
    expect(l.tentar('u')).toBeNull();
    agora += 10_000;
    expect(l.tentar('u')).toBeNull();
    expect(l.tentar('u')).toEqual({ aguardarSegundos: 50 });
    agora += 50_000;
    expect(l.tentar('u')).toBeNull();
  });
});

describe('Testar base: simultâneos', () => {
  const travado = () => {
    let liberar: () => void = () => undefined;
    const porta = new Promise<void>((r) => (liberar = r));
    return { porta, liberar: () => liberar() };
  };

  it('segunda pergunta do mesmo usuário enquanto a primeira roda: 409 TESTE_EM_ANDAMENTO; depois libera', async () => {
    const t = travado();
    const m = montar({ cota: 1_000_000, motor: async () => (await t.porta, saidaOk()) });
    const ctx = gestor(tenantA);
    const primeira = m.testar.executar(ctx, baseA, PERGUNTA);
    await vi.waitFor(() => expect(m.motor.consultarBase).toHaveBeenCalledTimes(1));
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).rejects.toMatchObject({ status: 409, codigo: 'TESTE_EM_ANDAMENTO' });
    t.liberar();
    await primeira;
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).resolves.toBeDefined();
    expect(m.motor.consultarBase).toHaveBeenCalledTimes(2);
  });

  it('três usuários da mesma empresa ao mesmo tempo: o terceiro recebe 429 TESTES_SIMULTANEOS', async () => {
    const t = travado();
    const m = montar({ cota: 1_000_000, motor: async () => (await t.porta, saidaOk()) });
    const a = m.testar.executar(gestor(tenantA), baseA, PERGUNTA);
    const b = m.testar.executar(gestor(tenantA), baseA, PERGUNTA);
    await vi.waitFor(() => expect(m.motor.consultarBase).toHaveBeenCalledTimes(2));
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 429, codigo: 'TESTES_SIMULTANEOS', detalhes: { aguardarSegundos: 5 } });
    t.liberar();
    await Promise.all([a, b]);
  });
});

describe('Testar base: erro inesperado libera as vagas', () => {
  it('leitura do estado falha: a pergunta seguinte do mesmo usuário e de outros da empresa não recebe TESTE_EM_ANDAMENTO nem TESTES_SIMULTANEOS', async () => {
    const m = montar({ cota: 1_000_000 });
    const ctx = gestor(tenantA);
    // Duas falhas inesperadas (o limite da empresa é 2): se alguma vaga vazasse, as perguntas abaixo seriam recusadas.
    m.conhecimento.estadoParaTeste.mockRejectedValueOnce(new Error('banco fora'));
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).rejects.toThrow('banco fora');
    const outro = gestor(tenantA);
    m.conhecimento.estadoParaTeste.mockRejectedValueOnce(new Error('banco fora'));
    await expect(m.testar.executar(outro, baseA, PERGUNTA)).rejects.toThrow('banco fora');
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).resolves.toBeDefined();
    await expect(m.testar.executar(outro, baseA, PERGUNTA)).resolves.toBeDefined();
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).resolves.toBeDefined();
  });
});

describe('Testar base: falhas', () => {
  it('motor antigo (rota ausente): 503 MOTOR_DESATUALIZADO com a mensagem própria, sem linha de consumo nem auditoria, e não conta na cota', async () => {
    const m = montar({ cota: 1_000_000, motor: async () => { throw new ErroMotor('ROTA_AUSENTE', 'sem rota'); } });
    const ctx = gestor(tenantA);
    const antes = (await linhasDeConsumo(tenantA)).length;
    const cotaAntes = await repoTokens.contarTesteDeBaseHoje(ctx, tenantA);
    await expect(m.testar.executar(ctx, baseA, PERGUNTA)).rejects.toMatchObject({
      status: 503,
      codigo: 'MOTOR_DESATUALIZADO',
      message: 'O teste da base ainda não está disponível neste servidor. Avise a Upp.',
    });
    expect((await linhasDeConsumo(tenantA)).length).toBe(antes);
    expect(await repoTokens.contarTesteDeBaseHoje(ctx, tenantA)).toBe(cotaAntes);
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('motor fora do ar: 503 CONSULTA_FALHOU com codigoFalha curto, linha de falha gravada e auditoria da falha', async () => {
    const m = montar({ cota: 1_000_000, motor: async () => { throw new ErroMotor('INDISPONIVEL', 'O motor está fora do ar.'); } });
    const antes = (await linhasDeConsumo(tenantA)).length;
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 503, codigo: 'CONSULTA_FALHOU', detalhes: { codigoFalha: 'erro_interno' } });
    const linhas = await linhasDeConsumo(tenantA);
    expect(linhas).toHaveLength(antes + 1);
    expect(linhas.at(-1)).toMatchObject({ origem: 'teste_base', agent_id: null, status: 'falha', codigo_falha: 'erro_interno', modelo: 'gpt-5-mini', chamadas_modelo: 0 });
    expect(m.auditoria.registrar.mock.calls[0]?.[1]).toMatchObject({ tipo: 'base.testada', mudancas: { status: 'falha', codigoFalha: 'erro_interno' } });
  });

  it('tempo esgotado do motor vira tempo_esgotado; falha do provedor vem do motor como erro_provedor', async () => {
    const lento = montar({ cota: 1_000_000, motor: async () => { throw new ErroMotor('TEMPO_ESGOTADO', 'O motor não respondeu a tempo.'); } });
    await expect(lento.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 503, detalhes: { codigoFalha: 'tempo_esgotado' } });
    const provedor = montar({ cota: 1_000_000, motor: async () => saidaOk({ status: 'falha', encontrou: false, resposta: '', trechos: [], codigoFalha: 'erro_provedor', consumo: { modelo: 'gpt-5-mini', tokensEntrada: 0, tokensSaida: 0, chamadasModelo: 0, duracaoMs: 5 } }) });
    await expect(provedor.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 503, codigo: 'CONSULTA_FALHOU', detalhes: { codigoFalha: 'erro_provedor' } });
  });

  it('embedding_indisponivel do motor vira 409 BASE_REPROCESSAR (e a linha de falha fica gravada)', async () => {
    const m = montar({ cota: 1_000_000, motor: async () => saidaOk({ status: 'falha', encontrou: false, resposta: '', trechos: [], codigoFalha: 'embedding_indisponivel', modeloEmbedding: null }) });
    await expect(m.testar.executar(gestor(tenantA), baseA, PERGUNTA)).rejects.toMatchObject({ status: 409, codigo: 'BASE_REPROCESSAR' });
    expect((await linhasDeConsumo(tenantA)).at(-1)).toMatchObject({ status: 'falha', codigo_falha: 'embedding_indisponivel' });
  });

  it('contexto de outra empresa: nada é chamado nem gravado', async () => {
    const m = montar({ cota: 1_000_000 });
    const execucao = new ExecucaoApiService({} as never, new ConsultarBaseUseCase(m.motor as unknown as MotorPort, repoTokens), repoTokens, m.motor as unknown as MotorPort);
    const antes = (await linhasDeConsumo(tenantB)).length;
    const saida = await execucao.consultarBase(gestor(tenantA), { tenantId: tenantB, baseId: baseA, revisaoId: revisaoA, pergunta: PERGUNTA, provedorId: null, provedorTipo: 'demonstracao', modelo: 'demonstracao', esforco: null, temperatura: null, limiteTokensResposta: 400, tempoLimiteS: 30 });
    expect(saida).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno' });
    expect(m.motor.consultarBase).not.toHaveBeenCalled();
    expect((await linhasDeConsumo(tenantB)).length).toBe(antes);
  });
});

describe('Testar base: GET do estado', () => {
  it('disponível: provedor, itens, limite e restante (sem IA e sem custo)', async () => {
    const m = montar({ cota: 50 });
    const e = await m.estado.executar(gestor(tenantA), baseA);
    expect(e).toMatchObject({ disponivel: true, motivo: null, arquivada: false, itens: { prontos: 3, processando: 1, comErro: 1 }, provedor: { nome: 'OpenAI da empresa', modelo: 'gpt-5-mini' }, limiteDiario: 50 });
    expect(e.restanteHoje).toBe(Math.max(0, 50 - (await repoTokens.contarTesteDeBaseHoje(gestor(tenantA), tenantA))));
    expect(m.motor.consultarBase).not.toHaveBeenCalled();
    expect(JSON.stringify(e)).not.toContain('credencial');
  });

  it('motivos: sem itens prontos, sem provedor e reprocessar; arquivada segue disponível', async () => {
    const ctx = gestor(tenantA);
    expect(await montar({ estado: estadoPronto({ itens: { prontos: 0, processando: 1, comErro: 0 } }) }).estado.executar(ctx, baseA)).toMatchObject({ disponivel: false, motivo: 'SEM_ITENS_PRONTOS' });
    expect(await montar({ provedor: null }).estado.executar(ctx, baseA)).toMatchObject({ disponivel: false, motivo: 'SEM_PROVEDOR', provedor: null });
    const demo: ProvedorParaRespostaDeBase = { provedorId: null, nome: 'Demonstração', tipo: 'demonstracao', modelo: 'demonstracao', esforco: null, temperatura: null };
    expect(await montar({ provedor: demo }).estado.executar(ctx, baseA)).toMatchObject({ disponivel: false, motivo: 'REPROCESSAR' });
    expect(await montar({ estado: estadoPronto({ arquivada: true }) }).estado.executar(ctx, baseA)).toMatchObject({ disponivel: true, arquivada: true });
  });
});
