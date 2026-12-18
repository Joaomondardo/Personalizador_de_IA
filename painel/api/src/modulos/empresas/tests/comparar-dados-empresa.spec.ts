import { describe, expect, it } from 'vitest';
import { DADOS_EMPRESA_VAZIOS } from '../domain/dados-empresa';
import { compararDadosEmpresa } from '../domain/services/comparar-dados-empresa';

// HIS-3 (DEV-366): a empresa segue o formato do histórico do agente (decisão 8; C10, João, 18/12, itens 45 e 57): lista por etapa, com os
// campos que mudaram (ids `empresa.*` do C2) e o antes e depois. A tela da empresa é uma etapa só.
describe('comparação dos dados da empresa (HIS-3)', () => {
  const v1 = { ...DADOS_EMPRESA_VAZIOS, razaoSocial: 'Loja Ltda', nomeFantasia: 'Loja', setor: 'Varejo' };

  it('lista só os campos que mudaram, na ordem dos campos, numa etapa "empresa"', () => {
    const v2 = { ...v1, setor: 'Serviços', razaoSocial: 'Loja SA' };
    expect(compararDadosEmpresa(v1, v2)).toEqual([
      {
        etapa: 'empresa',
        mudancas: [
          { campo: 'empresa.razaoSocial', de: 'Loja Ltda', para: 'Loja SA' },
          { campo: 'empresa.setor', de: 'Varejo', para: 'Serviços' },
        ],
      },
    ]);
  });

  it('sem mudança, a lista é vazia', () => {
    expect(compararDadosEmpresa(v1, { ...v1 })).toEqual([]);
  });
});
