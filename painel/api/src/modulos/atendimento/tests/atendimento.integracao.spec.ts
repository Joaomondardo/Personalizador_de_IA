import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { EmpresasApiService } from '../../empresas/application/api/empresas-api.service';
import { EmpresaPrismaRepository } from '../../empresas/infrastructure/repositories/empresa.prisma-repository';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { AgentesApi, VersaoPublicada } from '../../agentes/application/api/agentes.api';
import { montarDadosEmpresaDoPrompt } from '../../agentes/domain/services/prompt-compiler';
import type { Canal, MensagemEntrante } from '../../canais/application/api/canais.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import { JOB_MARCADOR_EXECUCAO, JOB_PROCESSAR_MENSAGEM, JOB_RESPONDER_MENSAGEM } from '../domain/atendimento';
import { TetoWebhookEmpresa } from '../application/services/teto-webhook-empresa';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import { ReceberWebhookUseCase } from '../application/use-cases/receber-webhook.use-case';
import { ResponderMensagemUseCase } from '../application/use-cases/responder-mensagem.use-case';
import { ConversasEncerradasMemoria, guardaEmMemoria } from './guarda-fake';

Logger.overrideLogger(false);

const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const tenantSemAcesso = randomUUID();
const agenteA = randomUUID();
const agenteB = randomUUID();
const versaoA = randomUUID();
const versaoB = randomUUID();
const webhookA = randomUUID();
const webhookB = randomUUID();
const sistema = ContextoAcesso.sistema('teste-3b');
const ctxJob = (t: string) => ContextoAcesso.doJob(t, randomUUID());

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;

function versao(tenantId: string, agenteId: string, versaoId: string, mudar: { horariosLegados?: unknown; identidade?: { nome: string; assinar: boolean }; mensagemProblema?: string; problemaPadraoDoModelo?: string | null } = {}): VersaoPublicada {
  return {
    versaoId, numero: 1, agenteId, tenantId, hash: 'h', promptCompilado: 'p',
    execucao: { versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'm', esforco: null, formatacao: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo' },
    config: {
      ...(mudar.identidade ? { identidade: mudar.identidade } : {}),
      ...(mudar.horariosLegados ? { horarios: mudar.horariosLegados } : {}),
      ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } },
      problemas: { mensagem: mudar.mensagemProblema ?? 'Tivemos um problema.' },
    },
    ...(mudar.problemaPadraoDoModelo !== undefined ? { problemaPadraoDoModelo: mudar.problemaPadraoDoModelo } : {}),
  } as unknown as VersaoPublicada;
}

function saida(mudar: Partial<SaidaExecucao> = {}): SaidaExecucao {
  return { status: 'ok', resposta: 'Resposta', acoes: [], fontes: [], codigoFalha: null, demonstracao: true, detalhes: null, encerramento: null, consumo: { modelo: 'd', tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 1 }, ...mudar };
}

/** Teto por empresa com o padrão (300/min), sem tocar o banco. */
const tetoPadrao = () => new TetoWebhookEmpresa({ tetoPorMinutoEmpresa: async () => null });

const dadosDaEmpresa = { dados: 'Dados da empresa:\nEmpresa: A', publicoAlvo: 'Contatos.' };

function montar() {
  const handlers = new RegistroHandlers();
  const filaRepo = new FilaPrismaRepository(prisma);
  const fila = new FilaApiService(new EnfileirarJobUseCase(filaRepo), handlers, filaRepo);
  const publicadas = new Map<string, { agenteId: string; versao: VersaoPublicada; webhookId: string }>();
  publicadas.set(agenteA, { agenteId: agenteA, versao: versao(tenantA, agenteA, versaoA), webhookId: webhookA });
  publicadas.set(agenteB, { agenteId: agenteB, versao: versao(tenantB, agenteB, versaoB), webhookId: webhookB });
  const agentes = {
    // Webhook por agente: o endereço (uuid) acha o agente, sem filtro de empresa.
    obterAgentePorWebhook: vi.fn(async (_ctx: ContextoAcesso, webhookId: string) => {
      const p = [...publicadas.values()].find((x) => x.webhookId === webhookId);
      return p ? { agenteId: p.agenteId, tenantId: p.versao.tenantId, status: 'PUBLICADO' as const, versaoPublicadaId: p.versao.versaoId, canalTipo: 'simulado' } : null;
    }),
    // O fake só enxerga a empresa do contexto: o isolamento é por tenant do ctx.
    obterVersaoPublicada: vi.fn(async (ctx: ContextoAcesso, agenteId: string) => [...publicadas.values()].find((p) => p.agenteId === agenteId && p.versao.tenantId === ctx.tenantId)?.versao ?? null),
    // Dados ATUAIS da empresa (P3): o fake devolve o que cada teste definir em `dadosDaEmpresa`.
    dadosEmpresaParaExecucao: vi.fn(async () => dadosDaEmpresa),
  };
  const execucao = { executar: vi.fn(async () => saida()) };
  const enviar = vi.fn(async () => ({ jobId: randomUUID(), duplicado: false }));
  const canal = {
    entrada: {
      // Sem segredo: o canal só recusa formato/janela. `malformado` simula um evento fora da janela.
      validar: (req: { corpo: { malformado?: boolean } }) => (req.corpo.malformado ? { valido: false, motivo: 'FORA_DA_JANELA' as const } : { valido: true }),
      normalizar: (p: unknown): MensagemEntrante => p as MensagemEntrante,
    },
  } as unknown as Canal;
  const enviarSequencia = vi.fn(async () => ({ jobId: randomUUID(), duplicado: false }));
  const canais = { obter: () => canal, enfileirarEnvio: enviar, enfileirarSequencia: enviarSequencia };
  const acoes = { executar: vi.fn(async () => ({ sucesso: true, simulada: false, detalhe: 'ok', dados: null })) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const empresas = {
    obterTenant: vi.fn(async (_c: ContextoAcesso, id: string) =>
      id === tenantA || id === tenantB ? { id, nome: 'X', ativo: true, acessoHabilitado: true } : id === tenantSemAcesso ? { id, nome: 'X', ativo: true, acessoHabilitado: false } : null),
  };
  const ambiente = { ...carregarAmbiente(), MODO_DEMONSTRACAO: true };
  const repoGuarda = new ConversasEncerradasMemoria();
  const falhas = { guardar: vi.fn(async () => undefined), concluirReprocesso: vi.fn(async () => undefined) };
  const processar = new ProcessarMensagemUseCase(agentes as unknown as AgentesApi, execucao as never, fila, auditoria as never, travas, falhas as never, guardaEmMemoria(repoGuarda).guarda, { registrar: async () => undefined } as never);
  const responder = new ResponderMensagemUseCase(canais as never);
  const receber = new ReceberWebhookUseCase(agentes as never, empresas as never, canais as never, fila, auditoria as never, ambiente, tetoPadrao(), guardaEmMemoria(repoGuarda).guarda);
  return { publicadas, repoGuarda, fila, falhas, agentes, execucao, enviar, enviarSequencia, acoes, auditoria, processar, responder, receber, canais, empresas };
}

/** `ref` escolhe o agente do evento (A ou B); qualquer outro vira um agente que não existe. */
const agenteDaRef = (ref: string) => (ref === 'ref-a' ? agenteA : ref === 'ref-b' ? agenteB : randomUUID());
const evento = (id: string, ref: string, conversaId = 'conv-1', tipo: 'texto' | 'audio' = 'texto', texto = 'Olá'): MensagemEntrante & { agenteId: string } =>
  ({ canalRef: null, agenteId: agenteDaRef(ref), conversaId, contato: { id: 'c1', nome: 'Ana', telefone: '+5511' }, mensagem: { id, texto, tipo }, recebidoEm: new Date() }) as MensagemEntrante & { agenteId: string };
/** Requisição sem nenhum cabeçalho de autenticação: o caminho (webhookId) é a credencial. */
const req = (corpo: unknown) => ({ headers: {}, corpo, corpoBruto: null });

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  travas = new TravaPostgres(carregarAmbiente());
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-3b-${n}-${sufixo}`, `Teste 3B ${n}`]);
  }
});

afterAll(async () => {
  await dono?.query('SET session_replication_role = replica');
  for (const t of ['jobs', 'audit_logs']) await dono?.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantA, tenantB]]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

const tipos = async (tenantId: string, tipo: string) => (await dono.query('SELECT payload, chave_idempotencia FROM jobs WHERE tenant_id = $1 AND tipo = $2', [tenantId, tipo])).rows;

describe('webhook por agente (Postgres real)', () => {
  it('reentrega da mesma mensagem não duplica o job; webhook inexistente ou revogado dá recusa e o cabeçalho antigo de segredo não é exigido nem lido', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-1`, 'ref-a');
    const r1 = await m.receber.executar(sistema, webhookA, req(e));
    const r2 = await m.receber.executar(sistema, webhookA, req(e));
    expect(r1).toMatchObject({ aceito: true });
    expect(r1.motivo).toBeUndefined();
    expect(r2).toMatchObject({ aceito: true, motivo: 'DUPLICADA', jobId: r1.jobId });
    expect(await tipos(tenantA, JOB_PROCESSAR_MENSAGEM)).toHaveLength(1);

    // Evento recusado pelo canal (formato/janela): o motivo vem do canal, não há mais recusa por assinatura.
    expect(await m.receber.executar(sistema, webhookA, req({ ...e, malformado: true }))).toMatchObject({ aceito: false, motivo: 'FORA_DA_JANELA' });
    // Aceita sem cabeçalho nenhum e também com o cabeçalho antigo (ignorado).
    expect(await m.receber.executar(sistema, webhookA, { headers: { 'x-upp-webhook-segredo': 'lixo' }, corpo: evento(`m-${sufixo}-hdr`, 'ref-a'), corpoBruto: null })).toMatchObject({ aceito: true });
    // Webhook inexistente, malformado ou com texto qualquer: a mesma recusa, sem tocar o banco.
    for (const id of [randomUUID(), '', 'x'.repeat(300), `${webhookA}' OR '1'='1`, '../..', 'COM ESPACO']) {
      expect(await m.receber.executar(sistema, id, req(e)), id.slice(0, 30)).toEqual({ aceito: false, motivo: 'WEBHOOK_INVALIDO' });
    }
    expect(await tipos(tenantB, JOB_PROCESSAR_MENSAGEM)).toHaveLength(0);
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'webhook.fora_da_janela' }));
  });

  it('o webhookId em maiúsculas é aceito (forma canônica); o payload do job guarda o agente', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-up`, 'ref-a');
    expect(await m.receber.executar(sistema, webhookA.toUpperCase(), req(e))).toMatchObject({ aceito: true });
    const linhas = await tipos(tenantA, JOB_PROCESSAR_MENSAGEM);
    expect(linhas.find((l) => l.chave_idempotencia.endsWith(`m-${sufixo}-up`))?.payload).toMatchObject({ agenteId: agenteA });
    // SEC-005: a chave de idempotência inclui o agente (dois agentes da mesma empresa com o mesmo id de mensagem não se anulam).
    expect(linhas.find((l) => l.chave_idempotencia.endsWith(`m-${sufixo}-up`))?.chave_idempotencia).toBe(`atendimento:${agenteA}:simulado:m-${sufixo}-up`);
  });

  it('empresa real no banco: sem acesso habilitado responde 202 sem enfileirar e audita sem_agente; com acesso, enfileira', async () => {
    const m = montar();
    const empresasReais = new EmpresasApiService(new EmpresaPrismaRepository(prisma), {} as never, {} as never);
    const receber = new ReceberWebhookUseCase(m.agentes as never, empresasReais, m.canais as never, m.fila, m.auditoria as never, { ...carregarAmbiente(), MODO_DEMONSTRACAO: true }, tetoPadrao(), guardaEmMemoria().guarda);
    const e = evento(`m-${sufixo}-acesso`, 'ref-a');
    await dono.query('UPDATE tenants SET acesso_habilitado = false WHERE id = $1', [tenantA]);
    expect(await receber.executar(sistema, webhookA, req(e))).toMatchObject({ aceito: true });
    expect((await tipos(tenantA, JOB_PROCESSAR_MENSAGEM)).filter((l) => l.chave_idempotencia.endsWith(`m-${sufixo}-acesso`))).toHaveLength(0);
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'atendimento.sem_agente' }));
    await dono.query('UPDATE tenants SET acesso_habilitado = true WHERE id = $1', [tenantA]);
    expect(await receber.executar(sistema, webhookA, req(e))).toMatchObject({ aceito: true });
    expect((await tipos(tenantA, JOB_PROCESSAR_MENSAGEM)).filter((l) => l.chave_idempotencia.endsWith(`m-${sufixo}-acesso`))).toHaveLength(1);
  });

  it('SEC-03: 50 recusas seguidas gravam no máximo 1 linha de auditoria por agente e motivo na janela', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-flood`, 'ref-a');
    for (let i = 0; i < 50; i++) await m.receber.executar(sistema, webhookA, req({ ...e, malformado: true }));
    const recusas = () => (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string }]>).filter(([, ev]) => ev.tipo === 'webhook.fora_da_janela');
    expect(recusas()).toHaveLength(1);
    // Outro agente tem a sua própria linha: a amostragem é por agente e motivo.
    for (let i = 0; i < 5; i++) await m.receber.executar(sistema, webhookB, req({ ...e, malformado: true }));
    expect(recusas()).toHaveLength(2);
    // A recusa continua sendo recusa: nada foi enfileirado.
    expect((await tipos(tenantA, JOB_PROCESSAR_MENSAGEM)).filter((l) => l.chave_idempotencia.endsWith(`m-${sufixo}-flood`))).toHaveLength(0);
  });

  it('o payload do job não leva cabeçalhos nem o webhookId; a mesma mensagem em duas empresas não colide', async () => {
    const m = montar();
    const id = `m-${sufixo}-2`;
    await m.receber.executar(sistema, webhookA, req(evento(id, 'ref-a')));
    const rb = await m.receber.executar(sistema, webhookB, req(evento(id, 'ref-b')));
    expect(rb.motivo).toBeUndefined();
    const linhas = await tipos(tenantA, JOB_PROCESSAR_MENSAGEM);
    expect(JSON.stringify(linhas)).not.toContain(webhookA);
  });
});

describe('processamento (Postgres real, dublês de motor e canal)', () => {
  it('dados do contato nas instruções: montagem REAL, o motor recebe o telefone completo; nome e telefone não vão a log, audit_logs nem token_audits; versão intacta', async () => {
    const NOME = 'Zeferina Quixabeira';
    const TEL = '+55 11 98765-4321';
    const registros: string[] = [];
    const espioes = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map((n) => vi.spyOn(Logger.prototype, n).mockImplementation((...a: unknown[]) => void registros.push(JSON.stringify(a))));
    try {
      const m = montar();
      m.agentes.dadosEmpresaParaExecucao.mockImplementationOnce((async (_c: unknown, _fonte: unknown, contato: { nome: string; telefone: string }) =>
        montarDadosEmpresaDoPrompt({ nome: 'Empresa Fictícia', razaoSocial: '', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' }, contato)) as never);
      const promptAntes = versao(tenantA, agenteA, versaoA).promptCompilado;
      const e = { ...evento(`m-${sufixo}-contato`, 'ref-a'), contato: { id: 'c-fict', nome: NOME, telefone: TEL } };
      await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
      const entrada = (m.execucao.executar.mock.calls[0] as unknown[] | undefined)?.[1] as { empresa: { dados: string } };
      expect(entrada.empresa.dados).toContain('### Contato atual');
      expect(entrada.empresa.dados).toContain(`Nome: <<<TEXTO_DO_CLIENTE ${NOME} TEXTO_DO_CLIENTE>>>`);
      expect(entrada.empresa.dados).toContain('Telefone: +5511987654321');
      // Nada do contato em log, auditoria (dublê e tabela) nem token_audits.
      const saidas = [
        JSON.stringify(registros),
        JSON.stringify(m.auditoria.registrar.mock.calls),
        JSON.stringify((await dono.query('SELECT * FROM audit_logs WHERE tenant_id = $1', [tenantA])).rows),
        JSON.stringify((await dono.query('SELECT * FROM token_audits WHERE tenant_id = $1', [tenantA])).rows),
      ];
      for (const s of saidas) for (const proibido of ['Zeferina', 'Quixabeira', '98765']) expect(s).not.toContain(proibido);
      // A versão publicada (e o prompt compilado dela) não carrega o contato.
      expect(versao(tenantA, agenteA, versaoA).promptCompilado).toBe(promptAntes);
      expect(promptAntes).not.toContain('Zeferina');
    } finally {
      for (const s of espioes) s.mockRestore();
    }
  });

  it('responde com a resposta do motor usando a chave resp:<id>; auditoria sem texto', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-3`, 'ref-a');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect((m.execucao.executar.mock.calls[0] as unknown[] | undefined)?.[1]).toMatchObject({ modo: 'producao', snapshotId: versaoA, tenantId: tenantA, conversaId: 'conv-1', empresa: dadosDaEmpresa });
    // P3: os dados da empresa são lidos a cada mensagem (nada em cache) e entram na chamada ao motor.
    expect(m.agentes.dadosEmpresaParaExecucao).toHaveBeenCalledTimes(1);
    // Dados do contato nas instruções: o contato DESTA mensagem vai por chamada (nada guardado entre contatos) e nunca à auditoria.
    // DEV-364, EMP-4: o atendimento real lê a versão PUBLICADA dos dados da empresa.
    // Frente H: o relógio da mensagem vai junto, para o horário de funcionamento dizer se a empresa está aberta agora.
    expect(m.agentes.dadosEmpresaParaExecucao).toHaveBeenCalledWith(expect.anything(), 'publicado', { nome: 'Ana', telefone: '+5511' }, undefined, expect.any(Date));
    const resp = (await tipos(tenantA, JOB_RESPONDER_MENSAGEM)).find((l) => l.chave_idempotencia === `ent:${e.agenteId}:simulado:${e.mensagem.id}`);
    expect(resp?.chave_idempotencia).toBe(`ent:${e.agenteId}:simulado:${e.mensagem.id}`);
    await m.responder.executar(ctxJob(tenantA), resp?.payload);
    expect(m.enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', { conversaId: 'conv-1', texto: 'Resposta' }, { chaveIdempotencia: `resp:${e.mensagem.id}`, atrasoSegundos: 0 });
    const auditorias = JSON.stringify(m.auditoria.registrar.mock.calls);
    expect(auditorias).not.toContain('Resposta');
    expect(auditorias).not.toContain('Ana');
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'atendimento.respondido' }));
  });

  it('retry depois da execução NÃO reexecuta o motor: o marcador existe e só a mensagem de problemas segue', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-4`, 'ref-a', 'conv-retry');
    const payload = { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' };
    // 1ª tentativa executa o motor; simulamos a perda da decisão apagando o job de resposta (queda no meio).
    await m.processar.executar(ctxJob(tenantA), payload);
    await dono.query(`DELETE FROM jobs WHERE tenant_id = $1 AND tipo = $2 AND chave_idempotencia = $3`, [tenantA, JOB_RESPONDER_MENSAGEM, `ent:${e.agenteId}:simulado:${e.mensagem.id}`]);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    await m.processar.executar(ctxJob(tenantA), payload);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    const resp = (await tipos(tenantA, JOB_RESPONDER_MENSAGEM)).find((l) => l.chave_idempotencia === `ent:${e.agenteId}:simulado:${e.mensagem.id}`);
    expect(resp?.payload).toMatchObject({ categoria: 'execucao_interrompida', texto: 'Tivemos um problema.' });
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'atendimento.execucao_interrompida' }));
    expect((await tipos(tenantA, JOB_MARCADOR_EXECUCAO)).filter((l) => l.chave_idempotencia === `exec:${e.agenteId}:simulado:${e.mensagem.id}`)).toHaveLength(1);
  });

  it('retry quando a decisão JÁ foi gravada não faz nada (nem motor, nem nova auditoria)', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-5`, 'ref-a', 'conv-retry2');
    const payload = { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' };
    await m.processar.executar(ctxJob(tenantA), payload);
    const antes = m.auditoria.registrar.mock.calls.length;
    await m.processar.executar(ctxJob(tenantA), payload);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect(m.auditoria.registrar.mock.calls.length).toBe(antes);
    expect(await tipos(tenantA, JOB_RESPONDER_MENSAGEM)).toEqual(expect.arrayContaining([expect.objectContaining({ chave_idempotencia: `ent:${e.agenteId}:simulado:${e.mensagem.id}` })]));
  });

  it('falha do motor: só a mensagem de problemas, e refazer o job de resposta não reenvia nem aciona ação alguma', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(saida({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
    const e = evento(`m-${sufixo}-6`, 'ref-a', 'conv-falha');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const rows = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    const p = rows[0]?.payload as Record<string, unknown>;
    expect(p).toMatchObject({ categoria: 'falha', texto: 'Tivemos um problema.' });
    expect(p).not.toHaveProperty('transferirProblemas');
    await m.responder.executar(ctxJob(tenantA), p);
    await m.responder.executar(ctxJob(tenantA), p);
    expect(m.acoes.executar).not.toHaveBeenCalled();
  });

  it('versão publicada com mensagem de problema vazia: o contato recebe o texto padrão do modelo e a auditoria diz de onde veio o texto (sem dados do contato)', async () => {
    const m = montar();
    m.publicadas.set(agenteA, { agenteId: agenteA, versao: versao(tenantA, agenteA, versaoA, { mensagemProblema: '   ', problemaPadraoDoModelo: 'Padrão do modelo para problemas.' }), webhookId: webhookA });
    m.execucao.executar.mockResolvedValueOnce(saida({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
    const e = evento(`m-${sufixo}-padrao`, 'ref-a', 'conv-falha-padrao');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const rows = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    expect(rows[0]?.payload).toMatchObject({ categoria: 'falha', texto: 'Padrão do modelo para problemas.' });
    const auditado = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).map((c) => c[1]).find((ev) => ev.tipo === 'atendimento.falha');
    expect(auditado?.mudancas).toMatchObject({ origemProblema: 'padrao_do_modelo' });
    expect(JSON.stringify(auditado)).not.toContain('Ana');
    expect(JSON.stringify(auditado)).not.toContain('Padrão do modelo para problemas.');
  });

  it('versão publicada com mensagem de problema preenchida: vale a da versão, mesmo com o padrão do modelo disponível', async () => {
    const m = montar();
    m.publicadas.set(agenteA, { agenteId: agenteA, versao: versao(tenantA, agenteA, versaoA, { problemaPadraoDoModelo: 'Padrão do modelo para problemas.' }), webhookId: webhookA });
    m.execucao.executar.mockResolvedValueOnce(saida({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }));
    const e = evento(`m-${sufixo}-propria`, 'ref-a', 'conv-falha-propria');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const rows = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    expect(rows[0]?.payload).toMatchObject({ categoria: 'falha', texto: 'Tivemos um problema.' });
    const auditado = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).map((c) => c[1]).find((ev) => ev.tipo === 'atendimento.falha');
    expect(auditado?.mudancas).toMatchObject({ origemProblema: 'agente' });
  });

  it('resposta formatada em várias mensagens: o job guarda `partes` (sensível) e o envio vira sequência com a assinatura só na 1ª', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(saida({ resposta: 'Um. Dois. Três.', mensagens: ['Um.', 'Dois.', 'Três.'] }));
    const e = evento(`m-${sufixo}-6b`, 'ref-a', 'conv-partes');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const rows = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    const p = rows[0]?.payload as Record<string, unknown>;
    expect(p).toMatchObject({ categoria: 'respondido', texto: 'Um. Dois. Três.', partes: ['Um.', 'Dois.', 'Três.'] });
    await m.responder.executar(ctxJob(tenantA), { ...p, assinatura: 'Bia' });
    expect(m.enviar).not.toHaveBeenCalled();
    const [, tipo, envio, opcoes] = m.enviarSequencia.mock.calls[0] as unknown as [unknown, string, { partes: string[] }, { chaveIdempotencia: string }];
    expect(tipo).toBe('simulado');
    expect(envio.partes).toEqual(['*Bia:*\nUm.', 'Dois.', 'Três.']);
    expect(opcoes.chaveIdempotencia).toBe(`resp:${e.mensagem.id}`);
  });

  it('job antigo (sem `partes`) e job com uma parte só seguem como envio simples', async () => {
    const m = montar();
    const base = { canalTipo: 'simulado', conversaId: 'c', idExterno: 'x1', agenteId: randomUUID(), versaoId: randomUUID(), texto: 'Oi', atrasoSegundos: 0, categoria: 'respondido' };
    await m.responder.executar(ctxJob(tenantA), base);
    await m.responder.executar(ctxJob(tenantA), { ...base, idExterno: 'x2', partes: ['Oi'] });
    expect(m.enviar).toHaveBeenCalledTimes(2);
    expect(m.enviarSequencia).not.toHaveBeenCalled();
  });

  it('ação não confirmada: só a mensagem de problemas', async () => {
    const m = montar();
    m.execucao.executar.mockResolvedValueOnce(saida({ status: 'falha', resposta: '', codigoFalha: 'erro_interno', encerramento: 'nao_confirmado' }));
    const e = evento(`m-${sufixo}-7`, 'ref-a', 'conv-nc');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const rows = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    expect(rows[0]?.payload).toMatchObject({ categoria: 'acao_nao_confirmada', texto: 'Tivemos um problema.' });
    expect(m.auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'atendimento.acao_nao_confirmada' }));
  });

  it('sem agente para o canalRef [título legado: o vínculo virou webhook por agente]: não responde, não chama o motor e audita uma única vez por conversa', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-8`, 'ref-inexistente', 'conv-sem');
    for (const id of ['a', 'b', 'c']) {
      await m.processar.executar(ctxJob(tenantA), { ...e, mensagem: { ...e.mensagem, id: `${e.mensagem.id}-${id}` }, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    }
    expect(m.execucao.executar).not.toHaveBeenCalled();
    expect(await tipos(tenantA, JOB_RESPONDER_MENSAGEM)).not.toEqual(expect.arrayContaining([expect.objectContaining({ chave_idempotencia: expect.stringContaining('conv-sem') })]));
    expect(m.auditoria.registrar.mock.calls.filter((c) => ((c as unknown[])[1] as { tipo: string }).tipo === 'atendimento.sem_agente')).toHaveLength(1);
  });

  it('assinatura: a resposta, a mensagem fora do horário e a de problemas saem assinadas no envio; o motor só recebe a mensagem do contato', async () => {
    const identidade = { nome: 'Bea*triz_', assinar: true };
    const m = montar();
    m.agentes.obterVersaoPublicada.mockResolvedValue(versao(tenantA, agenteA, versaoA, { identidade }));
    const e = evento(`m-${sufixo}-sig1`, 'ref-a', 'conv-sig', 'texto', 'Quero ajuda');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    // Sem histórico e sem assinatura para o modelo: ele recebe só o texto do contato (a memória fica no motor, com a saída crua dele).
    expect((m.execucao.executar.mock.calls[0] as unknown[] | undefined)?.[1]).toMatchObject({ mensagem: 'Quero ajuda' });
    const [resp] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    // O job guarda o texto cru do modelo e o nome já limpo: a assinatura é aplicada só ao enviar.
    expect(resp?.payload).toMatchObject({ texto: 'Resposta', assinatura: 'Beatriz' });
    await m.responder.executar(ctxJob(tenantA), resp?.payload);
    expect(m.enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', { conversaId: 'conv-sig', texto: '*Beatriz:*\nResposta' }, expect.anything());

    const prob = montar();
    prob.agentes.obterVersaoPublicada.mockResolvedValue(versao(tenantA, agenteA, versaoA, { identidade }));
    const au = evento(`m-${sufixo}-sig3`, 'ref-a', 'conv-sig3', 'audio', '');
    await prob.processar.executar(ctxJob(tenantA), { ...au, recebidoEm: au.recebidoEm.toISOString(), canalTipo: 'simulado' });
    const [rp] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${au.agenteId}:simulado:${au.mensagem.id}`])).rows;
    await prob.responder.executar(ctxJob(tenantA), rp?.payload);
    expect(prob.enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', { conversaId: 'conv-sig3', texto: '*Beatriz:*\nTivemos um problema.' }, expect.anything());
  });

  it('assinatura com nome longo (30 e 120 caracteres, inclusive emojis) passa pelo payload do job e é enviada inteira', async () => {
    const nomes = ['N'.repeat(30), 'N'.repeat(120), '😀'.repeat(120), `${'a'.repeat(100)}${'😀'.repeat(20)}`];
    for (const [i, nome] of nomes.entries()) {
      const m = montar();
      m.agentes.obterVersaoPublicada.mockResolvedValue(versao(tenantA, agenteA, versaoA, { identidade: { nome, assinar: true } }));
      const e = evento(`m-${sufixo}-long-${i}`, 'ref-a', `conv-long-${i}`);
      await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
      const [resp] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
      expect(resp?.payload).toMatchObject({ assinatura: nome });
      await m.responder.executar(ctxJob(tenantA), resp?.payload);
      expect(m.enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', { conversaId: `conv-long-${i}`, texto: `*${nome}:*\nResposta` }, expect.anything());
    }
  });

  it('assinatura desligada, ou ligada com nome que fica vazio depois de limpo, não altera a mensagem enviada', async () => {
    for (const identidade of [{ nome: 'Beatriz', assinar: false }, { nome: '  **  ', assinar: true }]) {
      const m = montar();
      m.agentes.obterVersaoPublicada.mockResolvedValue(versao(tenantA, agenteA, versaoA, { identidade }));
      const e = evento(`m-${sufixo}-sig-${identidade.assinar}`, 'ref-a', 'conv-sem-sig');
      await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
      const [resp] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
      await m.responder.executar(ctxJob(tenantA), resp?.payload);
      expect(m.enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', { conversaId: 'conv-sem-sig', texto: 'Resposta' }, expect.anything());
    }
  });

  it('versão publicada com faixas de horário antigas atende 24 h: o motor roda e não há mensagem de fora do horário; áudio vira mensagem de problemas', async () => {
    const m = montar();
    // Domingo 03:00 em São Paulo, e a versão congelada só atendia dias úteis das 08h às 18h.
    m.agentes.obterVersaoPublicada.mockResolvedValue(versao(tenantA, agenteA, versaoA, { horariosLegados: { fuso: 'America/Sao_Paulo', faixas: [{ dia: 1, inicio: '08:00', fim: '18:00' }], mensagemFora: 'Fora do horário.' } }));
    const e = evento(`m-${sufixo}-9`, 'ref-a', 'conv-fora');
    await m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: '2026-12-13T06:00:00.000Z', canalTipo: 'simulado' });
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    const [r] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${e.agenteId}:simulado:${e.mensagem.id}`])).rows;
    expect(r?.payload).toMatchObject({ categoria: 'respondido', texto: 'Resposta' });
    expect(JSON.stringify(r?.payload)).not.toContain('Fora do horário');

    const m2 = montar();
    const audio = evento(`m-${sufixo}-10`, 'ref-a', 'conv-audio', 'audio', '');
    await m2.processar.executar(ctxJob(tenantA), { ...audio, recebidoEm: audio.recebidoEm.toISOString(), canalTipo: 'simulado' });
    expect(m2.execucao.executar).not.toHaveBeenCalled();
    const [a] = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${audio.agenteId}:simulado:${audio.mensagem.id}`])).rows;
    expect(a?.payload).toMatchObject({ categoria: 'nao_textual' });
  });

  it('duas mensagens da MESMA conversa não executam ao mesmo tempo e mantêm a ordem; conversas distintas rodam em paralelo', async () => {
    const m = montar();
    let ativos = 0;
    let maxMesma = 0;
    let primeiraSerieFeita = false;
    let iniciouOutra: () => void = () => undefined;
    const outraIniciou = new Promise<void>((ok) => {
      iniciouOutra = ok;
    });
    const ordem: string[] = [];
    m.execucao.executar.mockImplementation((async (_c: ContextoAcesso, ent: { mensagem: string; conversaId: string }) => {
      ordem.push(`ini:${ent.mensagem}`);
      if (ent.conversaId === 'conv-serie') {
        ativos++;
        maxMesma = Math.max(maxMesma, ativos);
      }
      if (ent.conversaId === 'conv-outra') iniciouOutra();
      // A primeira da série só termina depois que a OUTRA conversa começou (sinal, não tempo): prova o paralelismo
      // sem depender da velocidade da máquina. O limite de 10 s só evita travar o teste se o paralelismo quebrar.
      if (ent.conversaId === 'conv-serie' && !primeiraSerieFeita) {
        primeiraSerieFeita = true;
        await Promise.race([outraIniciou, new Promise((ok) => setTimeout(ok, 10_000))]);
      } else {
        await new Promise((ok) => setTimeout(ok, 40));
      }
      if (ent.conversaId === 'conv-serie') ativos--;
      ordem.push(`fim:${ent.mensagem}`);
      return saida();
    }) as never);
    const envia = (id: string, conv: string, texto: string) => {
      const e = evento(`m-${sufixo}-${id}`, 'ref-a', conv, 'texto', texto);
      return m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    };
    await Promise.all([envia('s1', 'conv-serie', 'um'), envia('s2', 'conv-serie', 'dois'), envia('s3', 'conv-serie', 'tres'), envia('o1', 'conv-outra', 'outra')]);
    expect(maxMesma).toBe(1);
    const dessaConversa = ordem.filter((x) => ['um', 'dois', 'tres'].some((t) => x.endsWith(t)));
    expect(dessaConversa).toEqual(['ini:um', 'fim:um', 'ini:dois', 'fim:dois', 'ini:tres', 'fim:tres']);
    // A outra conversa começou antes de a primeira terminar (paralelo).
    expect(ordem.indexOf('ini:outra')).toBeLessThan(ordem.indexOf('fim:um'));
  });

  it('dois PROCESSOS (duas travas independentes) não executam a mesma conversa ao mesmo tempo', async () => {
    const outraTrava = new TravaPostgres(carregarAmbiente());
    try {
      const a = montar();
      const b = montar();
      // Substitui a trava do segundo "processo" por uma instância independente (sem fila local compartilhada).
      (b.processar as unknown as { travas: TravaPostgres }).travas = outraTrava;
      let ativos = 0;
      let max = 0;
      const impl = (async () => {
        ativos++;
        max = Math.max(max, ativos);
        await new Promise((ok) => setTimeout(ok, 60));
        ativos--;
        return saida();
      }) as never;
      a.execucao.executar.mockImplementation(impl);
      b.execucao.executar.mockImplementation(impl);
      const envia = (m: ReturnType<typeof montar>, id: string) => {
        const e = evento(`m-${sufixo}-x${id}`, 'ref-a', 'conv-dois-processos', 'texto', `msg ${id}`);
        return m.processar.executar(ctxJob(tenantA), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
      };
      await Promise.all([envia(a, '1'), envia(b, '2'), envia(a, '3'), envia(b, '4')]);
      expect(max).toBe(1);
      expect(a.execucao.executar.mock.calls.length + b.execucao.executar.mock.calls.length).toBe(4);
    } finally {
      await outraTrava.onModuleDestroy();
    }
  });

  it('isolamento: o agente da empresa B não atende o canalRef da empresa A e o motor recebe sempre o tenant do job', async () => {
    const m = montar();
    const e = evento(`m-${sufixo}-11`, 'ref-a', 'conv-iso');
    // Job da empresa B com o canalRef de A: B não tem agente com essa referência.
    await m.processar.executar(ctxJob(tenantB), { ...e, recebidoEm: e.recebidoEm.toISOString(), canalTipo: 'simulado' });
    expect(m.execucao.executar).not.toHaveBeenCalled();
    const eb = evento(`m-${sufixo}-12`, 'ref-b', 'conv-iso');
    await m.processar.executar(ctxJob(tenantB), { ...eb, recebidoEm: eb.recebidoEm.toISOString(), canalTipo: 'simulado' });
    expect((m.execucao.executar.mock.calls[0] as unknown[] | undefined)?.[1]).toMatchObject({ tenantId: tenantB, agenteId: agenteB, snapshotId: versaoB });
    expect((await tipos(tenantA, JOB_RESPONDER_MENSAGEM)).some((l) => l.chave_idempotencia.endsWith(eb.mensagem.id))).toBe(false);
  });
});
