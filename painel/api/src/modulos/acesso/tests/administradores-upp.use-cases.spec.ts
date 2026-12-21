import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { EVENTO_SESSAO_INVALIDADA } from '../../../compartilhado/domain/evento';
import { ErroConflito, ErroIndisponivel, ErroProibido } from '../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { ConcederMasterUseCase } from '../application/use-cases/conceder-master.use-case';
import { ConsultarHistoricoAdministradoresUseCase } from '../application/use-cases/consultar-historico-administradores.use-case';
import { ListarAdministradoresUppUseCase } from '../application/use-cases/listar-administradores-upp.use-case';
import { RevogarMasterUseCase } from '../application/use-cases/revogar-master.use-case';
import { atorDaEntrada } from '../domain/services/link-entrada';
import { concederMasterSchema, revogarMasterSchema } from '../presentation/schemas/administradores-upp.schema';

const UPP = randomUUID();
const RESP = 'master-1';
const ctxDe = (papel: 'MASTER' | 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR' = 'MASTER') =>
  ContextoAcesso.deUsuario({ usuarioId: atorDaEntrada(UPP, RESP), usuarioNome: 'Maria do livro', tenantId: UPP, papel, requestId: 'r' });
const dev = { NODE_ENV: 'development', WEB_URL: 'http://localhost:3100', DATABASE_URL: 'postgresql://x@127.0.0.1:5452/d' } as Ambiente;
const prod = { NODE_ENV: 'production', WEB_URL: 'https://p.exemplo.com.br', DATABASE_URL: 'postgresql://x@db.exemplo.com.br/d' } as Ambiente;

function montar(opcoes: { erroNoLivro?: Error; ambiente?: Ambiente } = {}) {
  const ordem: string[] = [];
  const livro = {
    registrar: vi.fn(async () => {
      ordem.push('livro');
      if (opcoes.erroNoLivro) throw opcoes.erroNoLivro;
    }),
    estadoDaPessoa: vi.fn(async () => ({ papel: null, ultimaRevogacaoEmMs: null, rotulo: null })),
    listarVigentes: vi.fn(async () => []),
    historico: vi.fn(async () => ({ itens: [], proximoCursor: null })),
  };
  const auditoria = { registrar: vi.fn(async (_c: unknown, e: { tipo: string }) => void ordem.push(e.tipo)) };
  const transacoes: Array<{ ctx: ContextoAcesso }> = [];
  const transacao = {
    executar: async <T>(c: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<T>) => {
      transacoes.push({ ctx: c });
      ordem.push('inicio-tx');
      const r = await fn({} as TransacaoCtx);
      ordem.push('commit');
      return r;
    },
  };
  const sessoes = { invalidarPessoa: vi.fn(() => void ordem.push('invalidar')) };
  const eventos = { emitir: vi.fn((_e: unknown) => void ordem.push('evento')) };
  const ambiente = opcoes.ambiente ?? dev;
  return {
    conceder: new ConcederMasterUseCase(livro as never, auditoria as never, transacao as never, ambiente),
    revogar: new RevogarMasterUseCase(livro as never, auditoria as never, transacao as never, sessoes as never, eventos as never),
    livro,
    auditoria,
    sessoes,
    eventos,
    ordem,
    transacoes,
  };
}
const dados = { pessoaId: 'pessoa-2', pessoaRotulo: 'Pedro', motivo: 'novo administrador' };
const eventosAuditados = (m: ReturnType<typeof montar>) => m.auditoria.registrar.mock.calls.map((c) => c[1] as { tipo: string; mudancas: Record<string, unknown>; entidadeId: string });

describe('U6: schemas (zod strict)', () => {
  it('campo a mais (responsavel, papel, responsavelPessoaId) dá 400', () => {
    for (const extra of [{ responsavel: 'x' }, { papel: 'MASTER' }, { responsavelPessoaId: 'x' }]) {
      expect(concederMasterSchema.safeParse({ ...dados, ...extra }).success).toBe(false);
      expect(revogarMasterSchema.safeParse({ pessoaId: 'p', motivo: 'motivo', ...extra }).success).toBe(false);
    }
    expect(concederMasterSchema.safeParse(dados).success).toBe(true);
  });
  it('pessoaId com espaço, não ASCII, "|" ou longa demais dá 400; motivo e rótulo com controle dão 400', () => {
    for (const p of ['a b', 'açaí', 'a|b', 'x'.repeat(65), '']) expect(concederMasterSchema.safeParse({ ...dados, pessoaId: p }).success, p).toBe(false);
    expect(concederMasterSchema.safeParse({ ...dados, motivo: 'a\nb c' }).success).toBe(false);
    expect(concederMasterSchema.safeParse({ ...dados, pessoaRotulo: 'a\u0007b' }).success).toBe(false);
    expect(concederMasterSchema.safeParse({ ...dados, motivo: 'ab' }).success).toBe(false);
    expect(concederMasterSchema.safeParse({ ...dados, pessoaRotulo: 'x'.repeat(81) }).success).toBe(false);
    expect(concederMasterSchema.safeParse({ ...dados, pessoaId: 'x'.repeat(64) }).success).toBe(true);
  });
});

describe('U6: ConcederMasterUseCase', () => {
  it('papel diferente de MASTER, ou sem a pessoa da sessão, recebe ErroProibido e nada é gravado', async () => {
    const m = montar();
    for (const papel of ['UPP', 'UPP_SEM_ACESSO', 'CLIENTE_GESTOR'] as const) await expect(m.conceder.executar(ctxDe(papel), dados, RESP)).rejects.toBeInstanceOf(ErroProibido);
    await expect(m.conceder.executar(ctxDe(), dados, undefined)).rejects.toBeInstanceOf(ErroProibido);
    expect(m.livro.registrar).not.toHaveBeenCalled();
  });

  it('sucesso: responsável vem do contexto e da sessão (nome do livro), livro e auditoria na MESMA transação, com antes/depois/resultado/autorPessoaId', async () => {
    const m = montar();
    const r = await m.conceder.executar(ctxDe(), dados, RESP);
    expect(r).toMatchObject({ pessoaId: 'pessoa-2', pessoaRotulo: 'Pedro', papel: 'MASTER', concedidoPorNome: 'Maria do livro' });
    expect(m.livro.registrar).toHaveBeenCalledWith(
      expect.anything(),
      { pessoaId: 'pessoa-2', pessoaRotulo: 'Pedro', papel: 'MASTER', acao: 'CONCEDER', responsavelId: atorDaEntrada(UPP, RESP), responsavelPessoaId: RESP, responsavel: 'Maria do livro', motivo: 'novo administrador' },
      expect.anything(),
    );
    expect(m.ordem).toEqual(['inicio-tx', 'livro', 'acesso.master_concedido', 'commit']);
    const e = eventosAuditados(m)[0]!;
    expect(e.entidadeId).toBe('pessoa-2');
    expect(e.mudancas).toMatchObject({ antes: { papel: null }, depois: { papel: 'MASTER' }, resultado: 'sucesso', autorPessoaId: RESP, pessoaId: 'pessoa-2', pessoaRotulo: 'Pedro', motivo: 'novo administrador' });
    expect(JSON.stringify(e)).not.toMatch(/sig|nonce|cookie|"ip"/);
  });

  it('recusa do banco grava acesso.master_recusado com motivoRecusa em transação própria e repassa o erro', async () => {
    const m = montar({ erroNoLivro: new ErroConflito('x', 'MASTER_JA_CONCEDIDO') });
    await expect(m.conceder.executar(ctxDe(), dados, RESP)).rejects.toMatchObject({ status: 409, codigo: 'MASTER_JA_CONCEDIDO' });
    const e = eventosAuditados(m);
    expect(e).toHaveLength(1); // só a recusa: o sucesso nunca chegou a ser auditado
    expect(e[0]).toMatchObject({ tipo: 'acesso.master_recusado', mudancas: { resultado: 'recusado', motivoRecusa: 'MASTER_JA_CONCEDIDO' } });
    expect(m.transacoes).toHaveLength(2);
    const r = montar({ erroNoLivro: new ErroProibido('x', 'RESPONSAVEL_NAO_MASTER') });
    await expect(r.conceder.executar(ctxDe(), dados, RESP)).rejects.toMatchObject({ status: 403, codigo: 'RESPONSAVEL_NAO_MASTER' });
    expect(eventosAuditados(r).at(-1)).toMatchObject({ tipo: 'acesso.master_recusado', mudancas: { motivoRecusa: 'RESPONSAVEL_NAO_MASTER' } });
  });

  it('503 do livro não vira recusa auditada', async () => {
    const m = montar({ erroNoLivro: new ErroIndisponivel('x', 'LIVRO_OCUPADO') });
    await expect(m.conceder.executar(ctxDe(), dados, RESP)).rejects.toMatchObject({ status: 503 });
    expect(eventosAuditados(m).some((e) => e.tipo === 'acesso.master_recusado')).toBe(false);
  });

  it('prefixo reservado: 400 PESSOA_ID_RESERVADO fora de dev/test; rótulo com prefixo reservado do gatilho: 400', async () => {
    const m = montar({ ambiente: prod });
    await expect(m.conceder.executar(ctxDe(), { ...dados, pessoaId: 'Demo-x' }, RESP)).rejects.toMatchObject({ status: 400, codigo: 'PESSOA_ID_RESERVADO' });
    await expect(m.conceder.executar(ctxDe(), { ...dados, pessoaRotulo: ' Quebra de Vidro: x' }, RESP)).rejects.toMatchObject({ status: 400 });
    await expect(m.conceder.executar(ctxDe(), { ...dados, pessoaRotulo: 'operador: x' }, RESP)).rejects.toMatchObject({ status: 400 });
    expect(m.livro.registrar).not.toHaveBeenCalled();
    const d = montar();
    await expect(d.conceder.executar(ctxDe(), { ...dados, pessoaId: 'demo-x' }, RESP)).resolves.toBeDefined();
  });
});

describe('U6: RevogarMasterUseCase', () => {
  it('papel diferente de MASTER recebe ErroProibido', async () => {
    const m = montar();
    await expect(m.revogar.executar(ctxDe('UPP_SEM_ACESSO'), { pessoaId: 'p', motivo: 'motivo' }, RESP)).rejects.toBeInstanceOf(ErroProibido);
    expect(m.livro.registrar).not.toHaveBeenCalled();
  });

  it('invalida a pessoa antes e depois do commit e emite sessao.invalidada SÓ com usuarioId (nunca tenantId)', async () => {
    const m = montar();
    await m.revogar.executar(ctxDe(), { pessoaId: 'pessoa-2', motivo: 'saiu da empresa' }, RESP);
    expect(m.ordem).toEqual(['invalidar', 'inicio-tx', 'livro', 'acesso.master_revogado', 'commit', 'invalidar', 'evento']);
    expect(m.sessoes.invalidarPessoa).toHaveBeenCalledWith('pessoa-2');
    const ev = m.eventos.emitir.mock.calls[0]![0] as { nome: string; tenantId: unknown; dados: Record<string, unknown> };
    expect(ev.nome).toBe(EVENTO_SESSAO_INVALIDADA);
    expect(ev.dados).toEqual({ usuarioId: atorDaEntrada(UPP, 'pessoa-2') });
    expect(ev.dados).not.toHaveProperty('tenantId');
    expect(ev.tenantId).toBeNull();
    expect(eventosAuditados(m)[0]!.mudancas).toMatchObject({ antes: { papel: 'MASTER' }, depois: { papel: null }, resultado: 'sucesso', autorPessoaId: RESP });
  });

  it('recusa ULTIMO_MASTER: auditada, sem evento e sem segunda invalidação', async () => {
    const m = montar({ erroNoLivro: new ErroConflito('x', 'ULTIMO_MASTER') });
    await expect(m.revogar.executar(ctxDe(), { pessoaId: 'pessoa-2', motivo: 'motivo' }, RESP)).rejects.toMatchObject({ status: 409, codigo: 'ULTIMO_MASTER' });
    expect(m.eventos.emitir).not.toHaveBeenCalled();
    expect(m.sessoes.invalidarPessoa).toHaveBeenCalledTimes(1); // só a de antes do commit
    expect(eventosAuditados(m).at(-1)).toMatchObject({ tipo: 'acesso.master_recusado', mudancas: { motivoRecusa: 'ULTIMO_MASTER' } });
  });

  it('throttle: 3 revogações de OUTRO MASTER por hora por responsável; revogar a si mesmo não conta', async () => {
    const m = montar();
    for (const p of ['a1', 'a2', 'a3']) await m.revogar.executar(ctxDe(), { pessoaId: p, motivo: 'motivo' }, RESP);
    await expect(m.revogar.executar(ctxDe(), { pessoaId: 'a4', motivo: 'motivo' }, RESP)).rejects.toMatchObject({ status: 429, codigo: 'MUITAS_REVOGACOES', detalhes: { aguardarSegundos: expect.any(Number) } });
    await expect(m.revogar.executar(ctxDe(), { pessoaId: RESP, motivo: 'motivo' }, RESP)).resolves.toBeUndefined();
    // outro responsável tem a sua própria cota
    const outro = ContextoAcesso.deUsuario({ usuarioId: atorDaEntrada(UPP, 'master-9'), usuarioNome: 'Outro', tenantId: UPP, papel: 'MASTER', requestId: 'r' });
    await expect(m.revogar.executar(outro, { pessoaId: 'a5', motivo: 'motivo' }, 'master-9')).resolves.toBeUndefined();
  });
});

describe('U6: listar e histórico (MASTER)', () => {
  it('só MASTER', async () => {
    const m = montar();
    const l = new ListarAdministradoresUppUseCase(m.livro as never);
    const h = new ConsultarHistoricoAdministradoresUseCase(m.livro as never);
    await expect(l.executar(ctxDe('UPP_SEM_ACESSO'))).rejects.toBeInstanceOf(ErroProibido);
    await expect(h.executar(ctxDe('UPP'))).rejects.toBeInstanceOf(ErroProibido);
    await expect(l.executar(ctxDe())).resolves.toEqual({ itens: [] });
    await expect(h.executar(ctxDe(), '12')).resolves.toEqual({ itens: [], proximoCursor: null });
  });
});

describe('SEC-B1 e SEC-B8: rótulo e motivo no schema', () => {
  const rotulo = (r: string) => concederMasterSchema.safeParse({ ...dados, pessoaRotulo: r }).success;
  it('rótulo tem de 3 a 80 code points depois do trim', () => {
    for (const r of ['', 'a', 'Jô', '  Jô  ', '   ', 'x'.repeat(81), '😀😀']) expect(rotulo(r), JSON.stringify(r)).toBe(false);
    for (const r of ['Joe', ' Joe ', '😀😀😀', 'x'.repeat(80), '😀'.repeat(80)]) expect(rotulo(r), JSON.stringify(r)).toBe(true);
    expect(concederMasterSchema.parse({ ...dados, pessoaRotulo: '  Pedro  ' }).pessoaRotulo).toBe('Pedro');
  });
  it('recusa caracteres de formato (\\p{Cf}) no rótulo e no motivo; acentos e nomes comuns passam', () => {
    for (const c of ['\u202e', '\u200b', '\u2066', '\u00ad', '\ufeff', '\u200f']) {
      expect(rotulo(`Maria${c}Silva`), `rótulo ${c.charCodeAt(0).toString(16)}`).toBe(false);
      expect(concederMasterSchema.safeParse({ ...dados, motivo: `novo${c}admin` }).success, `motivo ${c.charCodeAt(0).toString(16)}`).toBe(false);
      expect(revogarMasterSchema.safeParse({ pessoaId: 'p', motivo: `saiu${c}hoje` }).success).toBe(false);
    }
    for (const r of ['José da Conceição', 'Ana-Luísa D\'Ávila', 'Zoë Müller', 'João Vitor', 'Çağlar Öztürk', '田中太郎']) expect(rotulo(r), r).toBe(true);
    expect(concederMasterSchema.safeParse({ ...dados, motivo: 'Substituição por férias, à tarde' }).success).toBe(true);
  });
});

describe('SEC-B2: estado antes/depois nas recusas auditadas', () => {
  const casos: Array<[string, Error, Record<string, unknown>]> = [
    ['MASTER_JA_CONCEDIDO', new ErroConflito('x', 'MASTER_JA_CONCEDIDO'), { antes: { papel: 'MASTER' }, depois: { papel: 'MASTER' } }],
    ['ULTIMO_MASTER', new ErroConflito('x', 'ULTIMO_MASTER'), { antes: { papel: 'MASTER' }, depois: { papel: 'MASTER' } }],
    ['MASTER_NAO_CONCEDIDO', new ErroConflito('x', 'MASTER_NAO_CONCEDIDO'), { antes: { papel: null }, depois: { papel: null } }],
    ['RESPONSAVEL_NAO_MASTER', new ErroProibido('x', 'RESPONSAVEL_NAO_MASTER'), {}],
    ['RESPONSAVEL_RESERVADO', new ErroProibido('x', 'RESPONSAVEL_RESERVADO'), {}],
    ['QUEBRA_DE_VIDRO_OPERADOR_INVALIDO', new ErroProibido('x', 'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO'), {}],
  ];
  it.each(casos)('conceder, %s', async (motivoRecusa, erro, estado) => {
    const m = montar({ erroNoLivro: erro });
    await expect(m.conceder.executar(ctxDe(), dados, RESP)).rejects.toBe(erro);
    const mud = eventosAuditados(m).at(-1)!.mudancas;
    expect(mud).toMatchObject({ resultado: 'recusado', motivoRecusa, ...estado });
    if (!('antes' in estado)) {
      expect(mud).not.toHaveProperty('antes');
      expect(mud).not.toHaveProperty('depois');
    }
  });
  it.each(casos)('revogar, %s', async (motivoRecusa, erro, estado) => {
    const m = montar({ erroNoLivro: erro });
    await expect(m.revogar.executar(ctxDe(), { pessoaId: 'pessoa-2', motivo: 'motivo' }, RESP)).rejects.toBe(erro);
    const mud = eventosAuditados(m).at(-1)!.mudancas;
    expect(mud).toMatchObject({ resultado: 'recusado', motivoRecusa, ...estado });
    if (!('antes' in estado)) {
      expect(mud).not.toHaveProperty('antes');
      expect(mud).not.toHaveProperty('depois');
    }
  });
});

describe('SEC-B5: throttle devolve a vaga e o 429 deixa alerta e uma auditoria por janela', () => {
  const pedido = (p: string) => ({ pessoaId: p, motivo: 'motivo' });
  it.each([
    ['409', new ErroConflito('x', 'ULTIMO_MASTER')],
    ['503', new ErroIndisponivel('x', 'LIVRO_OCUPADO')],
    ['403', new ErroProibido('x', 'RESPONSAVEL_NAO_MASTER')],
  ])('falha %s não gasta vaga: 6 tentativas falhas não dão 429', async (_n, erro) => {
    const m = montar({ erroNoLivro: erro });
    for (let i = 0; i < 6; i++) await expect(m.revogar.executar(ctxDe(), pedido(`a${i}`), RESP)).rejects.not.toMatchObject({ status: 429 });
    expect(m.livro.registrar).toHaveBeenCalledTimes(6);
  });
  it('depois das falhas, as 3 vagas ainda existem para revogações que dão certo', async () => {
    let falhar = true;
    const m = montar();
    m.livro.registrar.mockImplementation(async () => {
      if (falhar) throw new ErroIndisponivel('x', 'LIVRO_OCUPADO');
    });
    for (let i = 0; i < 4; i++) await expect(m.revogar.executar(ctxDe(), pedido(`f${i}`), RESP)).rejects.toMatchObject({ status: 503 });
    falhar = false;
    for (const p of ['b1', 'b2', 'b3']) await m.revogar.executar(ctxDe(), pedido(p), RESP);
    await expect(m.revogar.executar(ctxDe(), pedido('b4'), RESP)).rejects.toMatchObject({ status: 429 });
  });
  it('429: alerta a cada recusa, auditoria só uma vez por janela e por pessoa, sem estado antes/depois e sem tocar o livro', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const m = montar();
      for (const p of ['a1', 'a2', 'a3']) await m.revogar.executar(ctxDe(), pedido(p), RESP);
      aviso.mockClear();
      for (const p of ['a4', 'a5', 'a6']) await expect(m.revogar.executar(ctxDe(), pedido(p), RESP)).rejects.toMatchObject({ status: 429 });
      expect(m.livro.registrar).toHaveBeenCalledTimes(3);
      const recusas = eventosAuditados(m).filter((e) => e.tipo === 'acesso.master_recusado');
      expect(recusas).toHaveLength(1);
      expect(recusas[0]!.mudancas).toMatchObject({ resultado: 'recusado', motivoRecusa: 'MUITAS_REVOGACOES', autorPessoaId: RESP });
      expect(recusas[0]!.mudancas).not.toHaveProperty('antes');
      const alertas = aviso.mock.calls.map((c) => String(c[0])).filter((t) => t.startsWith('ALERTA_ADMIN_UPP operacao=master_revogacao_limitada'));
      expect(alertas).toHaveLength(3);
      expect(alertas.join()).not.toMatch(/pessoa|a4|master-1|Maria/);
      // Outra pessoa tem a sua própria auditoria de 429.
      const outro = ContextoAcesso.deUsuario({ usuarioId: atorDaEntrada(UPP, 'master-9'), usuarioNome: 'Outro', tenantId: UPP, papel: 'MASTER', requestId: 'r' });
      for (const p of ['c1', 'c2', 'c3']) await m.revogar.executar(outro, pedido(p), 'master-9');
      await expect(m.revogar.executar(outro, pedido('c4'), 'master-9')).rejects.toMatchObject({ status: 429 });
      expect(eventosAuditados(m).filter((e) => e.mudancas.motivoRecusa === 'MUITAS_REVOGACOES')).toHaveLength(2);
    } finally {
      aviso.mockRestore();
    }
  });
  it('erro que pode ter vindo depois do commit: invalida de novo, emite o evento e mantém a vaga consumida', async () => {
    const m = montar({ erroNoLivro: new Error('conexão caiu no commit') });
    await expect(m.revogar.executar(ctxDe(), pedido('pessoa-2'), RESP)).rejects.toThrow('conexão caiu no commit');
    expect(m.sessoes.invalidarPessoa).toHaveBeenCalledTimes(2);
    expect(m.eventos.emitir).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 2; i++) await expect(m.revogar.executar(ctxDe(), pedido(`x${i}`), RESP)).rejects.toThrow('conexão caiu');
    await expect(m.revogar.executar(ctxDe(), pedido('x9'), RESP)).rejects.toMatchObject({ status: 429 });
  });
});
