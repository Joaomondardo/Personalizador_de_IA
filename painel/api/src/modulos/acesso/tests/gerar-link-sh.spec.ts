import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assinaturaConfere } from '../domain/services/link-entrada';

/**
 * `implantacao/gerar-link.sh` de ponta a ponta, sem Docker de verdade: um `docker` falso no PATH responde pelo banco (`compose ps`, `exec ... psql`)
 * e, no `run`, executa o `gerar-link-entrada.mjs` real com os argumentos que o contêiner receberia. O teste confere com qual segredo o link saiu.
 * Defeito coberto (respostas, item 99): sem `--conta-upp`, o link da conta Upp saía assinado com o segredo do Uppchannel.
 */
const RAIZ = resolve(__dirname, '../../../../../..');
const SCRIPT = join(RAIZ, 'implantacao', 'gerar-link.sh');
const barra = (c: string) => c.replace(/\\/g, '/');

function acharBash(): string | null {
  const candidatos = process.platform === 'win32' ? ['C:/Program Files/Git/bin/bash.exe', 'C:/Program Files/Git/usr/bin/bash.exe', 'C:/Program Files (x86)/Git/bin/bash.exe'].filter((c) => existsSync(c)) : ['bash'];
  for (const c of candidatos) if (spawnSync(c, ['-c', 'exit 0']).status === 0) return c;
  return null;
}
const BASH = acharBash();

const SEGREDO_UPPCHANNEL = randomBytes(32).toString('base64url');
const SEGREDO_ADMIN = randomBytes(32).toString('base64url');
const ID_UPP = randomUUID();
const ID_CLIENTE = randomUUID();

const DOCKER_FALSO = `#!/usr/bin/env bash
# docker falso do teste de gerar-link.sh. Registra cada chamada e imita só o que o script usa.
printf '%s\\n' "$*" >> "$FALSO_REGISTRO"
case "$1" in
  compose) case " $* " in *" ps "*) [ "$FALSO_BANCO" = "parado" ] || echo cid-do-banco ;; esac ;;
  exec) cat >/dev/null; [ "$FALSO_BANCO" = "sem-conta-upp" ] || echo "$FALSO_ID_UPP" ;;
  image) exit 0 ;;
  run)
    while [ $# -gt 0 ] && [ "$1" != "node" ]; do shift; done
    shift
    cd "$FALSO_PASTA_API" && DATABASE_URL_DONO= exec node "$@" ;;
  *) echo "docker falso: comando inesperado: $*" >&2; exit 97 ;;
esac
`;

describe.skipIf(!BASH)('implantacao/gerar-link.sh: escolhe o segredo pela conta, sem exigir --conta-upp', () => {
  let pasta = '';
  let registro = '';

  beforeAll(() => {
    pasta = mkdtempSync(join(tmpdir(), 'gerar-link-'));
    registro = join(pasta, 'chamadas.log');
    writeFileSync(join(pasta, 'docker'), DOCKER_FALSO, { mode: 0o755 });
    // BASH_ENV: lido pelo bash ao iniciar. Põe o docker falso na frente do PATH (o bash do Git no Windows reordena o PATH herdado) e, só no
    // Windows, troca o `stat`: lá o chmod não muda o modo que o `stat` mostra, e o script exige 600 no .env.
    writeFileSync(join(pasta, 'inicio.sh'), [`PATH="$(cd "${barra(pasta)}" && pwd):$PATH"`, ...(process.platform === 'win32' ? ['stat() { echo 600; }'] : []), ''].join('\n'));
    const env = join(pasta, '.env');
    writeFileSync(env, [`UPPCHANNEL_SEGREDO_ENTRADA=${SEGREDO_UPPCHANNEL}`, `SEGREDO_ENTRADA_ADMIN=${SEGREDO_ADMIN}`, 'WEB_URL=https://painel.exemplo.com.br', 'BANCO_EXTERNO=false', ''].join('\n'), { mode: 0o600 });
    chmodSync(env, 0o600);
  });
  afterAll(() => {
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  function rodar(args: string[], banco: 'ok' | 'parado' | 'sem-conta-upp' = 'ok') {
    writeFileSync(registro, '');
    const r = spawnSync(BASH!, [barra(SCRIPT), ...args], {
      encoding: 'utf8',
      env: {
        ...process.env,
        BASH_ENV: barra(join(pasta, 'inicio.sh')),
        ARQUIVO_ENV: barra(join(pasta, '.env')),
        FALSO_REGISTRO: barra(registro),
        FALSO_BANCO: banco,
        FALSO_ID_UPP: ID_UPP,
        FALSO_PASTA_API: barra(join(RAIZ, 'painel', 'api')),
        LINK_PESSOA_ID: '',
        LINK_PESSOA_NOME: '',
      },
    });
    const chamadas = readFileSync(registro, 'utf8').split('\n').filter(Boolean);
    return { codigo: r.status, saida: r.stdout.trim(), erro: r.stderr, execucao: chamadas.find((c) => c.startsWith('run ')) ?? null };
  }

  /** Lê o link impresso e diz qual segredo o assinou. */
  function ler(saida: string) {
    const url = new URL(saida);
    const q = url.searchParams;
    const campos = { company: q.get('company')!, exp: q.get('exp')!, nonce: q.get('nonce')!, ...(q.get('pessoaId') ? { pessoaId: q.get('pessoaId')! } : {}), ...(q.get('pessoaNome') ? { pessoaNome: q.get('pessoaNome')! } : {}) };
    const sig = q.get('sig')!;
    return {
      origem: url.origin + url.pathname,
      company: campos.company,
      pessoaId: q.get('pessoaId'),
      admin: assinaturaConfere([SEGREDO_ADMIN], campos, sig),
      uppchannel: assinaturaConfere([SEGREDO_UPPCHANNEL], campos, sig),
    };
  }

  it('uuid da conta Upp SEM --conta-upp: o script descobre no banco e assina com o segredo de administrador', () => {
    const r = rodar([ID_UPP, '--pessoa-id', 'operador-1']);
    expect(r.erro).not.toMatch(/ERRO/);
    expect(r.codigo).toBe(0);
    expect(ler(r.saida)).toEqual({ origem: 'https://painel.exemplo.com.br/entrar', company: ID_UPP, pessoaId: 'operador-1', admin: true, uppchannel: false });
    expect(r.execucao).toMatch(/ --conta-upp$/);
    // também com o uuid em maiúsculas
    expect(ler(rodar([ID_UPP.toUpperCase(), '--pessoa-id', 'operador-1']).saida)).toMatchObject({ company: ID_UPP, admin: true });
  });

  it('"upp" no lugar do uuid vira o id lido no banco', () => {
    const r = rodar(['upp', '--pessoa-id', 'operador-1']);
    expect(r.codigo).toBe(0);
    expect(ler(r.saida)).toMatchObject({ company: ID_UPP, admin: true, uppchannel: false });
    expect(r.execucao).toContain(` ${ID_UPP} `);
    expect(r.execucao).not.toMatch(/ upp /);
  });

  it('conta cliente: assina com o segredo do Uppchannel, sem --conta-upp e sem exigir a pessoa', () => {
    const r = rodar([ID_CLIENTE]);
    expect(r.codigo).toBe(0);
    expect(ler(r.saida)).toEqual({ origem: 'https://painel.exemplo.com.br/entrar', company: ID_CLIENTE, pessoaId: null, admin: false, uppchannel: true });
    expect(r.execucao).not.toContain('--conta-upp');
  });

  it('--conta-upp continua aceito (não é repetido) e dispensa a consulta ao banco', () => {
    const r = rodar([ID_UPP, '--conta-upp', '--pessoa-id', 'operador-1'], 'parado');
    expect(r.codigo).toBe(0);
    expect(ler(r.saida)).toMatchObject({ company: ID_UPP, admin: true });
    expect(r.execucao!.match(/--conta-upp/g)).toHaveLength(1);
    expect(r.erro).not.toMatch(/não foi possível consultar/);
  });

  it('banco parado: avisa que não soube conferir e assina como conta cliente; "upp" termina com erro, sem link', () => {
    const cliente = rodar([ID_CLIENTE], 'parado');
    expect(cliente.codigo).toBe(0);
    expect(cliente.erro).toMatch(/não foi possível consultar o banco.*--conta-upp/);
    expect(ler(cliente.saida)).toMatchObject({ uppchannel: true });
    for (const banco of ['parado', 'sem-conta-upp'] as const) {
      const upp = rodar(['upp', '--pessoa-id', 'operador-1'], banco);
      expect(upp.codigo).toBe(1);
      expect(upp.saida).toBe('');
      expect(upp.execucao).toBeNull();
    }
  });

  it('a conta Upp continua exigindo a pessoa; nenhum segredo aparece na saída nem nos argumentos do contêiner', () => {
    const semPessoa = rodar([ID_UPP]);
    expect(semPessoa.codigo).toBe(1);
    expect(semPessoa.saida).toBe('');
    expect(semPessoa.erro).toMatch(/exige --pessoa-id/);
    const r = rodar(['upp', '--pessoa-id', 'operador-1']);
    for (const texto of [r.saida, r.erro, readFileSync(registro, 'utf8')]) {
      expect(texto).not.toContain(SEGREDO_ADMIN);
      expect(texto).not.toContain(SEGREDO_UPPCHANNEL);
    }
  });
});
