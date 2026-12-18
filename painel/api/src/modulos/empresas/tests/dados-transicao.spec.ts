import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { AlterarDadosEmpresaUseCase } from '../application/use-cases/alterar-dados-empresa.use-case';
import type { EmpresaDetalhada } from '../domain/empresa';
import { alterarDadosSchema, criarEmpresaSchema } from '../presentation/schemas/empresas.schema';
import { empresaParaCliente, empresaParaUpp } from '../presentation/schemas/serializadores';

// Rota de transição `/tenants/.../dados` (DEV-364): o horário de atendimento saiu do cadastro (EMP-2); setor, diferenciais e público-alvo
// saíram de `tenants` e vivem só no rascunho e nas versões da empresa (EMP-4). Ficam o nome interno (só a Upp) e os produtos (até a E3).

const idA = '11111111-1111-4111-8111-111111111111';
const idB = '22222222-2222-4222-8222-222222222222';

function montar() {
  const repositorio = { buscarPorId: vi.fn(async () => detalhada()), atualizar: vi.fn(async () => detalhada()) };
  const auditoria = { registrar: vi.fn(async (_c: unknown, _e: { tipo: string }, _t?: unknown) => undefined) };
  const transacao = { executar: vi.fn(async (_c, fn) => fn({})) };
  const uc = new AlterarDadosEmpresaUseCase(repositorio as never, transacao as never, auditoria as never);
  return { uc, repositorio, auditoria };
}

const gestor = (tenantId: string) => ContextoAcesso.deUsuario({ usuarioId: 'u1', usuarioNome: 'Gestora Fictícia', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'r' });
const leitor = ContextoAcesso.deUsuario({ usuarioId: 'u2', usuarioNome: 'Operador Fictício', tenantId: idA, papel: 'CLIENTE_LEITOR', requestId: 'r' });
const upp = ContextoAcesso.deUsuario({ usuarioId: 'u3', usuarioNome: 'Upp Fictícia', tenantId: idA, papel: 'MASTER', requestId: 'r' });

const detalhada = (): EmpresaDetalhada =>
  ({
    id: idA, slug: 'demo', nome: 'Fantasia Fictícia', master: false, ativo: true, acessoHabilitado: true, limiteAgentes: 3,
    produtos: 'Celulares', sessoesValidasDesde: new Date(0),
    integracao: { uppchannelConfigurada: false }, criadoEm: new Date(0), atualizadoEm: new Date(0),
  }) as unknown as EmpresaDetalhada;

describe('dados da empresa: rota de transição', () => {
  it('PATCH aceita só o nome e os produtos; horário, setor, diferenciais e público-alvo são recusados (400 por campo desconhecido)', () => {
    for (const campo of ['horarioAtendimento', 'setor', 'diferenciais', 'publicoAlvo']) {
      expect(alterarDadosSchema.safeParse({ [campo]: 'x' }).success, campo).toBe(false);
    }
    expect(alterarDadosSchema.safeParse({ nome: 'Outro nome' }).success).toBe(true);
    expect(alterarDadosSchema.safeParse({ nome: 'x' }).success).toBe(false);
    expect(alterarDadosSchema.safeParse({ produtos: 'Celulares' }).success).toBe(true);
    expect(alterarDadosSchema.safeParse({}).success).toBe(true);
  });

  it('a criação continua sem horário; setor, diferenciais e público-alvo da criação seguem aceitos (vão para o rascunho da empresa)', () => {
    expect(criarEmpresaSchema.safeParse({ company: idA, nome: 'Nova Empresa', horarioAtendimento: 'x' }).success).toBe(false);
    expect(criarEmpresaSchema.safeParse({ company: idA, nome: 'Nova Empresa', setor: 'a', produtos: 'b', diferenciais: 'c', publicoAlvo: 'd' }).success).toBe(true);
  });

  it('GET devolve o nome mostrado e os produtos, para Upp e cliente; sem setor, diferenciais, público-alvo nem horário', () => {
    for (const r of [empresaParaUpp(detalhada()), empresaParaCliente(detalhada())]) {
      expect(r.nome).toBe('Fantasia Fictícia');
      expect(r.produtos).toBe('Celulares');
      for (const saiu of ['setor', 'diferenciais', 'publicoAlvo', 'horarioAtendimento']) expect(Object.keys(r), saiu).not.toContain(saiu);
    }
  });

  it('nome interno: a Upp altera em qualquer empresa; o gestor recebe CAMPO_BLOQUEADO e nada é gravado', async () => {
    const { uc, repositorio } = montar();
    await uc.executar(upp, idB, { nome: 'Nome interno novo' });
    expect(repositorio.atualizar).toHaveBeenCalledWith(expect.anything(), idB, { nome: 'Nome interno novo' }, expect.anything());
    repositorio.atualizar.mockClear();
    await expect(uc.executar(gestor(idA), idA, { nome: 'Nome novo' })).rejects.toMatchObject({ codigo: 'CAMPO_BLOQUEADO' });
    await expect(uc.executar(gestor(idA), idA, { produtos: 'Celulares', nome: 'Nome novo' })).rejects.toBeInstanceOf(ErroProibido);
    expect(repositorio.atualizar).not.toHaveBeenCalled();
  });

  it('gestor grava os campos dele e a auditoria lista só os nomes dos campos; leitor e outra empresa são recusados', async () => {
    const { uc, repositorio, auditoria } = montar();
    await uc.executar(gestor(idA), idA, { produtos: 'Texto reservado dos produtos' });
    expect(repositorio.atualizar).toHaveBeenCalledTimes(1);
    const evento = JSON.stringify(auditoria.registrar.mock.calls);
    expect(evento).toContain('produtos');
    expect(evento).not.toContain('Texto reservado');
    repositorio.atualizar.mockClear();
    auditoria.registrar.mockClear();
    await expect(uc.executar(leitor, idA, { produtos: 'x' })).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.executar(gestor(idA), idB, { produtos: 'x' })).rejects.toBeInstanceOf(ErroProibido);
    expect(repositorio.atualizar).not.toHaveBeenCalled();
    expect(auditoria.registrar.mock.calls.map((c) => c[1].tipo)).toEqual(['acesso.negado']);
  });
});
