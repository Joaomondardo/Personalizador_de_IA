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

  it('Frente H: o horário de funcionamento entra como "empresa.horario", com o resumo de antes e depois', () => {
    const fechado = { aberto: false, periodos: [] };
    const dia = { aberto: true, periodos: [{ inicio: '08:00', fim: '18:00' }] };
    const horario = { dias: [dia, dia, dia, dia, dia, fechado, fechado] };
    const [etapa] = compararDadosEmpresa(v1, { ...v1, horario });
    expect(etapa?.mudancas).toHaveLength(1);
    expect(etapa?.mudancas[0]).toMatchObject({ campo: 'empresa.horario', de: '' });
    expect(etapa?.mudancas[0]?.para).toContain('Segunda-feira: 08:00 às 18:00');
    expect(etapa?.mudancas[0]?.para).toContain('Domingo: fechado');
    expect(compararDadosEmpresa({ ...v1, horario }, { ...v1, horario: JSON.parse(JSON.stringify(horario)) })).toEqual([]);
  });
});

describe('comparação: canais de contato (Frente H, item 2)', () => {
  it('entra como "empresa.canais", com o resumo de antes e depois', () => {
    const v1 = { ...DADOS_EMPRESA_VAZIOS };
    const canais = { telefone: '1133334444', whatsapp: '', email: 'a@b.com.br', site: '', endereco: { rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', cep: '' }, instagram: '', facebook: '', tiktok: '', linkedin: '', outras: [] };
    const [etapa] = compararDadosEmpresa(v1, { ...v1, canais });
    expect(etapa?.mudancas).toEqual([{ campo: 'empresa.canais', de: '', para: 'Telefone: (11) 3333-4444; E-mail: a@b.com.br' }]);
  });
});
