import { describe, expect, it } from 'vitest';
import { ErroConflito, ErroProibido, ErroValidacao } from '../../../compartilhado/domain/erros';
import type { Empresa } from '../domain/empresa';
import {
  CAMPOS_DADOS_CLIENTE,
  CAMPOS_DADOS_EMPRESA,
  validarAlteracaoAcesso,
  validarCamposEditaveis,
  validarLimiteAgentes,
} from '../domain/services/regras-empresa';
import { companyCanonico, companyValido, gerarSlug, normalizarCompany } from '../domain/value-objects/company';

const empresa = (extra: Partial<Empresa> = {}): Empresa => ({
  id: 'e1', slug: 'demo', nome: 'Demo', nomeInterno: 'Demo', master: false, ativo: true, acessoHabilitado: true,
  limiteAgentes: 3, produtos: '', sessoesValidasDesde: new Date(0), ...extra,
});

describe('company (uuid)', () => {
  const UUID = '2d068857-e0f6-5832-8745-14d61846552d';

  it('aceita uuid em minúsculas', () => {
    expect(companyValido(UUID)).toBe(true);
    expect(companyCanonico(UUID)).toBe(UUID);
  });

  it('recusa slug antigo, vazio, comprimento fora do formato e tentativas de injeção sem lançar erro', () => {
    for (const ruim of ['', 'demo-alfa', 'upp', ' ', UUID.slice(1), `${UUID}0`, UUID.replace(/-/g, ''), 'x'.repeat(200), '../etc', 'a/b', 'a?b=1', `${UUID}'--`, 'COM ESPACO', 'z'.repeat(8) + UUID.slice(8)]) {
      expect(companyValido(ruim), ruim).toBe(false);
      expect(companyCanonico(ruim), ruim).toBeNull();
    }
    for (const naoTexto of [undefined, null, 42, {}, []]) expect(companyCanonico(naoTexto)).toBeNull();
  });

  it('normaliza espaço nas pontas e caixa antes de validar', () => {
    expect(normalizarCompany(`  ${UUID.toUpperCase()} `)).toBe(UUID);
    expect(companyCanonico(`  ${UUID.toUpperCase()} `)).toBe(UUID);
  });
});

describe('slug interno', () => {
  it('gera rótulo sem acento, em minúsculas, com hífen e sufixo, e no máximo 32 caracteres antes do sufixo', () => {
    expect(gerarSlug('Açaí & Cia Ltda.', 'ab12')).toBe('acai-cia-ltda-ab12');
    expect(gerarSlug('x'.repeat(100), 'ab12')).toBe(`${'x'.repeat(32)}-ab12`);
    expect(gerarSlug('!!!', 'ab12')).toBe('empresa-ab12');
    expect(gerarSlug('Nome   com    espaços', 'ff00')).toBe('nome-com-espacos-ff00');
  });
});

describe('limite de agentes', () => {
  it('aceita inteiro de 0 ao teto', () => {
    expect(() => validarLimiteAgentes(0)).not.toThrow();
    expect(() => validarLimiteAgentes(10_000)).not.toThrow();
  });
  it('recusa negativo, fracionário, NaN e acima do teto', () => {
    for (const ruim of [-1, 1.5, Number.NaN, 10_001, Infinity]) expect(() => validarLimiteAgentes(ruim), String(ruim)).toThrow(ErroValidacao);
  });
});

describe('acesso da empresa master', () => {
  it('a master não pode ser desabilitada; as outras podem', () => {
    expect(() => validarAlteracaoAcesso(empresa({ master: true }), false)).toThrow(ErroConflito);
    expect(() => validarAlteracaoAcesso(empresa({ master: true }), true)).not.toThrow();
    expect(() => validarAlteracaoAcesso(empresa(), false)).not.toThrow();
  });
});

describe('campos editáveis dos dados da empresa', () => {
  it('o cliente edita só produtos; o nome interno é da Upp; horário, setor, diferenciais e público-alvo saíram da rota (DEV-364, EMP-4)', () => {
    expect([...CAMPOS_DADOS_CLIENTE]).toEqual(['produtos']);
    expect([...CAMPOS_DADOS_EMPRESA].sort()).toEqual(['nome', 'produtos']);
    expect(() => validarCamposEditaveis(['produtos'], false)).not.toThrow();
    expect(() => validarCamposEditaveis(['nome'], false)).toThrow(ErroProibido);
    expect(() => validarCamposEditaveis(['produtos', 'nome'], false)).toThrow(ErroProibido);
    expect(() => validarCamposEditaveis(['nome'], true)).not.toThrow();
  });
});
