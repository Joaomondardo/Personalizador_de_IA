// `implantacao/acessos-de-equipe.sql` e `.sh` (DEV-361, P13): listar e retirar, no servidor, os acessos de equipe da Upp.
// Existe para a volta de versão: a API anterior à 0018 não lê o papel do livro e trataria a equipe como administradora.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type BancoTeste, CHAVE_TRAVA, FabricaDeBancos, conectar, esperarEsperandoTrava } from './banco-descartavel';
import { CONTEINER, RAIZ, exigirConteinerDoBancoDeTeste, psql, psqlAsync, lerDaImplantacao } from './psql-do-conteiner';

const SQL = lerDaImplantacao('acessos-de-equipe.sql');

const MASTER = 'pessoa-adm-7701';
const EX_MASTER = 'pessoa-adm-7702';
const EQUIPE_1 = 'pessoa-eqp-8801';
const EQUIPE_2 = 'pessoa-eqp-8802';
const EX_EQUIPE = 'pessoa-eqp-8803';
const TODOS_OS_IDS = [MASTER, EX_MASTER, EQUIPE_1, EQUIPE_2, EX_EQUIPE];

const LISTAR = { modo: 'listar' };
const TODOS = { modo: 'retirar', quem: 'todos', autoriza: MASTER, operador: 'Operador de Teste', motivo: 'volta da API para a versão anterior' };
const UM = { ...TODOS, quem: 'um', pessoa_id: EQUIPE_1 };
const APLICAR = { aplicar: 'sim' };

const fabrica = new FabricaDeBancos();
let b: BancoTeste;
let dono: pg.Client;

const conceder = (c: pg.Client, pessoa: string, rotulo: string, papel: string, por: string | null, responsavel: string) =>
  c.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo) VALUES ($1, $2, 'CONCEDER', $3, $4, $5, 'motivo de teste')", [pessoa, rotulo, papel, por, responsavel]);
const revogar = (pessoa: string, papel: string) =>
  dono.query("INSERT INTO upp_role_grants (pessoa_id, acao, papel, responsavel_pessoa_id, responsavel, motivo) VALUES ($1, 'REVOGAR', $2, $3, 'Marina Fictícia', 'motivo de teste')", [pessoa, papel, MASTER]);
const linhas = async (tabela: string) => (await dono.query(`SELECT count(*)::int n FROM ${tabela}`)).rows[0].n as number;
const vigentes = async (papel: string) => (await dono.query('SELECT pessoa_id FROM upp_acessos_vigentes_efetivos() WHERE papel = $1 ORDER BY 1', [papel])).rows.map((r) => r.pessoa_id);
/** Quem a API anterior à 0018 deixa entrar como administrador: ela olha só a ação da última linha, sem o papel. */
const administradoresNaVersaoAnterior = async () =>
  (await dono.query("SELECT pessoa_id FROM (SELECT DISTINCT ON (pessoa_id) pessoa_id, acao FROM upp_role_grants ORDER BY pessoa_id, ordem DESC) u WHERE acao = 'CONCEDER' ORDER BY 1")).rows.map((r) => r.pessoa_id);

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
  await conceder(dono, MASTER, 'Marina Fictícia', 'MASTER', null, 'operador: x');
  await conceder(dono, EX_MASTER, 'Edson Fictício', 'MASTER', MASTER, 'Marina Fictícia');
  await revogar(EX_MASTER, 'MASTER');
  await conceder(dono, EQUIPE_1, 'Ubiratan Fictício', 'UPP', MASTER, 'Marina Fictícia');
  await conceder(dono, EQUIPE_2, 'Lúcia Fictícia', 'UPP', MASTER, 'Marina Fictícia');
  await conceder(dono, EX_EQUIPE, 'Paulo Fictício', 'UPP', MASTER, 'Marina Fictícia');
  await revogar(EX_EQUIPE, 'UPP');
});

describe('listar', () => {
  it('mostra só quem tem acesso de equipe hoje, com nome, identificador, desde quando e quem concedeu, e não grava nada', async () => {
    const antes = await linhas('upp_role_grants');
    const r = psql(b, SQL, LISTAR);
    expect(r.status, r.out).toBe(0);
    for (const texto of ['Ubiratan Fictício', EQUIPE_1, 'Lúcia Fictícia', EQUIPE_2, 'Marina Fictícia']) expect(r.out).toContain(texto);
    expect(r.out).toMatch(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
    for (const texto of [MASTER, EX_MASTER, EX_EQUIPE, 'Edson', 'Paulo']) expect(r.out).not.toContain(texto);
    expect(r.out).toContain('Acessos de equipe vigentes: 2');
    expect([await linhas('upp_role_grants'), await linhas('audit_logs')]).toEqual([antes, 0]);
  });

  it('sem nenhum acesso de equipe, diz zero', async () => {
    await revogar(EQUIPE_1, 'UPP');
    await revogar(EQUIPE_2, 'UPP');
    const r = psql(b, SQL, LISTAR);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Acessos de equipe vigentes: 0');
  });
});

describe('retirar', () => {
  it('ensaio (padrão) confere tudo e não grava nada', async () => {
    const antes = await linhas('upp_role_grants');
    const r = psql(b, SQL, TODOS);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('ENSAIO: nada gravado');
    expect(r.out).toContain('Acessos a retirar: 2');
    expect([await linhas('upp_role_grants'), await linhas('audit_logs')]).toEqual([antes, 0]);
  });

  it('todos: a API anterior deixa de ver a equipe como administradora, e os administradores ficam', async () => {
    expect(await administradoresNaVersaoAnterior()).toEqual([MASTER, EQUIPE_1, EQUIPE_2]);
    const r = psql(b, SQL, { ...TODOS, ...APLICAR });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('APLICADO');
    expect(r.out).toContain('Acessos de equipe vigentes: 0');
    expect(await administradoresNaVersaoAnterior()).toEqual([MASTER]);
    expect([await vigentes('UPP'), await vigentes('MASTER')]).toEqual([[], [MASTER]]);
  });

  it('grava uma linha por pessoa no livro e na auditoria, com quem autorizou e quem operou, como a tela', async () => {
    const r = psql(b, SQL, { ...TODOS, ...APLICAR });
    expect(r.status, r.out).toBe(0);
    for (const id of TODOS_OS_IDS) expect(r.out).not.toContain(id);
    const livro = (await dono.query("SELECT pessoa_id, pessoa_rotulo, acao, papel, responsavel_id, responsavel_pessoa_id, responsavel, motivo FROM upp_role_grants WHERE motivo = $1 ORDER BY pessoa_id", [TODOS.motivo])).rows;
    const base = { pessoa_rotulo: null, acao: 'REVOGAR', papel: 'UPP', responsavel_id: null, responsavel_pessoa_id: MASTER, responsavel: 'Operador de Teste (pelo servidor)', motivo: TODOS.motivo };
    expect(livro).toEqual([{ pessoa_id: EQUIPE_1, ...base }, { pessoa_id: EQUIPE_2, ...base }]);
    const trilha = (await dono.query('SELECT a.autor_id, a.autor_nome, a.papel, a.tipo, a.entidade, a.entidade_id, a.resumo, a.mudancas, t.master FROM audit_logs a JOIN tenants t ON t.id = a.tenant_id ORDER BY a.entidade_id')).rows;
    expect(trilha).toEqual([EQUIPE_1, EQUIPE_2].map((id) => ({
      autor_id: null, autor_nome: 'Operador de Teste (pelo servidor)', papel: 'SISTEMA', tipo: 'acesso.equipe_revogada', entidade: 'administrador_upp', entidade_id: id,
      resumo: 'Acesso de equipe revogado de uma pessoa da Upp, pelo servidor.', master: true,
      mudancas: { pessoaId: id, motivo: TODOS.motivo, autorPessoaId: MASTER, antes: { papel: 'UPP' }, depois: { papel: null }, resultado: 'sucesso', origem: 'servidor' },
    })));
  });

  it('um: tira só a pessoa informada', async () => {
    const r = psql(b, SQL, { ...UM, ...APLICAR });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Acessos de equipe vigentes: 1');
    expect(r.out).not.toContain(EQUIPE_1);
    expect(await vigentes('UPP')).toEqual([EQUIPE_2]);
    expect(await linhas('audit_logs')).toBe(1);
  });

  it('todos, sem ninguém para tirar: termina bem e não grava nada', async () => {
    expect(psql(b, SQL, { ...TODOS, ...APLICAR }).status).toBe(0);
    const antes = [await linhas('upp_role_grants'), await linhas('audit_logs')];
    const r = psql(b, SQL, { ...TODOS, ...APLICAR });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Acessos a retirar: 0');
    expect([await linhas('upp_role_grants'), await linhas('audit_logs')]).toEqual(antes);
  });

  it('recusa sem gravar e sem imprimir identificador: quem autoriza não é administrador, pessoa sem acesso de equipe, texto fora das regras', async () => {
    const antes = await linhas('upp_role_grants');
    const casos: Array<[string, Record<string, string>, RegExp]> = [
      ['autoriza: pessoa da equipe', { autoriza: EQUIPE_1 }, /quem autoriza não é administrador vigente/],
      ['autoriza: administrador que saiu', { autoriza: EX_MASTER }, /quem autoriza não é administrador vigente/],
      ['autoriza: desconhecido', { autoriza: 'pessoa-nao-existe' }, /quem autoriza não é administrador vigente/],
      ['pessoa: é administradora', { quem: 'um', pessoa_id: MASTER }, /não tem acesso de equipe/],
      ['pessoa: já saiu', { quem: 'um', pessoa_id: EX_EQUIPE }, /não tem acesso de equipe/],
      ['quem inválido', { quem: 'alguns' }, /quem=todos ou quem=um/],
      ['motivo curto', { motivo: 'ab' }, /motivo fora das regras/],
      ['motivo com texto invisível', { motivo: 'motivo \u2066oculto\u2069 ok' }, /motivo fora das regras/],
      ['operador vazio', { operador: '  ' }, /operador fora das regras/],
      ['operador com prefixo reservado', { operador: ' Quebra de Vidro: Ana' }, /operador fora das regras/],
      ['operador com prefixo reservado', { operador: 'OPERADOR:Ana' }, /operador fora das regras/],
    ];
    for (const [rotulo, v, mensagem] of casos) {
      const r = psql(b, SQL, { ...TODOS, ...v, ...APLICAR });
      expect(r.status, rotulo).not.toBe(0);
      expect(r.out, rotulo).toMatch(mensagem);
      for (const id of [...TODOS_OS_IDS, 'pessoa-nao-existe']) expect(r.out, rotulo).not.toContain(id);
    }
    expect([await linhas('upp_role_grants'), await linhas('audit_logs')]).toEqual([antes, 0]);
  });

  it('variável faltando, modo desconhecido e fora de `psql -1` abortam com a orientação', async () => {
    const antes = await linhas('upp_role_grants');
    for (const falta of Object.keys(UM)) {
      const v: Record<string, string> = { ...UM, ...APLICAR };
      delete v[falta];
      const r = psql(b, SQL, v);
      expect(r.status, falta).not.toBe(0);
      expect(r.out, falta).toContain(`-v ${falta}=`);
      expect(r.out, falta).not.toMatch(/syntax error/);
    }
    expect(psql(b, SQL, { ...TODOS, ...APLICAR, modo: 'apagar' }).out).toMatch(/modo=listar ou modo=retirar/);
    const semUm = psql(b, SQL, { ...TODOS, ...APLICAR }, { semUm: true });
    expect(semUm.status).not.toBe(0);
    expect(semUm.out).toMatch(/Rode com psql -1/);
    expect([await linhas('upp_role_grants'), await linhas('audit_logs')]).toEqual([antes, 0]);
  });

  it('valor com aspas, ponto e vírgula, dois-pontos e $$ não injeta SQL', async () => {
    const motivo = `m'; DELETE FROM audit_logs; -- $$ :foo`;
    const r = psql(b, SQL, { ...TODOS, ...APLICAR, operador: `Op'erador "x" :motivo`, motivo });
    expect(r.status, r.out).toBe(0);
    expect((await dono.query('SELECT DISTINCT responsavel, motivo FROM upp_role_grants WHERE pessoa_rotulo IS NULL AND responsavel LIKE $1', ['%servidor%'])).rows).toEqual([{ responsavel: `Op'erador "x" :motivo (pelo servidor)`, motivo }]);
  });

  it('banco sem a 0018: diz que não há acesso de equipe para tirar', async () => {
    const vazio = await fabrica.vazio();
    for (const v of [LISTAR, { ...TODOS, ...APLICAR }]) {
      const r = psql(vazio, SQL, v);
      expect(r.status).not.toBe(0);
      expect(r.out).toMatch(/0018 não está aplicada/);
    }
  });

  it('concessão em andamento na tela: o comando espera por ela e tira também a pessoa nova', async () => {
    const tela = await conectar(b.urlDono);
    const obs = await conectar(b.urlDono);
    try {
      await tela.query('BEGIN');
      await tela.query(`SELECT ${CHAVE_TRAVA}`);
      await conceder(tela, 'pessoa-eqp-8899', 'Nova Fictícia', 'UPP', MASTER, 'Marina Fictícia');
      const espera = psqlAsync(b, SQL, { ...TODOS, ...APLICAR });
      await esperarEsperandoTrava(obs, b.nome, 1, 30_000);
      await tela.query('COMMIT');
      const r = await espera;
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('Acessos a retirar: 3');
      expect(await administradoresNaVersaoAnterior()).toEqual([MASTER]);
    } finally {
      await tela.end().catch(() => undefined);
      await obs.end().catch(() => undefined);
    }
  }, 60_000);
});

const SCRIPT_SH = join(RAIZ, 'implantacao', 'acessos-de-equipe.sh');
/** `script` (util-linux) dá um terminal de verdade ao comando. Sem ele (Windows, macOS), só o SQL acima é testado. */
const TEM_TERMINAL = process.platform === 'linux' && existsSync('/usr/bin/script');

describe.skipIf(!TEM_TERMINAL)('acessos-de-equipe.sh, num terminal', () => {
  let pasta = '';
  beforeAll(() => {
    pasta = mkdtempSync(join(tmpdir(), 'acessos-de-equipe-'));
    // `docker` na frente do PATH: responde o contêiner do Compose e manda o psql ao banco descartável. O resto do comando é o real.
    writeFileSync(join(pasta, 'docker'), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FALSO_REGISTRO"
if [ "$1" = compose ]; then case " $* " in *" ps "*) echo "$FALSO_CONTEINER" ;; *) exit 97 ;; esac; exit 0; fi
args=(); for a in "$@"; do [ "$a" = personalizador ] && a="$FALSO_BANCO"; args+=("$a"); done
PATH="$FALSO_PATH" exec docker "\${args[@]}"
`);
    chmodSync(join(pasta, 'docker'), 0o755);
    writeFileSync(join(pasta, '.env'), 'BANCO_EXTERNO=false\n', { mode: 0o600 });
  });
  afterAll(() => rmSync(pasta, { recursive: true, force: true }));

  const ambiente = () => ({
    ...process.env, PATH: `${pasta}:${process.env.PATH}`, FALSO_PATH: process.env.PATH, FALSO_BANCO: b.nome, FALSO_CONTEINER: CONTEINER,
    FALSO_REGISTRO: join(pasta, 'chamadas.log'), ARQUIVO_ENV: join(pasta, '.env'), UPPIA_TRAVA_ARQ: join(pasta, 'trava'),
  });
  /** Digita as respostas na ordem em que o script pergunta. */
  const noTerminal = (args: string, respostas: string[]) => {
    writeFileSync(join(pasta, 'chamadas.log'), '');
    const r = spawnSync('script', ['-qefc', `bash ${SCRIPT_SH} ${args}`, '/dev/null'], { encoding: 'utf8', input: respostas.map((x) => `${x}\n`).join(''), env: ambiente(), timeout: 60_000 });
    return { status: r.status, out: r.stdout };
  };

  it('sem opção, só lista', async () => {
    const r = noTerminal('', []);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Ubiratan Fictício');
    expect(r.out).toContain('Acessos de equipe vigentes: 2');
    expect(await vigentes('UPP')).toHaveLength(2);
  });

  it('retirar=todos é ensaio; com aplicar=sim pede a confirmação digitada, e só então grava', async () => {
    const respostas = [MASTER, MASTER, 'Operador de Teste', 'volta de versão'];
    const ensaio = noTerminal('retirar=todos', respostas);
    expect(ensaio.status, ensaio.out).toBe(0);
    expect(ensaio.out).toContain('ENSAIO: nada gravado');
    const cancelado = noTerminal('retirar=todos aplicar=sim --sem-backup', [...respostas, 'nao']);
    expect(cancelado.status).not.toBe(0);
    expect(cancelado.out).toContain('Cancelado. Nada foi gravado.');
    expect(await vigentes('UPP')).toHaveLength(2);
    const r = noTerminal('retirar=todos aplicar=sim --sem-backup', [...respostas, 'RETIRAR']);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Acessos de equipe vigentes: 0');
    expect(await vigentes('UPP')).toEqual([]);
    const pelaLinhaDeComando = spawnSync('cat', [join(pasta, 'chamadas.log')], { encoding: 'utf8' }).stdout;
    expect(pelaLinhaDeComando).toContain('psql');
    for (const valor of [MASTER, 'Operador de Teste', 'volta de versão']) expect(pelaLinhaDeComando).not.toContain(valor);
    // De novo, sem ninguém: não pergunta nada.
    const vazio = noTerminal('retirar=todos aplicar=sim', []);
    expect(vazio.status, vazio.out).toBe(0);
    expect(vazio.out).toContain('Não há nada a retirar.');
  }, 60_000);

  it('retirar=um pede o identificador da pessoa', async () => {
    const r = noTerminal('retirar=um aplicar=sim --sem-backup', [EQUIPE_2, EQUIPE_2, MASTER, MASTER, 'Operador de Teste', 'saiu da equipe', 'RETIRAR']);
    expect(r.status, r.out).toBe(0);
    expect(await vigentes('UPP')).toEqual([EQUIPE_1]);
  }, 60_000);

  it('fora de um terminal e com argumento desconhecido, recusa antes de tocar no banco', () => {
    writeFileSync(join(pasta, 'chamadas.log'), '');
    const semTerminal = spawnSync('bash', [SCRIPT_SH, 'retirar=todos', 'aplicar=sim'], { encoding: 'utf8', input: '', env: ambiente() });
    expect(semTerminal.status).toBe(1);
    expect(semTerminal.stderr).toMatch(/terminal interativo/);
    for (const args of [['retirar=pessoa-eqp-8801'], ['aplicar=sim'], ['--apagar']]) expect(spawnSync('bash', [SCRIPT_SH, ...args], { encoding: 'utf8', env: ambiente() }).status, args.join(' ')).toBe(2);
    expect(spawnSync('cat', [join(pasta, 'chamadas.log')], { encoding: 'utf8' }).stdout).toBe('');
  });
});
