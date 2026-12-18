import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Transacao, TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { HabilidadesRepositorio } from '../application/ports/habilidades-repositorio.port';
import { AtualizarHabilidadeUseCase } from '../application/use-cases/atualizar-habilidade.use-case';
import { ListarCatalogoHabilidadesUseCase } from '../application/use-cases/listar-catalogo-habilidades.use-case';
import { ListarHabilidadesUseCase } from '../application/use-cases/listar-habilidades.use-case';

const de = (papel: 'MASTER' | 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR') =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId: randomUUID(), papel, requestId: 'teste' });
const catalogo = [{ chave: 'a', nome: 'A' }, { chave: 'b', nome: 'B' }];

function montar() {
  const repo = { listar: vi.fn(async () => catalogo), obter: vi.fn(async () => ({ chave: 'a' })), atualizar: vi.fn(async () => ({ chave: 'a' })) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const transacao = { executar: (_c: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<unknown>) => fn({} as TransacaoCtx) } as unknown as Transacao;
  const listar = new ListarHabilidadesUseCase(repo as unknown as HabilidadesRepositorio);
  return {
    repo,
    auditoria,
    listar,
    catalogo: new ListarCatalogoHabilidadesUseCase(listar),
    atualizar: new AtualizarHabilidadeUseCase(repo as unknown as HabilidadesRepositorio, auditoria as unknown as AuditoriaApi, transacao),
  };
}

describe('SEC-3: GET /skills e PATCH /skills/:chave checam MASTER no caso de uso', () => {
  it.each(['UPP', 'UPP_SEM_ACESSO', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const)('papel %s: catálogo e atualização recebem 403 sem tocar o repositório', async (papel) => {
    const m = montar();
    await expect(m.catalogo.executar(de(papel))).rejects.toMatchObject({ status: 403 });
    await expect(m.atualizar.executar(de(papel), 'a', { habilitada: false })).rejects.toMatchObject({ status: 403 });
    expect(m.repo.listar).not.toHaveBeenCalled();
    expect(m.repo.atualizar).not.toHaveBeenCalled();
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('MASTER lista o catálogo', async () => {
    const m = montar();
    expect(await m.catalogo.executar(de('MASTER'))).toEqual(catalogo);
  });

  it('o caminho da HabilidadesApi (ListarHabilidadesUseCase) segue sem a checagem de papel', async () => {
    const m = montar();
    expect(await m.listar.executar(de('CLIENTE_GESTOR'))).toEqual(catalogo);
  });
});
