import { Logger } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { CODIGO_ACESSO_INDISPONIVEL, EntrarUseCase, MENSAGEM_ACESSO_INDISPONIVEL } from '../application/use-cases/entrar.use-case';
import { assinar, atorDaEntrada, type CamposEntrada } from '../domain/services/link-entrada';

const SEGREDO = 'S'.repeat(40);
const ANTERIOR = 'A'.repeat(40);
const ADMIN = 'M'.repeat(40);
const ADMIN_ANTERIOR = 'N'.repeat(40);

/** Estado do livro por pessoa (porta fake): o que `estadoDaPessoa` devolve. */
const livroPorPessoa = new Map<string, { papel: 'MASTER' | 'UPP' | null; ultimaRevogacaoEmMs: number | null; rotulo: string | null }>();
const CLIENTE = randomUUID();
const UPP = randomUUID();

interface Conta { id: string; nome: string; master: boolean; ativo: boolean; acessoHabilitado: boolean }
const contas = new Map<string, Conta>();
const reset = () => {
  contas.clear();
  contas.set(CLIENTE, { id: CLIENTE, nome: 'Alfa', master: false, ativo: true, acessoHabilitado: true });
  contas.set(UPP, { id: UPP, nome: 'Upp', master: true, ativo: true, acessoHabilitado: false });
  livroPorPessoa.clear();
  livroPorPessoa.set('upp-1', { papel: 'MASTER', ultimaRevogacaoEmMs: null, rotulo: 'Ana (livro)' });
};

function montar(extra: Partial<Ambiente> = {}, opcoes: { auditoriaFalha?: boolean } = {}) {
  reset();
  const nonces = new Set<string>();
  const entradas = {
    registrarNonce: vi.fn(async (_c: ContextoAcesso, d: { tenantId: string; nonceHash: string }) => {
      const chave = `${d.tenantId}|${d.nonceHash}`;
      if (nonces.has(chave)) return false; // o banco faz isto com INSERT ... ON CONFLICT: atômico
      nonces.add(chave);
      return true;
    }),
  };
  const auditoria = {
    registrar: vi.fn(async (_c: ContextoAcesso, e: { tipo: string }) => {
      if (opcoes.auditoriaFalha && e.tipo === 'acesso.entrada') throw new Error('banco fora');
    }),
  };
  const empresas = { obterTenant: vi.fn(async (_c: ContextoAcesso, id: string) => contas.get(id) ?? null) };
  const transacao = { executar: async <T>(_c: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<T>) => fn({} as TransacaoCtx) };
  const livro = {
    estadoDaPessoa: vi.fn(async (_c: ContextoAcesso, id: string) => livroPorPessoa.get(id) ?? { papel: null, ultimaRevogacaoEmMs: null, rotulo: null }),
  };
  const ambiente = {
    MODO_DEMONSTRACAO: false,
    NODE_ENV: 'development',
    WEB_URL: 'http://localhost:3100',
    DATABASE_URL: 'postgresql://x@127.0.0.1:5452/d',
    UPPCHANNEL_SEGREDO_ENTRADA: SEGREDO,
    SEGREDO_ENTRADA_ADMIN: ADMIN,
    ...extra,
  } as Ambiente;
  const uc = new EntrarUseCase(ambiente, empresas as never, auditoria as never, entradas as never, livro as never, transacao as never);
  return { uc, entradas, auditoria, empresas, livro };
}

const ctx = ContextoAcesso.sistema('teste-entrar');
const nonce = () => randomBytes(18).toString('base64url');
function link(company: string, mudar: { segredo?: string; exp?: number; nonce?: string; pessoaId?: string; pessoaNome?: string } = {}) {
  const exp = mudar.exp ?? Math.floor(Date.now() / 1000) + 120;
  const campos: CamposEntrada = {
    company,
    exp: String(exp),
    nonce: mudar.nonce ?? nonce(),
    ...(mudar.pessoaId === undefined ? {} : { pessoaId: mudar.pessoaId }),
    ...(mudar.pessoaNome === undefined ? {} : { pessoaNome: mudar.pessoaNome }),
  };
  return { company, exp, nonce: campos.nonce, ...(campos.pessoaId ? { pessoaId: campos.pessoaId } : {}), ...(campos.pessoaNome ? { pessoaNome: campos.pessoaNome } : {}), sig: assinar(mudar.segredo ?? (company === UPP ? ADMIN : SEGREDO), campos) };
}
async function recusada(p: Promise<unknown>) {
  const e = (await p.then(() => null, (x: unknown) => x)) as { codigo?: string; message?: string; status?: number } | null;
  expect(e, 'deveria ter recusado').not.toBeNull();
  return e!;
}

describe('EntrarUseCase', () => {
  it('link válido abre a sessão da conta, com a pessoa e o ator estável', async () => {
    const { uc, auditoria } = montar();
    const r = await uc.executar(ctx, link(CLIENTE, { pessoaId: 'p-1', pessoaNome: 'Maria Souza' }));
    expect(r.conta).toEqual({ id: CLIENTE, nome: 'Alfa', tipo: 'CLIENTE' });
    expect(r.pessoa).toEqual({ id: 'p-1', nome: 'Maria Souza' });
    expect(r.sessao.nome).toBe('Maria Souza via Uppchannel');
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tipo: 'acesso.entrada' }), expect.anything());
    const outra = await uc.executar(ctx, link(CLIENTE, { pessoaId: 'p-1' }));
    expect(outra.sessao.ator).toBe(r.sessao.ator);
  });

  it('toda recusa tem o mesmo status, código e mensagem; nada é gravado antes de a assinatura conferir', async () => {
    const { uc, entradas } = montar();
    const ok = link(CLIENTE);
    const casos = [
      { ...ok, sig: '0'.repeat(64) }, // assinatura errada
      { ...ok, sig: 'zz' }, // formato
      link(CLIENTE, { segredo: 'X'.repeat(40) }), // outro segredo
      link(CLIENTE, { exp: Math.floor(Date.now() / 1000) - 3600 }), // vencido (assinado certo)
      link(CLIENTE, { exp: Math.floor(Date.now() / 1000) + 3600 }), // validade longa demais
      link(randomUUID()), // conta inexistente
      { company: 'não-é-uuid' },
      'texto',
      null,
      { ...link(CLIENTE), extra: 1 }, // campo desconhecido (schema estrito)
    ];
    const erros = [];
    for (const c of casos) erros.push(await recusada(uc.executar(ctx, c)));
    for (const e of erros) {
      expect(e.status).toBe(401);
      expect(e.codigo).toBe(CODIGO_ACESSO_INDISPONIVEL);
      expect(e.message).toBe(MENSAGEM_ACESSO_INDISPONIVEL);
    }
    // Só as recusas por conta (depois da assinatura) poderiam tocar o nonce; nenhuma chegou lá.
    expect(entradas.registrarNonce).not.toHaveBeenCalled();
  });

  it('expiração: aceita até 300 s à frente e uma pequena tolerância para trás', async () => {
    const { uc } = montar();
    const agora = Math.floor(Date.now() / 1000);
    await expect(uc.executar(ctx, link(CLIENTE, { exp: agora + 280 }))).resolves.toBeDefined();
    await expect(uc.executar(ctx, link(CLIENTE, { exp: agora - 10 }))).resolves.toBeDefined();
    await recusada(uc.executar(ctx, link(CLIENTE, { exp: agora - 120 })));
    await recusada(uc.executar(ctx, link(CLIENTE, { exp: agora + 400 })));
  });

  it('replay: o mesmo link só vale uma vez, inclusive em chamadas simultâneas', async () => {
    const { uc } = montar();
    const l = link(CLIENTE);
    await expect(uc.executar(ctx, l)).resolves.toBeDefined();
    await recusada(uc.executar(ctx, l));

    const simultaneo = link(CLIENTE);
    const resultados = await Promise.allSettled(Array.from({ length: 8 }, () => uc.executar(ctx, simultaneo)));
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.filter((r) => r.status === 'rejected')).toHaveLength(7);
  });

  it('o mesmo nonce em outra conta é outro link (a assinatura inclui a conta)', async () => {
    const { uc } = montar();
    const n = nonce();
    await expect(uc.executar(ctx, link(CLIENTE, { nonce: n }))).resolves.toBeDefined();
    const outra = randomUUID();
    contas.set(outra, { id: outra, nome: 'Beta', master: false, ativo: true, acessoHabilitado: true });
    await expect(uc.executar(ctx, link(outra, { nonce: n }))).resolves.toBeDefined();
  });

  it('rotação: o segredo anterior só vale enquanto estiver configurado', async () => {
    const velho = link(CLIENTE, { segredo: ANTERIOR });
    await recusada(montar().uc.executar(ctx, velho));
    const { uc } = montar({ UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR: ANTERIOR });
    await expect(uc.executar(ctx, velho)).resolves.toBeDefined();
    await expect(uc.executar(ctx, link(CLIENTE))).resolves.toBeDefined(); // o atual continua valendo
  });

  it('conta desativada, sem acesso liberado ou inexistente é recusada sem consumir o nonce', async () => {
    const { uc, entradas } = montar();
    contas.set(CLIENTE, { ...contas.get(CLIENTE)!, acessoHabilitado: false });
    const l = link(CLIENTE);
    await recusada(uc.executar(ctx, l));
    contas.set(CLIENTE, { ...contas.get(CLIENTE)!, acessoHabilitado: true, ativo: false });
    await recusada(uc.executar(ctx, l));
    expect(entradas.registrarNonce).not.toHaveBeenCalled();
    contas.set(CLIENTE, { ...contas.get(CLIENTE)!, ativo: true });
    await expect(uc.executar(ctx, l)).resolves.toBeDefined(); // o mesmo link ainda não foi queimado
  });

  it('SEC-006: a conta Upp só entra por link assinado COM pessoaId; a conta cliente não precisa', async () => {
    const { uc } = montar();
    await recusada(uc.executar(ctx, link(UPP)));
    await recusada(uc.executar(ctx, link(UPP, { pessoaNome: 'Fulano' })));
    const r = await uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' }));
    expect(r.conta.tipo).toBe('UPP');
    expect(r.sessao.assinada).toBe(true);
    await expect(uc.executar(ctx, link(CLIENTE))).resolves.toBeDefined();
  });

  describe('ENTRADA_SEM_ASSINATURA=true (item 98): só a conta cliente entra sem assinatura', () => {
    const ligada = (extra: Partial<Ambiente> = {}) => montar({ ENTRADA_SEM_ASSINATURA: true, ...extra });

    it('só o id da conta cliente abre a sessão: não assinada, ator = conta, sem nonce nem leitura do livro', async () => {
      const { uc, entradas, livro } = ligada();
      const r = await uc.executar(ctx, { company: CLIENTE });
      expect(r.conta).toEqual({ id: CLIENTE, nome: 'Alfa', tipo: 'CLIENTE' });
      expect(r.sessao).toEqual({ tenantId: CLIENTE, tipo: 'CLIENTE', ator: CLIENTE, nome: 'Conta Alfa', pessoa: null, assinada: false });
      expect(r.pessoa).toBeNull();
      expect(entradas.registrarNonce).not.toHaveBeenCalled();
      expect(livro.estadoDaPessoa).not.toHaveBeenCalled();
      // o id em maiúsculas é a mesma conta
      await expect(uc.executar(ctx, { company: CLIENTE.toUpperCase() })).resolves.toMatchObject({ conta: { id: CLIENTE } });
    });

    it('a pessoa do link não foi verificada: o pessoaId é descartado, o nome é só rótulo e o ator continua sendo a conta', async () => {
      const { uc } = ligada();
      const r = await uc.executar(ctx, { company: CLIENTE, pessoaId: 'p-1', pessoaNome: ' Maria\u0007  Souza ' });
      expect(r.pessoa).toEqual({ nome: 'Maria Souza' });
      expect(r.sessao.pessoa).toEqual({ nome: 'Maria Souza' });
      expect(r.sessao.nome).toBe('Maria Souza via Uppchannel');
      expect(r.sessao.ator).toBe(CLIENTE);
      expect(r.sessao.ator).not.toBe(atorDaEntrada(CLIENTE, 'p-1'));
      expect(r.sessao.assinada).toBe(false);
    });

    it.each([
      ['em desenvolvimento', {}],
      ['em modo demonstração', { MODO_DEMONSTRACAO: true }],
      ['em produção', { NODE_ENV: 'production' }],
    ] as const)('%s: a conta Upp é SEMPRE recusada sem assinatura, mesmo com a pessoa de um MASTER', async (_n, extra) => {
      const { uc, entradas, livro, auditoria } = ligada(extra as Partial<Ambiente>);
      for (const c of [{ company: UPP }, { company: UPP.toUpperCase() }, { company: UPP, pessoaId: 'upp-1', pessoaNome: 'Ana' }, { company: UPP, sig: '' }]) {
        const e = await recusada(uc.executar(ctx, c));
        expect([e.status, e.codigo, e.message]).toEqual([401, CODIGO_ACESSO_INDISPONIVEL, MENSAGEM_ACESSO_INDISPONIVEL]);
      }
      expect(entradas.registrarNonce).not.toHaveBeenCalled();
      expect(livro.estadoDaPessoa).not.toHaveBeenCalled();
      const tipos = auditoria.registrar.mock.calls.map((c) => c[1] as { tipo: string; mudancas?: unknown });
      expect(tipos.some((e) => e.tipo === 'acesso.entrada')).toBe(false);
      expect(tipos.filter((e) => e.tipo === 'acesso.entrada_recusada').map((e) => e.mudancas)).toContainEqual({ motivo: 'sem_assinatura' });
      // com a variável ligada, a conta Upp segue entrando pelo link assinado com a pessoa
      await expect(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' }))).resolves.toMatchObject({ sessao: { assinada: true } });
    });

    it('conta inexistente, desativada ou sem acesso liberado é recusada com a mesma resposta', async () => {
      const { uc, auditoria } = ligada();
      const respostas = [await recusada(uc.executar(ctx, { company: randomUUID() }))];
      contas.set(CLIENTE, { ...contas.get(CLIENTE)!, acessoHabilitado: false });
      respostas.push(await recusada(uc.executar(ctx, { company: CLIENTE })));
      contas.set(CLIENTE, { ...contas.get(CLIENTE)!, acessoHabilitado: true, ativo: false });
      respostas.push(await recusada(uc.executar(ctx, { company: CLIENTE })));
      for (const e of respostas) expect([e.status, e.codigo, e.message]).toEqual([401, CODIGO_ACESSO_INDISPONIVEL, MENSAGEM_ACESSO_INDISPONIVEL]);
      expect(auditoria.registrar.mock.calls.some((c) => (c[1] as { tipo: string }).tipo === 'acesso.entrada')).toBe(false);
    });

    it('link com sig, exp ou nonce não cai no caminho sem assinatura: assinatura errada, vazia ou pela metade continua recusada', async () => {
      const { uc, auditoria } = ligada();
      const bom = link(CLIENTE);
      const casos: unknown[] = [
        { ...bom, sig: '0'.repeat(64) },
        { ...bom, sig: '' },
        { company: CLIENTE, sig: '' },
        { company: CLIENTE, exp: bom.exp },
        { company: CLIENTE, nonce: bom.nonce },
        { company: CLIENTE, exp: bom.exp, nonce: bom.nonce },
        { ...link(CLIENTE, { segredo: ADMIN }) }, // segredo da conta Upp não abre conta cliente
        { company: CLIENTE, extra: 1 },
        { company: 'nao-e-uuid' },
      ];
      for (const c of casos) await recusada(uc.executar(ctx, c));
      expect(auditoria.registrar.mock.calls.some((c) => (c[1] as { tipo: string }).tipo === 'acesso.entrada')).toBe(false);
      // o link assinado continua valendo, com sessão assinada e nonce de uso único
      const r = await uc.executar(ctx, bom);
      expect(r.sessao.assinada).toBe(true);
      await recusada(uc.executar(ctx, bom));
    });

    it('toda entrada sem assinatura é auditada na conta, com a marca e sem dado da pessoa; a assinada não leva a marca', async () => {
      const { uc, auditoria } = ligada();
      await uc.executar(ctx, { company: CLIENTE, pessoaId: 'p-1', pessoaNome: 'Maria' });
      await uc.executar(ctx, { company: CLIENTE });
      await uc.executar(ctx, link(CLIENTE));
      const entradasAuditadas = auditoria.registrar.mock.calls.map((c) => c[1] as { tipo: string; tenantId: string; mudancas?: unknown; resumo: string }).filter((e) => e.tipo === 'acesso.entrada');
      expect(entradasAuditadas.map((e) => [e.tenantId, e.resumo, e.mudancas])).toEqual([
        [CLIENTE, 'Entrada sem assinatura pela conta Alfa.', { assinada: false }],
        [CLIENTE, 'Entrada sem assinatura pela conta Alfa.', { assinada: false }],
        [CLIENTE, 'Entrada pela conta Alfa.', undefined],
      ]);
      expect(JSON.stringify(entradasAuditadas)).not.toContain('p-1');
    });

    it('falha ao auditar IMPEDE a entrada sem assinatura (sem registro não há sessão); a assinada segue entrando', async () => {
      const { uc } = montar({ ENTRADA_SEM_ASSINATURA: true }, { auditoriaFalha: true });
      await expect(uc.executar(ctx, { company: CLIENTE })).rejects.toThrow('banco fora');
      await expect(uc.executar(ctx, link(CLIENTE))).resolves.toMatchObject({ sessao: { assinada: true } });
    });
  });

  describe('ENTRADA_SEM_ASSINATURA desligada (padrão): sem assinatura não há entrada, em nenhum modo', () => {
    it.each([
      ['fora da demonstração', {}],
      ['em modo demonstração', { MODO_DEMONSTRACAO: true }],
      ['em produção', { NODE_ENV: 'production' }],
    ] as const)('%s: só o id da conta é recusado, para cliente e para a Upp, sem nonce nem auditoria de entrada', async (_n, extra) => {
      const { uc, entradas, auditoria, livro } = montar(extra as Partial<Ambiente>);
      const casos: unknown[] = [
        { company: CLIENTE },
        { company: UPP },
        { company: UPP.toUpperCase() },
        { company: CLIENTE, pessoaId: 'p-1', pessoaNome: 'Maria' },
        { company: UPP, pessoaId: 'upp-1', pessoaNome: 'Ana' }, // nem com a pessoa de um MASTER
        { company: CLIENTE, sig: '' },
        { company: UPP, sig: '' },
      ];
      for (const c of casos) {
        const e = await recusada(uc.executar(ctx, c));
        expect([e.status, e.codigo, e.message]).toEqual([401, CODIGO_ACESSO_INDISPONIVEL, MENSAGEM_ACESSO_INDISPONIVEL]);
      }
      expect(entradas.registrarNonce).not.toHaveBeenCalled();
      expect(livro.estadoDaPessoa).not.toHaveBeenCalled();
      expect(auditoria.registrar.mock.calls.some((c) => (c[1] as { tipo: string }).tipo === 'acesso.entrada')).toBe(false);
    });

    it('a recusa por falta de assinatura fica na auditoria da conta com o motivo, sem dados da pessoa', async () => {
      const { uc, auditoria } = montar({ MODO_DEMONSTRACAO: true });
      await recusada(uc.executar(ctx, { company: UPP, pessoaId: 'upp-1', pessoaNome: 'Ana' }));
      const recusas = auditoria.registrar.mock.calls.map((c) => c[1] as { tipo: string; mudancas?: unknown }).filter((e) => e.tipo === 'acesso.entrada_recusada');
      expect(recusas).toHaveLength(1);
      expect(recusas[0]!.mudancas).toEqual({ motivo: 'sem_assinatura' });
      expect(JSON.stringify(recusas)).not.toContain('upp-1');
    });

    it('em modo demonstração o link assinado segue valendo; a assinatura errada continua recusada e a Upp ainda exige pessoaId', async () => {
      const { uc, entradas } = montar({ MODO_DEMONSTRACAO: true });
      await expect(uc.executar(ctx, link(CLIENTE, { pessoaId: 'p-1' }))).resolves.toBeDefined();
      expect(entradas.registrarNonce).toHaveBeenCalledTimes(1);
      await recusada(uc.executar(ctx, { ...link(CLIENTE), sig: '0'.repeat(64) }));
      await recusada(uc.executar(ctx, link(UPP)));
      await expect(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' }))).resolves.toBeDefined();
    });

    it('auditoria da entrada assinada: a do cliente não leva marcas; nada sensível é gravado', async () => {
      const { uc, auditoria } = montar();
      await uc.executar(ctx, link(CLIENTE));
      const entradas = auditoria.registrar.mock.calls.map((c) => c[1] as { tipo: string; mudancas?: unknown; resumo: string }).filter((e) => e.tipo === 'acesso.entrada');
      expect(entradas).toHaveLength(1);
      expect(entradas[0]!.mudancas).toBeUndefined();
      expect(entradas[0]!.resumo).not.toContain('sem assinatura');
      expect(JSON.stringify(entradas)).not.toContain(SEGREDO);
    });
  });

  it('item 11: falha ao auditar a entrada não queima o link nem derruba a entrada', async () => {
    const { uc, entradas } = montar({}, { auditoriaFalha: true });
    const r = await uc.executar(ctx, link(CLIENTE));
    expect(r.conta.id).toBe(CLIENTE);
    expect(entradas.registrarNonce).toHaveBeenCalledTimes(1);
  });

  it('a auditoria de recusa é amostrada por conta e motivo e nunca grava assinatura, nonce nem segredo', async () => {
    const { uc, auditoria } = montar();
    const ruim = { ...link(CLIENTE), sig: '0'.repeat(64) };
    for (let i = 0; i < 5; i++) await recusada(uc.executar(ctx, ruim));
    const recusas = auditoria.registrar.mock.calls.filter((c) => (c[1] as { tipo: string }).tipo === 'acesso.entrada_recusada');
    expect(recusas).toHaveLength(1);
    const texto = JSON.stringify(recusas);
    expect(texto).not.toContain(ruim.nonce);
    expect(texto).not.toContain(ruim.sig);
    expect(texto).not.toContain(SEGREDO);
    // conta inexistente: nenhuma linha de auditoria (não se grava lixo de quem chuta uuid)
    const antes = auditoria.registrar.mock.calls.length;
    await recusada(uc.executar(ctx, link(randomUUID())));
    expect(auditoria.registrar.mock.calls.length).toBe(antes);
  });
});

describe('P9 (U5): segredo por tipo de conta e papel da conta Upp', () => {
  const papelDaAuditoria = (auditoria: { registrar: { mock: { calls: unknown[][] } } }) =>
    (auditoria.registrar.mock.calls.find((c) => (c[1] as { tipo: string }).tipo === 'acesso.entrada') as [ContextoAcesso, { mudancas?: Record<string, unknown> }])!;

  it('sig inválida dá 401 (a pessoa concedida não muda nada)', async () => {
    const { uc } = montar();
    await recusada(uc.executar(ctx, { ...link(UPP, { pessoaId: 'upp-1' }), sig: 'x'.repeat(64) }));
  });

  it('link da conta Upp assinado com o segredo do Uppchannel dá 401; com o de administrador (atual ou anterior) e pessoa concedida dá MASTER', async () => {
    const { uc, auditoria } = montar({ SEGREDO_ENTRADA_ADMIN_ANTERIOR: ADMIN_ANTERIOR });
    await recusada(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1', segredo: SEGREDO })));
    const r = await uc.executar(ctx, link(UPP, { pessoaId: 'upp-1', pessoaNome: 'Nome do link' }));
    expect(r.sessao.assinada).toBe(true);
    expect(r.sessao.ator).toBe(atorDaEntrada(UPP, 'upp-1'));
    const [ctxAud, evento] = papelDaAuditoria(auditoria);
    expect(ctxAud.papel).toBe('MASTER');
    expect(ctxAud.usuarioNome).toBe('Ana (livro)'); // nome do livro, não do link (SEC-9)
    expect(evento.mudancas).toEqual({ assinada: true, pessoaId: 'upp-1', origemAssinatura: 'servidor' });
    await expect(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1', segredo: ADMIN_ANTERIOR }))).resolves.toBeDefined();
  });

  it('acesso de equipe: a entrada é auditada como UPP, com o nome do livro', async () => {
    const { uc, auditoria } = montar();
    livroPorPessoa.set('eva', { papel: 'UPP', ultimaRevogacaoEmMs: null, rotulo: 'Eva (livro)' });
    await uc.executar(ctx, link(UPP, { pessoaId: 'eva', pessoaNome: 'Nome do link' }));
    const [ctxAud] = papelDaAuditoria(auditoria);
    expect(ctxAud).toMatchObject({ papel: 'UPP', usuarioNome: 'Eva (livro)' });
  });

  it('link de conta cliente assinado com o segredo de administrador dá 401', async () => {
    const { uc } = montar();
    await recusada(uc.executar(ctx, link(CLIENTE, { segredo: ADMIN })));
  });

  it('assinada sem concessão, ou de pessoa fictícia fora de dev/test, abre a sessão restrita', async () => {
    const { uc, auditoria } = montar();
    const sem = await uc.executar(ctx, link(UPP, { pessoaId: 'sem-concessao' }));
    expect(sem.sessao.assinada).toBe(true);
    expect(papelDaAuditoria(auditoria)[0].papel).toBe('UPP_SEM_ACESSO');

    const dev = montar();
    livroPorPessoa.set('demo-upp', { papel: 'MASTER', ultimaRevogacaoEmMs: null, rotulo: 'Demo' });
    livroPorPessoa.set('Demo-Upp', { papel: 'MASTER', ultimaRevogacaoEmMs: null, rotulo: 'Demo' });
    await dev.uc.executar(ctx, link(UPP, { pessoaId: 'demo-upp' }));
    expect(papelDaAuditoria(dev.auditoria)[0].papel).toBe('MASTER');
    const prod = montar({ NODE_ENV: 'production' });
    livroPorPessoa.set('Demo-Upp', { papel: 'MASTER', ultimaRevogacaoEmMs: null, rotulo: 'Demo' });
    await prod.uc.executar(ctx, link(UPP, { pessoaId: 'Demo-Upp' }));
    expect(papelDaAuditoria(prod.auditoria)[0].papel).toBe('UPP_SEM_ACESSO');
  });

  it('pessoa revogada há menos de 30 s não entra (mesmo reconcedida); o 503 do livro não queima o nonce', async () => {
    const { uc, entradas, livro } = montar();
    livroPorPessoa.set('upp-1', { papel: 'MASTER', ultimaRevogacaoEmMs: Date.now() - 5_000, rotulo: 'Ana' });
    await recusada(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' })));
    livroPorPessoa.set('upp-1', { papel: 'MASTER', ultimaRevogacaoEmMs: Date.now() - 60_000, rotulo: 'Ana' });
    await expect(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' }))).resolves.toBeDefined();
    const antes = entradas.registrarNonce.mock.calls.length;
    livro.estadoDaPessoa.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    await expect(uc.executar(ctx, link(UPP, { pessoaId: 'upp-1' }))).rejects.toMatchObject({ status: 503 });
    expect(entradas.registrarNonce.mock.calls.length).toBe(antes);
  });

  it('pessoa_obrigatoria continua: link assinado da conta Upp sem pessoaId dá 401', async () => {
    const { uc } = montar();
    await recusada(uc.executar(ctx, link(UPP)));
  });
});
