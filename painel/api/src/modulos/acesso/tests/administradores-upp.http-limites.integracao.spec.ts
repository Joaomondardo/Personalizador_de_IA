// A11, A15, SEC-B5 e os códigos do livro que só aparecem sob concorrência, trava ocupada ou semente fora do comum, por HTTP REAL composto
// (guard, caso de uso, livro, `audit_logs`) com o `AppModule` num banco DESCARTÁVEL. O livro é imutável: nada toca o banco de desenvolvimento.
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, linhasDoLivro, subirApp } from './app-descartavel';
import { CHAVE_TRAVA, conectar, esperarEsperandoTrava } from './banco-descartavel';

const nomes = ['pessoa-p', 'pessoa-a', 'pessoa-b', 'pessoa-c', 'pessoa-d', 'pessoa-e', 'pessoa-m1', 'pessoa-m2', 'pessoa-m3', 'pessoa-m4', 'pessoa-m5', 'pessoa-m6'];
let a: AppDescartavel;
let observador: pg.Client;
const motivo = 'motivo de teste ok';
const cookie = (pessoa: string) => cookieDaPessoa(a, pessoa);
const revogar = (como: string, pessoaId: string) => chamar(a, cookie(como), 'POST', '/upp-admins/revoke', { pessoaId, motivo });
const conceder = (como: string, pessoaId: string, pessoaRotulo = 'Nova Pessoa') => chamar(a, cookie(como), 'POST', '/upp-admins', { pessoaId, pessoaRotulo, motivo });
const vigentes = async (como: string) => ((await chamar(a, cookie(como), 'GET', '/upp-admins')).corpo.itens ?? []).map((i) => i.pessoaId as string);
const recusas = async () => auditorias(a.dono, 'acesso.master_recusado');
const mudancasDe = (l: { mudancas: Record<string, unknown> | null } | undefined) => l?.mudancas ?? {};

/** Segura a trava global do livro numa conexão do dono até `soltar()`. */
async function segurarTrava(): Promise<{ soltar: () => Promise<void> }> {
  const c = await conectar(a.banco.urlDono);
  await c.query('BEGIN');
  await c.query(`SELECT ${CHAVE_TRAVA}`);
  return {
    soltar: async () => {
      await c.query('COMMIT').catch(() => undefined);
      await c.end().catch(() => undefined);
    },
  };
}

beforeAll(async () => {
  a = await subirApp({
    masters: [
      ...nomes.map((p) => ({ pessoaId: p, rotulo: `Rotulo ${p}` })),
      { pessoaId: 'pessoa-res', rotulo: 'Quebra de vidro: Fulano' }, // só entra por semente: a API e os scripts recusam esse rótulo
      { pessoaId: 'pessoa-curto', rotulo: 'Jô' }, // legado de 2 caracteres: o CHECK de `responsavel` recusa as operações dela
    ],
  });
  observador = await conectar(a.banco.urlDono);
}, 240_000);
afterAll(async () => {
  await observador?.end().catch(() => undefined);
  await a?.encerrar();
}, 90_000);

describe('A11: dois MASTERs revogam um ao outro ao mesmo tempo', () => {
  it('exatamente um sucesso; o outro recebe 403 RESPONSAVEL_NAO_MASTER, com recusa auditada sem estado inventado', async () => {
    const trava = await segurarTrava();
    const pa = revogar('pessoa-a', 'pessoa-b');
    const pb = revogar('pessoa-b', 'pessoa-a');
    await esperarEsperandoTrava(observador, a.banco.nome, 2, 15_000); // as duas passaram pelo guard e esperam no gatilho
    await trava.soltar();
    const [ra, rb] = await Promise.all([pa, pb]);

    expect([ra.status, rb.status].sort()).toEqual([204, 403]);
    const perdedora = ra.status === 403 ? ra : rb;
    expect(perdedora.corpo.codigo).toBe('RESPONSAVEL_NAO_MASTER');
    const quemGanhou = ra.status === 204 ? 'pessoa-a' : 'pessoa-b';
    const quemPerdeu = quemGanhou === 'pessoa-a' ? 'pessoa-b' : 'pessoa-a';

    const v = await vigentes('pessoa-p');
    expect(v).toContain(quemGanhou);
    expect(v).not.toContain(quemPerdeu);
    const revogacoes = (await linhasDoLivro(a.dono)).filter((l) => l.acao === 'REVOGAR');
    expect(revogacoes).toHaveLength(1);
    expect(revogacoes[0]).toMatchObject({ pessoa_id: quemPerdeu, responsavel_pessoa_id: quemGanhou });

    const rec = (await recusas()).filter((l) => mudancasDe(l).motivoRecusa === 'RESPONSAVEL_NAO_MASTER');
    expect(rec).toHaveLength(1);
    expect(mudancasDe(rec[0])).toMatchObject({ pessoaId: quemGanhou, autorPessoaId: quemPerdeu, resultado: 'recusado' });
    expect(mudancasDe(rec[0])).not.toHaveProperty('antes');
    expect(mudancasDe(rec[0])).not.toHaveProperty('depois');
    expect((await auditorias(a.dono, 'acesso.master_revogado')).filter((l) => l.entidade_id === quemPerdeu)).toHaveLength(1);
    // a sessão da pessoa que perdeu cai na requisição seguinte
    expect((await chamar(a, cookie(quemPerdeu), 'GET', '/upp-admins')).status).toBe(401);
  }, 60_000);
});

describe('A15: throttle de revogação de OUTRO MASTER (3 por hora por responsável) e SEC-B5', () => {
  it('a 4ª revogação de P dá 429 MUITAS_REVOGACOES sem gravar; a recusa é auditada uma vez por janela; outro responsável não é afetado', async () => {
    for (const alvo of ['pessoa-m1', 'pessoa-m2', 'pessoa-m3']) expect((await revogar('pessoa-p', alvo)).status, alvo).toBe(204);
    const n = (await linhasDoLivro(a.dono)).length;
    const r = await revogar('pessoa-p', 'pessoa-m4');
    expect(r.status).toBe(429);
    expect(r.corpo.codigo).toBe('MUITAS_REVOGACOES');
    expect(await revogar('pessoa-p', 'pessoa-m4')).toMatchObject({ status: 429 });
    expect(await linhasDoLivro(a.dono)).toHaveLength(n);
    expect(await vigentes('pessoa-c')).toContain('pessoa-m4');
    const limitadas = (await recusas()).filter((l) => mudancasDe(l).motivoRecusa === 'MUITAS_REVOGACOES');
    expect(limitadas).toHaveLength(1);
    expect(mudancasDe(limitadas[0])).toMatchObject({ pessoaId: 'pessoa-m4', autorPessoaId: 'pessoa-p', resultado: 'recusado' });
    // outro MASTER tem a própria cota
    expect((await revogar('pessoa-c', 'pessoa-m4')).status).toBe(204);
  }, 60_000);

  it('SEC-B5: revogações que falham (409) devolvem a vaga: depois de 3 falhas, a 4ª tentativa válida de D ainda passa', async () => {
    for (let i = 0; i < 3; i++) expect(await revogar('pessoa-d', 'nunca-foi-master')).toMatchObject({ status: 409, corpo: { codigo: 'MASTER_NAO_CONCEDIDO' } });
    expect((await revogar('pessoa-d', 'pessoa-m5')).status).toBe(204);
  });

  it('SEC-B5: três 503 LIVRO_OCUPADO (trava segura por outra transação) também devolvem a vaga e não deixam recusa auditada', async () => {
    const antes = (await recusas()).length;
    const trava = await segurarTrava();
    const tres = Promise.all([1, 2, 3].map((i) => revogar('pessoa-e', `nunca-foi-master-${i}`)));
    const respostas = await tres; // cada uma espera o lock_timeout (5 s) em paralelo
    await trava.soltar();
    for (const r of respostas) expect(r).toMatchObject({ status: 503, corpo: { codigo: 'LIVRO_OCUPADO' } });
    expect(await recusas()).toHaveLength(antes);
    expect((await revogar('pessoa-e', 'pessoa-m6')).status).toBe(204);
  }, 60_000);

  it('503 também na concessão: nada gravado no livro nem na auditoria de sucesso', async () => {
    const livro = (await linhasDoLivro(a.dono)).length;
    const sucessos = (await auditorias(a.dono, 'acesso.master_concedido')).length;
    const trava = await segurarTrava();
    const r = await conceder('pessoa-c', 'pessoa-trava');
    await trava.soltar();
    expect(r).toMatchObject({ status: 503, corpo: { codigo: 'LIVRO_OCUPADO' } });
    expect(JSON.stringify(r.corpo)).not.toMatch(/pessoa-trava|upp_role_grants|DETAIL/);
    expect(await linhasDoLivro(a.dono)).toHaveLength(livro);
    expect(await auditorias(a.dono, 'acesso.master_concedido')).toHaveLength(sucessos);
  }, 60_000);
});

describe('códigos do livro que a API só vê com semente fora do comum', () => {
  it('RESPONSAVEL_RESERVADO: MASTER cujo rótulo é "Quebra de vidro: ..." leva 403 genérico e a recusa é auditada sem estado', async () => {
    const r = await conceder('pessoa-res', 'pessoa-nova-1');
    expect(r).toMatchObject({ status: 403, corpo: { codigo: 'RESPONSAVEL_RESERVADO' } });
    expect(r.corpo.mensagem).toBe('Você não tem permissão para fazer isso.');
    expect(JSON.stringify(r.corpo)).not.toMatch(/Fulano|pessoa-nova-1|upp_role_grants|DETAIL/);
    const rev = await revogar('pessoa-res', 'pessoa-c');
    expect(rev).toMatchObject({ status: 403, corpo: { codigo: 'RESPONSAVEL_RESERVADO' } });
    const rec = (await recusas()).filter((l) => mudancasDe(l).motivoRecusa === 'RESPONSAVEL_RESERVADO');
    expect(rec).toHaveLength(2);
    for (const l of rec) {
      expect(mudancasDe(l)).not.toHaveProperty('antes');
      expect(mudancasDe(l)).not.toHaveProperty('depois');
    }
    expect(await vigentes('pessoa-c')).toContain('pessoa-c');
  });

  it('SEC-B1 (legado): MASTER com rótulo de 2 caracteres leva 400 LIVRO_DADOS_INVALIDOS fixo, sem texto do banco nem pessoa_id, e nada é gravado', async () => {
    const n = (await linhasDoLivro(a.dono)).length;
    const r = await conceder('pessoa-curto', 'pessoa-nova-2');
    expect(r).toMatchObject({ status: 400, corpo: { codigo: 'LIVRO_DADOS_INVALIDOS' } });
    expect(JSON.stringify(r.corpo)).not.toMatch(/pessoa-nova-2|pessoa-curto|check|violates|upp_role_grants/i);
    expect((await revogar('pessoa-curto', 'pessoa-c')).status).toBe(400);
    expect(await linhasDoLivro(a.dono)).toHaveLength(n);
  });
});
