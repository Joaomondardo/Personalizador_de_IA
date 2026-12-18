import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { AlterarDadosEmpresaUseCase } from '../application/use-cases/alterar-dados-empresa.use-case';
import type { EmpresaDetalhada } from '../domain/empresa';
import { alterarDadosSchema, criarEmpresaSchema } from '../presentation/schemas/empresas.schema';
import { empresaParaCliente, empresaParaUpp } from '../presentation/schemas/serializadores';

const HORARIO = 'Segunda a sexta, das 8h às 18h. Fechado em feriados.';
const idA = '11111111-1111-4111-8111-111111111111';
const idB = '22222222-2222-4222-8222-222222222222';

const detalhada = (extra: Partial<EmpresaDetalhada> = {}): EmpresaDetalhada =>
  ({
    id: idA, slug: 'demo', nome: 'Demo', master: false, ativo: true, acessoHabilitado: true, limiteAgentes: 3,
    setor: '', produtos: '', diferenciais: '', publicoAlvo: '', horarioAtendimento: HORARIO, sessoesValidasDesde: new Date(0),
    integracao: { uppchannelConfigurada: false }, criadoEm: new Date(0), atualizadoEm: new Date(0), ...extra,
  }) as unknown as EmpresaDetalhada;

function montar() {
  const repositorio = { buscarPorId: vi.fn(async () => detalhada()), atualizar: vi.fn(async (_c, _id, p) => detalhada(p)) };
  const auditoria = { registrar: vi.fn(async (_c: unknown, _e: { tipo: string }, _t?: unknown) => undefined) };
  const transacao = { executar: vi.fn(async (_c, fn) => fn({})) };
  const uc = new AlterarDadosEmpresaUseCase(repositorio as never, transacao as never, auditoria as never);
  return { uc, repositorio, auditoria };
}

const gestor = (tenantId: string) => ContextoAcesso.deUsuario({ usuarioId: 'u1', usuarioNome: 'Gestora Fictícia', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'r' });
const leitor = ContextoAcesso.deUsuario({ usuarioId: 'u2', usuarioNome: 'Operador Fictício', tenantId: idA, papel: 'CLIENTE_LEITOR', requestId: 'r' });
const upp = ContextoAcesso.deUsuario({ usuarioId: 'u3', usuarioNome: 'Upp Fictícia', tenantId: idA, papel: 'MASTER', requestId: 'r' });

describe('horário de atendimento (dados da empresa)', () => {
  it('schema: aparado, 1000 passa, 1001 recusa por campo, só espaços vira vazio, criação não aceita o campo', () => {
    expect(alterarDadosSchema.parse({ horarioAtendimento: `  ${HORARIO}  ` }).horarioAtendimento).toBe(HORARIO);
    expect(alterarDadosSchema.parse({ horarioAtendimento: '   ' }).horarioAtendimento).toBe('');
    expect(alterarDadosSchema.parse({ horarioAtendimento: 'x'.repeat(1000) }).horarioAtendimento).toHaveLength(1000);
    const longo = alterarDadosSchema.safeParse({ horarioAtendimento: 'x'.repeat(1001) });
    expect(longo.success).toBe(false);
    if (!longo.success) expect(longo.error.issues[0].path).toEqual(['horarioAtendimento']);
    expect(alterarDadosSchema.safeParse({}).success).toBe(true);
    expect(criarEmpresaSchema.safeParse({ company: idA, nome: 'Nova Empresa', horarioAtendimento: 'x' }).success).toBe(false);
  });

  it('serializadores: Upp e cliente leem o horário', () => {
    expect(empresaParaUpp(detalhada()).horarioAtendimento).toBe(HORARIO);
    expect(empresaParaCliente(detalhada()).horarioAtendimento).toBe(HORARIO);
  });

  it('gestor grava o horário e a auditoria lista só o NOME do campo, sem o texto', async () => {
    const { uc, repositorio, auditoria } = montar();
    const r = await uc.executar(gestor(idA), idA, { horarioAtendimento: HORARIO });
    expect(r.horarioAtendimento).toBe(HORARIO);
    expect(repositorio.atualizar).toHaveBeenCalledTimes(1);
    const evento = JSON.stringify(auditoria.registrar.mock.calls);
    expect(evento).toContain('horarioAtendimento');
    expect(evento).not.toContain('Segunda a sexta');
    expect(evento).not.toContain('8h');
  });

  it('a Upp altera o horário de qualquer empresa', async () => {
    const { uc, repositorio } = montar();
    await uc.executar(upp, idB, { horarioAtendimento: HORARIO });
    expect(repositorio.atualizar).toHaveBeenCalledTimes(1);
  });

  it('só espaços (já aparado pelo schema) grava vazio e limpa o campo', async () => {
    const { uc, repositorio } = montar();
    await uc.executar(gestor(idA), idA, alterarDadosSchema.parse({ horarioAtendimento: '   ' }));
    expect(repositorio.atualizar.mock.calls[0][2]).toEqual({ horarioAtendimento: '' });
  });

  it('leitor (não é gestor): recusado; outra empresa: recusado com acesso.negado e nada gravado', async () => {
    const { uc, repositorio, auditoria } = montar();
    await expect(uc.executar(leitor, idA, { horarioAtendimento: HORARIO })).rejects.toBeInstanceOf(ErroProibido);
    await expect(uc.executar(gestor(idA), idB, { horarioAtendimento: HORARIO })).rejects.toBeInstanceOf(ErroProibido);
    expect(repositorio.atualizar).not.toHaveBeenCalled();
    expect(auditoria.registrar.mock.calls.map((c) => c[1].tipo)).toEqual(['acesso.negado']);
  });
});
