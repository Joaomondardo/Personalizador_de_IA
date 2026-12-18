import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { VersaoPublicada } from '../../agentes/application/api/agentes.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import type { NovoRastro } from '../application/ports/rastros-repositorio.port';
import { RegistroRastro } from '../application/services/registro-rastro';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import type { PayloadProcessar } from '../domain/atendimento';
import { MAX_CARACTERES_ITEM_RASTRO, MAX_FERRAMENTAS_RASTRO, MAX_TRECHOS_RASTRO, lerConteudoRastro, montarRastro } from '../domain/rastro';
import type { DecisaoEnvio } from '../domain/services/decisao-pos-execucao';
import { limpezaDeTelefone } from '../domain/services/telefone-no-rastro';
import { guardaEmMemoria } from './guarda-fake';

const agenteId = randomUUID();
const tenantId = randomUUID();
const TELEFONE = '+55 11 98888-7777';

const payload = (mudar: Partial<PayloadProcessar> = {}): PayloadProcessar => ({
  canalTipo: 'simulado',
  agenteId,
  conversaId: 'conv-1',
  contato: { id: 'ct-1', nome: 'Maria', telefone: TELEFONE },
  mensagem: { id: 'msg-1', texto: 'Qual o horário?', tipo: 'texto' },
  recebidoEm: new Date().toISOString(),
  ...mudar,
});

const saida = (mudar: Partial<SaidaExecucao> = {}): SaidaExecucao => ({
  status: 'ok',
  resposta: 'Abrimos às 8h.',
  acoes: [],
  fontes: [{ tipo: 'documento', nome: 'Horários.pdf', revisao: 3 }],
  codigoFalha: null,
  demonstracao: false,
  detalhes: { ferramentas: [{ nome: 'consultar_base', argumentos: { q: 'horário' }, resultado: 'ok' }], trechos: [{ fonte: 'Horários.pdf', texto: 'Das 8h às 18h.' }] },
  encerramento: null,
  consumo: { modelo: 'm', tokensEntrada: 10, tokensSaida: 5, chamadasModelo: 1, duracaoMs: 42 },
  formatacao: { status: 'aplicada', motivo: null },
  requestId: 'job-1.abcd1234',
  ...mudar,
});

const versao = { versaoId: randomUUID(), numero: 12 };
const respondido: DecisaoEnvio = { categoria: 'respondido', texto: 'Abrimos às 8h.', atrasoSegundos: 0 };

describe('montarRastro', () => {
  it('mascara o telefone também na fonte do trecho e no nome da ferramenta (defesa em profundidade)', () => {
    const r = montarRastro(
      payload(), versao, respondido,
      saida({ detalhes: { ferramentas: [{ nome: 'ligar_11988887777', argumentos: {}, resultado: 'ok' }], trechos: [{ fonte: 'contato 11 98888-7777.pdf', texto: 'x' }] } }),
      'x',
    );
    expect(r.conteudo.ferramentas[0]!.nome).toBe('ligar_[telefone removido]');
    expect(r.conteudo.trechos[0]!.fonte).toBe('contato [telefone removido].pdf');
  });
  it('monta metadados em claro e conteúdo; o telefone do contato só aparece em contato.telefone', () => {
    const r = montarRastro(payload(), versao, respondido, saida(), 'job-1.abcd1234');
    expect(r).toMatchObject({
      agenteId, versaoId: versao.versaoId, versaoNumero: 12, canalTipo: 'simulado', conversaId: 'conv-1', mensagemId: 'msg-1',
      requestId: 'job-1.abcd1234', categoria: 'respondido', status: 'ok', qtdFerramentas: 1, qtdFontes: 1, tokensEntrada: 10, tokensSaida: 5, duracaoMs: 42,
    });
    expect(r.conteudo).toMatchObject({
      v: 1, contato: { nome: 'Maria', telefone: TELEFONE }, mensagem: { texto: 'Qual o horário?', tipo: 'texto' },
      resposta: { original: 'Abrimos às 8h.', enviada: ['Abrimos às 8h.'] }, formatacao: { status: 'aplicada', motivo: null },
    });
    // Em nenhum outro lugar do rastro (metadados em claro nem texto do conteúdo).
    const { contato, ...resto } = r.conteudo;
    expect(contato.telefone).toBe(TELEFONE);
    expect(JSON.stringify({ ...r, conteudo: resto })).not.toContain('98888');
  });

  it('enviada usa as partes da decisão; sem texto, lista vazia; nunca a assinatura', () => {
    const partes = montarRastro(payload(), versao, { ...respondido, partes: ['A', 'B'] }, saida(), 'x');
    expect(partes.conteudo.resposta.enviada).toEqual(['A', 'B']);
    const silencio = montarRastro(payload(), versao, { categoria: 'encerrado', texto: null, atrasoSegundos: 0 }, saida(), 'x');
    expect(silencio.conteudo.resposta.enviada).toEqual([]);
  });

  it('sem motor (nao_textual): status nulo, consumo zerado, sem ferramentas', () => {
    const r = montarRastro(payload({ mensagem: { id: 'm', texto: '', tipo: 'audio' } }), versao, { categoria: 'nao_textual', texto: 'Problema.', atrasoSegundos: 0 }, null, '');
    expect(r).toMatchObject({ status: null, codigoFalha: null, encerramento: null, tokensEntrada: 0, duracaoMs: 0, qtdFerramentas: 0, requestId: '' });
    expect(r.conteudo.resposta).toEqual({ original: null, enviada: ['Problema.'] });
    expect(r.conteudo.ferramentas).toEqual([]);
    expect(r.conteudo.formatacao).toBeNull();
  });

  it('corta resultado, argumentos e trechos em 8.000 caracteres e no máximo 30 de cada', () => {
    const grande = 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO + 50);
    const ferramentas = Array.from({ length: 40 }, (_, i) => ({ nome: `f${i}`, argumentos: i === 0 ? { texto: grande } : {}, resultado: i === 1 ? grande : 'ok' }));
    const trechos = Array.from({ length: 35 }, (_, i) => ({ fonte: 'F', texto: i === 0 ? grande : 'curto' }));
    const r = montarRastro(payload(), versao, respondido, saida({ detalhes: { ferramentas, trechos } }), 'x');
    expect(r.conteudo.ferramentas).toHaveLength(MAX_FERRAMENTAS_RASTRO);
    expect(r.conteudo.trechos).toHaveLength(MAX_TRECHOS_RASTRO);
    expect(r.qtdFerramentas).toBe(40);
    const [f0, f1, f2] = r.conteudo.ferramentas;
    expect(f0!.cortado).toBe(true);
    expect(typeof f0!.argumentos).toBe('string');
    expect((f0!.argumentos as string).length).toBe(MAX_CARACTERES_ITEM_RASTRO);
    expect(f1!.cortado).toBe(true);
    expect((f1!.resultado as string).length).toBe(MAX_CARACTERES_ITEM_RASTRO);
    expect(f2).toEqual({ nome: 'f2', argumentos: {}, resultado: 'ok' });
    expect(r.conteudo.trechos[0]).toMatchObject({ cortado: true });
    expect(r.conteudo.trechos[0]!.texto.length).toBe(MAX_CARACTERES_ITEM_RASTRO);
    expect(r.conteudo.trechos[1]).toEqual({ fonte: 'F', texto: 'curto' });
  });

  it('remove o telefone do resultado de consultar_contato (string JSON) e de argumentos em objeto', () => {
    const resultado = JSON.stringify({ sucesso: true, dados: { nome: 'Maria', telefone: '+55 11 90000-0000', extra: [{ phone: '123', Telefones: ['1'] }] } });
    const r = montarRastro(
      payload(),
      versao,
      respondido,
      saida({ detalhes: { ferramentas: [{ nome: 'consultar_contato', argumentos: { telefone: '+55 11 90000-0000', id: 'c1' }, resultado }], trechos: [] } }),
      'x',
    );
    const f = r.conteudo.ferramentas[0]!;
    expect(f.argumentos).toEqual({ id: 'c1' });
    expect(JSON.parse(f.resultado as string)).toEqual({ sucesso: true, dados: { nome: 'Maria', extra: [{}] } });
  });

  it('texto livre que não é JSON fica, mas sem o telefone do próprio contato', () => {
    const r = montarRastro(payload(), versao, respondido, saida({ detalhes: { ferramentas: [{ nome: 'f', argumentos: null, resultado: `Contato ${TELEFONE} ok` }], trechos: [] } }), 'x');
    expect(r.conteudo.ferramentas[0]!.resultado).toBe('Contato [telefone removido] ok');
  });
});

describe('telefone do contato só fica em contato.telefone, nunca nos textos do rastro (achados do QA)', () => {
  const TEL = '+5548999990000';
  const comTel = (mudar: Partial<PayloadProcessar> = {}) => payload({ contato: { id: 'ct-1', nome: 'Maria', telefone: TEL }, ...mudar });
  const comFerramenta = (argumentos: unknown, resultado: unknown) => saida({ detalhes: { ferramentas: [{ nome: 'f', argumentos, resultado }], trechos: [] } });
  // O número do contato fica só em `contato.telefone` (para a Upp conferir com o Uppchannel); o resto do conteúdo não pode tê-lo.
  const semDigitos = (v: unknown) => {
    const copia = JSON.parse(JSON.stringify(v)) as { contato?: { telefone?: string } };
    if (copia.contato) delete copia.contato.telefone;
    expect(JSON.stringify(copia)).not.toMatch(/99999|9999-?0000|5548/);
  };

  it.each([
    ['sem o +', 'Ligar para 5548999990000'],
    ['com DDD entre parênteses', 'Tel (48) 99999-0000'],
    ['com DDD e espaço', 'Tel 48 99999-0000'],
    ['com DDI e espaços', 'Tel +55 48 99999 0000'],
    ['com pontos', 'Tel 48.99999.0000'],
    ['só os dígitos nacionais', 'Tel 48999990000'],
    ['sem DDD', 'Tel 99999-0000'],
  ])('mascara o telefone %s em argumentos de ferramenta', (_n, texto) => {
    const r = montarRastro(comTel(), versao, respondido, comFerramenta({ texto }, '{}'), 'x');
    semDigitos(r.conteudo.ferramentas);
    expect((r.conteudo.ferramentas[0]!.argumentos as { texto: string }).texto).toContain('[telefone removido]');
  });

  it('chaves de telefone fora da lista antiga somem; par chave/valor de telefone perde o valor', () => {
    const resultado = JSON.stringify({
      dados: { fone: '1', mobile: '2', telefone_comercial: '3', msisdn: '4', TelefoneResidencial: '5', whatsApp: '6', cellphone: '7', tel2: '8', hotel: 'Ibis', telegram: '@x' },
      customFields: [{ key: 'telefone2', value: '4833334444' }, { campo: 'Celular', valor: 4833334445 }, { key: 'cidade', value: 'Floripa' }],
    });
    const r = montarRastro(comTel(), versao, respondido, comFerramenta({}, resultado), 'x');
    const lido = JSON.parse(r.conteudo.ferramentas[0]!.resultado as string);
    expect(lido.dados).toEqual({ mobile: '2', hotel: 'Ibis', telegram: '@x' }); // `mobile` isolado não é chave de telefone
    expect(lido.customFields).toEqual([
      { key: 'telefone2', value: '[telefone removido]' },
      { campo: 'Celular', valor: '[telefone removido]' },
      { key: 'cidade', value: 'Floripa' },
    ]);
    expect(r.conteudo.ferramentas[0]!.resultado).not.toMatch(/483333444/);
  });

  it('JSON aninhado como string dentro do resultado também é limpo (e continua JSON válido)', () => {
    const resultado = JSON.stringify({ dados: JSON.stringify({ telefone: '4833334444', obs: 'ligar 48 99999-0000', nome: 'Maria' }) });
    const r = montarRastro(comTel(), versao, respondido, comFerramenta({}, resultado), 'x');
    const externo = JSON.parse(r.conteudo.ferramentas[0]!.resultado as string);
    expect(JSON.parse(externo.dados)).toEqual({ obs: 'ligar [telefone removido]', nome: 'Maria' });
  });

  it('mensagem, resposta, partes enviadas, ações, despedida, trechos e nome do contato também são mascarados', () => {
    const r = montarRastro(
      comTel({ contato: { id: 'ct-1', nome: '+55 48 99999-0000', telefone: TEL }, mensagem: { id: 'm', texto: 'meu numero e 48 99999-0000', tipo: 'texto' } }),
      versao,
      { ...respondido, partes: ['Seu telefone é +5548999990000', 'ok'] },
      saida({
        resposta: 'Seu telefone é (48) 99999-0000',
        acoes: [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'Contato 5548999990000 transferido', despedida: 'Ligo no 48999990000' }],
        detalhes: { ferramentas: [], trechos: [{ fonte: 'Doc', texto: 'Contato: 48 99999-0000' }] },
      }),
      'x',
    );
    semDigitos(r.conteudo);
    expect(r.conteudo.contato.nome).toBe('[telefone removido]');
    expect(r.conteudo.mensagem.texto).toBe('meu numero e [telefone removido]');
    expect(r.conteudo.resposta.enviada).toEqual(['Seu telefone é [telefone removido]', 'ok']);
  });

  it('números que não são string nunca mudam; telefone curto não casa dentro de outro número', () => {
    const r = montarRastro(
      payload({ contato: { id: 'c', nome: 'N', telefone: '123456' } }),
      versao,
      respondido,
      comFerramenta({ id: 91234567, ref: 'pedido 91234567', tel: 'x' }, { n: 1234567, s: 'ligue 123456' }),
      'x',
    );
    expect(r.conteudo.ferramentas[0]!.argumentos).toEqual({ id: 91234567, ref: 'pedido 91234567' });
    expect(r.conteudo.ferramentas[0]!.resultado).toEqual({ n: 1234567, s: 'ligue [telefone removido]' });
  });

  it('telefone com aspas (canal simulado) não quebra a montagem', () => {
    const r = montarRastro(payload({ contato: { id: 'c', nome: 'N', telefone: 'ab"cd"ef' } }), versao, respondido, comFerramenta({ a: 'ab"cd"ef' }, {}), 'x');
    expect(r.conteudo.ferramentas[0]!.argumentos).toEqual({ a: '[telefone removido]' });
  });

  it('RegistroRastro: telefone curto colidindo com id numérico grava a linha com o id intacto', async () => {
    const inserir = vi.fn(async (_c: ContextoAcesso, _r: NovoRastro) => undefined);
    const reg = new RegistroRastro({ inserir } as never, { cifrar: (s: string) => s } as never);
    const log = vi.spyOn((reg as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    const d = payload({ contato: { id: 'i', nome: 'n', telefone: '123456' } });
    await reg.registrar(ContextoAcesso.doJob(tenantId, randomUUID()), d, versao, respondido, comFerramenta({ id: 91234567 }, null), 'r');
    expect(log).not.toHaveBeenCalled();
    expect(inserir).toHaveBeenCalledTimes(1);
    const gravado = JSON.parse(inserir.mock.calls[0]![1].conteudoCifrado);
    expect(gravado.ferramentas[0].argumentos).toEqual({ id: 91234567 });
  });
});

describe('itens cortados pelo motor em 8.000 caracteres (SEC-R3)', () => {
  const TEL = '+5548999990000';
  const comTel = () => payload({ contato: { id: 'ct-1', nome: 'Maria', telefone: TEL } });
  const rastro = (
    ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown; cortado?: true }>,
    trechos: Array<{ fonte: string; texto: string; cortado?: true }> = [],
  ) =>
    montarRastro(comTel(), versao, respondido, saida({ detalhes: { ferramentas, trechos } }), 'x');
  const preenchido = (fim: string) => 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO - fim.length) + fim;
  const semDigitosDoContato = (v: string) => expect(v).not.toMatch(/\d{6,}/);

  it.each([
    ['prefixo de 12 dígitos', '554899999000'],
    ['prefixo de 8 dígitos', '55489999'],
    ['formatado, com parêntese e hífen', '+55 (48) 99999-'],
    ['com travessão e espaço no fim', '+55 48 99999–0 '],
  ])('resultado de ferramenta de 8000 caracteres terminando em %s não deixa o começo do telefone', (_n, fim) => {
    const entrada = preenchido(fim);
    expect(entrada).toHaveLength(MAX_CARACTERES_ITEM_RASTRO);
    const f = rastro([{ nome: 'f', argumentos: entrada, resultado: entrada }]).conteudo.ferramentas[0]!;
    expect(f.cortado).toBe(true);
    semDigitosDoContato(f.resultado as string);
    semDigitosDoContato(f.argumentos as string);
    expect((f.resultado as string).length).toBeLessThanOrEqual(MAX_CARACTERES_ITEM_RASTRO);
    expect(f.resultado as string).toMatch(/^x+$/);
  });

  it('trecho de 8000 caracteres terminando no prefixo do telefone: cortado, sem dígitos do contato', () => {
    const t = rastro([], [{ fonte: 'F', texto: preenchido('Ligue 554899999000') }]).conteudo.trechos[0]!;
    expect(t.cortado).toBe(true);
    semDigitosDoContato(t.texto);
    expect(t.texto).toMatch(/Ligue$/);
  });

  it('o telefone inteiro dentro do item cortado continua mascarado', () => {
    const t = rastro([], [{ fonte: 'F', texto: 'Ligue 48 99999-0000 hoje ' + 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO) }]).conteudo.trechos[0]!;
    expect(t.texto).toContain('[telefone removido]');
    expect(t.texto).not.toContain('99999');
  });

  it('JSON cortado: o valor de chave de telefone sai (texto, lista e valor cortado no meio) e o resto fica', () => {
    const miolo = '{"id":7,"telefone_comercial":"+55 11 3333-4444","phones":["11 2222-1111","11 5555-6666"],"nome":"Loja","telefoneContato":"1177';
    const entrada = miolo + 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO - miolo.length);
    expect(entrada).toHaveLength(MAX_CARACTERES_ITEM_RASTRO);
    const f = rastro([{ nome: 'f', argumentos: {}, resultado: entrada }]).conteudo.ferramentas[0]!;
    const r = f.resultado as string;
    expect(f.cortado).toBe(true);
    for (const vaza of ['3333', '4444', '2222', '5555', '1177']) expect(r).not.toContain(vaza);
    expect(r).toContain('"telefone_comercial":"[telefone removido]"');
    expect(r).toContain('"phones":"[telefone removido]"');
    expect(r).toContain('"id":7');
    expect(r).toContain('"nome":"Loja"');
  });

  it('JSON cortado logo após os dois pontos de uma chave de telefone não vaza o que vem depois', () => {
    const miolo = '{"nome":"Loja","telefone_comercial":';
    const r = rastro([{ nome: 'f', argumentos: {}, resultado: miolo + ' '.repeat(10) + 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO) }]).conteudo.ferramentas[0]!.resultado as string;
    expect(r).toContain('[telefone removido]');
  });

  it('JSON inteiro maior que o corte segue pela estrutura: chave de telefone removida', () => {
    const resultado = JSON.stringify({ telefone_comercial: '+55 11 3333-4444', itens: Array.from({ length: 3000 }, (_, i) => ({ i })) });
    expect(resultado.length).toBeGreaterThan(MAX_CARACTERES_ITEM_RASTRO);
    const f = rastro([{ nome: 'f', argumentos: {}, resultado }]).conteudo.ferramentas[0]!;
    expect(f.cortado).toBe(true);
    expect(f.resultado as string).not.toContain('3333');
    expect(f.resultado as string).not.toContain('telefone_comercial');
  });

  it('abaixo do corte nada muda: texto curto terminando em número fica como veio', () => {
    const f = rastro([{ nome: 'f', argumentos: 'pedido 12345', resultado: 'total 100' }]).conteudo.ferramentas[0]!;
    expect(f).toEqual({ nome: 'f', argumentos: 'pedido 12345', resultado: 'total 100' });
  });

  it('sem custo quadrático: 8000 espaços no fim de um item cortado é instantâneo', () => {
    const t0 = Date.now();
    rastro([{ nome: 'f', argumentos: {}, resultado: 'x' + ' '.repeat(MAX_CARACTERES_ITEM_RASTRO) }]);
    expect(Date.now() - t0).toBeLessThan(500);
  });
});

describe('item com cortado:true (motor já mascarou antes do corte)', () => {
  const TEL = '+5548999990000';
  const rastro = (ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown; cortado?: true }>, trechos: Array<{ fonte: string; texto: string; cortado?: true }> = []) =>
    montarRastro(payload({ contato: { id: 'ct-1', nome: 'Maria', telefone: TEL } }), versao, respondido, saida({ detalhes: { ferramentas, trechos } }), 'x');
  const preenchido = (fim: string) => 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO - fim.length) + fim;

  it('não perde dígitos finais legítimos (ferramenta e trecho) e mantém cortado', () => {
    const entrada = preenchido('pedido 20240117');
    const r = rastro([{ nome: 'f', argumentos: entrada, resultado: entrada, cortado: true }], [{ fonte: 'F', texto: entrada, cortado: true }]).conteudo;
    expect(r.ferramentas[0]).toMatchObject({ cortado: true });
    expect(r.ferramentas[0]!.resultado).toBe(entrada);
    expect(r.ferramentas[0]!.argumentos).toBe(entrada);
    expect(r.trechos[0]).toEqual({ fonte: 'F', texto: entrada, cortado: true });
  });

  it('não aplica a passada de chave cortada, mas a máscara normal do telefone continua', () => {
    const miolo = '{"telefone_comercial":"1133334444","contato":"' + TEL + '","n":"';
    const entrada = miolo + 'x'.repeat(MAX_CARACTERES_ITEM_RASTRO - miolo.length);
    const f = rastro([{ nome: 'f', argumentos: {}, resultado: entrada, cortado: true }]).conteudo.ferramentas[0]!;
    const res = f.resultado as string;
    expect(res).toContain('"telefone_comercial":"1133334444"');
    expect(res).not.toContain('99999');
  });

  it('ponta a ponta com caso do contrato: telefone de terceiro em chave alargada sai no motor; o painel segue só com a máscara estrutural', () => {
    // Caso compartilhado `valor-chave-phonenumber-some` (contrato/casos-mascara-telefone.json), lido do arquivo único.
    let dir = __dirname;
    while (!existsSync(join(dir, 'contrato', 'casos-mascara-telefone.json'))) dir = dirname(dir);
    const { casos } = JSON.parse(readFileSync(join(dir, 'contrato', 'casos-mascara-telefone.json'), 'utf-8')) as {
      casos: Array<{ id: string; telefone_contato: string; entrada: Record<string, unknown>; esperado: unknown }>;
    };
    const caso = casos.find((c) => c.id === 'valor-chave-phonenumber-some')!;
    const terceiro = { ...caso.entrada, phonenumber: '+55 11 3333-4444', userphone: '1133334444' }; // telefone de TERCEIRO em chaves alargadas
    // Saída do motor (mesma regra, espelhada): máscara na estrutura, serialização compacta e corte em 8.000 (item `cortado: true`).
    const doMotor = limpezaDeTelefone(caso.telefone_contato).valor({ ...terceiro, lista: [{ telefono: '1133334444' }], cauda: 'y'.repeat(9000) });
    const resultado = JSON.stringify(doMotor).slice(0, MAX_CARACTERES_ITEM_RASTRO);
    expect(resultado).not.toContain('3333-4444');
    expect(resultado).not.toContain('1133334444');
    const f = rastro([{ nome: 'f', argumentos: {}, resultado, cortado: true }]).conteudo.ferramentas[0]!;
    expect(f.cortado).toBe(true);
    expect(f.resultado).toBe(resultado); // nada a mais a mascarar: só a máscara estrutural normal
    expect(f.resultado as string).not.toMatch(/3333|phonenumber|userphone|telefono/);
    expect((f.resultado as string).startsWith('{"x":"ok"')).toBe(true);
  });

  it('legado: sem cortado, item de 8000 caracteres mantém a poda da cauda numérica', () => {
    const entrada = preenchido('pedido 554899999000');
    const r = rastro([{ nome: 'f', argumentos: {}, resultado: entrada }], [{ fonte: 'F', texto: entrada }]).conteudo;
    expect(r.ferramentas[0]).toMatchObject({ cortado: true });
    expect(r.ferramentas[0]!.resultado as string).not.toMatch(/\d{6,}/);
    expect(r.trechos[0]!.texto).not.toMatch(/\d{6,}/);
    expect(r.trechos[0]!.cortado).toBe(true);
  });
});

describe('RegistroRastro', () => {
  const ctx = () => ContextoAcesso.doJob(tenantId, randomUUID());
  const cifra = { cifrar: (t: string) => `cifrado:${Buffer.from(t).toString('base64')}` };

  it('cifra o conteúdo e grava só metadados em claro', async () => {
    const inserir = vi.fn(async (_c: ContextoAcesso, _r: NovoRastro) => undefined);
    await new RegistroRastro({ inserir } as never, cifra as never).registrar(ctx(), payload(), versao, respondido, saida(), 'req-1');
    const r = inserir.mock.calls[0]![1];
    expect(r).toMatchObject({ tenantId, agenteId, requestId: 'req-1', categoria: 'respondido' });
    expect(r.conteudoCifrado.startsWith('cifrado:')).toBe(true);
    expect(JSON.stringify({ ...r, conteudoCifrado: '' })).not.toMatch(/Maria|horário|Abrimos/);
  });

  it('nunca lança e loga só o nome do erro', async () => {
    const reg = new RegistroRastro({ inserir: vi.fn(async () => { throw new TypeError('Maria disse Qual o horário?'); }) } as never, cifra as never);
    const log = vi.spyOn((reg as unknown as { logger: { error: (m: string) => void } }).logger, 'error').mockImplementation(() => undefined);
    await expect(reg.registrar(ctx(), payload(), versao, respondido, saida(), 'r')).resolves.toBeUndefined();
    expect(String(log.mock.calls[0]![0])).toContain('TypeError');
    expect(String(log.mock.calls[0]![0])).not.toMatch(/Maria|horário/);

    const regCifraQuebrada = new RegistroRastro({ inserir: vi.fn() } as never, { cifrar: () => { throw new Error('chave'); } } as never);
    vi.spyOn((regCifraQuebrada as unknown as { logger: { error: (m: string) => void } }).logger, 'error').mockImplementation(() => undefined);
    await expect(regCifraQuebrada.registrar(ctx(), payload(), versao, respondido, saida(), 'r')).resolves.toBeUndefined();
  });
});

describe('gravação do rastro no processamento da mensagem', () => {
  function versaoPublicada(): VersaoPublicada {
    return {
      versaoId: versao.versaoId, numero: 12, agenteId, tenantId, hash: 'h', promptCompilado: 'p',
      execucao: { versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'm', esforco: null, formatacao: null, limite_tokens_resposta: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo' },
      config: { ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } }, problemas: { mensagem: 'Problema.' } },
    } as unknown as VersaoPublicada;
  }

  function montar(duplicado = false) {
    const execucao = { executar: vi.fn(async () => saida()) };
    const agentes = { obterVersaoPublicada: vi.fn(async () => versaoPublicada()), dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: '', publicoAlvo: 'x' })) };
    // O marcador `exec:` nunca é duplicado aqui; o job de resposta `ent:` é duplicado quando pedido.
    const fila = { enfileirar: vi.fn(async (_c: unknown, j: { chaveIdempotencia: string }) => ({ jobId: randomUUID(), duplicado: duplicado && j.chaveIdempotencia.startsWith('ent:') })) };
    const auditoria = { registrar: vi.fn(async () => undefined) };
    const rastro = { registrar: vi.fn(async () => undefined) };
    const uc = new ProcessarMensagemUseCase(agentes as never, execucao as never, fila as never, auditoria as never, new TravaMemoria(), { guardar: vi.fn(), concluirReprocesso: vi.fn() } as never, guardaEmMemoria().guarda, rastro as never);
    return { uc, rastro };
  }
  const ctx = () => ContextoAcesso.doJob(tenantId, randomUUID());

  it('grava com a versão, a decisão, a saída e o requestId do motor', async () => {
    const { uc, rastro } = montar();
    await uc.executar(ctx(), payload());
    expect(rastro.registrar).toHaveBeenCalledTimes(1);
    const [, d, v, decisao, s, requestId] = rastro.registrar.mock.calls[0] as unknown as [unknown, PayloadProcessar, VersaoPublicada, DecisaoEnvio, SaidaExecucao, string];
    expect(d.mensagem.id).toBe('msg-1');
    expect(v.numero).toBe(12);
    expect(decisao.categoria).toBe('respondido');
    expect(s.status).toBe('ok');
    expect(requestId).toBe('job-1.abcd1234');
  });

  it('mensagem não textual também grava, sem saída e sem requestId', async () => {
    const { uc, rastro } = montar();
    await uc.executar(ctx(), payload({ mensagem: { id: 'm2', texto: '', tipo: 'audio' } }));
    const args = rastro.registrar.mock.calls[0] as unknown as unknown[];
    expect((args[3] as DecisaoEnvio).categoria).toBe('nao_textual');
    expect(args[4]).toBeNull();
    expect(args[5]).toBe('');
  });

  it('decisão já gravada por tentativa anterior: não grava de novo', async () => {
    const { uc, rastro } = montar(true);
    await uc.executar(ctx(), payload());
    expect(rastro.registrar).not.toHaveBeenCalled();
  });
});

describe('contato.telefone (visão da Upp)', () => {
  it('grava o número do canal, sem espaços nas pontas e limitado a 64 caracteres', () => {
    const r = montarRastro(payload({ contato: { id: 'c', nome: 'Maria', telefone: '  +55 48 99999-0000  ' } }), versao, respondido, saida(), 'x');
    expect(r.conteudo.contato.telefone).toBe('+55 48 99999-0000');
    const longo = montarRastro(payload({ contato: { id: 'c', nome: 'Maria', telefone: '1'.repeat(100) } }), versao, respondido, saida(), 'x');
    expect(longo.conteudo.contato.telefone).toHaveLength(64);
  });
  it('sem telefone no canal, a chave não existe', () => {
    const r = montarRastro(payload({ contato: { id: 'c', nome: 'Maria' } }), versao, respondido, saida(), 'x');
    expect('telefone' in r.conteudo.contato).toBe(false);
    const vazio = montarRastro(payload({ contato: { id: 'c', nome: 'Maria', telefone: '   ' } }), versao, respondido, saida(), 'x');
    expect('telefone' in vazio.conteudo.contato).toBe(false);
  });
  it('lerConteudoRastro aceita linha antiga (sem telefone) e nova', () => {
    const base = montarRastro(payload({ contato: { id: 'c', nome: 'Maria' } }), versao, respondido, saida(), 'x').conteudo;
    expect(lerConteudoRastro(JSON.stringify(base))?.contato).toEqual({ nome: 'Maria' });
    expect(lerConteudoRastro(JSON.stringify({ ...base, contato: { nome: 'Maria', telefone: '+55 48 99999-0000' } }))?.contato.telefone).toBe('+55 48 99999-0000');
  });
});
