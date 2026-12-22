// DEV-361, entrega 6 (P11, João, 21/12): a equipe Upp usa o "Testar base" de uma empresa, com cota própria de 100 perguntas por dia e com a
// chave da Upp. Os números dos cenários são os da seção 9 da especificação. `AppModule` inteiro, HTTP real, banco DESCARTÁVEL, duas empresas;
// MASTER e UPP são os de verdade (livro de concessões). Só o motor é falso: nenhuma chamada sai daqui.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { MOTOR_PORT, type MotorPort } from '../../modulos/execucao/application/ports/motor.port';
import type { EntradaConsultaBase, SaidaMotorConsultaBase } from '../../modulos/execucao/domain/consulta-base';
import { ObterEstadoTesteBaseUseCase } from '../../modulos/teste/application/use-cases/obter-estado-teste-base.use-case';
import { TestarBaseUseCase } from '../../modulos/teste/application/use-cases/testar-base.use-case';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { CifraCredenciais } from '../infrastructure/cifra';

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' },
] as const;
const PERGUNTA = 'Qual o prazo de entrega?';
const NEGADO = { status: 403, codigo: 'ACESSO_NEGADO' };

type Json = any;

let a: AppDescartavel;
let A: { id: string; gestor: string; base: string };
let B: { id: string; gestor: string; base: string };
let provedor: { upp: string; deA: string };
let motor: ReturnType<typeof vi.fn<(e: EntradaConsultaBase) => Promise<SaidaMotorConsultaBase>>>;

const saida = (): SaidaMotorConsultaBase => ({
  status: 'ok',
  encontrou: true,
  resposta: 'Dois dias úteis.',
  trechos: [{ itemId: null, tipo: 'faq', nome: 'Prazos', texto: 'Entregamos em dois dias úteis.', similaridade: 0.8, faixa: 'alta', usado: true }],
  modeloEmbedding: 'demo-hash-v1',
  consumo: { modelo: 'modelo-ficticio', tokensEntrada: 10, tokensSaida: 5, chamadasModelo: 1, duracaoMs: 20 },
  codigoFalha: null,
  demonstracao: false,
});

async function ok(cookie: string, metodo: 'GET' | 'POST', caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });
const daUpp = (empresa: string, base: string) => `/tenants/${empresa}/knowledge-bases/${base}/test`;
const abrir = (cookie: string, empresa: string, base: string) => chamar(a, cookie, 'GET', daUpp(empresa, base));
const perguntar = (cookie: string, empresa: string, base: string, corpo: unknown = { pergunta: PERGUNTA }) => chamar(a, cookie, 'POST', `${daUpp(empresa, base)}/questions`, corpo);

async function semear(id: string, nome: string) {
  const gestor = cookieDeCliente(a, id, nome);
  const base = await ok(gestor, 'POST', '/knowledge-bases', { nome: 'Prazos', tipo: 'FAQ' });
  const faq = await ok(gestor, 'POST', `/knowledge-bases/${base.id}/items/faq`, { pergunta: PERGUNTA, resposta: 'Dois dias úteis.' });
  // O worker está desligado: o item é dado como lido direto no banco.
  await a.dono.query(`UPDATE knowledge_items SET status = 'PRONTO' WHERE id = $1`, [faq.item.id]);
  return { id, gestor, base: base.id as string };
}
/** Perguntas já feitas hoje, direto no consumo. */
const gastar = (empresa: string, quantas: number, pelaUpp: boolean) =>
  a.dono.query(
    `INSERT INTO token_audits (id, tenant_id, modo, modelo, tokens_entrada, tokens_saida, chamadas_modelo, duracao_ms, status, origem, da_upp)
     SELECT gen_random_uuid(), $1, 'TESTE', 'm', 1, 1, 1, 1, 'ok', 'teste_base', $3 FROM generate_series(1, $2)`,
    [empresa, quantas, pelaUpp],
  );
const consumo = async (empresa: string) =>
  (await a.dono.query<Json>('SELECT origem, base_id, da_upp FROM token_audits WHERE tenant_id = $1', [empresa])).rows;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  const dada = await chamar(a, cookieDaPessoa(a, PESSOAS[0].pessoaId), 'POST', '/upp-admins/team', { pessoaId: PESSOAS[1].pessoaId, pessoaRotulo: PESSOAS[1].nome, motivo: 'motivo de teste' });
  expect(dada.status).toBe(201);
  A = await semear(a.clientes[0] as string, 'Gestora de A');
  B = await semear(a.clientes[1] as string, 'Gestora de B');
  const cifra = a.app.get(CifraCredenciais);
  const criarProvedor = async (tenantId: string | null, nome: string) => {
    const id = randomUUID();
    await a.dono.query(
      `INSERT INTO providers (id, tenant_id, nome, tipo, credencial_cifrada, credencial_final, modelos, atualizado_em) VALUES ($1, $2, $3, 'openai', $4, 'zzzz', $5, now())`,
      [id, tenantId, nome, cifra.cifrar(`sk-ficticia-${id}`), JSON.stringify([{ id: 'modelo-ficticio', nome: 'Modelo fictício', raciocinio: false, esforcos: [], oferecer: true }])],
    );
    return id;
  };
  provedor = { upp: await criarProvedor(null, 'OpenAI da Upp'), deA: await criarProvedor(A.id, 'OpenAI da empresa A') };
  motor = vi.fn(async () => saida());
  vi.spyOn(a.app.get<MotorPort>(MOTOR_PORT, { strict: false }), 'consultarBase').mockImplementation(motor);
}, 240_000);
beforeEach(async () => {
  motor.mockClear();
  // A tabela só aceita inserção; o dono limpa entre os testes, com os gatilhos desligados.
  await a.dono.query('SET session_replication_role = replica');
  await a.dono.query('DELETE FROM token_audits');
  await a.dono.query('SET session_replication_role = origin');
});
afterAll(async () => {
  vi.restoreAllMocks();
  await a?.encerrar();
}, 90_000);

describe.each(PESSOAS)('$papel', ({ papel, pessoaId, nome }) => {
  // Uma sessão por pessoa; o limite de 10 perguntas por minuto é por pessoa e empresa, e nenhum teste chega perto dele.
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
  });

  it('abre o teste e pergunta: resposta e trechos, consumo da empresa marcado como da Upp e registro com a pessoa, sem o texto', async () => {
    expect((await abrir(upp, A.id, A.base)).corpo).toEqual({
      disponivel: true, motivo: null, arquivada: false, itens: { prontos: 1, processando: 0, comErro: 0 }, provedor: { nome: 'OpenAI da Upp', modelo: 'modelo-ficticio' }, limiteDiario: 100, restanteHoje: 100,
    });
    const r = await perguntar(upp, A.id, A.base);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ encontrou: true, resposta: 'Dois dias úteis.', trechos: [{ nome: 'Prazos', usado: true }], restanteHoje: 99 });
    expect(await consumo(A.id)).toEqual([{ origem: 'teste_base', base_id: A.base, da_upp: true }]);
    const registro = (await auditorias(a.dono, 'base.testada')).filter((l) => l.papel === papel);
    expect(registro).toHaveLength(1);
    expect(registro[0]).toMatchObject({ autor_nome: nome, tenant_id: A.id, entidade_id: A.base });
    expect(JSON.stringify(registro)).not.toContain(PERGUNTA);
  });

  it('usa sempre a chave da Upp, mesmo na empresa que tem a própria; o gestor continua com a da empresa', async () => {
    await perguntar(upp, A.id, A.base);
    await ok(A.gestor, 'POST', `/knowledge-bases/${A.base}/test/questions`, { pergunta: PERGUNTA });
    expect(motor.mock.calls.map(([e]) => [e.tenantId, e.provedorId])).toEqual([[A.id, provedor.upp], [A.id, provedor.deA]]);
  });

  it('cenário 16: as 100 perguntas da Upp em A não gastam as do cliente nem as da Upp em B, e o contrário também vale', async () => {
    await gastar(A.id, 99, true);
    expect((await perguntar(upp, A.id, A.base)).corpo).toMatchObject({ restanteHoje: 0 });
    motor.mockClear();
    const cheia = await perguntar(upp, A.id, A.base);
    expect({ ...resumo(cheia), mensagem: cheia.corpo.mensagem, detalhes: cheia.corpo.detalhes }).toEqual({
      status: 429, codigo: 'COTA_TESTE_BASE_ATINGIDA', mensagem: 'A cota de 100 perguntas de teste de base da Upp nesta empresa acabou. Ela volta amanhã.', detalhes: { limiteDiario: 100, restanteHoje: 0 },
    });
    expect(motor).not.toHaveBeenCalled();
    expect((await abrir(upp, A.id, A.base)).corpo).toMatchObject({ limiteDiario: 100, restanteHoje: 0 });
    expect(await ok(A.gestor, 'GET', `/knowledge-bases/${A.base}/test`)).toMatchObject({ restanteHoje: 100 });
    expect((await abrir(upp, B.id, B.base)).corpo).toMatchObject({ restanteHoje: 100 });

    await gastar(B.id, 100, false);
    const doCliente = await chamar(a, B.gestor, 'POST', `/knowledge-bases/${B.base}/test/questions`, { pergunta: PERGUNTA });
    expect({ ...resumo(doCliente), mensagem: doCliente.corpo.mensagem }).toEqual({
      status: 429, codigo: 'COTA_TESTE_BASE_ATINGIDA', mensagem: 'A cota diária de 100 perguntas de teste de base desta empresa acabou. Ela volta amanhã; fale com a Upp se precisar de mais.',
    });
    expect((await perguntar(upp, B.id, B.base)).status).toBe(200);
  });

  it('a cota do cliente mudada em `settings` não muda a da Upp', async () => {
    await a.dono.query(`INSERT INTO settings (chave, valor, atualizado_em) VALUES ('teste.cota_diaria_perguntas_base', '3', now())`);
    try {
      expect(await ok(A.gestor, 'GET', `/knowledge-bases/${A.base}/test`)).toMatchObject({ limiteDiario: 3 });
      expect((await abrir(upp, A.id, A.base)).corpo).toMatchObject({ limiteDiario: 100 });
    } finally {
      await a.dono.query(`DELETE FROM settings WHERE chave = 'teste.cota_diaria_perguntas_base'`);
    }
  });

  it('com a chave da Upp desligada, a da empresa não entra no lugar: em demonstração, responde o provedor de demonstração', async () => {
    await a.dono.query('UPDATE providers SET ativo = false WHERE id = $1', [provedor.upp]);
    try {
      expect((await perguntar(upp, A.id, A.base)).status).toBe(200);
      expect(motor.mock.calls.map(([e]) => [e.provedorId, e.provedorTipo])).toEqual([[null, 'demonstracao']]);
    } finally {
      await a.dono.query('UPDATE providers SET ativo = true WHERE id = $1', [provedor.upp]);
    }
  });

  it('cenários 1 e 7: base de B por A, empresa inexistente e a própria conta Upp dão 404; ids e corpo inválidos são recusados; nada é gasto', async () => {
    for (const pedir of [abrir, perguntar]) {
      expect(resumo(await pedir(upp, A.id, B.base))).toEqual({ status: 404, codigo: 'BASE_NAO_ENCONTRADA' });
      for (const empresa of [randomUUID(), a.upp]) expect(resumo(await pedir(upp, empresa, A.base))).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO' });
      expect((await pedir(upp, A.id, 'nao-e-uuid')).status).toBe(404);
      expect(resumo(await pedir(upp, 'nao-e-uuid', A.base))).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    for (const corpo of [{}, { pergunta: ' ' }, { pergunta: 'a'.repeat(501) }, { pergunta: PERGUNTA, tenantId: B.id }]) {
      expect(resumo(await perguntar(upp, A.id, A.base, corpo)), JSON.stringify(corpo).slice(0, 40)).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    expect(motor).not.toHaveBeenCalled();
    expect([...(await consumo(A.id)), ...(await consumo(B.id)), ...(await consumo(a.upp))]).toEqual([]);
  });

  it('cenário 8: caso de uso chamado sem fechar o contexto na empresa é recusado', async () => {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nome, tenantId: a.upp, papel, requestId: 'teste-global' });
    await expect(a.app.get(TestarBaseUseCase).executar(ctx, A.base, PERGUNTA)).rejects.toMatchObject(NEGADO);
    await expect(a.app.get(ObterEstadoTesteBaseUseCase).executar(ctx, A.base)).rejects.toMatchObject(NEGADO);
    expect(motor).not.toHaveBeenCalled();
  });

  it('cenário 6: a rota do cliente continua fechada para a Upp', async () => {
    expect(resumo(await chamar(a, upp, 'GET', `/knowledge-bases/${A.base}/test`))).toEqual(NEGADO);
    expect(resumo(await chamar(a, upp, 'POST', `/knowledge-bases/${A.base}/test/questions`, { pergunta: PERGUNTA }))).toEqual(NEGADO);
  });
});

it('cenários 4 e 5: conta Upp sem acesso, sessão restrita e gestor (de A e de B) recebem 403; sem sessão, 401', async () => {
  const cookies = { semAcesso: cookieDaPessoa(a, 'ninguem'), restrita: cookieRestrito(a), gestorA: A.gestor, gestorB: B.gestor };
  for (const [quem, cookie] of Object.entries(cookies)) {
    expect(resumo(await abrir(cookie, A.id, A.base)), quem).toEqual(NEGADO);
    expect(resumo(await perguntar(cookie, A.id, A.base)), quem).toEqual(NEGADO);
  }
  expect((await chamar(a, undefined, 'GET', daUpp(A.id, A.base))).status).toBe(401);
  expect(motor).not.toHaveBeenCalled();
});

it('nada fica em cache', async () => {
  const r = await fetch(`${a.base}${daUpp(A.id, A.base)}`, { headers: { cookie: cookieDaPessoa(a, PESSOAS[0].pessoaId) } });
  expect(r.headers.get('cache-control')).toBe('no-store');
});
