import { describe, expect, it } from 'vitest';
import { ehChaveDeTelefone, limpezaDeTelefone, MARCA_TELEFONE } from '../domain/services/telefone-no-rastro';

const L = limpezaDeTelefone('+5548999990000');
const vaza = (s: string) => /9999.?0000|99990000/.test(s.split(MARCA_TELEFONE).join(''));

describe('telefone do contato em texto: formatos', () => {
  const formatos: Array<[string, string]> = [
    ['+55 (48) 9 9999-0000', 'completo com separadores'],
    ['55 48 99999 0000', 'sem +'],
    ['(48) 99999-0000', 'sem DDI'],
    ['99999-0000', 'sem DDD'],
    ['9999-0000', 'sem o 9'],
    ['99999 0000', 'sem DDD, espaço'],
    ['9 9999-0000', 'sem DDD, 9 separado'],
    ['048999990000', 'zero de tronco'],
    ['0 48 99999-0000', 'zero de tronco com separadores'],
    ['0 41 48 99999-0000', 'operadora'],
    ['041 (48) 99999-0000', 'operadora colada ao zero'],
    ['4899990000', 'forma antiga sem o 9, contíguo'],
    ['48 9999-0000', 'forma antiga sem o 9, separada'],
    ['(48) 9999-0000', 'forma antiga sem o 9, parênteses'],
    ['+55 48 99999‑0000', 'hífen U+2011'],
    ['48‒99999–0000', 'U+2012 e U+2013'],
    ['48—99999―0000', 'U+2014 e U+2015'],
    ['48−99999−0000', 'sinal de menos U+2212'],
    ['48/99999/0000', 'barra'],
    ['48_99999_0000', 'sublinhado'],
    ['5548999990000@s.whatsapp.net', 'JID'],
    ['tel:+55-48-99999-0000', 'URI tel'],
    ['%2B5548999990000', 'url-encoded'],
    ['4 8 9 9 9 9 9 0 0 0 0', 'dígitos espaçados'],
    ['48.99999.0000', 'pontos'],
    ['+55 48 99999—0000', 'travessão'],
  ];
  for (const [f, nome] of formatos) {
    it(`${nome}: ${f}`, () => {
      const out = L.texto(`ligar ${f} hoje`);
      expect(vaza(out)).toBe(false);
      expect(out).toContain(MARCA_TELEFONE);
      expect(out.startsWith('ligar ')).toBe(true);
      expect(out.endsWith(' hoje')).toBe(true);
    });
  }

  it('contato guardado sem o 9: a mensagem com o 9 também é mascarada', () => {
    const l = limpezaDeTelefone('4896663333');
    expect(l.texto('fale em 48 99666-3333')).not.toContain('6663');
    expect(l.texto('fale em 4896663333')).not.toContain('6663');
  });
});

describe('falsos positivos', () => {
  it('CEP com os mesmos 8 dígitos (99990-000) não vira a marca', () => expect(L.texto('CEP 99990-000')).toBe('CEP 99990-000'));
  it('valor 9.999.0000 não vira a marca', () => expect(L.texto('total 9.999.0000')).toBe('total 9.999.0000'));
  it('id mais longo que contém os dígitos não muda', () => expect(L.texto('pedido 15548999990000')).toBe('pedido 15548999990000'));
  it('uuid contendo 99990000 não muda', () => {
    const u = 'a1b2c3d4-0000-4000-8000-099990000aaa';
    expect(L.texto(u)).toBe(u);
  });
  it('zero colado a letras não é prefixo de operadora', () => {
    const u = 'ab048999990000x';
    expect(L.texto(u)).toBe(u);
  });
  it('menos de 6 dígitos: só a string exata', () => {
    const l = limpezaDeTelefone('12345');
    expect(l.texto('codigo 12345 e 123456')).toBe('codigo 12345 e 123456');
  });
});

describe('número como valor estruturado', () => {
  it('número igual ao telefone sob chave neutra é mascarado', () => {
    expect(L.valor({ contato: { numero: 5548999990000 } })).toEqual({ contato: { numero: MARCA_TELEFONE } });
    expect(L.valor([48999990000])).toEqual([MARCA_TELEFONE]);
  });
  it('forma antiga (sem o 9) como número é mascarada como no texto, com e sem o DDI', () => {
    expect(L.valor({ n: 4899990000 })).toEqual({ n: MARCA_TELEFONE });
    expect(L.valor({ n: 554899990000 })).toEqual({ n: MARCA_TELEFONE });
    expect(L.valor([48999990000, 4899990000])).toEqual([MARCA_TELEFONE, MARCA_TELEFONE]);
  });
  it('o sufixo de 10 dígitos de um nacional de 11 NÃO é o telefone (sem falso positivo)', () => {
    expect(L.valor({ n: 8999990000 })).toEqual({ n: 8999990000 });
    expect(L.valor({ n: 99990000 })).toEqual({ n: 99990000 });
  });
  it('contato com número antigo de 10 dígitos: também mascara a forma com o 9 inserido', () => {
    const antigo = limpezaDeTelefone('+554899990000');
    expect(antigo.valor({ a: 4899990000, b: 48999990000, c: 554899990000, d: 5548999990000 })).toEqual({
      a: MARCA_TELEFONE, b: MARCA_TELEFONE, c: MARCA_TELEFONE, d: MARCA_TELEFONE,
    });
    expect(antigo.valor({ n: 8999990000 })).toEqual({ n: 8999990000 });
  });
  it('string numérica igual ao telefone é mascarada', () => {
    expect(L.valor({ numero: '5548999990000' })).toEqual({ numero: MARCA_TELEFONE });
  });
  it('ids numéricos, longos e uuid não são corrompidos', () => {
    const entrada = {
      id: 5548999990001,
      outro: 15548999990000,
      curto: 99990000,
      pequeno: 42,
      grande: 9007199254740993,
      u: 'a1b2c3d4-0000-4000-8000-099990000aaa',
      ids: [1, 2, 3, 123456789012345],
      f: 1.5,
    };
    expect(L.valor(entrada)).toEqual(entrada);
  });
  it('contato com 6 a 9 dígitos: só o inteiro exato é mascarado', () => {
    const l = limpezaDeTelefone('999990000');
    expect(l.valor({ n: 999990000, l: [999990000] })).toEqual({ n: MARCA_TELEFONE, l: [MARCA_TELEFONE] });
    expect(l.valor({ a: 999990001, b: 99999000, c: 1999990000, d: 9999900001, e: 42, f: 99999000012345 })).toEqual({
      a: 999990001, b: 99999000, c: 1999990000, d: 9999900001, e: 42, f: 99999000012345,
    });
    expect(limpezaDeTelefone('123456').valor([123456])).toEqual([MARCA_TELEFONE]);
    expect(limpezaDeTelefone('12345').valor([12345])).toEqual([12345]);
  });
});

describe('chaves de telefone por palavra inteira', () => {
  it.each(['telefone', 'phone', 'Phone', 'celular', 'whatsapp', 'WhatsApp', 'tel', 'tel2', 'msisdn', 'telefone_comercial', 'contactPhone', 'phone_number', 'phoneNumber', 'mobile_number', 'mobileNumber', 'mobile-phone', 'ContatoTelefone', 'cellphone', 'phone.1'])(
    '%s casa',
    (c) => expect(ehChaveDeTelefone(c)).toBe(true),
  );
  it.each(['microfone', 'Microfone', 'microphone', 'headphone', 'saxophone', 'isMobile', 'mobile', 'mobile_app', 'hotel', 'telegram', 'telemetria', 'celula', 'celeste', 'ddd', 'id', 'nome'])(
    '%s não casa',
    (c) => expect(ehChaveDeTelefone(c)).toBe(false),
  );
  it('chave longa sem match não é quadrática', () => {
    const t0 = performance.now();
    ehChaveDeTelefone('telefone'.repeat(1000) + 'x');
    ehChaveDeTelefone('a'.repeat(8000));
    expect(performance.now() - t0).toBeLessThan(50);
  });
});

describe('profundidade extrema', () => {
  const profundo = (n: number, folha: unknown): unknown => {
    let o = folha;
    for (let i = 0; i < n; i++) o = { a: o };
    return o;
  };
  /** Concatena todas as strings da árvore, sem recursão (JSON.stringify estouraria). */
  const textoDe = (raiz: unknown): string => {
    const partes: string[] = [];
    const pilha: unknown[] = [raiz];
    while (pilha.length > 0) {
      const v = pilha.pop();
      if (typeof v === 'string') partes.push(v);
      else if (v !== null && typeof v === 'object') pilha.push(...Object.values(v));
    }
    return partes.join('|');
  };
  it('objeto com 10000 níveis não lança e mascara o telefone no fundo', () => {
    const o = profundo(10000, 'tel 48999990000');
    let r: unknown;
    expect(() => (r = L.valor(o))).not.toThrow();
    expect(textoDe(r)).not.toContain('99990000');
  });
  it('array com 10000 níveis não lança', () => {
    let o: unknown = 'x';
    for (let i = 0; i < 10000; i++) o = [o];
    expect(() => L.valor(o)).not.toThrow();
  });
  it('JSON em string com 10000 níveis não lança', () => {
    const s = '{"a":'.repeat(10000) + '"48999990000"' + '}'.repeat(10000);
    let r: unknown;
    expect(() => (r = L.valor(s))).not.toThrow();
    expect(String(r)).not.toContain('99990000');
  });
  it('JSON dentro de JSON dentro de string com fundo profundo não lança', () => {
    const interno = '{"a":'.repeat(5000) + '"x 48999990000"' + '}'.repeat(5000);
    expect(() => L.valor(JSON.stringify({ r: interno }))).not.toThrow();
  });
  it('objeto circular e bigint não lançam', () => {
    const c: Record<string, unknown> = { a: 1n };
    c.self = c;
    let r: unknown;
    expect(() => (r = L.valor(profundo(60, c)))).not.toThrow();
    expect(typeof r).toBe('object');
  });
  it('raso continua como era (estrutura preservada)', () => {
    expect(L.valor({ a: { b: [1, 'x'] } })).toEqual({ a: { b: [1, 'x'] } });
  });
  it.each([5000, 20000])('objeto com %i níveis: sem estouro, < 1 s, chave removida', (n) => {
    const t0 = performance.now();
    const r = L.valor(profundo(n, { telefone: 'x', t: 'tel 48999990000' }));
    expect(performance.now() - t0).toBeLessThan(1000);
    let o = r as Record<string, unknown>;
    while (typeof o.a === 'object') o = o.a as Record<string, unknown>;
    if (n <= 5000) {
      expect(o).toEqual({ t: 'tel ' + MARCA_TELEFONE });
    } else {
      expect(o.a).toBe('[profundidade excedida]');
    }
  });
  it.each([5000, 20000])('array com %i níveis: sem estouro, < 1 s', (n) => {
    let o: unknown = ['48999990000'];
    for (let i = 0; i < n; i++) o = [o];
    const t0 = performance.now();
    L.valor(o);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
  it.each(['objeto', 'lista'])('JSON em string (%s) com 5.000 e 20.000 níveis: sem estouro, < 1 s', (tipo) => {
    const fundo = (n: number, folha: string): string => (tipo === 'objeto' ? '{"a":'.repeat(n) + folha + '}'.repeat(n) : '['.repeat(n) + folha + ']'.repeat(n));
    const folha = '{"telefone":"x","ok":"48999990000"}';
    let t0 = performance.now();
    const cinco = String(L.valor(fundo(5000, folha)));
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(cinco).not.toContain('"telefone"');
    expect(cinco).not.toContain('99990000');
    expect(cinco).toContain(MARCA_TELEFONE);
    t0 = performance.now();
    expect(L.valor(fundo(20000, folha))).toBe('[profundidade excedida]');
    expect(performance.now() - t0).toBeLessThan(1000);
  });
  it('JSON dentro de JSON em 10 níveis de string em string é limpo em todos', () => {
    let s = JSON.stringify({ telefone: 'x', t: 'fone 48999990000' });
    for (let i = 0; i < 10; i++) s = JSON.stringify({ i: s });
    const r = String(L.valor(s));
    expect(r).not.toContain('99990000');
    expect(r).not.toMatch(/telefone\\*"\s*:/);
  });
  it('JSON sem mudança mantém o texto original', () => {
    const s = '{"ok": true, "n": 3}';
    expect(L.valor(s)).toBe(s);
  });
  it('chave __proto__ não altera o protótipo', () => {
    const r = L.valor(JSON.parse('{"__proto__":{"x":1},"a":"48999990000"}')) as Record<string, unknown>;
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect(r.a).toBe(MARCA_TELEFONE);
  });
  it('re-parse de string JSON até 40 níveis continua funcionando', () => {
    const s = JSON.stringify({ telefone: '+5548999990000', outro: 'fone 48999990000' });
    expect(JSON.parse(String(L.valor(s)))).toEqual({ outro: `fone ${MARCA_TELEFONE}` });
  });
});

describe('desempenho (ReDoS)', () => {
  const casos: Array<[string, string]> = [
    ['dígitos repetidos', '9'.repeat(8000)],
    ['zeros', '0'.repeat(8000)],
    ['zeros e espaços', '0 '.repeat(4000)],
    ['quase-telefone com separadores', '4 8 9 9 9 9 9 0 0 0 '.repeat(400)],
    ['prefixo 55 repetido', '+55 ('.repeat(1600)],
    ['prefixo 0 repetido', '0 41 '.repeat(1600)],
    ['parênteses', '((('.repeat(2666)],
    ['separadores unicode', '4‑8‑9'.repeat(1600)],
    ['quase match longo', ('5548999990' + '- ').repeat(660)],
    ['barras e sublinhados', '48/_/99/_/99/_'.repeat(570)],
  ];
  for (const [nome, s] of casos) {
    it(nome, () => {
      expect(s.length).toBeLessThanOrEqual(8000);
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) L.texto(s);
      const ms = (performance.now() - t0) / 20;
      expect(ms).toBeLessThan(50);
    });
  }
});

describe('paridade com o motor: Unicode, chave repetida e teto', () => {
  it('dígitos Unicode astrais (matemáticos U+1D7CE) casam e o trecho é trocado no original', () => {
    const astral = [...'48999990000'].map((d) => String.fromCodePoint(0x1d7ce + Number(d))).join('');
    expect(L.texto(`ligue ${astral} agora`)).toBe(`ligue ${MARCA_TELEFONE} agora`);
  });
  it('texto com emoji e telefone fullwidth: só o telefone muda', () => {
    expect(L.texto('😀 ４８９９９９９００００ 😀')).toBe(`😀 ${MARCA_TELEFONE} 😀`);
  });
  it('JSON em string com chave repetida e sem mudança estrutural recebe a máscara de texto', () => {
    const r = L.valor('{"obs":"48 99999-0000","obs":"ok"}') as string;
    expect(r).not.toContain('99999');
  });
  it('string acima de 2.000.000 de caracteres é truncada', () => {
    expect(L.texto('a'.repeat(2_000_050)).length).toBe(2_000_000);
  });
});
