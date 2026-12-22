import { describe, expect, it } from 'vitest';
import { type ConfigParaDecidir, decidirInterrompida, decidirNaoTextual, decidirPosExecucao, MENSAGEM_PROBLEMA_FIXA, type SaidaParaDecidir } from '../domain/services/decisao-pos-execucao';
import { JanelaDeAvisos } from '../domain/services/janela-avisos';

const cfg = (mudar: Partial<ConfigParaDecidir['problemas']> = {}, envio: ConfigParaDecidir['envio'] = { modo: 'imediato', atrasoSegundos: 0 }): ConfigParaDecidir => ({
  problemas: { mensagem: 'Tivemos um problema.', ...mudar },
  envio,
});
const saida = (s: Partial<SaidaParaDecidir>): SaidaParaDecidir => ({ status: 'ok', resposta: 'Olá!', encerramento: null, codigoFalha: null, ...s });

describe('decisão pós-execução (spec 6.7)', () => {
  const casos: Array<[string, SaidaParaDecidir, ConfigParaDecidir, { categoria: string; texto: string | null; atraso?: number }]> = [
    ['ok com resposta', saida({}), cfg(), { categoria: 'respondido', texto: 'Olá!', atraso: 0 }],
    ['ok com atraso configurado', saida({}), cfg({}, { modo: 'atraso', atrasoSegundos: 7 }), { categoria: 'respondido', texto: 'Olá!', atraso: 7 }],
    ['ok transferido: a resposta final do modelo é descartada (a despedida já foi enviada)', saida({ encerramento: 'transferido' }), cfg({}, { modo: 'atraso', atrasoSegundos: 7 }), { categoria: 'encerrado', texto: null, atraso: 0 }],
    ['ok concluído sem resposta', saida({ encerramento: 'concluido', resposta: '' }), cfg(), { categoria: 'encerrado', texto: null }],
    ['ok vazio sem encerramento vira falha', saida({ resposta: '  ' }), cfg(), { categoria: 'falha', texto: 'Tivemos um problema.' }],
    ['falha tempo_esgotado só envia a mensagem de problemas', saida({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado' }), cfg(), { categoria: 'falha', texto: 'Tivemos um problema.' }],
    ['falha DEPOIS de encerrar com sucesso: silêncio (o atendimento já acabou), nem a mensagem de problemas', saida({ status: 'falha', resposta: '', encerramento: 'transferido', codigoFalha: 'tempo_esgotado' }), cfg(), { categoria: 'encerrado', texto: null }],
    ['não confirmado (falha) só envia a mensagem de problemas', saida({ status: 'falha', resposta: '', encerramento: 'nao_confirmado', codigoFalha: 'erro_interno' }), cfg(), { categoria: 'acao_nao_confirmada', texto: 'Tivemos um problema.' }],
    ['falhou DEPOIS da despedida (ok): silêncio total, sem texto nem mensagem de problemas', saida({ encerramento: 'falhou_apos_despedida', resposta: 'Desculpe, tive um erro.' }), cfg({}, { modo: 'atraso', atrasoSegundos: 7 }), { categoria: 'acao_nao_confirmada', texto: null, atraso: 0 }],
    ['falhou DEPOIS da despedida e a execução também falhou: continua em silêncio', saida({ status: 'falha', resposta: '', encerramento: 'falhou_apos_despedida', codigoFalha: 'tempo_esgotado' }), cfg(), { categoria: 'acao_nao_confirmada', texto: null }],
    ['não confirmado (ok) também só envia a mensagem de problemas', saida({ encerramento: 'nao_confirmado' }), cfg(), { categoria: 'acao_nao_confirmada', texto: 'Tivemos um problema.' }],
  ];
  it.each(casos)('%s', (_n, s, c, esperado) => {
    const d = decidirPosExecucao(s, c);
    expect(d.categoria).toBe(esperado.categoria);
    expect(d.texto).toBe(esperado.texto);
    if (esperado.atraso !== undefined) expect(d.atrasoSegundos).toBe(esperado.atraso);
  });

  it('mensagens formatadas viram `partes` só para respondido (encerrado fica em silêncio); textos fixos continuam únicos', () => {
    const m = { mensagens: ['Um.', 'Dois.'] };
    expect(decidirPosExecucao(saida(m), cfg({}, { modo: 'atraso', atrasoSegundos: 4 }))).toMatchObject({ categoria: 'respondido', partes: ['Um.', 'Dois.'], atrasoSegundos: 4 });
    expect(decidirPosExecucao(saida({ ...m, encerramento: 'transferido' }), cfg())).not.toHaveProperty('partes');
    expect(decidirPosExecucao(saida({ ...m, encerramento: 'transferido' }), cfg())).toMatchObject({ categoria: 'encerrado', texto: null, atrasoSegundos: 0 });
    for (const d of [
      decidirPosExecucao(saida({ ...m, status: 'falha', resposta: '', codigoFalha: 'erro_interno' }), cfg()),
      decidirPosExecucao(saida({ ...m, encerramento: 'nao_confirmado' }), cfg()),
      decidirPosExecucao(saida({ ...m, encerramento: 'falhou_apos_despedida' }), cfg()),
      decidirPosExecucao(saida({ ...m, resposta: ' ' }), cfg()),
      decidirNaoTextual(cfg()),
      decidirInterrompida(cfg()),
    ]) expect(d).not.toHaveProperty('partes');
    // Lista inválida ou ausente: vale a resposta original, em uma mensagem só.
    for (const mensagens of [undefined, null, [], ['a', ''], Array(7).fill('x'), ['a', 'x'.repeat(4001)]]) {
      const d = decidirPosExecucao(saida({ mensagens }), cfg());
      expect(d).not.toHaveProperty('partes');
      expect(d.texto).toBe('Olá!');
    }
  });

  it('uma mensagem formatada: o envio usa o texto formatado (igual ao chat de teste), como parte única', () => {
    const d = decidirPosExecucao(saida({ resposta: 'Olá!  Tudo bem?\n\n\nPosso ajudar?', mensagens: ['Olá! Tudo bem? Posso ajudar?'] }), cfg());
    expect(d).toMatchObject({ categoria: 'respondido', texto: 'Olá! Tudo bem? Posso ajudar?' });
    expect(d).not.toHaveProperty('partes');
    const e = decidirPosExecucao(saida({ resposta: 'Original', mensagens: ['Formatada'], encerramento: 'concluido' }), cfg());
    expect(e).toMatchObject({ categoria: 'encerrado', texto: null });
  });

  it('atraso antigo já gravado (acima de 30 s) é limitado a 30 s por mensagem na execução', () => {
    expect(decidirPosExecucao(saida({}), cfg({}, { modo: 'atraso', atrasoSegundos: 3600 })).atrasoSegundos).toBe(30);
    expect(decidirPosExecucao(saida({}), cfg({}, { modo: 'atraso', atrasoSegundos: 31 })).atrasoSegundos).toBe(30);
    expect(decidirPosExecucao(saida({}), cfg({}, { modo: 'atraso', atrasoSegundos: 12 })).atrasoSegundos).toBe(12);
  });

  it('não textual e interrompida', () => {
    expect(decidirNaoTextual(cfg())).toMatchObject({ categoria: 'nao_textual', texto: 'Tivemos um problema.' });
    expect(decidirInterrompida(cfg())).toMatchObject({ categoria: 'execucao_interrompida' });
  });
});

describe('mensagem de problema vazia na versão publicada: texto padrão do modelo ou texto fixo (regra aprovada pelo João em 21/12)', () => {
  const falha = saida({ status: 'falha', resposta: '', codigoFalha: 'erro_interno' });
  const comPadrao = (mensagem: string, padrao: string | null): ConfigParaDecidir => ({ ...cfg({ mensagem }), problemaPadraoDoModelo: padrao });

  it('vazia: usa o texto padrão do modelo e diz de onde veio o texto', () => {
    expect(decidirPosExecucao(falha, comPadrao('', 'Padrão do modelo.'))).toMatchObject({ categoria: 'falha', texto: 'Padrão do modelo.', origemTextoProblema: 'padrao_do_modelo' });
  });

  it('preenchida: vale exatamente como está, mesmo com o padrão do modelo disponível', () => {
    const d = decidirPosExecucao(falha, comPadrao('  Tivemos um problema.  Já voltamos.', 'Padrão do modelo.'));
    expect(d).toMatchObject({ texto: '  Tivemos um problema.  Já voltamos.', origemTextoProblema: 'agente' });
  });

  it('só com espaços conta como vazia', () => {
    expect(decidirPosExecucao(falha, comPadrao(' \n\t ', 'Padrão do modelo.'))).toMatchObject({ texto: 'Padrão do modelo.', origemTextoProblema: 'padrao_do_modelo' });
  });

  it('modelo sem texto padrão (ausente, vazio ou só espaços): usa o texto fixo', () => {
    for (const padrao of [null, '', '   ']) {
      expect(decidirPosExecucao(falha, comPadrao('', padrao))).toMatchObject({ texto: MENSAGEM_PROBLEMA_FIXA, origemTextoProblema: 'texto_fixo' });
    }
    expect(decidirPosExecucao(falha, cfg({ mensagem: '' }))).toMatchObject({ texto: MENSAGEM_PROBLEMA_FIXA, origemTextoProblema: 'texto_fixo' });
    expect(MENSAGEM_PROBLEMA_FIXA.trim()).not.toBe('');
  });

  it('vale em todos os caminhos da mensagem de problemas: falha, resposta vazia, ação não confirmada, não textual e interrompida', () => {
    const c = comPadrao('', 'Padrão do modelo.');
    for (const d of [
      decidirPosExecucao(falha, c),
      decidirPosExecucao(saida({ resposta: ' ' }), c),
      decidirPosExecucao(saida({ encerramento: 'nao_confirmado' }), c),
      decidirNaoTextual(c),
      decidirInterrompida(c),
    ]) expect(d.texto).toBe('Padrão do modelo.');
  });

  it('o que não é mensagem de problemas não muda: resposta, encerramento e silêncio depois da despedida não têm origem de texto', () => {
    const c = comPadrao('', 'Padrão do modelo.');
    expect(decidirPosExecucao(saida({}), c)).not.toHaveProperty('origemTextoProblema');
    expect(decidirPosExecucao(saida({ encerramento: 'transferido' }), c)).toMatchObject({ texto: null });
    expect(decidirPosExecucao(saida({ encerramento: 'falhou_apos_despedida' }), c)).toMatchObject({ texto: null });
  });
});

describe('janela de avisos e canal', () => {
  it('um aviso por chave por janela', () => {
    const j = new JanelaDeAvisos(1000);
    expect(j.permitir('a', 0)).toBe(true);
    expect(j.permitir('a', 500)).toBe(false);
    expect(j.permitir('b', 500)).toBe(true);
    expect(j.permitir('a', 1500)).toBe(true);
  });
});
