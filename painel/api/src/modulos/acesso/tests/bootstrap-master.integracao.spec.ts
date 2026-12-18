// `implantacao/bootstrap-master.sql` e `implantacao/quebra-de-vidro-master.sql` (ADR sessao-administrativa-e-papel-master §7; I5, I9; SEC-12).
// Roda o `psql` do contêiner do banco de desenvolvimento, mas SÓ contra bancos DESCARTÁVEIS criados para o teste (ver banco-descartavel.ts).
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type BancoTeste, CHAVE_TRAVA, FabricaDeBancos, conectar, esperarEsperandoTrava } from './banco-descartavel';

const raiz = join(__dirname, '..', '..', '..', '..', '..', '..');
const BOOTSTRAP = readFileSync(join(raiz, 'implantacao', 'bootstrap-master.sql'), 'utf8');
const VIDRO = readFileSync(join(raiz, 'implantacao', 'quebra-de-vidro-master.sql'), 'utf8');
const CONTEINER = process.env.TESTE_CONTEINER_BANCO ?? 'personalizador-v2-banco';

/**
 * O `psql` roda DENTRO do contêiner, fora do alcance da trava de banco de teste (que confere as URLs). Por isso o contêiner precisa ser o
 * MESMO servidor que a trava aprovou: tem de publicar a porta de `DATABASE_URL_DONO`. Contêiner de outro banco é recusado antes de qualquer `psql`.
 */
function exigirConteinerDoBancoDeTeste(): void {
  const porta = new URL(process.env.DATABASE_URL_DONO ?? '').port;
  const r = spawnSync('docker', ['port', CONTEINER, '5432/tcp'], { encoding: 'utf8' });
  expect(r.status, 'contêiner do banco de desenvolvimento precisa estar no ar').toBe(0);
  const publicadas = (r.stdout ?? '').split(/\r?\n/).map((l) => l.trim().split(':').pop() ?? '').filter((p) => p !== '');
  expect(publicadas, 'o contêiner informado não publica a porta do banco de teste: não é o banco de desenvolvimento desta versão').toContain(porta);
}

interface Saida { status: number | null; out: string }

function psqlAsync(b: BancoTeste, script: string, vars: Record<string, string>, { semUm = false } = {}): Promise<Saida> {
  const args = ['exec', '-i', CONTEINER, 'psql', '-U', 'upp_dono', '-d', b.nome, ...(semUm ? [] : ['-1']), '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  args.push('-f', '-');
  return new Promise((resolve) => {
    const p = spawn('docker', args);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (status) => resolve({ status, out }));
    p.stdin.end(script);
  });
}
function psql(b: BancoTeste, script: string, vars: Record<string, string>, { semUm = false }: { semUm?: boolean } = {}): Saida {
  const args = ['exec', '-i', CONTEINER, 'psql', '-U', 'upp_dono', '-d', b.nome, ...(semUm ? [] : ['-1']), '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  args.push('-f', '-');
  const r = spawnSync('docker', args, { input: script, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

const fabrica = new FabricaDeBancos();
let b: BancoTeste;
let dono: pg.Client;
const PESSOA = 'pessoa-bootstrap-teste';
const VARS = { pessoa_id: PESSOA, pessoa_rotulo: 'Pessoa de Teste', responsavel: 'Operador de Teste', motivo: 'primeiro administrador de teste' };
const n = async (tabela: string) => (await dono.query(`SELECT count(*)::int n FROM ${tabela}`)).rows[0].n as number;

beforeAll(async () => {
  exigirConteinerDoBancoDeTeste();
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});
beforeEach(async () => {
  await dono?.end().catch(() => undefined);
  b = await fabrica.limpo(b);
  dono = await conectar(b.urlDono);
  await dono.query(`INSERT INTO tenants (id, company, nome, master, atualizado_em) VALUES (gen_random_uuid(), 'upp-teste', 'Upp Teste', true, now())`);
});

describe('I5: bootstrap-master.sql', () => {
  it('ensaio (padrão) não grava nada', async () => {
    const r = psql(b, BOOTSTRAP, VARS);
    expect(r.status).toBe(0);
    expect(r.out).toContain('ENSAIO: nada gravado');
    expect(await n('upp_role_grants')).toBe(0);
    expect(await n('audit_logs')).toBe(0);
  });

  it('aplicar=sim grava uma linha no livro e uma em audit_logs, sem imprimir a pessoa_id; a segunda execução aborta', async () => {
    const r = psql(b, BOOTSTRAP, { ...VARS, aplicar: 'sim' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('APLICADO');
    expect(r.out).not.toContain(PESSOA);
    const l = (await dono.query('SELECT pessoa_id, acao, papel, responsavel, responsavel_id, responsavel_pessoa_id FROM upp_role_grants')).rows;
    expect(l).toEqual([{ pessoa_id: PESSOA, acao: 'CONCEDER', papel: 'MASTER', responsavel: 'operador: Operador de Teste', responsavel_id: null, responsavel_pessoa_id: null }]);
    const a = (await dono.query('SELECT tipo, papel, entidade, mudancas FROM audit_logs')).rows;
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ tipo: 'acesso.master_concedido', papel: 'SISTEMA', entidade: 'administrador_upp' });
    expect(a[0].mudancas).toMatchObject({ antes: { papel: null }, depois: { papel: 'MASTER' }, resultado: 'sucesso', origem: 'bootstrap' });
    const outra = psql(b, BOOTSTRAP, { ...VARS, pessoa_id: 'outra-pessoa-teste', aplicar: 'sim' });
    expect(outra.status).not.toBe(0);
    expect(outra.out).toMatch(/Já existe MASTER vigente/);
    expect(outra.out).not.toContain('outra-pessoa-teste');
    expect(await n('upp_role_grants')).toBe(1);
  });

  it('aborta sem gravar: prefixo reservado em qualquer caixa, formato inválido, linha reservada no livro, fora de -1, sem variável', async () => {
    for (const p of ['demo-x', 'DEMO-x', 'Aceite-x', 'e2e-Y']) {
      const r = psql(b, BOOTSTRAP, { ...VARS, pessoa_id: p, aplicar: 'sim' });
      expect(r.status, p).not.toBe(0);
      expect(r.out).toMatch(/prefixo reservado/);
      expect(r.out).not.toContain(p);
    }
    for (const p of ['com espaco', 'a|b', 'josé', 'x'.repeat(65)]) {
      const r = psql(b, BOOTSTRAP, { ...VARS, pessoa_id: p, aplicar: 'sim' });
      expect(r.status, p).not.toBe(0);
      expect(r.out).toMatch(/fora do formato/);
    }
    const sem1 = psql(b, BOOTSTRAP, { ...VARS, aplicar: 'sim' }, { semUm: true });
    expect(sem1.status).not.toBe(0);
    expect(sem1.out).toMatch(/Rode com psql -1/);
    for (const falta of Object.keys(VARS)) {
      const v: Record<string, string> = { ...VARS, aplicar: 'sim' };
      delete v[falta];
      const r = psql(b, BOOTSTRAP, v);
      expect(r.status, falta).not.toBe(0);
      expect(r.out).toContain(`-v ${falta}=`);
    }
    expect(await n('upp_role_grants')).toBe(0);
    // livro com linha de prefixo reservado (inserida como dono, livro vazio)
    await dono.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo) VALUES ('demo-upp','R','CONCEDER','MASTER','Operador','motivo ok')");
    const r = psql(b, BOOTSTRAP, { ...VARS, aplicar: 'sim' });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/linha de pessoa fictícia/);
    expect(await n('upp_role_grants')).toBe(1);
  });

  it('rótulo curto (2 caracteres, ou 3 só com espaços) e caracteres invisíveis/bidirecionais em rótulo ou motivo abortam sem gravar (SEC-B1/B8)', async () => {
    const ruins: Array<[string, Record<string, string>]> = [
      ['rótulo de 2 caracteres', { pessoa_rotulo: 'Ab' }],
      ['rótulo de 1 caractere útil entre espaços', { pessoa_rotulo: '  A  ' }],
      ['rótulo com RLO', { pessoa_rotulo: 'Ana \u202Eoãn' }],
      ['rótulo com espaço de largura zero', { pessoa_rotulo: 'An\u200Ba Silva' }],
      ['motivo com isolado bidirecional', { motivo: 'motivo \u2066oculto\u2069 ok' }],
      ['motivo com BOM', { motivo: 'motivo\uFEFF ok' }],
    ];
    for (const [rotulo, v] of ruins) {
      const r = psql(b, BOOTSTRAP, { ...VARS, ...v, aplicar: 'sim' });
      expect(r.status, rotulo).not.toBe(0);
      expect(r.out, rotulo).toMatch(/fora das regras/);
    }
    expect(await n('upp_role_grants')).toBe(0);
    const ok = psql(b, BOOTSTRAP, { ...VARS, pessoa_rotulo: 'Ana', aplicar: 'sim' });
    expect(ok.status, ok.out).toBe(0);
  });

  it('SEC-B10: rótulo que começa por "operador:" ou "quebra de vidro:" (espaços e caixa variados, invisíveis no meio) aborta sem gravar', async () => {
    for (const rotulo of ['operador: Ana', 'Operador:Ana', '  OPERADOR: x', 'quebra de vidro: Ana', ' Quebra  de  Vidro: Ana', 'QUEBRADEVIDRO:Ana', '\u00a0operador: Ana']) {
      const r = psql(b, BOOTSTRAP, { ...VARS, pessoa_rotulo: rotulo, aplicar: 'sim' });
      expect(r.status, rotulo).not.toBe(0);
      expect(r.out, rotulo).toMatch(/fora das regras/);
    }
    expect(await n('upp_role_grants')).toBe(0);
    expect(await n('audit_logs')).toBe(0);
    // "operador" sem os dois-pontos é um nome comum
    expect(psql(b, BOOTSTRAP, { ...VARS, pessoa_rotulo: 'Operador Silva', aplicar: 'sim' }).status).toBe(0);
  });

  it('aborta quando a 0047 não está aplicada', async () => {
    const vazio = await fabrica.vazio();
    const r = psql(vazio, BOOTSTRAP, { ...VARS, aplicar: 'sim' });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/0047 não está aplicada/);
  });

  it('valor com aspas, ponto e vírgula, dois-pontos e $$ não injeta SQL (SEC-12)', async () => {
    const rotulo = `x'; DROP TABLE tenants; -- :pessoa_id $$ "q" :'a'`;
    const r = psql(b, BOOTSTRAP, { ...VARS, pessoa_rotulo: rotulo.slice(0, 70), responsavel: `Op'erador "x" :motivo`, motivo: `m'; DELETE FROM audit_logs; -- $$ :foo`, aplicar: 'sim' });
    expect(r.status, r.out).toBe(0);
    expect((await dono.query('SELECT pessoa_rotulo, motivo FROM upp_role_grants')).rows[0]).toEqual({ pessoa_rotulo: rotulo.slice(0, 70), motivo: `m'; DELETE FROM audit_logs; -- $$ :foo` });
    expect(await n('tenants')).toBe(1);
    expect(await n('audit_logs')).toBe(1);
  });

  it('I9: dois bootstraps simultâneos pelo script: um aceito, o outro recusado pelo gatilho (RESPONSAVEL_NAO_MASTER)', async () => {
    const trava = await conectar(b.urlDono);
    const obs = await conectar(b.urlDono);
    try {
      await trava.query('BEGIN');
      await trava.query(`SELECT ${CHAVE_TRAVA}`);
      const p1 = psqlAsync(b, BOOTSTRAP, { ...VARS, pessoa_id: 'pessoa-um', aplicar: 'sim' });
      const p2 = psqlAsync(b, BOOTSTRAP, { ...VARS, pessoa_id: 'pessoa-dois', aplicar: 'sim' });
      await esperarEsperandoTrava(obs, b.nome, 2, 30000); // os dois passaram pelas conferências e esperam no gatilho
      await trava.query('COMMIT');
      const [r1, r2] = await Promise.all([p1, p2]);
      const ok = [r1, r2].filter((r) => r.status === 0);
      const ruim = [r1, r2].filter((r) => r.status !== 0);
      expect(ok).toHaveLength(1);
      expect(ruim).toHaveLength(1);
      expect(ruim[0].out).toContain('RESPONSAVEL_NAO_MASTER');
      expect(ruim[0].out).not.toMatch(/pessoa-(um|dois)/);
      expect(await n('upp_role_grants')).toBe(1);
      expect(await n('audit_logs')).toBe(1);
    } finally {
      await trava.end().catch(() => undefined);
      await obs.end().catch(() => undefined);
    }
  }, 60000);
});

describe('quebra-de-vidro-master.sql', () => {
  const V = { pessoa_id: 'pessoa-nova-teste', pessoa_rotulo: 'Nova Pessoa', operador: 'Operador de Teste', motivo: 'nenhum MASTER consegue agir (teste)' };
  const comMaster = () => dono.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo) VALUES ('pessoa-p','R','CONCEDER','MASTER','operador: x','motivo ok')");

  it('ensaio não grava; aplicar grava "quebra de vidro: <operador>" e a auditoria, sem imprimir a pessoa_id', async () => {
    await comMaster();
    const ens = psql(b, VIDRO, V);
    expect(ens.status).toBe(0);
    expect(ens.out).toContain('ENSAIO');
    expect(await n('upp_role_grants')).toBe(1);
    const r = psql(b, VIDRO, { ...V, aplicar: 'sim' });
    expect(r.status, r.out).toBe(0);
    expect(r.out).not.toContain(V.pessoa_id);
    const l = (await dono.query("SELECT responsavel, responsavel_pessoa_id FROM upp_role_grants WHERE pessoa_id = $1", [V.pessoa_id])).rows;
    expect(l).toEqual([{ responsavel: 'quebra de vidro: Operador de Teste', responsavel_pessoa_id: null }]);
    const a = (await dono.query("SELECT autor_nome, mudancas FROM audit_logs")).rows;
    expect(a).toHaveLength(1);
    expect(a[0].autor_nome).toBe('quebra de vidro: Operador de Teste');
    expect(a[0].mudancas.origem).toBe('quebra_de_vidro');
    // o marcador é local da transação: não vaza
    expect((await dono.query("SELECT current_setting('upp.quebra_de_vidro', true) AS v")).rows[0].v ?? '').toBe('');
  });

  it('variável faltando aborta com a orientação (sem erro de sintaxe), e valores com aspas, ; : e $ não injetam SQL (SEC-12)', async () => {
    await comMaster();
    for (const falta of Object.keys(V)) {
      const v: Record<string, string> = { ...V, aplicar: 'sim' };
      delete v[falta];
      const r = psql(b, VIDRO, v);
      expect(r.status, falta).not.toBe(0);
      expect(r.out, falta).toContain(`-v ${falta}=`);
      expect(r.out).not.toMatch(/syntax error/);
    }
    const rotulo = `x'; DROP TABLE tenants; -- :pessoa_id $ "q" :'a'`.slice(0, 70);
    const r = psql(b, VIDRO, { ...V, pessoa_rotulo: rotulo, operador: `Op'erador "x" :motivo`, motivo: `m'; DELETE FROM audit_logs; -- $ :foo`, aplicar: 'sim' });
    expect(r.status, r.out).toBe(0);
    expect((await dono.query('SELECT pessoa_rotulo, responsavel FROM upp_role_grants WHERE pessoa_id = $1', [V.pessoa_id])).rows[0]).toEqual({ pessoa_rotulo: rotulo, responsavel: `quebra de vidro: Op'erador "x" :motivo` });
    expect(await n('tenants')).toBe(1);
    expect(await n('audit_logs')).toBe(1);
  });

  it('SEC-D2: com conexão de painel_app ou motor_app neste banco, aborta sem gravar ("Pare a API e o motor")', async () => {
    await comMaster();
    for (const url of [b.urlPainel, b.urlMotor]) {
      const c = await conectar(url);
      try {
        await c.query('SELECT 1');
        const r = psql(b, VIDRO, { ...V, aplicar: 'sim' });
        expect(r.status).not.toBe(0);
        expect(r.out).toContain('Pare a API e o motor');
        expect(r.out).not.toContain(V.pessoa_id);
        expect(await n('upp_role_grants')).toBe(1);
        expect(await n('audit_logs')).toBe(0);
      } finally {
        await c.end();
      }
    }
    // sem conexões de aplicação, segue (o ensaio não grava)
    await new Promise((res) => setTimeout(res, 300));
    expect(psql(b, VIDRO, V).status).toBe(0);
  });

  it('rótulo curto, com caractere invisível/bidirecional ou começando por "operador:" / "quebra de vidro:" aborta sem gravar (SEC-B1, B8, B10)', async () => {
    await comMaster();
    const ruins = ['Ab', '  A  ', 'Ana \u202Eoãn', 'An\u200Ba Silva', 'operador: Ana', ' Quebra  de Vidro: Ana', 'OPERADOR:Ana', 'QuebraDeVidro:x'];
    for (const rotulo of ruins) {
      const r = psql(b, VIDRO, { ...V, pessoa_rotulo: rotulo, aplicar: 'sim' });
      expect(r.status, rotulo).not.toBe(0);
      expect(r.out, rotulo).toMatch(/pessoa_rotulo fora das regras/);
      expect(r.out).not.toContain(V.pessoa_id);
    }
    const motivoRuim = psql(b, VIDRO, { ...V, motivo: 'motivo \u2066oculto\u2069 ok', aplicar: 'sim' });
    expect(motivoRuim.status).not.toBe(0);
    expect(motivoRuim.out).toMatch(/motivo fora das regras/);
    expect(await n('upp_role_grants')).toBe(1);
    expect(await n('audit_logs')).toBe(0);
    const ok = psql(b, VIDRO, { ...V, pessoa_rotulo: 'Ana', aplicar: 'sim' });
    expect(ok.status, ok.out).toBe(0);
  });

  it('aborta sem MASTER vigente (use o bootstrap), com a pessoa já vigente, com prefixo reservado e fora de -1', async () => {
    let r = psql(b, VIDRO, { ...V, aplicar: 'sim' });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/use bootstrap-master\.sql/);
    await comMaster();
    r = psql(b, VIDRO, { ...V, pessoa_id: 'pessoa-p', aplicar: 'sim' });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/já é MASTER vigente/);
    r = psql(b, VIDRO, { ...V, pessoa_id: 'E2E-x', aplicar: 'sim' });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/prefixo reservado/);
    r = psql(b, VIDRO, { ...V, aplicar: 'sim' }, { semUm: true });
    expect(r.status).not.toBe(0);
    expect(await n('upp_role_grants')).toBe(1);
  });
});
