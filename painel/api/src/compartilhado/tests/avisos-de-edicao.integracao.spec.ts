// DEV-361, entrega 11 (seção 8.1): cliente e equipe Upp dividem o mesmo rascunho. O detalhe do agente diz de que lado veio a última alteração, sem
// nome de pessoa, e conta à Upp se publicar leva junto alteração do cliente. `AppModule` inteiro, HTTP real e banco DESCARTÁVEL.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, darAcessoDeEquipe, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { RevisaoFinalUseCase } from '../../modulos/agentes/application/use-cases/revisao-final.use-case';
import { HORARIO_DE_TESTE } from '../../modulos/agentes/tests/fixtures';
import { configBase } from '../../modulos/perfis/tests/fixtures';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { ContextoAcesso } from '../domain/contexto-acesso';

const MASTER = { pessoaId: 'pessoa-3307', nome: 'Marina Fictícia Azevedo' };
const EQUIPE = { pessoaId: 'pessoa-8812', nome: 'Ubiratan Fictício Moraes' };
const GESTORA = 'Gestora Fictícia Prado';
type Json = any;

let a: AppDescartavel;
let empresa: string;
let gestora: string;
let modelo: string;
let agente: string;

async function ok(cookie: string, metodo: Parameters<typeof chamar>[2], caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: MASTER.pessoaId, rotulo: MASTER.nome }], quantidadeDeClientes: 1 });
  empresa = a.clientes[0]!;
  gestora = cookieDeCliente(a, empresa, GESTORA);
  await darAcessoDeEquipe(a, MASTER.pessoaId, EQUIPE);
  const provedorId = randomUUID();
  await a.dono.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'Demonstração', 'demonstracao', true, $2::jsonb, now())`, [
    provedorId, JSON.stringify([{ id: 'demo', nome: 'Demonstração', raciocinio: false, esforcos: [], formatacao: true }]),
  ]);
  const c = configBase() as Json;
  modelo = await inserirPerfil(a.dono, {
    nome: 'Modelo de teste', todasEmpresas: true,
    padroes: { ...c, habilidades: { ativas: [] }, formatacao: { ...c.formatacao, modelo: 'demo' }, ia: { ...c.ia, provedorId, modelo: 'demo', esforco: null } },
  });
  const dados = await ok(gestora, 'GET', '/tenants/atual/empresa');
  await ok(gestora, 'PATCH', '/tenants/atual/empresa', { revisaoBase: dados.rascunho.revisao, razaoSocial: 'Empresa A Ltda', nomeFantasia: 'Empresa A', cnpj: '11222333000181' });
  await ok(gestora, 'POST', '/tenants/atual/empresa/publish', { nota: 'Preparo do teste' });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);
beforeEach(async () => {
  agente = (await ok(gestora, 'POST', '/agents', { perfilId: modelo, nome: `Ana ${randomUUID().slice(0, 6)}` })).id;
});

describe.each([['MASTER', MASTER], ['UPP', EQUIPE]] as const)('%s', (papel, pessoa) => {
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoa.pessoaId);
  });
  const lado = (quem: 'cliente' | 'upp') => (quem === 'cliente' ? { cookie: gestora, url: `/agents/${agente}` } : { cookie: upp, url: `/tenants/${empresa}/agents/${agente}` });
  const ler = (quem: 'cliente' | 'upp' = 'upp') => ok(lado(quem).cookie, 'GET', lado(quem).url);
  async function salvar(quem: 'cliente' | 'upp', saudacao: string) {
    const { cookie, url } = lado(quem);
    await ok(cookie, 'PATCH', `${url}/draft`, { patch: { 'identidade.saudacao': saudacao, 'horarios.faixas': HORARIO_DE_TESTE.faixas }, revisaoBase: (await ler()).revisaoRascunho });
  }
  async function publicar(quem: 'cliente' | 'upp') {
    const { cookie, url } = lado(quem);
    await ok(cookie, 'POST', `${url}/publish`, { nota: 'Nota', revisaoBase: (await ler()).revisaoRascunho });
  }
  async function restaurar(quem: 'cliente' | 'upp', versao: number) {
    const { cookie, url } = lado(quem);
    return ok(cookie, 'POST', `${url}/versions/${versao}/restore`, { confirmar: true, revisaoBase: (await ler()).revisaoRascunho });
  }
  /** O detalhe e a revisão final (a que o modal de publicar relê ao abrir) têm de dizer o mesmo. A revisão ainda não tem rota da Upp: caso de uso direto. */
  async function aviso(): Promise<boolean | undefined> {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: pessoa.nome, tenantId: a.upp, papel, requestId: 'teste-avisos' }).paraTenant(empresa);
    const revisao = await a.app.get(RevisaoFinalUseCase).executar(ctx, agente);
    const doDetalhe = (await ler()).alteracoesDoClienteNaoPublicadas;
    expect(revisao.alteracoesDoClienteNaoPublicadas, 'revisão final').toBe(doDetalhe);
    return doDetalhe;
  }

  it('a última alteração traz o lado e a hora da última revisão, igual para os dois, sem nome nem id de ninguém', async () => {
    const conferir = async (origem: string) => {
      const { rows } = await a.dono.query<{ criado_em: Date }>('SELECT criado_em FROM draft_revisions WHERE agent_id = $1 ORDER BY criado_em DESC LIMIT 1', [agente]);
      for (const quem of ['cliente', 'upp'] as const) {
        const detalhe = await ler(quem);
        expect(detalhe.ultimaAlteracao, quem).toEqual({ origem, em: rows[0]!.criado_em.toISOString() });
        for (const nome of [pessoa.nome, pessoa.pessoaId, GESTORA]) expect(JSON.stringify(detalhe), quem).not.toContain(nome);
      }
    };
    await conferir('CLIENTE');
    await salvar('upp', 'Oi! Aqui é a Upp.');
    await conferir('EQUIPE_UPP');
    await salvar('cliente', 'Oi! Aqui é a loja.');
    await conferir('CLIENTE');
  });

  it('avisa a Upp enquanto há alteração do cliente fora do ar, mesmo que a Upp tenha mexido por último; não impede publicar', async () => {
    expect(await aviso(), 'criado pelo cliente e nunca publicado').toBe(true);
    await salvar('upp', 'Oi! Versão um.');
    expect(await aviso()).toBe(true);
    await publicar('upp');
    expect(await aviso(), 'tudo no ar').toBe(false);
    await salvar('upp', 'Oi! Só a Upp mexeu.');
    expect(await aviso(), 'só a Upp mexeu').toBe(false);
    await salvar('cliente', 'Oi! O cliente mexeu.');
    await salvar('upp', 'Oi! E a Upp de novo.');
    expect(await aviso()).toBe(true);
    await publicar('upp');
    expect(await aviso()).toBe(false);
  });

  it('o cliente desfez o que mudou: o rascunho é igual ao publicado e não há o que avisar', async () => {
    await salvar('cliente', 'Oi! Versão um.');
    await publicar('cliente');
    await salvar('cliente', 'Oi! Mudei de ideia.');
    expect(await aviso()).toBe(true);
    await salvar('cliente', 'Oi! Versão um.');
    expect(await aviso()).toBe(false);
  });

  it('restaurar uma versão pela Upp troca o rascunho inteiro e tira o aviso; pelo cliente, é alteração dele', async () => {
    await salvar('cliente', 'Oi! Versão um.');
    await publicar('cliente');
    await salvar('cliente', 'Oi! Versão dois.');
    await publicar('cliente');
    await salvar('cliente', 'Oi! Pela metade.');
    expect(await restaurar('upp', 1)).toMatchObject({ alteracoesPendentes: true, ultimaAlteracao: { origem: 'EQUIPE_UPP' }, alteracoesDoClienteNaoPublicadas: false });
    await restaurar('cliente', 1);
    expect(await aviso()).toBe(true);
  });

  it('agente criado pela própria Upp: sem aviso', async () => {
    agente = (await ok(upp, 'POST', `/tenants/${empresa}/agents`, { perfilId: modelo, nome: `Bia ${randomUUID().slice(0, 6)}` })).id;
    expect(await ler()).toMatchObject({ ultimaAlteracao: { origem: 'EQUIPE_UPP' }, alteracoesDoClienteNaoPublicadas: false });
  });

  it('o aviso é só da Upp: o detalhe e a revisão final do cliente não trazem o campo', async () => {
    expect(await ok(gestora, 'GET', `/agents/${agente}/review`)).not.toHaveProperty('alteracoesDoClienteNaoPublicadas');
    expect(await ler('cliente')).not.toHaveProperty('alteracoesDoClienteNaoPublicadas');
  });
});
