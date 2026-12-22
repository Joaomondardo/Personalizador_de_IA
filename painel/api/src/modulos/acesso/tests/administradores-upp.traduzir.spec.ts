// Tradução dos erros do livro (R-B2, R-B3, I17) sem banco: o fim de `traduzir()` e os códigos que a API nunca deveria receber.
// O prisma é falso: `executar` entrega um `tx` cuja escrita rejeita com o erro dado.
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { AdministradoresUppPrismaRepository } from '../infrastructure/repositories/administradores-upp.prisma-repository';

const ctx = ContextoAcesso.deUsuario({ usuarioId: '22222222-2222-4222-8222-222222222222', usuarioNome: 'Maria', tenantId: '11111111-1111-4111-8111-111111111111', papel: 'MASTER', requestId: 'r' });
const SECRETA = 'pessoa-secreta-t2';
const linha = { pessoaId: SECRETA, pessoaRotulo: 'Rotulo', acao: 'CONCEDER' as const, papel: 'MASTER' as const, responsavelId: ctx.usuarioId as string, responsavelPessoaId: 'pessoa-p', responsavel: 'Maria', motivo: 'motivo de teste' };

function repoQueFalhaCom(erro: unknown): AdministradoresUppPrismaRepository {
  const tx = { $executeRaw: async () => 0, uppRoleGrant: { create: async () => Promise.reject(erro) } };
  const prisma = { executar: async (_c: unknown, _t: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx) } as unknown as PrismaService;
  return new AdministradoresUppPrismaRepository(prisma);
}
async function erroDe(erro: unknown): Promise<{ status?: number; codigo?: string; message: string }> {
  try {
    await repoQueFalhaCom(erro).registrar(ctx, linha, {} as TransacaoCtx);
  } catch (e) {
    return e as { status?: number; codigo?: string; message: string };
  }
  throw new Error('nunca pode virar sucesso');
}

afterEach(() => vi.restoreAllMocks());

describe('T2: fim de traduzir() (erro fora da lista)', () => {
  const textoDoBanco = `ERROR: permission denied for table upp_role_grants. Failing row contains (${SECRETA}, CONCEDER)`;
  it.each([
    ['SQLSTATE 42501 (permissão), fora da classe 23', Object.assign(new Error(`${textoDoBanco} code: "42501"`), { meta: { code: '42501' } })],
    ['SQLSTATE 40001 (serialização)', Object.assign(new Error('could not serialize code: "40001"'), { code: 'P2034' })],
    ['erro sem código nenhum', new Error(`falha qualquer com ${SECRETA}`)],
    ['valor que nem é Error (string)', `texto cru com ${SECRETA}`],
    ['null', null],
    ['erro do Prisma P2010 sem SQLSTATE', Object.assign(new Error(textoDoBanco), { code: 'P2010', meta: { message: textoDoBanco } })],
  ])('%s: erro genérico, sem texto do banco nem pessoa_id, e nunca sucesso', async (_nome, erro) => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const e = await erroDe(erro);
    expect(e.message).toBe('Falha ao gravar no livro de administradores.');
    expect(e.status).toBeUndefined(); // não é ErroAplicacao: o filtro responde 500 genérico
    expect(JSON.stringify(e)).not.toContain(SECRETA);
    expect(e.message).not.toMatch(/permission|upp_role_grants|Failing row|42501/i);
    for (const chamada of log.mock.calls) expect(JSON.stringify(chamada)).not.toContain(SECRETA);
  });

  it('violação de unicidade/CHECK (classe 23) continua 400 fixo, não genérico', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const e = await erroDe(Object.assign(new Error(`${textoDoBanco} code: "23505"`), { meta: { code: '23505' } }));
    expect(e).toMatchObject({ status: 400, codigo: 'LIVRO_DADOS_INVALIDOS' });
    expect(e.message).not.toContain(SECRETA);
  });
});

describe('I17: códigos que a API nunca deveria receber', () => {
  const doGatilho = (codigo: string) => Object.assign(new Error(`Raw query failed. Code: \`P0001\`, Message: \`ERROR: ${codigo}\``), { meta: { code: 'P0001' } });

  it('UPP_ROLE_GRANTS_ISOLAMENTO vira 503 com o código e mensagem fixa', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const e = await erroDe(doGatilho('UPP_ROLE_GRANTS_ISOLAMENTO'));
    expect(e).toMatchObject({ status: 503, codigo: 'UPP_ROLE_GRANTS_ISOLAMENTO' });
    expect(e.message).not.toMatch(/P0001|ERROR|upp_role_grants/);
  });

  it.each(['QUEBRA_DE_VIDRO_OPERADOR_INVALIDO', 'RESPONSAVEL_RESERVADO'])('%s vira 403 com mensagem genérica e deixa só um alerta sem pessoaId', async (codigo) => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const e = await erroDe(doGatilho(codigo));
    expect(e).toMatchObject({ status: 403, codigo });
    expect(e.message).toBe('Você não tem permissão para fazer isso.');
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(aviso.mock.calls)).not.toContain(SECRETA);
  });

  it('o código só vale com SQLSTATE P0001: o mesmo texto com 23514 vira 400, nunca o código do gatilho', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const e = await erroDe(Object.assign(new Error('ERROR: UPP_ROLE_GRANTS_ISOLAMENTO code: "23514"'), { meta: { code: '23514' } }));
    expect(e).toMatchObject({ status: 400, codigo: 'LIVRO_DADOS_INVALIDOS' });
  });
});
