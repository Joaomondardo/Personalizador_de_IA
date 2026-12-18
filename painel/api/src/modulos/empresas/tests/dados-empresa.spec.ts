// DEV-364, EMP-2 e EMP-3 (docs/especificacoes/dev-364-dados-empresa.md; decisões do João, 18/12): regras puras do rascunho e da
// publicação dos dados da empresa.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ErroValidacao } from '../../../compartilhado/domain/erros';
import { CAMPOS_DADOS_EMPRESA_V2, DADOS_EMPRESA_VAZIOS, type DadosEmpresa } from '../domain/dados-empresa';
import { hashDadosEmpresa, nomeDeExibicao, prepararPatchRascunho, validarPublicacaoEmpresa } from '../domain/services/rascunho-empresa';

const CNPJ_NUMERICO = '11222333000181';
const CNPJ_ALFANUMERICO = '12ABC34501DE35';

const completos = (extra: Partial<DadosEmpresa> = {}): DadosEmpresa => ({
  razaoSocial: 'Padaria Pão Quente Ltda',
  nomeFantasia: 'Pão Quente',
  cnpj: CNPJ_NUMERICO,
  setor: 'Alimentação',
  diferenciais: 'Fornada às 6h',
  publicoAlvo: 'Moradores do bairro',
  ...extra,
});

function problemas(fn: () => unknown): Array<{ campo: string; mensagem: string }> {
  try {
    fn();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroValidacao);
    return (erro as ErroValidacao).campos ?? [];
  }
  throw new Error('esperava ErroValidacao');
}

describe('campos dos dados da empresa', () => {
  it('são os seis da especificação, sem nome, produtos nem horário', () => {
    expect(CAMPOS_DADOS_EMPRESA_V2).toEqual(['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo']);
    expect(Object.keys(DADOS_EMPRESA_VAZIOS).sort()).toEqual([...CAMPOS_DADOS_EMPRESA_V2].sort());
    expect(Object.values(DADOS_EMPRESA_VAZIOS).every((v) => v === '')).toBe(true);
  });
});

describe('hash dos dados', () => {
  it('é estável e não depende da ordem das chaves', () => {
    const a = completos();
    const b = Object.fromEntries(Object.entries(a).reverse()) as DadosEmpresa;
    expect(hashDadosEmpresa(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashDadosEmpresa(a)).toBe(hashDadosEmpresa(b));
  });

  it('muda quando qualquer campo muda', () => {
    const base = hashDadosEmpresa(completos());
    for (const campo of CAMPOS_DADOS_EMPRESA_V2) {
      expect(hashDadosEmpresa(completos({ [campo]: 'outro valor' })), campo).not.toBe(base);
    }
  });

  it('o seed (scripts/lib/seed-dados.mjs) calcula o mesmo hash com os mesmos campos', async () => {
    const seed = (await import(/* @vite-ignore */ pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as {
      CAMPOS_DADOS_EMPRESA: string[];
      hashDadosEmpresa: (d: Partial<DadosEmpresa>) => string;
    };
    expect(seed.CAMPOS_DADOS_EMPRESA).toEqual([...CAMPOS_DADOS_EMPRESA_V2]);
    expect(seed.hashDadosEmpresa(completos())).toBe(hashDadosEmpresa(completos()));
    expect(seed.hashDadosEmpresa({ setor: 'Tecnologia' })).toBe(hashDadosEmpresa({ ...DADOS_EMPRESA_VAZIOS, setor: 'Tecnologia' }));
  });
});

describe('patch do rascunho', () => {
  it('normaliza o CNPJ com máscara e minúsculas; vazio é aceito no rascunho', () => {
    expect(prepararPatchRascunho({ cnpj: '11.222.333/0001-81' })).toEqual({ cnpj: CNPJ_NUMERICO });
    expect(prepararPatchRascunho({ cnpj: '12.abc.345/01de-35' })).toEqual({ cnpj: CNPJ_ALFANUMERICO });
    expect(prepararPatchRascunho({ cnpj: '' })).toEqual({ cnpj: '' });
    expect(prepararPatchRascunho({ cnpj: '   ' })).toEqual({ cnpj: '' });
  });

  it('CNPJ inválido no rascunho é recusado no campo cnpj', () => {
    for (const ruim of ['11222333000182', '11111111111111', '1122233300018', 'abc', '11.222.333/0001-8X']) {
      expect(problemas(() => prepararPatchRascunho({ cnpj: ruim })).map((p) => p.campo), ruim).toEqual(['cnpj']);
    }
  });

  it('só devolve os campos enviados (patch parcial)', () => {
    expect(prepararPatchRascunho({ setor: 'Varejo' })).toEqual({ setor: 'Varejo' });
    expect(prepararPatchRascunho({})).toEqual({});
  });
});

describe('publicação', () => {
  it('dados completos e válidos publicam', () => {
    expect(() => validarPublicacaoEmpresa(completos())).not.toThrow();
    expect(() => validarPublicacaoEmpresa(completos({ cnpj: CNPJ_ALFANUMERICO, setor: '', diferenciais: '', publicoAlvo: '' }))).not.toThrow();
  });

  it('razão social, nome fantasia e CNPJ são obrigatórios', () => {
    expect(problemas(() => validarPublicacaoEmpresa(DADOS_EMPRESA_VAZIOS)).map((p) => p.campo).sort()).toEqual(['cnpj', 'nomeFantasia', 'razaoSocial']);
  });

  it('razão social e nome fantasia têm de 2 a 120 caracteres', () => {
    expect(problemas(() => validarPublicacaoEmpresa(completos({ razaoSocial: 'A' }))).map((p) => p.campo)).toEqual(['razaoSocial']);
    expect(problemas(() => validarPublicacaoEmpresa(completos({ nomeFantasia: 'x'.repeat(121) }))).map((p) => p.campo)).toEqual(['nomeFantasia']);
    expect(problemas(() => validarPublicacaoEmpresa(completos({ nomeFantasia: '  ' }))).map((p) => p.campo)).toEqual(['nomeFantasia']);
  });

  it('CNPJ gravado inválido não publica', () => {
    expect(problemas(() => validarPublicacaoEmpresa(completos({ cnpj: '11222333000182' }))).map((p) => p.campo)).toEqual(['cnpj']);
  });
});

describe('nome mostrado da conta (login e listas)', () => {
  it('antes da 1ª publicação é o nome interno; depois, o nome fantasia publicado', () => {
    expect(nomeDeExibicao(null, 'Conta Interna')).toBe('Conta Interna');
    expect(nomeDeExibicao(completos({ nomeFantasia: 'Publicado' }), 'Conta Interna')).toBe('Publicado');
    expect(nomeDeExibicao(completos({ nomeFantasia: '  Publicado  ' }), 'Conta Interna')).toBe('Publicado');
  });

  it('o rascunho não muda o nome mostrado; versão publicada sem nome fantasia cai no nome interno', () => {
    // A função nem recebe o rascunho: só o que foi publicado conta.
    expect(nomeDeExibicao.length).toBe(2);
    expect(nomeDeExibicao(completos({ nomeFantasia: '   ' }), 'Conta Interna')).toBe('Conta Interna');
  });
});
