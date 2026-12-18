import { describe, expect, it } from 'vitest';
import { lerRespostaMotor } from '../infrastructure/adapters/motor-http.schema';

const base = {
  status: 'ok',
  resposta: 'oi',
  acoes: [],
  fontes: [],
  codigo_falha: null,
  demonstracao: false,
  consumo: { modelo: 'm', tokens_entrada: 1, tokens_saida: 1, tokens_entrada_cache: 0, chamadas_modelo: 1, duracao_ms: 1 },
  detalhes: null,
};

describe('detalhes.cortado do motor (opcional)', () => {
  it('aceita e repassa cortado:true em ferramentas e trechos', () => {
    const r = lerRespostaMotor({
      ...base,
      detalhes: { ferramentas: [{ nome: 'f', argumentos: 1, resultado: 'r', cortado: true }], trechos: [{ fonte: 'F', texto: 't', cortado: true }] },
    });
    expect(r.detalhes!.ferramentas[0]).toMatchObject({ cortado: true });
    expect(r.detalhes!.trechos[0]).toMatchObject({ cortado: true });
  });

  it('item inteiro (sem cortado) fica sem a marca', () => {
    const r = lerRespostaMotor({ ...base, detalhes: { ferramentas: [{ nome: 'f', argumentos: 1, resultado: 'r' }], trechos: [{ fonte: 'F', texto: 't' }] } });
    expect(r.detalhes!.ferramentas[0]).not.toHaveProperty('cortado');
    expect(r.detalhes!.trechos[0]).not.toHaveProperty('cortado');
  });
});

describe('acoes[].despedida_enviada do motor (opcional)', () => {
  it('vira despedidaEnviada só quando vem true; ação normal fica sem a marca', () => {
    const r = lerRespostaMotor({
      ...base,
      acoes: [
        { acao: 'transferir_atendimento', sucesso: false, simulada: false, detalhe: 'Ação não confirmada: tempo.', despedida_enviada: true },
        { acao: 'atualizar_contato', sucesso: true, simulada: false, detalhe: 'ok' },
      ],
    });
    expect(r.acoes[0]).toMatchObject({ despedidaEnviada: true });
    expect(r.acoes[0]).not.toHaveProperty('despedida_enviada');
    expect(r.acoes[1]).not.toHaveProperty('despedidaEnviada');
  });

  it('despedida_enviada:false não derruba a resposta inteira do motor e fica sem a marca', () => {
    const r = lerRespostaMotor({ ...base, acoes: [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'ok', despedida_enviada: false }] });
    expect(r.acoes[0]).not.toHaveProperty('despedidaEnviada');
    expect(r.acoes[0]).not.toHaveProperty('despedida_enviada');
  });
});
