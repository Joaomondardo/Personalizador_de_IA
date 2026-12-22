import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { PipeZod } from '../../../compartilhado/http/pipe-zod';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { HabilidadesApi } from '../../habilidades/application/api/habilidades.api';
import { AtualizarPerfilUseCase } from '../application/use-cases/atualizar-perfil.use-case';
import type { PerfisRepositorio } from '../application/ports/perfis-repositorio.port';
import { TETO_METODO_PERFIL } from '../domain/campos';
import type { DefinicaoPerfil, PerfilCompleto } from '../domain/perfil';
import { montarPerfilParaCliente, paraPerfilAgente } from '../domain/services/visao-perfil';
import { projetarConfig, projetarParaPapel } from '../domain/services/politica-campos';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { configBase, perfilBase } from './fixtures';

// Método do perfil (item 3.1): campo só da Upp. Aqui o schema, a visão por papel e a auditoria (só o NOME do campo).
const SENTINELA = `SENTINELA-METODO-${randomUUID()}`;

function corpo(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const { id: _i, todasEmpresas: _t, metodo: _m, cardsBase: _c, ...resto } = perfilBase();
  return { ...resto, ...extra };
}
const pipe = new PipeZod(definicaoPerfilSchema);

function erroDe(fn: () => unknown): { message: string; detalhes: unknown } {
  try {
    fn();
  } catch (e) {
    return { message: (e as Error).message, detalhes: (e as { campos?: unknown; detalhes?: unknown }).campos ?? (e as { detalhes?: unknown }).detalhes };
  }
  throw new Error('não falhou');
}

describe('schema do método', () => {
  it('aceita 8000 caracteres e recusa 8001 após trim, sem repetir o texto na mensagem', () => {
    expect(pipe.transform(corpo({ metodo: 'a'.repeat(TETO_METODO_PERFIL) })).metodo).toHaveLength(TETO_METODO_PERFIL);
    expect(pipe.transform(corpo({ metodo: `  ${'a'.repeat(TETO_METODO_PERFIL)}  ` })).metodo).toHaveLength(TETO_METODO_PERFIL);
    const e = erroDe(() => pipe.transform(corpo({ metodo: `${SENTINELA}${'a'.repeat(TETO_METODO_PERFIL)}` })));
    const texto = JSON.stringify(e);
    expect(texto).toContain('metodo');
    expect(texto).toContain('Use no máximo 8000 caracteres.');
    expect(texto).not.toContain(SENTINELA);
  });

  it('sem metodo mantém undefined (PUT antigo não apaga o método); vazio vira ""; quebras internas ficam', () => {
    expect(pipe.transform(corpo()).metodo).toBeUndefined();
    expect(pipe.transform(corpo({ metodo: '   ' })).metodo).toBe('');
    expect(pipe.transform(corpo({ metodo: ' a\n\nb ' })).metodo).toBe('a\n\nb');
  });
});

describe('visão por papel: o método nunca sai para o cliente', () => {
  const perfil = perfilBase({}, {}, { metodo: SENTINELA });
  const PAPEIS = ['MASTER', 'UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const;

  it('paraPerfilAgente leva o metodo ao compilador', () => {
    const completo: PerfilCompleto = { ...perfil, tenantIds: [], criadoEm: new Date(), atualizadoEm: new Date() };
    expect(paraPerfilAgente(completo).metodo).toBe(SENTINELA);
    expect(Object.keys(paraPerfilAgente(completo)).sort()).toEqual(
      ['ativo', 'cardsBase', 'descricao', 'funcao', 'habilidades', 'id', 'idioma', 'limites', 'metodo', 'nome', 'objetivos', 'obrigatorios', 'padroes', 'permissoes', 'quandoUsar', 'regrasProtegidas', 'selos', 'situacaoCatalogo', 'todasEmpresas'],
    );
  });

  it('montarPerfilParaCliente tem exatamente as chaves esperadas e nenhum texto do método', () => {
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      const r = montarPerfilParaCliente(perfil, papel, []);
      expect(Object.keys(r).sort()).toEqual(['cardsBase', 'descricao', 'habilidades', 'id', 'limites', 'nome', 'objetivos', 'obrigatorios', 'permissoes', 'regras', 'selos']);
      expect(JSON.stringify(r)).not.toContain(SENTINELA);
    }
  });

  it('projetarParaPapel tem exatamente as chaves esperadas para MASTER, UPP, GESTOR e LEITOR', () => {
    for (const papel of PAPEIS) {
      const r = projetarParaPapel(perfil, papel);
      const ehUpp = papel === 'MASTER' || papel === 'UPP'; // o cliente não recebe a lista do que ele não vê
      expect(Object.keys(r).sort(), papel).toEqual(['descricao', 'habilidades', 'id', 'limites', 'nome', 'objetivos', 'obrigatorios', ...(ehUpp ? ['ocultosAoCliente'] : []), 'permissoes', 'quandoUsar', 'regrasVisiveis', 'selos']);
      expect(JSON.stringify(r), papel).not.toContain(SENTINELA);
    }
  });

  it('projetarConfig não devolve metodo ao cliente mesmo se estiver no config', () => {
    const config = { ...configBase(), metodo: SENTINELA, identidade: { nome: 'Lia', metodo: SENTINELA } } as unknown as Record<string, unknown>;
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      expect(JSON.stringify(projetarConfig(perfil, papel, config)), papel).not.toContain(SENTINELA);
    }
  });
});

describe('AtualizarPerfilUseCase: auditoria só com o nome do campo', () => {
  const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'teste-metodo' });
  const inicial = (metodo: string): PerfilCompleto => ({ ...perfilBase({}, {}, { metodo }), tenantIds: [], criadoEm: new Date(), atualizadoEm: new Date() });

  function montar(metodoGravado: string) {
    let atual = inicial(metodoGravado);
    const eventos: Array<{ resumo: string; mudancas: unknown }> = [];
    const repo = {
      obterPorId: async () => atual,
      atualizar: async (_c: unknown, _id: string, def: DefinicaoPerfil) => (atual = { ...atual, ...def, metodo: def.metodo ?? atual.metodo }),
    } as unknown as PerfisRepositorio;
    const habilidades = { validarChaves: async () => ({ invalidas: [] }) } as unknown as HabilidadesApi;
    const auditoria = { registrar: async (_c: unknown, e: { resumo: string; mudancas: unknown }) => void eventos.push(e) } as unknown as AuditoriaApi;
    const transacao = { executar: async (_c: unknown, fn: (t: never) => Promise<unknown>) => fn(undefined as never) };
    const uc = new AtualizarPerfilUseCase(repo, habilidades, auditoria, transacao as never);
    const def = (extra: Partial<DefinicaoPerfil>): DefinicaoPerfil => {
      const { id: _i, todasEmpresas: _t, metodo: _m, ...resto } = atual;
      const { tenantIds: _ti, criadoEm: _c, atualizadoEm: _a, ...definicao } = resto as PerfilCompleto;
      return { ...definicao, ...extra };
    };
    return { uc, eventos, def, atual: () => atual };
  }

  it('alterar só o método: campos ["metodo"], sem o texto no resumo nem nas mudanças', async () => {
    const t = montar('método antigo');
    await t.uc.executar(ctx, 'p1', t.def({ metodo: `${SENTINELA} novo` }));
    expect(t.eventos).toHaveLength(1);
    expect(t.eventos[0]!.mudancas).toEqual({ campos: ['metodo'], ativo: true });
    expect(JSON.stringify(t.eventos)).not.toContain(SENTINELA);
    expect(t.eventos[0]!.resumo).toContain('metodo');
  });

  it('alterar só o "quando usar" de uma habilidade (E4.8) grava, e a auditoria leva só o nome do campo', async () => {
    const t = montar('x');
    await t.uc.executar(ctx, 'p1', t.def({ quandoUsar: { transferir_para_equipe: SENTINELA } }));
    expect(t.atual().quandoUsar).toEqual({ transferir_para_equipe: SENTINELA });
    expect(t.eventos.map((e) => e.mudancas)).toEqual([{ campos: ['quandoUsar'], ativo: true }]);
    expect(JSON.stringify(t.eventos)).not.toContain(SENTINELA);
    const { quandoUsar: _q, ...sem } = t.def({});
    await t.uc.executar(ctx, 'p1', sem as DefinicaoPerfil);
    expect(t.eventos).toHaveLength(1);
  });

  it('PUT sem metodo preserva o valor e não conta como mudança', async () => {
    const t = montar(SENTINELA);
    const r = await t.uc.executar(ctx, 'p1', t.def({}));
    expect(t.eventos).toHaveLength(0);
    expect(r.perfil.metodo).toBe(SENTINELA);
    // Alterar outro campo sem enviar o método: grava e mantém o texto.
    await t.uc.executar(ctx, 'p1', t.def({ funcao: 'Outra função' }));
    expect(t.atual().metodo).toBe(SENTINELA);
    expect(t.eventos[0]!.mudancas).toEqual({ campos: ['funcao'], ativo: true });
  });

  it('alterar só as perguntas de um objetivo (catálogo) grava: antes a lista de objetivos não entrava na comparação e a edição era descartada', async () => {
    const t = montar('x');
    const objetivo = { id: 'qualificar', titulo: 'Qualificar', descricao: '', exemplos: [], perguntas: [{ id: 'foco', texto: 'Quem priorizar?', tipo: 'texto' as const }] };
    await t.uc.executar(ctx, 'p1', t.def({ objetivos: [objetivo] }));
    expect(t.atual().objetivos).toEqual([objetivo]);
    expect(t.eventos[0]!.mudancas).toEqual({ campos: ['objetivos'], ativo: true });
    // Só a pergunta muda (tipo e opções): também grava.
    const nova = { ...objetivo, perguntas: [{ id: 'foco', texto: 'Quem priorizar?', tipo: 'escolha' as const, opcoes: [{ id: 'op-1', texto: 'Novos' }, { id: 'op-2', texto: 'Antigos' }] }] };
    await t.uc.executar(ctx, 'p1', t.def({ objetivos: [nova] }));
    expect(t.atual().objetivos).toEqual([nova]);
    expect(t.eventos).toHaveLength(2);
    // Definição sem a lista (cliente de API antigo) preserva o que está gravado e não conta como mudança.
    const { objetivos: _o, ...semLista } = t.def({});
    await t.uc.executar(ctx, 'p1', semLista as DefinicaoPerfil);
    expect(t.atual().objetivos).toEqual([nova]);
    expect(t.eventos).toHaveLength(2);
  });

  it('enviar método vazio apaga o método e a auditoria registra só o nome do campo', async () => {
    const t = montar(SENTINELA);
    await t.uc.executar(ctx, 'p1', t.def({ metodo: '' }));
    expect(t.atual().metodo).toBe('');
    expect(t.eventos[0]!.mudancas).toEqual({ campos: ['metodo'], ativo: true });
    expect(JSON.stringify(t.eventos)).not.toContain(SENTINELA);
  });
});
