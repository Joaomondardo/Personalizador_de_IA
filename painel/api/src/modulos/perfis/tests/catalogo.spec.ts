import { describe, expect, it } from 'vitest';
import { IDS_OBRIGAVEIS, normalizarObrigatorios, OBRIGATORIOS_FIXOS, validarCatalogo } from '../domain/catalogo';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

function corpo(extra: Record<string, unknown> = {}) {
  const { id: _i, todasEmpresas: _t, situacaoCatalogo: _s, objetivos: _o, obrigatorios: _b, ...resto } = perfilBase();
  return { ...resto, ...extra };
}

describe('catálogo de agentes (E1.1)', () => {
  it('obrigatórios fixos (18/12): nome, saudação e horário; encerramento é opcional', () => {
    expect(OBRIGATORIOS_FIXOS).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
    expect(OBRIGATORIOS_FIXOS).not.toContain('identidade.encerramento');
    expect(IDS_OBRIGAVEIS).toContain('identidade.encerramento');
    for (const id of OBRIGATORIOS_FIXOS) expect(IDS_OBRIGAVEIS).toContain(id);
  });

  it('normalizar põe os fixos, tira repetição e segue a ordem da C2', () => {
    expect(normalizarObrigatorios([])).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
    expect(normalizarObrigatorios(['conhecimento.bases', 'identidade.encerramento', 'identidade.nome'])).toEqual([
      'identidade.nome',
      'identidade.saudacao',
      'identidade.encerramento',
      'horarios.faixas',
      'conhecimento.bases',
    ]);
  });

  it('não aceita ids que saíram da C2 nem dados da empresa', () => {
    for (const id of ['tom.notas', 'tom.formato', 'tom.exemplo', 'comportamento.descricao', 'empresa.cnpj', 'qualquer.coisa']) {
      expect(validarCatalogo({ obrigatorios: [id] }), id).toEqual([{ campo: 'obrigatorios', mensagem: expect.stringContaining(id) }]);
    }
  });

  it('objetivos: id no formato e sem repetição', () => {
    const o = (id: string) => ({ id, titulo: 'T', descricao: '', perguntasGuia: [], exemplos: [] });
    expect(validarCatalogo({ objetivos: [o('qualificar'), o('agendar-visita')] })).toEqual([]);
    expect(validarCatalogo({ objetivos: [o('Qualificar')] })[0]?.campo).toBe('objetivos.0.id');
    expect(validarCatalogo({ objetivos: [o('a'), o('a')] })[0]?.campo).toBe('objetivos.1.id');
  });

  it('schema do PUT: campos do catálogo opcionais; obrigatórios saem normalizados', () => {
    const sem = definicaoPerfilSchema.parse(corpo());
    expect(sem.situacaoCatalogo).toBeUndefined();
    expect(sem.objetivos).toBeUndefined();
    expect(sem.obrigatorios).toBeUndefined();

    const com = definicaoPerfilSchema.parse(
      corpo({ situacaoCatalogo: 'PUBLICADO', objetivos: [{ id: 'cobrar', titulo: 'Cobrar com cordialidade' }], obrigatorios: ['conhecimento.bases'] }),
    );
    expect(com.situacaoCatalogo).toBe('PUBLICADO');
    expect(com.objetivos).toEqual([{ id: 'cobrar', titulo: 'Cobrar com cordialidade', descricao: '', perguntasGuia: [], exemplos: [] }]);
    expect(com.obrigatorios).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas', 'conhecimento.bases']);
  });

  it('schema recusa situação desconhecida e obrigatório fora da C2', () => {
    expect(definicaoPerfilSchema.safeParse(corpo({ situacaoCatalogo: 'ARQUIVADO' })).success).toBe(false);
    const r = definicaoPerfilSchema.safeParse(corpo({ obrigatorios: ['tom.notas'] }));
    expect(r.success).toBe(false);
  });
});
