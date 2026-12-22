import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { type Ambiente, carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { AgentesApi } from '../../agentes/application/api/agentes.api';
import { montarDadosEmpresaDoPrompt } from '../../agentes/domain/services/prompt-compiler';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { ConsultaSnapshotTesteImpl } from '../application/services/consulta-snapshot-teste';
import { EnviarMensagemTesteUseCase } from '../application/use-cases/enviar-mensagem-teste.use-case';
import { ObterEstadoTesteUseCase } from '../application/use-cases/obter-estado-teste.use-case';
import { ReiniciarTesteUseCase } from '../application/use-cases/reiniciar-teste.use-case';
import { MensagensTestePrismaRepository } from '../infrastructure/repositories/mensagens-teste.prisma-repository';
import { execucaoValida } from '../domain/services/falhas-teste';
import { LimiteSimultaneo } from '../domain/services/limite-simultaneo';
import { CONTATO_DE_TESTE } from '../domain/teste';
import { decidirPosExecucao } from '../../atendimento/domain/services/decisao-pos-execucao';
import { MENSAGEM_PROBLEMA_FIXA } from '../../../compartilhado/domain/mensagem-problema';
import { serializarMensagem, serializarResultado } from '../presentation/schemas/teste.schema';
import { TestePrismaRepository } from '../infrastructure/repositories/teste.prisma-repository';

Logger.overrideLogger(false);

const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const tenantC = randomUUID();
const agenteA = randomUUID();
const agenteB = randomUUID();
const ctxA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora A', tenantId: tenantA, papel: 'CLIENTE_GESTOR', requestId: 'teste-3a' });
const ctxB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestor B', tenantId: tenantB, papel: 'CLIENTE_GESTOR', requestId: 'teste-3a' });
const ctxC = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora C', tenantId: tenantC, papel: 'CLIENTE_GESTOR', requestId: 'teste-3a' });

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;
let app: pg.Client;

const config = (n: string, mensagemProblema = 'Tivemos um problema.') => ({
  problemas: { mensagem: mensagemProblema },
  marca: n,
});

function saidaOk(mudar: Partial<SaidaExecucao> = {}): SaidaExecucao {
  return {
    status: 'ok', resposta: 'Resposta do agente', acoes: [], fontes: [], codigoFalha: null, demonstracao: true, detalhes: null, encerramento: null,
    consumo: { modelo: 'demonstracao', tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 5 },
    ...mudar,
  };
}

interface EstadoFalso {
  hash: string;
  /** Identidade de comportamento do rascunho. Ausente = acompanha o hash (qualquer mudança no texto muda o comportamento). */
  identidade?: string;
  pendencias: Array<{ campo: string; motivo: string }>;
  /** Equivale a `agents.teste_hash`: vive no banco, não no processo. */
  testeHash: string | null;
  /** Mensagem de problemas do rascunho. Ausente = 'Tivemos um problema.'. */
  mensagemProblema?: string;
  /** Texto padrão do modelo do agente (`AgentesApi.problemaPadraoDoModelo`). Ausente = o modelo não tem texto padrão. */
  padraoDoModelo?: string | null;
}

/** Passar o `estado` de uma montagem anterior simula a API reiniciada: casos de uso novos, mesmo banco. */
function montar(estado: EstadoFalso = { hash: 'h1', pendencias: [], testeHash: null }, opcoes: { cota?: number; ambiente?: Ambiente } = {}) {
  const identidadeAtual = () => estado.identidade ?? `id-${estado.hash}`;
  const agentes = {
    dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: 'Dados da empresa:\nX', publicoAlvo: 'Contatos.' })),
    impressaoEmpresaDoTeste: vi.fn(async () => 'impressao-empresa-1'),
    problemaPadraoDoModelo: vi.fn(async () => estado.padraoDoModelo ?? null),
    compilarRascunho: vi.fn(async (_c: ContextoAcesso, agenteId: string) => ({
      agenteId, tenantId: _c.tenantId as string, perfilId: randomUUID(), hash: estado.hash, identidade: identidadeAtual(), config: config(estado.hash, estado.mensagemProblema),
      promptCompilado: `prompt ${estado.hash}`, execucao: { habilidades: [], tempo_limite_s: 60 }, pendencias: estado.pendencias,
    })),
    registrarTesteValido: vi.fn(async (_c: ContextoAcesso, _a: string, identidade: string) => {
      if (identidade !== identidadeAtual()) return false;
      estado.testeHash = identidade;
      return true;
    }),
    testeValidoPara: vi.fn(async (_c: ContextoAcesso, _a: string, identidade: string) => estado.testeHash !== null && estado.testeHash === identidade),
  };
  const execucao = { executar: vi.fn(async () => saidaOk()) };
  const acoes = { executar: vi.fn(async () => ({ sucesso: true, simulada: true, detalhe: 'Transferência simulada.', dados: null })) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const eventos = { emitir: vi.fn() };
  const repoReal = new TestePrismaRepository(prisma);
  // Cota por teste sem mexer na linha global de `settings` (a API de desenvolvimento usa o mesmo banco).
  const repo = opcoes.cota === undefined ? repoReal : Object.assign(Object.create(repoReal) as TestePrismaRepository, { cotaDiariaMensagens: async () => opcoes.cota as number });
  const armazem = new MensagensTestePrismaRepository(prisma);
  const transacao = new TransacaoPrisma(prisma);
  const enviar = new EnviarMensagemTesteUseCase(agentes as unknown as AgentesApi, execucao as never, acoes as never, auditoria as never, repo, armazem, transacao, travas, eventos as never, opcoes.ambiente ?? carregarAmbiente());
  const obter = new ObterEstadoTesteUseCase(agentes as unknown as AgentesApi, repo, armazem);
  const reiniciar = new ReiniciarTesteUseCase(agentes as unknown as AgentesApi, repo, transacao, travas);
  return { estado, agentes, execucao, acoes, auditoria, eventos, repo, armazem, enviar, obter, reiniciar };
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  travas = new TravaPostgres(carregarAmbiente());
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await app.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b'], [tenantC, 'c']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-3a-${n}-${sufixo}`, `Teste 3A ${n}`]);
  }
});

afterAll(async () => {
  await dono?.query('SET session_replication_role = replica');
  for (const t of ['test_messages', 'test_snapshots', 'token_audits', 'audit_logs']) await dono?.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantA, tenantB, tenantC]]);
  await dono?.query('DELETE FROM test_sessions WHERE tenant_id = ANY($1)', [[tenantA, tenantB, tenantC]]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB, tenantC]]);
  await dono?.end();
  await app?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

describe('chat de teste (Postgres real)', () => {
  it('a primeira mensagem grava snapshot e sessão; teste válido só com o hash atual', async () => {
    const m = montar();
    const r = await m.enviar.executar(ctxA, agenteA, { mensagem: 'Oi' });
    expect(r).toMatchObject({ status: 'ok', testeValido: true, hashRascunho: 'h1', encerramento: null });
    // Medição do cache de prefixo: sem leitura de cache o consumo do chat de teste traz 0.
    expect(r.consumo).toMatchObject({ tokensEntrada: 0, tokensEntradaCache: 0 });
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect((m.execucao.executar.mock.calls[0] as unknown[] | undefined)?.[1]).toMatchObject({ modo: 'teste', tenantId: tenantA, conversaId: r.conversaId, empresa: { dados: 'Dados da empresa:\nX', publicoAlvo: 'Contatos.' } });
    const snaps = await dono.query('SELECT hash, prompt_compilado FROM test_snapshots WHERE tenant_id = $1', [tenantA]);
    expect(snaps.rows).toEqual([{ hash: 'h1', prompt_compilado: 'prompt h1' }]);

    const estado = await m.obter.executar(ctxA, agenteA);
    expect(estado).toMatchObject({ conversaId: r.conversaId, hashRascunho: 'h1', hashDaSessao: 'h1', desatualizada: false, testeValido: true });
    expect(estado.mensagens.map((x) => x.papel)).toEqual(['usuario', 'agente']);

    // O rascunho mudou depois do teste: a sessão fica desatualizada e o teste deixa de valer.
    m.estado.hash = 'h2';
    const depois = await m.obter.executar(ctxA, agenteA);
    expect(depois).toMatchObject({ desatualizada: true, testeValido: false, hashDaSessao: 'h1', hashRascunho: 'h2' });
    // Nunca marca válido por GET.
    expect(m.agentes.registrarTesteValido).toHaveBeenCalledTimes(1);
  });

  it('EMP-4: registra o teste com a impressão do rascunho da empresa lida ANTES de executar (empresa mudada no meio não marca)', async () => {
    const m = montar();
    const ordem: string[] = [];
    m.agentes.impressaoEmpresaDoTeste.mockImplementation(async () => (ordem.push('impressao'), 'impressao-antes'));
    m.execucao.executar.mockImplementation(async () => (ordem.push('execucao'), saidaOk()));
    await m.enviar.executar(ctxA, agenteA, { mensagem: 'Oi' });
    expect(ordem).toEqual(['impressao', 'execucao']);
    expect(m.agentes.registrarTesteValido).toHaveBeenCalledWith(expect.anything(), agenteA, 'id-h1', undefined, 'impressao-antes');
  });

  it('mudança só no texto compilado (mesma identidade): a conversa fica desatualizada, mas o teste continua válido', async () => {
    const m = montar({ hash: 'h1', identidade: 'id-fixa', pendencias: [], testeHash: null });
    const r = await m.enviar.executar(ctxA, agenteA, { mensagem: 'Oi' });
    expect(r.testeValido).toBe(true);
    m.estado.hash = 'h2';
    const depois = await m.obter.executar(ctxA, agenteA);
    expect(depois).toMatchObject({ desatualizada: true, hashRascunho: 'h2', hashDaSessao: 'h1', testeValido: true });
    // Mudou o comportamento: aí o teste deixa de valer.
    m.estado.identidade = 'id-outra';
    expect((await m.obter.executar(ctxA, agenteA)).testeValido).toBe(false);
  });

  it('o consumo do chat de teste devolve os tokens de entrada lidos do cache do provedor (para medir o desconto)', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(saidaOk({ consumo: { modelo: 'demonstracao', tokensEntrada: 2000, tokensSaida: 40, tokensEntradaCache: 1536, chamadasModelo: 1, duracaoMs: 5 } }));
    const r = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' });
    expect(r.consumo).toMatchObject({ tokensEntrada: 2000, tokensSaida: 40, tokensEntradaCache: 1536 });
    expect(serializarResultado(r).consumo).toEqual({ tokensEntrada: 2000, tokensSaida: 40, tokensEntradaCache: 1536, chamadasModelo: 1 });
  });

  it('hash novo cria snapshot NOVO e conversa NOVA, com aviso de sistema; o snapshot antigo permanece', async () => {
    const m = montar();
    const ag = randomUUID();
    const r1 = await m.enviar.executar(ctxA, ag, { mensagem: 'Primeira' });
    m.estado.hash = 'h2';
    const r2 = await m.enviar.executar(ctxA, ag, { mensagem: 'Segunda', conversaId: r1.conversaId });
    expect(r2.conversaId).not.toBe(r1.conversaId);
    expect(r2.hashRascunho).toBe('h2');
    const estado = await m.obter.executar(ctxA, ag);
    expect(estado.mensagens.map((x) => x.papel)).toEqual(['sistema', 'usuario', 'agente']);
    expect(estado.mensagens[0]?.texto).toBe('O rascunho mudou. O teste recomeçou com a versão atual.');
    expect(estado.testeValido).toBe(true);
    const snaps = await dono.query('SELECT hash FROM test_snapshots WHERE agent_id = $1 ORDER BY criado_em', [ag]);
    expect(snaps.rows.map((x) => x.hash)).toEqual(['h1', 'h2']);
    const sessoes = await dono.query('SELECT encerrada_em FROM test_sessions WHERE agent_id = $1 ORDER BY iniciada_em', [ag]);
    expect(sessoes.rows[0]?.encerrada_em).not.toBeNull();
    expect(sessoes.rows[1]?.encerrada_em).toBeNull();
    // Voltar ao hash antigo reaproveita o snapshot (único por agente e hash), sem erro.
    m.estado.hash = 'h1';
    await expect(m.enviar.executar(ctxA, ag, { mensagem: 'Terceira' })).resolves.toMatchObject({ hashRascunho: 'h1' });
    expect((await dono.query('SELECT 1 FROM test_snapshots WHERE agent_id = $1', [ag])).rowCount).toBe(2);
  });

  it('falha de execução não valida o teste e mostra só a mensagem de problemas (sem transferir)', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(saidaOk({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
    const r = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' });
    expect(r).toMatchObject({ status: 'falha', codigoFalha: 'tempo_esgotado', testeValido: false });
    expect(r.mensagemFalha).toContain('demorou');
    expect(r.mensagemAgente).toMatchObject({ texto: 'Tivemos um problema.', status: 'falha' });
    expect(r.mensagemAgente.acoes).toEqual([]);
    expect(m.acoes.executar).not.toHaveBeenCalled();
    expect(m.agentes.registrarTesteValido).not.toHaveBeenCalled();
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
  });

  describe('mensagem de problemas do rascunho vazia: a mesma regra do atendimento real (#56)', () => {
    const falharUmaVez = async (estado: EstadoFalso) => {
      const m = montar(estado);
      m.execucao.executar.mockResolvedValueOnce(saidaOk({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
      const ag = randomUUID();
      const r = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi' });
      return { m, r, ag };
    };
    const base = (mais: Partial<EstadoFalso>): EstadoFalso => ({ hash: 'h1', pendencias: [], testeHash: null, ...mais });

    it('vazia: o chat de teste mostra o texto padrão do modelo (e guarda no histórico)', async () => {
      const { m, r, ag } = await falharUmaVez(base({ mensagemProblema: '', padraoDoModelo: 'Padrão do modelo.' }));
      expect(r.mensagemAgente).toMatchObject({ texto: 'Padrão do modelo.', status: 'falha' });
      expect(m.agentes.problemaPadraoDoModelo).toHaveBeenCalledTimes(1);
      const estado = await m.obter.executar(ctxA, ag);
      expect(estado.mensagens.filter((x) => x.papel === 'agente').map((x) => x.texto)).toEqual(['Padrão do modelo.']);
    });

    it('só com espaços conta como vazia', async () => {
      const { r } = await falharUmaVez(base({ mensagemProblema: '  \n\t ', padraoDoModelo: 'Padrão do modelo.' }));
      expect(r.mensagemAgente.texto).toBe('Padrão do modelo.');
    });

    it('preenchida: vale a do rascunho, exatamente como está, mesmo com padrão do modelo', async () => {
      const { r } = await falharUmaVez(base({ mensagemProblema: 'Já voltamos.', padraoDoModelo: 'Padrão do modelo.' }));
      expect(r.mensagemAgente.texto).toBe('Já voltamos.');
    });

    it('vazia e o modelo sem texto padrão: texto fixo, nunca uma bolha vazia', async () => {
      for (const padraoDoModelo of [null, undefined, '', '  ']) {
        const { r } = await falharUmaVez(base({ mensagemProblema: '', padraoDoModelo }));
        expect(r.mensagemAgente.texto).toBe(MENSAGEM_PROBLEMA_FIXA);
      }
    });

    it('é a mesma função do atendimento: o texto de teste e o de produção saem iguais para a mesma entrada', async () => {
      for (const [mensagem, padrao] of [['', 'Padrão'], ['   ', null], ['Própria', 'Padrão'], ['', '']] as const) {
        const { r } = await falharUmaVez(base({ mensagemProblema: mensagem, padraoDoModelo: padrao }));
        const producao = decidirPosExecucao(
          { status: 'falha', resposta: '', encerramento: null, codigoFalha: 'tempo_esgotado' },
          { problemas: { mensagem }, envio: { modo: 'imediato', atrasoSegundos: 0 }, problemaPadraoDoModelo: padrao },
        );
        expect(r.mensagemAgente.texto).toBe(producao.texto);
      }
    });

    it('assinatura continua valendo sobre o texto escolhido', async () => {
      const m = montar(base({ mensagemProblema: '', padraoDoModelo: 'Padrão do modelo.' }));
      const original = m.agentes.compilarRascunho.getMockImplementation()!;
      m.agentes.compilarRascunho.mockImplementation(async (c: ContextoAcesso, a: string) => {
        const r = await original(c, a);
        return { ...r, config: { ...r.config, identidade: { nome: 'Beatriz', assinar: true } } };
      });
      m.execucao.executar.mockResolvedValueOnce(saidaOk({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
      const r = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' });
      expect(r.mensagemAgente.texto).toBe('*Beatriz:*\nPadrão do modelo.');
    });

    it('execução que dá certo não consulta o modelo', async () => {
      const m = montar(base({ mensagemProblema: '', padraoDoModelo: 'Padrão do modelo.' }));
      await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' });
      expect(m.agentes.problemaPadraoDoModelo).not.toHaveBeenCalled();
    });
  });

  it('pendência bloqueante recusa com TESTE_BLOQUEADO e não chama o motor', async () => {
    const m = montar();
    m.estado.pendencias.push({ campo: 'ia.provedorId', motivo: 'PROVEDOR_SEM_CHAVE' });
    await expect(m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' })).rejects.toMatchObject({
      codigo: 'TESTE_BLOQUEADO', status: 400, detalhes: { pendencias: [expect.objectContaining({ etapa: 'ajustes', bloqueante: true })] },
    });
    expect(m.execucao.executar).not.toHaveBeenCalled();
  });

  it('duas mensagens ao mesmo tempo: a segunda recebe 409 TESTE_EM_ANDAMENTO', async () => {
    const m = montar();
    let liberar!: () => void;
    m.execucao.executar.mockImplementationOnce(() => new Promise<SaidaExecucao>((ok) => { liberar = () => ok(saidaOk()); }));
    const ag = randomUUID();
    const primeira = m.enviar.executar(ctxA, ag, { mensagem: 'a' });
    await vi.waitFor(() => expect(m.execucao.executar).toHaveBeenCalled());
    await expect(m.enviar.executar(ctxA, ag, { mensagem: 'b' })).rejects.toMatchObject({ codigo: 'TESTE_EM_ANDAMENTO', status: 409 });
    liberar();
    await primeira;
    await expect(m.enviar.executar(ctxA, ag, { mensagem: 'c' })).resolves.toMatchObject({ status: 'ok' });
  });

  it('reiniciar encerra a sessão; a próxima mensagem abre outra com memória limpa', async () => {
    const m = montar();
    const ag = randomUUID();
    const r1 = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi' });
    await expect(m.reiniciar.executar(ctxA, ag)).resolves.toEqual({ conversaId: null });
    expect((await m.obter.executar(ctxA, ag)).conversaId).toBeNull();
    const r2 = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi de novo' });
    expect(r2.conversaId).not.toBe(r1.conversaId);
  });

  it('isolamento entre empresas: snapshot e sessão de A são invisíveis para B (RLS e consulta do gateway)', async () => {
    const m = montar();
    const r = await m.enviar.executar(ctxA, agenteA, { mensagem: 'Oi' });
    const snapA = (await dono.query('SELECT id FROM test_snapshots WHERE tenant_id = $1 LIMIT 1', [tenantA])).rows[0]?.id as string;
    const consulta = new ConsultaSnapshotTesteImpl(m.repo);
    expect(await consulta.obter(ctxA, snapA)).toMatchObject({ modo: 'teste', tenantId: tenantA, respostas: expect.any(Object) });
    // Contrato com o gateway: todo produtor de snapshot informa `assinatura` (string ou null), nunca omite.
    expect(Object.prototype.hasOwnProperty.call((await consulta.obter(ctxA, snapA))!, 'assinatura')).toBe(true);
    expect(await consulta.obter(ctxB, snapA)).toBeNull();
    expect(await m.repo.obterSessaoAberta(ctxB, r.conversaId, agenteA, ctxA.usuarioId as string)).toBeNull();
    // B com o mesmo id de agente grava o próprio snapshot e não toca no de A.
    const rb = await m.enviar.executar(ctxB, agenteB, { mensagem: 'Oi' });
    expect(rb.conversaId).not.toBe(r.conversaId);
    await app.query('BEGIN');
    await app.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantB]);
    expect((await app.query('SELECT 1 FROM test_snapshots WHERE tenant_id = $1', [tenantA])).rowCount).toBe(0);
    await app.query('ROLLBACK');
  });

  it('as mensagens e o teste válido sobrevivem ao reinício da API (casos de uso novos, mesmo banco)', async () => {
    const antes = montar();
    const ag = randomUUID();
    const r = await antes.enviar.executar(ctxA, ag, { mensagem: 'Mensagem que não pode sumir' });
    expect(r.testeValido).toBe(true);
    // "Reinício": nenhuma memória do processo anterior; só o banco (e o teste_hash do agente) restam.
    const depois = montar(antes.estado);
    const estado = await depois.obter.executar(ctxA, ag);
    expect(estado).toMatchObject({ conversaId: r.conversaId, testeValido: true, desatualizada: false });
    expect(estado.mensagens.map((x) => [x.papel, x.texto])).toEqual([
      ['usuario', 'Mensagem que não pode sumir'],
      ['agente', 'Resposta do agente'],
    ]);
    // Continua a MESMA conversa (sem aviso de "conversa indisponível") e a ordem se mantém.
    const r2 = await depois.enviar.executar(ctxA, ag, { mensagem: 'Segunda', conversaId: r.conversaId });
    expect(r2.conversaId).toBe(r.conversaId);
    const final = await depois.obter.executar(ctxA, ag);
    expect(final.mensagens.map((x) => x.papel)).toEqual(['usuario', 'agente', 'usuario', 'agente']);
    // Rascunho mudou desde o teste: o teste deixa de valer, mesmo depois do reinício.
    antes.estado.hash = 'h9';
    expect((await montar(antes.estado).obter.executar(ctxA, ag)).testeValido).toBe(false);
  });

  it('reiniciar esconde as mensagens da sessão encerrada, mas elas permanecem gravadas (só inserção)', async () => {
    const m = montar();
    const ag = randomUUID();
    const r = await m.enviar.executar(ctxA, ag, { mensagem: 'Vai ser encerrada' });
    await m.reiniciar.executar(ctxA, ag);
    expect((await m.obter.executar(ctxA, ag)).mensagens).toEqual([]);
    const n = await dono.query('SELECT count(*)::int AS n FROM test_messages WHERE sessao_id = $1', [r.conversaId]);
    expect(n.rows[0].n).toBe(2);
  });

  it('detalhes e trechos são gravados, mas o serializador por papel os remove para o cliente', async () => {
    const m = montar();
    const ag = randomUUID();
    const ctxUpp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: tenantA, papel: 'UPP', requestId: 'teste-3a' }).paraTenant(tenantA);
    m.execucao.executar.mockResolvedValueOnce(
      saidaOk({
        fontes: [{ tipo: 'documento', nome: 'Manual', revisao: 1 }] as never,
        detalhes: { ferramentas: [{ nome: 'consultar_base', argumentos: { q: 'x' }, resultado: 'ok' }], trechos: [{ fonte: 'Manual', texto: 'trecho interno' }] } as never,
      }),
    );
    const r = await m.enviar.executar(ctxUpp, ag, { mensagem: 'Pergunta' });
    expect(r.mensagemAgente.detalhes).toBeDefined();
    const armazenada = (await dono.query(`SELECT detalhes, fontes FROM test_messages WHERE sessao_id = $1 AND papel = 'agente'`, [r.conversaId])).rows[0];
    expect(armazenada.detalhes.trechos[0].texto).toBe('trecho interno');
    // O caso de uso devolve os detalhes gravados; o serializador do cliente remove detalhes e trechos.
    const estado = await m.obter.executar(ctxUpp, ag);
    const agente = estado.mensagens.find((x) => x.papel === 'agente');
    expect(agente?.detalhes?.trechos[0]?.texto).toBe('trecho interno');
    const paraCliente = serializarMensagem(agente!);
    expect(paraCliente.detalhes).toBeUndefined();
    expect(JSON.stringify(paraCliente)).not.toContain('trecho interno');
  });

  it('test_messages: isolada por empresa (RLS), só inserção e sem acesso do motor_app', async () => {
    const m = montar();
    const r = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi RLS' });
    const id = (await dono.query('SELECT id FROM test_messages WHERE sessao_id = $1 LIMIT 1', [r.conversaId])).rows[0]?.id as string;
    const comoTenant = async (tenantId: string, fn: () => Promise<unknown>) => {
      await app.query('BEGIN');
      try {
        await app.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantId]);
        return await fn();
      } finally {
        await app.query('ROLLBACK');
      }
    };
    expect(((await comoTenant(tenantB, () => app.query('SELECT 1 FROM test_messages WHERE sessao_id = $1', [r.conversaId]))) as pg.QueryResult).rowCount).toBe(0);
    expect(((await comoTenant(tenantA, () => app.query('SELECT 1 FROM test_messages WHERE sessao_id = $1', [r.conversaId]))) as pg.QueryResult).rowCount).toBe(2);
    const erro = async (c: pg.Client, sql: string, params: unknown[] = []) => {
      await c.query('SAVEPOINT s');
      try {
        await c.query(sql, params);
        return null;
      } catch (e) {
        return e as pg.DatabaseError;
      } finally {
        await c.query('ROLLBACK TO SAVEPOINT s');
      }
    };
    await app.query('BEGIN');
    await app.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantA]);
    expect((await erro(app, `UPDATE test_messages SET texto = 'x' WHERE id = $1`, [id]))?.code).toBe('42501');
    expect((await erro(app, 'DELETE FROM test_messages WHERE id = $1', [id]))?.code).toBe('42501');
    expect((await erro(app, 'TRUNCATE test_messages'))?.code).toBe('42501');
    // Insert com tenant_id de outra empresa viola o RLS.
    expect((await erro(app, `INSERT INTO test_messages (id, tenant_id, sessao_id, papel, texto) VALUES (gen_random_uuid(), $1, $2, 'usuario', 'x')`, [tenantB, r.conversaId]))?.code).toBe('42501');
    await app.query('ROLLBACK');
    await dono.query('BEGIN');
    expect((await erro(dono, `UPDATE test_messages SET texto = 'x' WHERE id = $1`, [id]))?.message).toMatch(/imutavel/);
    await dono.query('ROLLBACK');
    const motor = new pg.Client({ connectionString: process.env.MOTOR_DATABASE_URL });
    await motor.connect();
    try {
      await expect(motor.query('SELECT 1 FROM test_messages LIMIT 1')).rejects.toMatchObject({ code: '42501' });
    } finally {
      await motor.end();
    }
  });

  it('test_snapshots é imutável: painel_app sem UPDATE/DELETE e o dono esbarra no gatilho', async () => {
    const id = (await dono.query('SELECT id FROM test_snapshots WHERE tenant_id = $1 LIMIT 1', [tenantA])).rows[0]?.id as string;
    const tenta = async (c: pg.Client, sql: string) => {
      await c.query('BEGIN');
      try {
        await c.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantA]);
        await c.query(sql, [id]);
        return null;
      } catch (e) {
        return e as pg.DatabaseError;
      } finally {
        await c.query('ROLLBACK');
      }
    };
    expect((await tenta(app, 'UPDATE test_snapshots SET hash = hash WHERE id = $1'))?.code).toBe('42501');
    expect((await tenta(app, 'DELETE FROM test_snapshots WHERE id = $1'))?.code).toBe('42501');
    expect((await tenta(dono, 'UPDATE test_snapshots SET hash = hash WHERE id = $1'))?.message).toMatch(/imutavel/);
  });
});

describe('lote 5: cota, simultaneidade, horário simulado e contato de teste (Postgres real)', () => {
  const chamadaAoMotor = (m: ReturnType<typeof montar>, i = 0) => (m.execucao.executar.mock.calls[i] as unknown[] | undefined)?.[1] as Record<string, unknown>;

  it('SEC-04: a cota diária por empresa vira 429 COTA_TESTE_ATINGIDA, não grava a mensagem e não chama o motor; outra empresa não é afetada', async () => {
    const m = montar(undefined, { cota: 3 });
    const ag = randomUUID();
    await m.enviar.executar(ctxC, ag, { mensagem: 'um' });
    await m.enviar.executar(ctxC, ag, { mensagem: 'dois' });
    await m.enviar.executar(ctxC, ag, { mensagem: 'três' });
    await expect(m.enviar.executar(ctxC, ag, { mensagem: 'quatro' })).rejects.toMatchObject({ codigo: 'COTA_TESTE_ATINGIDA', status: 429 });
    expect(m.execucao.executar).toHaveBeenCalledTimes(3);
    const usadas = await dono.query(`SELECT count(*)::int AS n FROM test_messages WHERE tenant_id = $1 AND papel = 'usuario'`, [tenantC]);
    expect(usadas.rows[0].n).toBe(3);
    // A cota é por empresa: a empresa B (mesma montagem, mesmo limite) conta só as suas mensagens.
    const b = montar(undefined, { cota: 3 });
    await expect(b.enviar.executar(ctxB, randomUUID(), { mensagem: 'B' })).resolves.toMatchObject({ status: 'ok' });
    // Sem a linha de `settings` o padrão vale (200), e o repositório real a lê.
    expect(await new TestePrismaRepository(prisma).cotaDiariaMensagens(ctxC)).toBeGreaterThan(3);
  });

  it('SEC-04: duas mensagens ao mesmo tempo no último lugar da cota: só uma passa', async () => {
    const m = montar();
    await m.enviar.executar(ctxB, randomUUID(), { mensagem: 'esquenta' });
    const usadasAntes = (await dono.query(`SELECT count(*)::int AS n FROM test_messages WHERE tenant_id = $1 AND papel = 'usuario'`, [tenantB])).rows[0].n as number;
    // Cota "relativa": o teste usa o que a empresa B já gastou neste arquivo.
    const folga = montar(undefined, { cota: usadasAntes + 1 });
    const resultados = await Promise.allSettled([
      folga.enviar.executar(ctxB, randomUUID(), { mensagem: 'corrida 1' }),
      folga.enviar.executar(ctxB, randomUUID(), { mensagem: 'corrida 2' }),
    ]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const recusada = resultados.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(recusada.reason).toMatchObject({ codigo: 'COTA_TESTE_ATINGIDA', status: 429 });
  });

  it('SEC-01: no máximo 2 testes simultâneos por empresa (429 TESTES_SIMULTANEOS); a vaga volta ao terminar', async () => {
    const m = montar();
    const liberar: Array<() => void> = [];
    m.execucao.executar.mockImplementation(() => new Promise<SaidaExecucao>((ok) => liberar.push(() => ok(saidaOk()))));
    const a = m.enviar.executar(ctxA, randomUUID(), { mensagem: 'a' });
    const b = m.enviar.executar(ctxA, randomUUID(), { mensagem: 'b' });
    await vi.waitFor(() => expect(liberar).toHaveLength(2));
    await expect(m.enviar.executar(ctxA, randomUUID(), { mensagem: 'c' })).rejects.toMatchObject({ codigo: 'TESTES_SIMULTANEOS', status: 429 });
    // Outra empresa não é afetada pelo limite da A.
    m.execucao.executar.mockImplementationOnce(async () => saidaOk());
    await expect(m.enviar.executar(ctxB, randomUUID(), { mensagem: 'da B' })).resolves.toMatchObject({ status: 'ok' });
    liberar.forEach((l) => l());
    await Promise.all([a, b]);
    m.execucao.executar.mockImplementation(async () => saidaOk());
    await expect(m.enviar.executar(ctxA, randomUUID(), { mensagem: 'd' })).resolves.toMatchObject({ status: 'ok' });
  });

  it('LimiteSimultaneo: reserva é imediata, a liberação é idempotente e não passa do máximo', () => {
    const l = new LimiteSimultaneo(2);
    const a = l.reservar('t');
    const b = l.reservar('t');
    expect(a && b).toBeTruthy();
    expect(l.reservar('t')).toBeNull();
    a!();
    a!();
    expect(l.emUsoDe('t')).toBe(1);
    expect(l.reservar('t')).not.toBeNull();
    expect(l.reservar('outra')).not.toBeNull();
  });

  it('horário simulado: o motor roda em qualquer horário (atendimento 24 h) e recebe `agora` (UTC) para o interpretar_datas', async () => {
    const m = montar();
    const ag = randomUUID();
    // Domingo, 12h em São Paulo: não existe mais mensagem de fora do horário.
    const dom = await m.enviar.executar(ctxA, ag, { mensagem: 'Vocês atendem?', agoraSimulado: new Date('2026-12-13T12:00:00-03:00') });
    expect(dom).toMatchObject({ status: 'ok', testeValido: true });
    expect(chamadaAoMotor(m)).toMatchObject({ modo: 'teste', agora: '2026-12-13T15:00:00.000Z' });
    expect((await m.obter.executar(ctxA, ag)).agoraSimulado).toBe('2026-12-13T15:00:00.000Z');
    const dentro = await m.enviar.executar(ctxA, ag, { mensagem: 'E agora?', agoraSimulado: new Date('2026-12-14T10:00:00-03:00') });
    expect(dentro).toMatchObject({ status: 'ok', testeValido: true });
    expect(chamadaAoMotor(m, 1)).toMatchObject({ modo: 'teste', agora: '2026-12-14T13:00:00.000Z' });
    // Sem horário simulado: vale o relógio real, o motor roda e `agora` não é enviado.
    await m.enviar.executar(ctxA, ag, { mensagem: 'Sem simulação' });
    expect(chamadaAoMotor(m, 2)).not.toHaveProperty('agora');
    expect((await m.obter.executar(ctxA, ag)).agoraSimulado).toBeNull();
  });

  it('assinatura: o chat mostra a resposta e a de problemas assinadas; o modelo recebe só a mensagem, sem histórico assinado', async () => {
    const m = montar();
    const original = m.agentes.compilarRascunho.getMockImplementation()!;
    m.agentes.compilarRascunho.mockImplementation(async (c: ContextoAcesso, a: string) => {
      const r = await original(c, a);
      return { ...r, config: { ...r.config, identidade: { nome: 'Bea`triz~', assinar: true } } };
    });
    const ag = randomUUID();
    const r = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi' });
    expect(r.mensagemAgente.texto).toBe('*Beatriz:*\nResposta do agente');
    // A segunda mensagem chega ao motor sem a assinatura da primeira resposta: o modelo não tem o que imitar.
    await m.enviar.executar(ctxA, ag, { mensagem: 'E então?' });
    for (const [, chamada] of m.execucao.executar.mock.calls as unknown as Array<[unknown, { mensagem: string }]>) expect(chamada.mensagem).not.toContain('Beatriz');
    expect(JSON.stringify(m.execucao.executar.mock.calls)).not.toContain('Beatriz');
    const estado = await m.obter.executar(ctxA, ag);
    expect(estado.mensagens.filter((x) => x.papel === 'agente').map((x) => x.texto)).toEqual(['*Beatriz:*\nResposta do agente', '*Beatriz:*\nResposta do agente']);

    m.execucao.executar.mockResolvedValueOnce(saidaOk({ status: 'falha', codigoFalha: 'tempo_esgotado', resposta: '' }));
    const falha = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Quebra' });
    expect(falha.mensagemAgente.texto).toBe('*Beatriz:*\nTivemos um problema.');
  });

  it('resposta traz mensagensAgente (uma só, igual à mensagemAgente) e o estado da formatação', async () => {
    const m = montar();
    const original = m.agentes.compilarRascunho.getMockImplementation()!;
    const ag = randomUUID();
    // Sem segundo modelo no manifesto: desligada.
    const sem = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi' });
    expect(sem.mensagensAgente).toEqual([sem.mensagemAgente]);
    expect(sem.formatacao).toEqual({ status: 'desligada', motivo: null });
    // Com modelo de formatação: o estado é o que o motor informou (aqui, resposta curta que saiu em uma mensagem só).
    m.agentes.compilarRascunho.mockImplementation(async (c: ContextoAcesso, a: string) => {
      const r = await original(c, a);
      return { ...r, execucao: { ...r.execucao, formatacao: { modelo: 'gpt-5-mini', esforco: 'low', temperatura: null, instrucoes: 'x' } } };
    });
    m.execucao.executar.mockResolvedValueOnce(saidaOk({ formatacao: { status: 'ignorada', motivo: 'resposta_curta' } }));
    const com = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' });
    expect(com.mensagensAgente).toHaveLength(1);
    expect(com.mensagensAgente[0]).toEqual(com.mensagemAgente);
    expect(com.formatacao).toEqual({ status: 'ignorada', motivo: 'resposta_curta' });
    m.execucao.executar.mockResolvedValueOnce(saidaOk({ status: 'falha', codigoFalha: 'tempo_esgotado', resposta: '', formatacao: { status: 'ignorada', motivo: 'sem_resposta' } }));
    const falha = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'Quebra' });
    expect(falha.formatacao).toEqual({ status: 'ignorada', motivo: 'sem_resposta' });
    expect(falha.mensagensAgente).toHaveLength(1);
  });

  it('formatação aplicada pelo motor: uma bolha por mensagem, assinatura só na primeira, ordem estável e histórico com uma linha por bolha', async () => {
    const m = montar();
    const original = m.agentes.compilarRascunho.getMockImplementation()!;
    m.agentes.compilarRascunho.mockImplementation(async (c: ContextoAcesso, a: string) => {
      const r = await original(c, a);
      return {
        ...r,
        config: { ...r.config, identidade: { nome: 'Beatriz', assinar: true } },
        execucao: { ...r.execucao, formatacao: { modelo: 'gpt-5-mini', esforco: null, temperatura: null, instrucoes: 'x' } },
      };
    });
    m.execucao.executar.mockResolvedValueOnce(
      saidaOk({ resposta: 'Um. Dois. Três.', mensagens: ['Um.', 'Dois.', 'Três.'], formatacao: { status: 'aplicada', motivo: null } }),
    );
    const ag = randomUUID();
    const r = await m.enviar.executar(ctxA, ag, { mensagem: 'Oi' });
    expect(r.mensagensAgente.map((x) => x.texto)).toEqual(['*Beatriz:*\nUm.', 'Dois.', 'Três.']);
    expect(r.mensagemAgente).toEqual(r.mensagensAgente[0]);
    expect(r.formatacao).toEqual({ status: 'aplicada', motivo: null });
    const datas = r.mensagensAgente.map((x) => x.criadoEm);
    expect([...datas].sort()).toEqual(datas);
    expect(new Set(datas).size).toBe(3);
    const estado = await m.obter.executar(ctxA, ag);
    expect(estado.mensagens.filter((x) => x.papel === 'agente').map((x) => x.texto)).toEqual(['*Beatriz:*\nUm.', 'Dois.', 'Três.']);
    // Só a primeira bolha leva ações e fontes; as outras só texto.
    expect(r.mensagensAgente[1]).toMatchObject({ status: 'ok', acoes: [], fontes: [] });
    // A próxima chamada ao motor não vê as bolhas (o histórico do modelo é o dele).
    expect(JSON.stringify(m.execucao.executar.mock.calls)).not.toContain('Dois.');
  });

  it('contato de teste editável: vai ao motor no lugar do fictício fixo e fica na sessão para as próximas mensagens', async () => {
    const m = montar();
    const ag = randomUUID();
    await m.enviar.executar(ctxA, ag, { mensagem: 'padrão' });
    expect(chamadaAoMotor(m)).toMatchObject({ contato: { nome: CONTATO_DE_TESTE.nome, telefone: CONTATO_DE_TESTE.telefone } });
    const contato = { nome: 'Maria Souza', telefone: '+55 11 98888-7777' };
    await m.enviar.executar(ctxA, ag, { mensagem: 'com contato', contatoTeste: contato });
    expect(chamadaAoMotor(m, 1)).toMatchObject({ contato });
    await m.enviar.executar(ctxA, ag, { mensagem: 'sem reenviar o contato' });
    expect(chamadaAoMotor(m, 2)).toMatchObject({ contato });
    expect((await m.obter.executar(ctxA, ag)).contatoTeste).toEqual(contato);
    // O mesmo contato (fictício, digitado) alimenta os dados do prompt a cada mensagem; o painel monta o texto com o telefone completo.
    // DEV-364, EMP-4: a conversa de teste lê o RASCUNHO dos dados da empresa.
    expect(m.agentes.dadosEmpresaParaExecucao).toHaveBeenNthCalledWith(1, ctxA, 'rascunho', { nome: CONTATO_DE_TESTE.nome, telefone: CONTATO_DE_TESTE.telefone }, undefined, expect.any(Date));
    expect(m.agentes.dadosEmpresaParaExecucao).toHaveBeenLastCalledWith(ctxA, 'rascunho', contato, undefined, expect.any(Date));
    // O contato digitado não vai para a auditoria nem para o evento em tempo real.
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toContain('Maria');
    expect(JSON.stringify(m.eventos.emitir.mock.calls)).not.toContain('Maria');
  });

  it('dados do contato nas instruções: montagem REAL, o motor recebe o telefone completo; nome e telefone não vão a log, audit_logs, token_audits nem test_messages; o snapshot não muda', async () => {
    const NOME = 'Zeferina Quixabeira';
    const TEL = '+55 21 97654-3210';
    const registros: string[] = [];
    const espioes = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map((n) => vi.spyOn(Logger.prototype, n).mockImplementation((...a: unknown[]) => void registros.push(JSON.stringify(a))));
    try {
      const m = montar();
      m.agentes.dadosEmpresaParaExecucao.mockImplementation((async (_c: unknown, _fonte: unknown, contato: { nome: string; telefone: string }) =>
        montarDadosEmpresaDoPrompt({ nome: 'Empresa Fictícia', razaoSocial: '', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' }, contato)) as never);
      const ag = randomUUID();
      await m.enviar.executar(ctxA, ag, { mensagem: 'oi', contatoTeste: { nome: NOME, telefone: TEL } });
      const empresaEnviada = (chamadaAoMotor(m) as { empresa: { dados: string } }).empresa.dados;
      expect(empresaEnviada).toContain('Telefone: +5521976543210');
      expect(empresaEnviada).toContain(`Nome: <<<TEXTO_DO_CLIENTE ${NOME} TEXTO_DO_CLIENTE>>>`);
      const snapshots = JSON.stringify((await dono.query('SELECT * FROM test_snapshots WHERE tenant_id = $1', [tenantA])).rows);
      const saidas = [
        JSON.stringify(registros),
        JSON.stringify(m.auditoria.registrar.mock.calls),
        JSON.stringify((await dono.query('SELECT * FROM audit_logs WHERE tenant_id = $1', [tenantA])).rows),
        JSON.stringify((await dono.query('SELECT * FROM token_audits WHERE tenant_id = $1', [tenantA])).rows),
        JSON.stringify((await dono.query('SELECT * FROM test_messages WHERE tenant_id = $1', [tenantA])).rows),
        snapshots,
      ];
      for (const s of saidas) for (const proibido of ['Zeferina', 'Quixabeira', '97654']) expect(s).not.toContain(proibido);
    } finally {
      for (const s of espioes) s.mockRestore();
    }
  });

  it('INF-1: em produção, resposta marcada como demonstração NÃO valida o teste; fora dela, valida', async () => {
    const producao = montar(undefined, { ambiente: { ...carregarAmbiente(), NODE_ENV: 'production' } });
    const r = await producao.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' }); // saidaOk() tem demonstracao: true
    expect(r).toMatchObject({ status: 'ok', demonstracao: true, testeValido: false });
    expect(producao.agentes.registrarTesteValido).not.toHaveBeenCalled();
    const dev = montar(undefined, { ambiente: { ...carregarAmbiente(), NODE_ENV: 'development' } });
    expect(await dev.enviar.executar(ctxA, randomUUID(), { mensagem: 'Oi' })).toMatchObject({ testeValido: true });
    const ok = { status: 'ok' as const, resposta: 'oi', encerramento: null, demonstracao: true };
    expect(execucaoValida(ok, { aceitarDemonstracao: false })).toBe(false);
    expect(execucaoValida({ ...ok, demonstracao: false }, { aceitarDemonstracao: false })).toBe(true);
    expect(execucaoValida(ok)).toBe(true);
  });

  it('SEC-08: o cliente não recebe o modelo; o nome da equipe nas ações aparece para o gestor (16/12/2026)', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(
      saidaOk({
        resposta: '',
        encerramento: 'transferido',
        acoes: [{ acao: 'transferir_atendimento', sucesso: true, simulada: true, detalhe: 'Transferência simulada para a equipe "Comercial". Nada foi alterado no Uppchannel.' }],
      }),
    );
    const r = await m.enviar.executar(ctxA, randomUUID(), { mensagem: 'quero um humano' });
    const cliente = serializarResultado(r);
    expect(cliente.consumo).not.toHaveProperty('modelo');
    expect(cliente.mensagemAgente.acoes?.[0]?.detalhe).toBe('Transferência simulada para a equipe "Comercial". Nada foi alterado no Uppchannel.');
    // A resposta bruta do caso de uso guarda o modelo; só o serializador do cliente o remove.
    expect(r.consumo.modelo).toBe('demonstracao');
  });
});
