import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroIndisponivel } from '../../../compartilhado/domain/erros';
import { EVENTO_SESSAO_INVALIDADA } from '../../../compartilhado/domain/evento';
import type { DadosSessao } from '../../../compartilhado/http/sessao.service';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { ValidarSessaoService } from '../application/use-cases/validar-sessao.service';
import type { ConcessaoDaPessoa } from '../domain/services/papel-da-sessao';
import { atorDaEntrada } from '../domain/services/link-entrada';

const TENANT = randomUUID();
interface Conta { id: string; ativo: boolean; master: boolean; acessoHabilitado: boolean; sessoesValidasDesde: Date }
let conta: Conta | null;
const sessao = (mudar: Partial<DadosSessao> = {}): DadosSessao => ({
  tenantId: TENANT, tipo: 'CLIENTE', ator: randomUUID(), nome: 'x', pessoa: null, assinada: false, emitidaEmMs: Date.now(), ...mudar,
});
/** Sessão da conta Upp assinada para uma pessoa (vínculo `sub = atorDaEntrada(tid, pessoa.id)`). */
const sessaoUppAssinada = (pessoaId: string, mudar: Partial<DadosSessao> = {}) =>
  sessao({ tipo: 'UPP', ator: atorDaEntrada(TENANT, pessoaId), pessoa: { id: pessoaId }, assinada: true, nome: 'do link', ...mudar });
const sessaoUppSemAssinatura = (mudar: Partial<DadosSessao> = {}) => sessao({ tipo: 'UPP', ator: TENANT, nome: 'Conta Upp', ...mudar });

const vigente = (rotulo = 'Ana do livro'): ConcessaoDaPessoa => ({ papel: 'MASTER', ultimaRevogacaoEmMs: null, rotulo });
const ambienteDev = { NODE_ENV: 'development', WEB_URL: 'http://localhost:3100', DATABASE_URL: 'postgresql://x@127.0.0.1:5452/d' } as Ambiente;

function montar(estado: (id: string) => Promise<ConcessaoDaPessoa> = async () => vigente(), ambiente: Ambiente = ambienteDev) {
  const empresas = { obterTenant: vi.fn(async () => conta) };
  const eventos = { emitir: vi.fn() };
  const livro = { estadoDaPessoa: vi.fn(async (_c: unknown, id: string) => estado(id)) };
  return { svc: new ValidarSessaoService(empresas as never, livro as never, eventos as never, ambiente), empresas, eventos, livro };
}

beforeEach(() => {
  vi.useFakeTimers();
  conta = { id: TENANT, ativo: true, master: false, acessoHabilitado: true, sessoesValidasDesde: new Date(0) };
});
afterEach(() => vi.useRealTimers());
const contaUpp = () => (conta = { id: TENANT, ativo: true, master: true, acessoHabilitado: false, sessoesValidasDesde: new Date(0) });

describe('ValidarSessaoService: conta cliente (sem mudança)', () => {
  it('conta ativa e liberada, tipo coerente: CLIENTE_GESTOR com o ator do cookie', async () => {
    const dados = sessao();
    expect(await montar().svc.resolver(dados)).toEqual({ papel: 'CLIENTE_GESTOR', usuarioId: dados.ator, usuarioNome: 'x' });
  });

  it('conta inexistente, desativada ou sem acesso liberado: não vale', async () => {
    const { svc } = montar();
    conta = null;
    expect(await svc.resolver(sessao())).toBeNull();
    svc.invalidarTudo();
    conta = { id: TENANT, ativo: false, master: false, acessoHabilitado: true, sessoesValidasDesde: new Date(0) };
    expect(await svc.resolver(sessao())).toBeNull();
    svc.invalidarTudo();
    conta = { id: TENANT, ativo: true, master: false, acessoHabilitado: false, sessoesValidasDesde: new Date(0) };
    expect(await svc.resolver(sessao())).toBeNull();
  });

  it('o tipo do cookie precisa bater com tenants.master (cliente não vira Upp nem o contrário)', async () => {
    const { svc } = montar();
    expect(await svc.resolver(sessaoUppSemAssinatura())).toBeNull(); // conta é cliente
    svc.invalidarTudo();
    contaUpp();
    expect(await svc.resolver(sessao({ tipo: 'CLIENTE' }))).toBeNull(); // conta é Upp
  });

  it('revogação por conta: cookie emitido antes do marcador não vale, o posterior vale (a decisão não fica no cache)', async () => {
    const { svc } = montar();
    const marcador = Date.now();
    conta = { ...conta!, sessoesValidasDesde: new Date(marcador) };
    expect(await svc.resolver(sessao({ emitidaEmMs: marcador - 1 }))).toBeNull();
    expect((await svc.resolver(sessao({ emitidaEmMs: marcador })))?.papel).toBe('CLIENTE_GESTOR');
    expect((await svc.resolver(sessao({ emitidaEmMs: marcador + 5000 })))?.papel).toBe('CLIENTE_GESTOR');
  });

  it('item 12: conta nova (marcador na época) nunca derruba sessão recém-emitida', async () => {
    expect((await montar().svc.resolver(sessao({ emitidaEmMs: Date.now() })))?.papel).toBe('CLIENTE_GESTOR');
  });

  it('cache de 15 s; invalidarConta limpa e emite sessao.invalidada para fechar o SSE', async () => {
    const { svc, empresas, eventos } = montar();
    await svc.resolver(sessao());
    await svc.resolver(sessao());
    expect(empresas.obterTenant).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(16_000);
    await svc.resolver(sessao());
    expect(empresas.obterTenant).toHaveBeenCalledTimes(2);

    conta = { ...conta!, acessoHabilitado: false };
    expect((await svc.resolver(sessao()))?.papel).toBe('CLIENTE_GESTOR'); // ainda no cache
    svc.invalidarConta(TENANT);
    expect(await svc.resolver(sessao())).toBeNull();
    expect(eventos.emitir).toHaveBeenCalledWith(expect.objectContaining({ nome: EVENTO_SESSAO_INVALIDADA, tenantId: TENANT }));
  });

  it('U8: clientes com pessoaId diferentes compartilham a chave tenantId|tipo (uma consulta só)', async () => {
    const { svc, empresas, livro } = montar();
    await svc.resolver(sessao({ pessoa: { id: 'a' }, assinada: true }));
    await svc.resolver(sessao({ pessoa: { id: 'b' }, assinada: false }));
    expect(empresas.obterTenant).toHaveBeenCalledTimes(1);
    expect(livro.estadoDaPessoa).not.toHaveBeenCalled(); // conta cliente nunca consulta o livro
  });
});

describe('ValidarSessaoService: conta Upp (P9)', () => {
  beforeEach(contaUpp);

  it('sem assinatura: UPP_SEM_ACESSO com usuarioId = conta; nunca consulta o livro (C5)', async () => {
    const { svc, livro } = montar();
    expect(await svc.resolver(sessaoUppSemAssinatura())).toEqual({ papel: 'UPP_SEM_ACESSO', usuarioId: TENANT, usuarioNome: 'Conta Upp' });
    expect(livro.estadoDaPessoa).not.toHaveBeenCalled();
  });

  it('sem assinatura com `sub` diferente da conta (ator de um administrador) é inválida (SEC-13)', async () => {
    const { svc } = montar();
    expect(await svc.resolver(sessaoUppSemAssinatura({ ator: atorDaEntrada(TENANT, 'upp-1') }))).toBeNull();
  });

  it('assinada: exige pessoa e sub = atorDaEntrada(tid, pessoa.id); outro sub ou sem pessoa é inválida', async () => {
    const { svc } = montar();
    expect(await svc.resolver(sessaoUppAssinada('upp-1', { ator: randomUUID() }))).toBeNull();
    expect(await svc.resolver(sessaoUppAssinada('upp-1', { pessoa: null }))).toBeNull();
    expect(await svc.resolver(sessaoUppAssinada('upp-1', { ator: TENANT }))).toBeNull();
  });

  it('assinada com concessão vigente: MASTER, ator da pessoa e nome do LIVRO (não o do link)', async () => {
    const { svc } = montar();
    const dados = sessaoUppAssinada('upp-1');
    expect(await svc.resolver(dados)).toEqual({ papel: 'MASTER', usuarioId: dados.ator, usuarioNome: 'Ana do livro' });
  });

  it('acesso de equipe: UPP, com o nome do LIVRO (não o do link)', async () => {
    const { svc } = montar(async () => ({ papel: 'UPP', ultimaRevogacaoEmMs: null, rotulo: 'Eva do livro' }));
    const dados = sessaoUppAssinada('upp-1');
    expect(await svc.resolver(dados)).toEqual({ papel: 'UPP', usuarioId: dados.ator, usuarioNome: 'Eva do livro' });
  });

  it('assinada sem concessão: UPP_SEM_ACESSO; cookie anterior à última revogação (+30 s): inválido, mesmo reconcedida', async () => {
    const semConcessao = montar(async () => ({ papel: null, ultimaRevogacaoEmMs: null, rotulo: null }));
    expect((await semConcessao.svc.resolver(sessaoUppAssinada('upp-1')))?.papel).toBe('UPP_SEM_ACESSO');
    const revogada = Date.now() - 10_000;
    const reconcedida = montar(async () => ({ papel: 'MASTER', ultimaRevogacaoEmMs: revogada, rotulo: 'Ana' }));
    expect(await reconcedida.svc.resolver(sessaoUppAssinada('upp-1', { emitidaEmMs: revogada - 1000 }))).toBeNull();
    expect(await reconcedida.svc.resolver(sessaoUppAssinada('upp-1', { emitidaEmMs: revogada + 5_000 }))).toBeNull();
    expect((await reconcedida.svc.resolver(sessaoUppAssinada('upp-1', { emitidaEmMs: revogada + 30_000 })))?.papel).toBe('MASTER');
  });

  it('C4: erro ao ler o livro dá 503 e nada vai para o cache (a próxima chamada consulta de novo)', async () => {
    let falhar = true;
    const { svc, livro } = montar(async () => {
      if (falhar) throw new ErroIndisponivel('x', 'SESSAO_INDISPONIVEL');
      return vigente();
    });
    await expect(svc.resolver(sessaoUppAssinada('upp-1'))).rejects.toMatchObject({ status: 503, codigo: 'SESSAO_INDISPONIVEL' });
    falhar = false;
    expect((await svc.resolver(sessaoUppAssinada('upp-1')))?.papel).toBe('MASTER');
    expect(livro.estadoDaPessoa).toHaveBeenCalledTimes(2);
  });

  it('U8 (SEC-6): invalidarPessoa durante o await impede gravar a resposta velha; a próxima chamada não devolve MASTER', async () => {
    let liberar!: (c: ConcessaoDaPessoa) => void;
    let primeira = true;
    const { svc, livro } = montar(() => {
      if (primeira) {
        primeira = false;
        return new Promise<ConcessaoDaPessoa>((r) => (liberar = r));
      }
      return Promise.resolve({ papel: null, ultimaRevogacaoEmMs: Date.now(), rotulo: 'Ana' });
    });
    const emAndamento = svc.resolver(sessaoUppAssinada('upp-1'));
    await vi.advanceTimersByTimeAsync(0);
    svc.invalidarPessoa('upp-1'); // revogação neste processo, enquanto a consulta velha ainda não voltou
    liberar(vigente());
    await emAndamento;
    const depois = await svc.resolver(sessaoUppAssinada('upp-1', { emitidaEmMs: Date.now() - 60_000 }));
    expect(livro.estadoDaPessoa).toHaveBeenCalledTimes(2); // a resposta velha não foi para o cache
    expect(depois).toBeNull(); // revogada há menos de 30 s do cookie: nunca MASTER
  });

  it('invalidarPessoa limpa só as entradas da pessoa; o cache vale 15 s', async () => {
    const { svc, livro } = montar();
    await svc.resolver(sessaoUppAssinada('upp-1'));
    await svc.resolver(sessaoUppAssinada('upp-2'));
    await svc.resolver(sessaoUppAssinada('upp-1'));
    expect(livro.estadoDaPessoa).toHaveBeenCalledTimes(2);
    svc.invalidarPessoa('upp-1');
    await svc.resolver(sessaoUppAssinada('upp-1'));
    await svc.resolver(sessaoUppAssinada('upp-2'));
    expect(livro.estadoDaPessoa).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(16_000);
    await svc.resolver(sessaoUppAssinada('upp-2'));
    expect(livro.estadoDaPessoa).toHaveBeenCalledTimes(4);
  });

  it('pessoa fictícia (prefixo reservado): MASTER só com aceitaFicticios; em produção, sessão restrita', async () => {
    const prod = montar(async () => vigente(), { NODE_ENV: 'production', WEB_URL: 'https://painel.exemplo.com.br', DATABASE_URL: 'postgresql://x@db.exemplo.com.br/d' } as Ambiente);
    expect((await prod.svc.resolver(sessaoUppAssinada('demo-upp')))?.papel).toBe('UPP_SEM_ACESSO');
    expect((await montar().svc.resolver(sessaoUppAssinada('demo-upp')))?.papel).toBe('MASTER');
  });
});
