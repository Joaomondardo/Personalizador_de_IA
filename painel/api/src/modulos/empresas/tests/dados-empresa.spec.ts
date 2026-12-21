// DEV-364, EMP-2 e EMP-3 (docs/especificacoes/dev-364-dados-empresa.md; decisões do João, 18/12): regras puras do rascunho e da
// publicação dos dados da empresa.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ErroValidacao } from '../../../compartilhado/domain/erros';
import type { HorarioEmpresa } from '../../../compartilhado/domain/horario-empresa';
import { CAMPOS_DADOS_EMPRESA_V2, DADOS_EMPRESA_VAZIOS, LIMITES_DADOS_EMPRESA, type DadosEmpresa } from '../domain/dados-empresa';
import { hashDadosEmpresa, nomeDeExibicao, prepararPatchRascunho, validarPublicacaoEmpresa } from '../domain/services/rascunho-empresa';
import { PipeZod } from '../../../compartilhado/http/pipe-zod';
import { TETO_TEXTO_EMPRESA, salvarRascunhoEmpresaSchema } from '../presentation/schemas/empresas.schema';

const CNPJ_NUMERICO = '11222333000181';
const UTIL = { aberto: true, periodos: [{ inicio: '08:00', fim: '18:00' }] };
const COMERCIAL: HorarioEmpresa = { dias: [UTIL, UTIL, UTIL, UTIL, UTIL, { aberto: true, periodos: [{ inicio: '09:00', fim: '13:00' }] }, { aberto: false, periodos: [] }] };
const CNPJ_ALFANUMERICO = '12ABC34501DE35';

const completos = (extra: Partial<DadosEmpresa> = {}): DadosEmpresa => ({
  razaoSocial: 'Padaria Pão Quente Ltda',
  nomeFantasia: 'Pão Quente',
  cnpj: CNPJ_NUMERICO,
  setor: 'Alimentação',
  diferenciais: 'Fornada às 6h',
  publicoAlvo: 'Moradores do bairro',
  horario: null,
  canais: null,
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
  it('são os seis textos da especificação, sem nome nem produtos; o horário de funcionamento (Frente H) é à parte e começa vazio', () => {
    expect(CAMPOS_DADOS_EMPRESA_V2).toEqual(['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo']);
    expect(Object.keys(DADOS_EMPRESA_VAZIOS).sort()).toEqual([...CAMPOS_DADOS_EMPRESA_V2, 'canais', 'horario'].sort());
    expect(DADOS_EMPRESA_VAZIOS.canais).toBeNull();
    expect(CAMPOS_DADOS_EMPRESA_V2.every((c) => DADOS_EMPRESA_VAZIOS[c] === '')).toBe(true);
    expect(DADOS_EMPRESA_VAZIOS.horario).toBeNull();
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

  it('Frente H: sem horário, o hash é o mesmo de antes (versões antigas não parecem alteradas); com horário, muda', () => {
    // Hash dos seis campos como era calculado antes da Frente H.
    const antigo = createHash('sha256').update(JSON.stringify(CAMPOS_DADOS_EMPRESA_V2.map((c) => [c, completos()[c]])), 'utf8').digest('hex');
    expect(hashDadosEmpresa(completos())).toBe(antigo);
    const comHorario = hashDadosEmpresa(completos({ horario: COMERCIAL }));
    expect(comHorario).not.toBe(antigo);
    expect(hashDadosEmpresa(completos({ horario: { dias: [...COMERCIAL.dias.slice(0, 6), { aberto: true, periodos: [{ inicio: '09:00', fim: '12:00' }] }] } }))).not.toBe(comHorario);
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

describe('patch do rascunho: horário de funcionamento (Frente H)', () => {
  it('horário válido é guardado na forma normal (dia fechado sem períodos)', () => {
    const comLixo = { dias: COMERCIAL.dias.map((d, i) => (i === 6 ? { aberto: false, periodos: [{ inicio: '10:00', fim: '11:00' }] } : d)) };
    expect(prepararPatchRascunho({ horario: comLixo })).toEqual({ horario: COMERCIAL });
  });

  it('null limpa o horário; ausente não mexe', () => {
    expect(prepararPatchRascunho({ horario: null })).toEqual({ horario: null });
    expect(prepararPatchRascunho({ setor: 'Varejo' })).toEqual({ setor: 'Varejo' });
  });

  it('fim antes do início é recusado no campo do período, junto com os outros problemas', () => {
    const ruim = { dias: COMERCIAL.dias.map((d, i) => (i === 0 ? { aberto: true, periodos: [{ inicio: '18:00', fim: '08:00' }] } : i === 1 ? { aberto: true, periodos: [] } : d)) };
    expect(problemas(() => prepararPatchRascunho({ horario: ruim }))).toEqual([
      { campo: 'horario.dias.0.periodos.0.fim', mensagem: 'O fim vem antes do início.' },
      { campo: 'horario.dias.1.periodos', mensagem: 'Informe ao menos um período ou marque o dia como fechado.' },
    ]);
  });

  it('o horário não é obrigatório para publicar', () => {
    expect(() => validarPublicacaoEmpresa(completos())).not.toThrow();
  });
});

// QA de 19/12: quem errava em dois lugares descobria um problema de cada vez (o do horário saía antes de conferir os canais, e o dos
// canais antes dos outros campos).
describe('patch do rascunho: todos os problemas numa resposta só (QA de 19/12)', () => {
  const HORARIO_RUIM = { dias: COMERCIAL.dias.map((d, i) => (i === 0 ? { aberto: true, periodos: [{ inicio: '18:00', fim: '08:00' }] } : d)) };

  function erroDe(fn: () => unknown): ErroValidacao {
    try {
      fn();
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroValidacao);
      return erro as ErroValidacao;
    }
    throw new Error('esperava ErroValidacao');
  }

  it('horário, canais, CNPJ e texto longo demais chegam juntos, cada um no seu campo', () => {
    const erro = erroDe(() =>
      prepararPatchRascunho({ razaoSocial: 'x'.repeat(121), cnpj: '11222333000182', horario: HORARIO_RUIM, canais: { email: 'sem-arroba', telefone: '123' } }),
    );
    expect(erro.campos.map((p) => p.campo).sort()).toEqual(['canais.email', 'canais.telefone', 'cnpj', 'horario.dias.0.periodos.0.fim', 'razaoSocial']);
    expect(erro.message).toBe('Confira os campos destacados.');
  });

  it('cada problema mantém a mensagem que já tinha', () => {
    const erro = erroDe(() => prepararPatchRascunho({ razaoSocial: 'x'.repeat(121), cnpj: 'abc', horario: HORARIO_RUIM, canais: { email: 'sem-arroba' } }));
    expect(Object.fromEntries(erro.campos.map((p) => [p.campo, p.mensagem]))).toEqual({
      razaoSocial: 'Use no máximo 120 caracteres.',
      cnpj: 'CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.',
      'horario.dias.0.periodos.0.fim': 'O fim vem antes do início.',
      'canais.email': 'Confira o e-mail. Ex.: contato@empresa.com.br',
    });
  });

  it('problema só no horário ou só nos canais mantém o aviso de cada um', () => {
    expect(erroDe(() => prepararPatchRascunho({ setor: 'Varejo', horario: HORARIO_RUIM })).message).toBe('Confira o horário de funcionamento.');
    expect(erroDe(() => prepararPatchRascunho({ setor: 'Varejo', canais: { email: 'sem-arroba' } })).message).toBe('Confira os canais de contato.');
    expect(erroDe(() => prepararPatchRascunho({ horario: HORARIO_RUIM, canais: { email: 'sem-arroba' } })).message).toBe('Confira os campos destacados.');
  });

  it('cada texto tem o seu limite; no limite exato passa', () => {
    for (const campo of ['razaoSocial', 'nomeFantasia', 'setor', 'diferenciais', 'publicoAlvo'] as const) {
      const max = LIMITES_DADOS_EMPRESA[campo];
      expect(prepararPatchRascunho({ [campo]: 'x'.repeat(max) })).toEqual({ [campo]: 'x'.repeat(max) });
      expect(problemas(() => prepararPatchRascunho({ [campo]: 'x'.repeat(max + 1) })), campo).toEqual([{ campo, mensagem: `Use no máximo ${max} caracteres.` }]);
    }
  });

  it('pelo pedido (forma + regra): o texto longo demais não é barrado sozinho na forma; sai junto com os outros problemas', () => {
    const { revisaoBase: _revisao, ...patch } = new PipeZod(salvarRascunhoEmpresaSchema).transform({ revisaoBase: 0, razaoSocial: 'x'.repeat(121), cnpj: '11.222.333/0001-82 ', canais: { email: 'sem-arroba' } });
    expect(problemas(() => prepararPatchRascunho(patch)).map((p) => p.campo).sort()).toEqual(['canais.email', 'cnpj', 'razaoSocial']);
  });

  it('a forma ainda segura texto absurdo (teto de tamanho), antes de chegar à regra', () => {
    expect(problemas(() => new PipeZod(salvarRascunhoEmpresaSchema).transform({ revisaoBase: 0, diferenciais: 'x'.repeat(TETO_TEXTO_EMPRESA + 1) })).map((p) => p.campo)).toEqual(['diferenciais']);
  });

  it('CNPJ longo demais é um problema só, no campo cnpj', () => {
    expect(problemas(() => prepararPatchRascunho({ cnpj: '1'.repeat(40) })).map((p) => p.campo)).toEqual(['cnpj']);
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

// Frente H, item 2: canais de contato no rascunho.
describe('patch do rascunho: canais de contato (Frente H)', () => {
  it('normaliza e guarda; tudo vazio vira null; null limpa', () => {
    expect(prepararPatchRascunho({ canais: { whatsapp: '(11) 98888-7777', site: 'empresa.com.br' } }).canais).toMatchObject({ whatsapp: '11988887777', site: 'https://empresa.com.br' });
    expect(prepararPatchRascunho({ canais: { telefone: '  ' } })).toEqual({ canais: null });
    expect(prepararPatchRascunho({ canais: null })).toEqual({ canais: null });
  });

  it('erro no próprio campo', () => {
    expect(problemas(() => prepararPatchRascunho({ canais: { email: 'sem-arroba' } }))).toEqual([{ campo: 'canais.email', mensagem: 'Confira o e-mail. Ex.: contato@empresa.com.br' }]);
  });

  it('o hash só muda quando há algum canal; não é obrigatório para publicar', () => {
    const base = hashDadosEmpresa(completos());
    expect(hashDadosEmpresa(completos({ canais: null }))).toBe(base);
    const comCanal = prepararPatchRascunho({ canais: { telefone: '1133334444' } }).canais!;
    expect(hashDadosEmpresa(completos({ canais: comCanal }))).not.toBe(base);
    expect(() => validarPublicacaoEmpresa(completos())).not.toThrow();
  });
});
