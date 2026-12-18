import { describe, expect, it } from 'vitest';
import { ErroAplicacao, ErroNaoImplementado, ErroValidacao } from '../domain/erros';

describe('erros de aplicação', () => {
  it('exige código MAIUSCULO_SEM_ACENTO', () => {
    expect(() => new ErroAplicacao('Sem Acento', 'x')).toThrow(/Código de erro inválido/);
    expect(() => new ErroAplicacao('AÇÃO_NEGADA', 'x')).toThrow(/Código de erro inválido/);
    expect(new ErroAplicacao('ACESSO_NEGADO', 'x').codigo).toBe('ACESSO_NEGADO');
  });

  it('não deixa travessão em mensagem ao usuário', () => {
    expect(new ErroAplicacao('X', 'Falhou — tente de novo').message).toBe('Falhou, tente de novo');
  });

  it('carrega campos de validação e o 501 de esqueleto', () => {
    const e = new ErroValidacao('Confira.', [{ campo: 'nome', mensagem: 'Campo obrigatório.' }]);
    expect(e.status).toBe(400);
    expect(e.campos[0]?.campo).toBe('nome');
    const n = new ErroNaoImplementado('empresas.vagas');
    expect([n.codigo, n.status]).toEqual(['NAO_IMPLEMENTADO', 501]);
  });
});
