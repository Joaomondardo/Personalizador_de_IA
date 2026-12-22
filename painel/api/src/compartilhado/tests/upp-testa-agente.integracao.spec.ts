// DEV-361, entrega 6 (P3, P8 e P9, João, 21/12): a equipe Upp conversa com o agente de uma empresa no chat de teste, com cota própria de 200
// mensagens por dia. Os números dos cenários são os da seção 9 da especificação. `AppModule` inteiro, HTTP real, banco DESCARTÁVEL, duas empresas;
// MASTER e UPP são os de verdade (livro de concessões). Só o motor é falso: nenhuma chamada sai daqui.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, darAcessoDeEquipe, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { MOTOR_PORT, type MotorPort } from '../../modulos/execucao/application/ports/motor.port';
import type { EntradaExecucao, SaidaMotor } from '../../modulos/execucao/domain/execucao';
import { configBase } from '../../modulos/perfis/tests/fixtures';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { EnviarMensagemTesteUseCase } from '../../modulos/teste/application/use-cases/enviar-mensagem-teste.use-case';
import { ObterEstadoTesteUseCase } from '../../modulos/teste/application/use-cases/obter-estado-teste.use-case';
import { ReiniciarTesteUseCase } from '../../modulos/teste/application/use-cases/reiniciar-teste.use-case';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { carregarAmbiente } from '../infrastructure/ambiente';

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' },
] as const;
const PERGUNTA = 'Vocês entregam no sábado?';
const TRECHO = 'Entregamos aos sábados, das 8h às 12h.';
const NEGADO = { status: 403, codigo: 'ACESSO_NEGADO' };
/** Dia já encerrado em São Paulo, a qualquer hora em que o teste rode. */
const DIA = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);

type Json = any;
interface Empresa { id: string; gestor: string; agente: string }

let a: AppDescartavel;
let A: Empresa;
let B: Empresa;
let modeloGestor: string;
let motor: ReturnType<typeof vi.fn<(e: EntradaExecucao) => Promise<SaidaMotor>>>;

const saida = (mudar: Partial<SaidaMotor> = {}): SaidaMotor => ({
  status: 'ok',
  resposta: 'Entregamos, sim.',
  acoes: [],
  fontes: [{ tipo: 'faq', nome: 'Prazos', revisao: 1 }],
  consumo: { modelo: 'modelo-ficticio', tokensEntrada: 10, tokensSaida: 5, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 20 },
  codigoFalha: null,
  demonstracao: true,
  detalhes: { ferramentas: [{ nome: 'consultar_base', argumentos: {}, resultado: 'ok' }], trechos: [{ fonte: 'Prazos', texto: TRECHO }] },
  ...mudar,
});

async function ok(cookie: string, metodo: 'GET' | 'POST' | 'PATCH', caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });
const daUpp = (empresa: string, agente: string) => `/tenants/${empresa}/agents/${agente}/test`;
const abrir = (cookie: string | undefined, empresa: string, agente: string) => chamar(a, cookie, 'GET', daUpp(empresa, agente));
const enviar = (cookie: string | undefined, empresa: string, agente: string, corpo: unknown = { mensagem: PERGUNTA }) => chamar(a, cookie, 'POST', `${daUpp(empresa, agente)}/messages`, corpo);
const reiniciar = (cookie: string | undefined, empresa: string, agente: string) => chamar(a, cookie, 'POST', `${daUpp(empresa, agente)}/restart`);
const pelaEmpresa = (e: Empresa) => chamar(a, e.gestor, 'POST', `/agents/${e.agente}/test/messages`, { mensagem: PERGUNTA });

/** Mensagens já enviadas hoje, direto no banco, numa sessão de outra pessoa do mesmo lado. */
async function gastar(e: Empresa, quantas: number, pelaUpp: boolean): Promise<void> {
  const sessao = randomUUID();
  await a.dono.query('INSERT INTO test_sessions (id, agent_id, tenant_id, user_id, encerrada_em, da_upp) VALUES ($1, $2, $3, $4, now(), $5)', [sessao, e.agente, e.id, randomUUID(), pelaUpp]);
  await a.dono.query(`INSERT INTO test_messages (id, tenant_id, sessao_id, papel, texto) SELECT gen_random_uuid(), $1, $2, 'usuario', 'x' FROM generate_series(1, $3)`, [e.id, sessao, quantas]);
}
const mensagensGravadas = async () => (await a.dono.query<{ n: number }>('SELECT count(*)::int AS n FROM test_messages')).rows[0]!.n;
const iniciados = () => auditorias(a.dono, 'teste.iniciado');

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  await darAcessoDeEquipe(a, PESSOAS[0].pessoaId, PESSOAS[1]);
  const provedorId = randomUUID();
  await a.dono.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'Demonstração', 'demonstracao', true, $2::jsonb, now())`, [
    provedorId, JSON.stringify([{ id: 'demo', nome: 'Demonstração', raciocinio: false, esforcos: [], formatacao: true }]),
  ]);
  const c = configBase() as Json;
  const [idA, idB] = a.clientes as [string, string];
  const modeloCom = (nome: string, ativas: string[]) =>
    inserirPerfil(a.dono, { nome, tenantIds: [idA, idB], padroes: { ...c, habilidades: { ativas }, formatacao: { ...c.formatacao, modelo: 'demo' }, ia: { ...c.ia, provedorId, modelo: 'demo', esforco: null } } } as never);
  const modelo = await modeloCom('Atendimento', []);
  modeloGestor = await modeloCom('Gestor de Relatórios', ['ler_atividade_agentes']);
  const empresa = async (id: string, nome: string): Promise<Empresa> => {
    const gestor = cookieDeCliente(a, id, `Gestora de ${nome}`);
    return { id, gestor, agente: (await ok(gestor, 'POST', '/agents', { perfilId: modelo, nome: `Agente de ${nome}` })).id };
  };
  [A, B] = [await empresa(idA, 'A'), await empresa(idB, 'B')];
  motor = vi.fn(async () => saida());
  vi.spyOn(a.app.get<MotorPort>(MOTOR_PORT, { strict: false }), 'executar').mockImplementation(motor);
}, 240_000);
beforeEach(async () => {
  motor.mockReset();
  motor.mockImplementation(async () => saida());
  // Tabelas só de inserção; o dono limpa entre os testes, com os gatilhos desligados.
  await a.dono.query('SET session_replication_role = replica');
  await a.dono.query('DELETE FROM test_messages');
  await a.dono.query('DELETE FROM test_sessions');
  await a.dono.query('DELETE FROM execution_traces');
  await a.dono.query(`DELETE FROM audit_logs WHERE tipo = 'teste.iniciado'`);
  await a.dono.query('SET session_replication_role = origin');
});
afterAll(async () => {
  vi.restoreAllMocks();
  await a?.encerrar();
}, 90_000);

describe.each(PESSOAS)('$papel', ({ papel, pessoaId, nome }) => {
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
  });

  it('abre, conversa e reinicia: resposta na hora, com os trechos usados, e a conversa continua ao reabrir', async () => {
    expect((await abrir(upp, A.id, A.agente)).corpo).toMatchObject({ conversaId: null, mensagens: [], pendencias: [] });
    const r = await enviar(upp, A.id, A.agente);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ status: 'ok', mensagemUsuario: { texto: PERGUNTA }, mensagemAgente: { fontes: [{ trecho: TRECHO }], detalhes: { trechos: [{ texto: TRECHO }] } } });
    expect((r.corpo as Json).mensagemAgente.texto).toContain('Entregamos, sim.');
    expect(motor.mock.calls[0]![0]).toMatchObject({ tenantId: A.id, agenteId: A.agente, modo: 'teste' });
    const aberta = (await abrir(upp, A.id, A.agente)).corpo as Json;
    expect(aberta.conversaId).toBe(r.corpo.conversaId);
    expect(aberta.mensagens.map((m: Json) => m.papel)).toEqual(['usuario', 'agente']);
    expect(await reiniciar(upp, A.id, A.agente)).toMatchObject({ status: 200, corpo: { conversaId: null } });
    expect((await abrir(upp, A.id, A.agente)).corpo).toMatchObject({ conversaId: null, mensagens: [] });
  });

  it('cenário 14: conversas separadas; o cliente não vê a da Upp, não recebe trecho e não lê quem testou', async () => {
    const daEquipe = (await enviar(upp, A.id, A.agente)).corpo as Json;
    expect(await ok(A.gestor, 'GET', `/agents/${A.agente}/test`)).toMatchObject({ conversaId: null, mensagens: [] });
    // Nem pedindo a conversa da Upp pelo id: começa outra, e a da Upp fica como estava.
    const doCliente = await ok(A.gestor, 'POST', `/agents/${A.agente}/test/messages`, { mensagem: 'Oi', conversaId: daEquipe.conversaId });
    expect(doCliente.conversaId).not.toBe(daEquipe.conversaId);
    const autorId = (await iniciados())[0]!.autor_id as string;
    const lidas = JSON.stringify([doCliente, await ok(A.gestor, 'GET', `/agents/${A.agente}/test`), await ok(A.gestor, 'GET', `/agents/${A.agente}`)]);
    for (const segredo of [TRECHO, PERGUNTA, nome, pessoaId, autorId]) expect(lidas, segredo).not.toContain(segredo);
    const reaberta = (await abrir(upp, A.id, A.agente)).corpo as Json;
    expect(reaberta.conversaId).toBe(daEquipe.conversaId);
    expect(reaberta.mensagens).toHaveLength(2);
    // Reiniciar um lado não encerra o outro.
    await reiniciar(upp, A.id, A.agente);
    expect((await ok(A.gestor, 'GET', `/agents/${A.agente}/test`)).conversaId).toBe(doCliente.conversaId);
  });

  it('grava `teste.iniciado` uma vez por conversa, com a pessoa e sem o texto, e ele aparece no registro do agente; o cliente não gera linha', async () => {
    const { conversaId } = (await enviar(upp, A.id, A.agente)).corpo as Json;
    await enviar(upp, A.id, A.agente);
    await pelaEmpresa(A);
    const primeira = await iniciados();
    expect(primeira).toHaveLength(1);
    expect(primeira[0]).toMatchObject({ autor_nome: nome, papel, tenant_id: A.id, entidade: 'agent', entidade_id: A.agente, mudancas: { conversaId } });
    await reiniciar(upp, A.id, A.agente);
    await enviar(upp, A.id, A.agente);
    expect(await iniciados()).toHaveLength(2);
    expect(JSON.stringify(await iniciados())).not.toContain(PERGUNTA);
    const { itens } = await ok(upp, 'GET', `/tenants/${A.id}/agents/${A.agente}/registro`);
    expect(itens.slice(0, 2)).toMatchObject([1, 2].map(() => ({ tipo: 'teste.iniciado', acao: 'Iniciou uma conversa de teste', pessoa: nome, origem: 'UPP' })));
  });

  it('cenário 16: as 200 da Upp em A não gastam as do cliente nem as da Upp em B, e o contrário também vale', async () => {
    await gastar(A, 199, true);
    expect((await enviar(upp, A.id, A.agente)).status).toBe(200);
    motor.mockClear();
    const [antes, linhas] = [await mensagensGravadas(), (await iniciados()).length];
    await reiniciar(upp, A.id, A.agente);
    const cheia = await enviar(upp, A.id, A.agente);
    expect({ ...resumo(cheia), mensagem: cheia.corpo.mensagem, detalhes: cheia.corpo.detalhes }).toEqual({
      status: 429, codigo: 'COTA_TESTE_ATINGIDA', mensagem: 'A cota de 200 mensagens de teste da Upp nesta empresa acabou. Ela volta amanhã.', detalhes: { limiteDiario: 200 },
    });
    // Recusada: nada gravado, nem a conversa nova nem a linha do registro.
    expect(motor).not.toHaveBeenCalled();
    expect([await mensagensGravadas(), (await iniciados()).length]).toEqual([antes, linhas]);
    expect((await pelaEmpresa(A)).status).toBe(200);
    expect((await enviar(upp, B.id, B.agente)).status).toBe(200);

    await gastar(B, 200, false);
    const doCliente = await pelaEmpresa(B);
    expect({ ...resumo(doCliente), mensagem: doCliente.corpo.mensagem }).toEqual({
      status: 429, codigo: 'COTA_TESTE_ATINGIDA', mensagem: 'A cota diária de 200 mensagens de teste desta empresa acabou. Ela volta amanhã; fale com a Upp se precisar de mais.',
    });
    expect((await enviar(upp, B.id, B.agente)).status).toBe(200);
  });

  it('a cota do cliente mudada em `settings` não muda a da Upp', async () => {
    await a.dono.query(`INSERT INTO settings (chave, valor, atualizado_em) VALUES ('teste.cota_diaria_mensagens', '0', now())`);
    try {
      expect((await pelaEmpresa(A)).corpo).toMatchObject({ codigo: 'COTA_TESTE_ATINGIDA', detalhes: { limiteDiario: 0 } });
      expect((await enviar(upp, A.id, A.agente)).status).toBe(200);
    } finally {
      await a.dono.query(`DELETE FROM settings WHERE chave = 'teste.cota_diaria_mensagens'`);
    }
  });

  it('cenário 17: no Gestor de Relatórios de A, a Upp vê os números de A e nada de B', async () => {
    const gestorDeRelatorios = (await ok(A.gestor, 'POST', '/agents', { perfilId: modeloGestor, nome: `Gestor ${papel}` })).id;
    for (const [e, quantas] of [[A, 3], [B, 7]] as const) {
      await a.dono.query(
        `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome, criado_em)
         VALUES (gen_random_uuid(), $1, $2, 1, '{}', 'P', '{"habilidades":[]}', gen_random_uuid()::text, 'v1', $1, 'x', now() - interval '9 days') ON CONFLICT DO NOTHING`,
        [e.agente, e.id],
      );
      await a.dono.query(
        `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
         SELECT $1, $2, $2, 1, 'uppchannel', 'c' || n, 'm' || n, gen_random_uuid()::text, 'respondido', 'ok', 'cifrado', $4 FROM generate_series(1, $3) n`,
        [e.id, e.agente, quantas, `${DIA}T15:00:00Z`],
      );
    }
    // O motor falso faz o que o de verdade faz: pede a leitura ao gateway, com o snapshot do teste.
    motor.mockImplementation(async (e) => {
      const r = await fetch(`${a.base}/internal/acoes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carregarAmbiente().GATEWAY_TOKEN_SERVICO}`, 'X-Request-Id': randomUUID() },
        body: JSON.stringify({ tenant_id: e.tenantId, agente_id: e.agenteId, snapshot_id: e.snapshotId, modo: 'teste', conversa_id: e.conversaId, acao: 'ler_atividade_agentes', parametros: { inicio: DIA, fim: DIA } }),
      });
      return saida({ detalhes: { ferramentas: [{ nome: 'ler_atividade_agentes', argumentos: {}, resultado: await r.json() }], trechos: [] } });
    });
    const r = await enviar(upp, A.id, gestorDeRelatorios);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    const lido = JSON.stringify((r.corpo as Json).mensagemAgente.detalhes.ferramentas);
    expect(lido).toContain('"conversas_atendidas":3');
    expect(lido).toContain('Agente de A');
    expect(lido).not.toContain('Agente de B');
  });

  it('cenários 1 e 7: agente de B por A, empresa inexistente e a própria conta Upp dão 404; id e corpo inválidos são recusados; nada é gravado', async () => {
    for (const pedir of [abrir, enviar, reiniciar]) {
      expect(resumo(await pedir(upp, A.id, B.agente))).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
      for (const empresa of [randomUUID(), a.upp]) expect(resumo(await pedir(upp, empresa, A.agente))).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO' });
      expect(resumo(await pedir(upp, A.id, 'nao-e-uuid'))).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
      expect(resumo(await pedir(upp, 'nao-e-uuid', A.agente))).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    for (const corpo of [{}, { mensagem: ' ' }, { mensagem: 'a'.repeat(4001) }, { mensagem: PERGUNTA, tenantId: B.id }]) {
      expect(resumo(await enviar(upp, A.id, A.agente, corpo)), JSON.stringify(corpo).slice(0, 40)).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    expect(motor).not.toHaveBeenCalled();
    expect([await mensagensGravadas(), await iniciados()]).toEqual([0, []]);
  });

  it('cenário 8: caso de uso chamado sem fechar o contexto na empresa é recusado', async () => {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId: a.upp, papel, requestId: 'teste-global' });
    await expect(a.app.get(EnviarMensagemTesteUseCase).executar(ctx, A.agente, { mensagem: PERGUNTA })).rejects.toMatchObject(NEGADO);
    await expect(a.app.get(ObterEstadoTesteUseCase).executar(ctx, A.agente)).rejects.toMatchObject(NEGADO);
    await expect(a.app.get(ReiniciarTesteUseCase).executar(ctx, A.agente)).rejects.toMatchObject(NEGADO);
  });

  it('cenário 6: as rotas do cliente continuam fechadas para a Upp', async () => {
    expect(resumo(await chamar(a, upp, 'GET', `/agents/${A.agente}/test`))).toEqual(NEGADO);
    for (const fim of ['messages', 'restart']) expect(resumo(await chamar(a, upp, 'POST', `/agents/${A.agente}/test/${fim}`, { mensagem: PERGUNTA })), fim).toEqual(NEGADO);
  });
});

it('a cota é da equipe: o administrador e a pessoa da equipe dividem as 200 da empresa', async () => {
  await gastar(A, 199, true);
  const [master, equipe] = PESSOAS.map((p) => cookieDaPessoa(a, p.pessoaId)) as [string, string];
  expect((await enviar(master, A.id, A.agente)).status).toBe(200);
  expect(resumo(await enviar(equipe, A.id, A.agente))).toEqual({ status: 429, codigo: 'COTA_TESTE_ATINGIDA' });
});

it('cenários 4 e 5: conta Upp sem acesso, sessão restrita e gestor (de A e de B) recebem 403; sem sessão, 401', async () => {
  const cookies = { semAcesso: cookieDaPessoa(a, 'ninguem'), restrita: cookieRestrito(a), gestorA: A.gestor, gestorB: B.gestor };
  for (const pedir of [abrir, enviar, reiniciar]) {
    for (const [quem, cookie] of Object.entries(cookies)) expect(resumo(await pedir(cookie, A.id, A.agente)), quem).toEqual(NEGADO);
    expect((await pedir(undefined, A.id, A.agente)).status).toBe(401);
  }
  expect(motor).not.toHaveBeenCalled();
});

it('nada fica em cache', async () => {
  const r = await fetch(`${a.base}${daUpp(A.id, A.agente)}`, { headers: { cookie: cookieDaPessoa(a, PESSOAS[0].pessoaId) } });
  expect(r.headers.get('cache-control')).toBe('no-store');
});
