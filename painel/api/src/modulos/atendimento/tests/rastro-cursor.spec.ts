import { createHmac, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CURSOR_CONVERSAS_MAX_CHARS, identificadorValido, lerConteudoRastro, SNAPSHOT_CURSOR_MAX_CHARS } from '../domain/rastro';
import { z } from 'zod';
import { ehChaveDeTelefone } from '../domain/services/telefone-no-rastro';
import {
  chaveDoCursor,
  escreverCursorConversas,
  instanteValido,
  lerCursorConversas,
  snapshotValido,
} from '../infrastructure/repositories/rastros.prisma-repository';

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const CHAVE = chaveDoCursor(randomBytes(32).toString('base64'));
const ESCOPO = { tenantId: '11111111-1111-4111-8111-111111111111', agenteId: '22222222-2222-4222-8222-222222222222' };
/** Cursor com assinatura VÁLIDA sobre um corpo qualquer: isola a validação do corpo da conferência do HMAC. */
const assinado = (v: unknown) => {
  const corpo = b64(v);
  return `${corpo}.${createHmac('sha256', CHAVE).update(JSON.stringify([ESCOPO.tenantId, ESCOPO.agenteId, corpo])).digest().toString('base64url')}`;
};
const ler = (cursor: string) => lerCursorConversas(cursor, CHAVE, ESCOPO);
const escrever = (c: Parameters<typeof escreverCursorConversas>[0]) => escreverCursorConversas(c, CHAVE, ESCOPO);
const ATE = '2026-12-15T10:00:00.123456Z';
const SNAP = '100:120:105,110';

/** Snapshot de formato VÁLIDO (xmin <= xip crescente < xmax) com pelo menos `minimo` caracteres. */
function snapshotComXips(minimo: number): string {
  const xips: string[] = [];
  let tamanho = 'X:Y:'.length;
  for (let x = 1000; tamanho < minimo; x++) {
    xips.push(String(x));
    tamanho += String(x).length + 1;
  }
  const snap = `1000:${1000 + xips.length + 1}:${xips.join(',')}`;
  return snap;
}

describe('cursor da lista de conversas', () => {
  it('ida e volta com snapshot', () => {
    const c = { ate: ATE, snapshot: SNAP, instante: '2026-12-15T09:00:00.000001Z', conversaId: 'conv/ç "x"', canalTipo: 'uppchannel' };
    expect(ler(escrever(c))).toEqual(c);
  });

  it.each([
    ['31 de fevereiro', '2026-02-31T00:00:00.000000Z'],
    ['ano 0000', '0000-01-01T00:00:00.000000Z'],
    ['mês 13', '2026-13-01T00:00:00.000000Z'],
    ['hora 24', '2026-01-01T24:00:00.000000Z'],
    ['sem microssegundos', '2026-01-01T00:00:00.000Z'],
  ])('data impossível (%s) é recusada antes do SQL', (_n, v) => {
    expect(instanteValido(v)).toBe(false);
    expect(ler(assinado([ATE, SNAP, v, 'c', 'x']))).toBeNull();
    expect(ler(assinado([v, SNAP, '2026-01-01T00:00:00.000000Z', 'c', 'x']))).toBeNull();
  });

  it('datas reais passam, inclusive 29/02 de ano bissexto e o ano 0001', () => {
    for (const v of ['2028-02-29T23:59:59.999999Z', '0001-01-01T00:00:00.000000Z', ATE]) expect(instanteValido(v), v).toBe(true);
    expect(instanteValido('2026-02-29T00:00:00.000000Z')).toBe(false);
  });

  it('formato antigo de 4 posições é recusado', () => {
    expect(ler(assinado([ATE, '2026-12-15T09:00:00.000000Z', 'c', 'x']))).toBeNull();
  });

  it.each([
    ['vazio', ''],
    ['xmin zero', '0:10:'],
    ['xmin > xmax', '20:10:'],
    ['xip abaixo de xmin', '10:20:5'],
    ['xip igual a xmax', '10:20:20'],
    ['xip fora de ordem', '10:20:15,12'],
    ['letras', '10:20:a'],
    ['injeção', "10:20:'; DROP TABLE x; --"],
    ['negativo', '-1:20:'],
    ['acima de 2^64', '1:18446744073709551616:'],
    ['grande demais (formato válido, só passa do teto)', snapshotComXips(SNAPSHOT_CURSOR_MAX_CHARS + 1)],
  ])('snapshot inválido (%s) é recusado', (_n, s) => {
    expect(snapshotValido(s)).toBe(false);
    expect(ler(assinado([ATE, s, '2026-12-15T09:00:00.000000Z', 'c', 'x']))).toBeNull();
  });

  it('cursor real grande (muitas transações simultâneas) cabe no limite do cursor, inclusive o pior caso do snapshot', () => {
    const rota = z.string().min(1).max(CURSOR_CONVERSAS_MAX_CHARS); // o limite que uma rota de lista de conversas precisa aceitar
    const xmin = 3_000_000_000n;
    const snapDe = (xips: number, passo = 1n) => {
      const lista = Array.from({ length: xips }, (_, i) => String(xmin + BigInt(i) * passo)).join(',');
      return `${xmin}:${xmin + BigInt(xips) * passo + 1n}:${lista}`;
    };
    const cursorDe = (snapshot: string, conversaId: string) => escrever({ ate: ATE, snapshot, instante: ATE, conversaId, canalTipo: 'uppchannel' });
    // ~120 transações simultâneas: o limite antigo (1000) recusava com 400.
    const medio = cursorDe(snapDe(120), 'c'.repeat(200));
    expect(medio.length).toBeGreaterThan(1000);
    expect(rota.safeParse(medio).success).toBe(true);
    expect(ler(medio)?.snapshot).toBe(snapDe(120));
    // Pior caso: snapshot no teto de MAX_SNAPSHOT e id de conversa de 200 caracteres cheios de escapes JSON.
    let n = 1;
    while (snapDe(n + 1).length <= SNAPSHOT_CURSOR_MAX_CHARS) n++;
    const maximo = snapDe(n);
    expect(snapshotValido(maximo)).toBe(true);
    const pior = cursorDe(maximo, '\u0001'.repeat(200));
    expect(pior.length).toBeLessThanOrEqual(CURSOR_CONVERSAS_MAX_CHARS);
    expect(rota.safeParse(pior).success).toBe(true);
    expect(ler(pior)?.snapshot).toBe(maximo);
    // Acima do teto continua recusado.
    expect(rota.safeParse('a'.repeat(CURSOR_CONVERSAS_MAX_CHARS + 1)).success).toBe(false);
  });

  it('o snapshot do teste de limite tem formato válido: só o tamanho o recusa', () => {
    const cabe = snapshotComXips(SNAPSHOT_CURSOR_MAX_CHARS - 200);
    expect(cabe.length).toBeLessThanOrEqual(SNAPSHOT_CURSOR_MAX_CHARS);
    expect(snapshotValido(cabe)).toBe(true);
    const grande = snapshotComXips(SNAPSHOT_CURSOR_MAX_CHARS + 1);
    expect(grande.length).toBeGreaterThan(SNAPSHOT_CURSOR_MAX_CHARS);
    expect(snapshotValido(grande.slice(0, SNAPSHOT_CURSOR_MAX_CHARS).replace(/,\d*$/, ''))).toBe(true);
  });

  it('snapshots válidos passam (sem xip, com xip repetido como o Postgres aceita)', () => {
    for (const s of ['1:1:', '100:120:', '100:120:100,105,105,119']) expect(snapshotValido(s), s).toBe(true);
  });
});

describe('leitura do conteúdo decifrado', () => {
  const ok = {
    v: 1, contato: { nome: 'M' }, mensagem: { texto: 'Oi', tipo: 'texto' }, resposta: { original: null, enviada: [] }, fontes: [], trechos: [],
    ferramentas: [{ nome: 'f', argumentos: { a: 1 }, resultado: 'r' }], acoes: [{ acao: 'a', sucesso: true, simulada: false, detalhe: 'd', despedida: null }], formatacao: null,
  };
  it('forma válida passa', () => {
    expect(lerConteudoRastro(JSON.stringify(ok))).toMatchObject({ v: 1, ferramentas: [{ nome: 'f', argumentos: { a: 1 } }] });
  });
  it.each([
    ['acoes ausente', (() => { const { acoes: _a, ...r } = ok; return r; })()],
    ['versão 2', { ...ok, v: 2 }],
    ['mensagem sem texto', { ...ok, mensagem: { tipo: 'texto' } }],
    ['enviada não é lista', { ...ok, resposta: { original: null, enviada: 'x' } }],
    ['nulo', null],
  ])('forma inválida (%s) vira null', (_n, v) => {
    expect(lerConteudoRastro(JSON.stringify(v))).toBeNull();
  });
  it('JSON ilegível vira null sem lançar', () => {
    expect(lerConteudoRastro('{quebrado')).toBeNull();
  });
});

describe('nomes de chave de telefone', () => {
  it.each(['telefone', 'Telefones', 'phone', 'phoneNumber', 'phone_number', 'mobile_number', 'celular', 'whatsapp', 'WhatsApp', 'fone', 'msisdn',
    'telefone_comercial', 'telefoneComercial', 'tel', 'tel2', 'cel', 'cellphone', 'homePhone', 'contato-telefone', 'Telefone 2',
    'phonenumber', 'telefono', 'userphone', 'telefonecelular', 'fonecomercial', 'mobile-phone'])('%s é de telefone', (k) => {
    expect(ehChaveDeTelefone(k)).toBe(true);
  });
  it.each(['hotel', 'telegram', 'telemetria', 'celula', 'celeste', 'ddd', 'nome', 'id', 'automobile', 'mobile', 'isMobile', 'microfone', 'microphone', 'headphone', 'saxophone', 'iphone', 'smartphone', 'Hotel_id', 'cidade'])('%s não é de telefone', (k) => {
    expect(ehChaveDeTelefone(k)).toBe(false);
  });
});

describe('cursor assinado (HMAC-SHA256, SEC-R4)', () => {
  const c = { ate: ATE, snapshot: SNAP, instante: '2026-12-15T09:00:00.000001Z', conversaId: 'conv-1', canalTipo: 'uppchannel' };
  const valido = () => escrever(c);

  it('tem o formato <corpo>.<assinatura> e a assinatura não carrega dado legível', () => {
    const [corpo, assinatura, resto] = valido().split('.');
    expect(resto).toBeUndefined();
    expect(JSON.parse(Buffer.from(corpo!, 'base64url').toString('utf8'))).toHaveLength(5);
    expect(Buffer.from(assinatura!, 'base64url')).toHaveLength(32);
  });

  it('cursor adulterado em 1 byte (corpo ou assinatura) é recusado', () => {
    const cursor = valido();
    // Inverte o bit mais alto do caractere base64url (nunca é preenchimento). Trocar por 'A'/'B' falhava ~1 vez em 16: no último caractere
    // da assinatura os 2 bits finais são só preenchimento, então a "adulteração" decodificava igual.
    const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const troca = (i: number) => {
      const k = ALFABETO.indexOf(cursor[i]!);
      return cursor.slice(0, i) + (k < 0 ? 'x' : ALFABETO[(k + 32) % 64]) + cursor.slice(i + 1); // o separador '.' vira 'x'
    };
    for (let i = 0; i < cursor.length; i += 7) expect(ler(troca(i)), `posição ${i}`).toBeNull();
    expect(ler(troca(cursor.length - 1))).toBeNull();
    expect(ler(cursor)).toEqual(c);
  });

  it('assinatura inválida, ausente, truncada ou do tamanho errado é recusada', () => {
    const [corpo] = valido().split('.') as [string];
    for (const ruim of [corpo, `${corpo}.`, `${corpo}.AAAA`, `${corpo}.${'A'.repeat(43)}`, `${corpo}.${'A'.repeat(200)}`, `.${'A'.repeat(43)}`, `${valido()}.x`, 'a.b.c', b64([1])]) {
      expect(ler(ruim), ruim).toBeNull();
    }
  });

  it('cursor sem assinatura (formato anterior ao deploy) é recusado: só base64url do JSON', () => {
    expect(ler(b64([ATE, SNAP, c.instante, c.conversaId, c.canalTipo]))).toBeNull();
  });

  it('cursor de outro agente, de outra empresa ou assinado com outra chave é recusado', () => {
    const cursor = valido();
    expect(lerCursorConversas(cursor, CHAVE, { ...ESCOPO, agenteId: '33333333-3333-4333-8333-333333333333' })).toBeNull();
    expect(lerCursorConversas(cursor, CHAVE, { ...ESCOPO, tenantId: '44444444-4444-4444-8444-444444444444' })).toBeNull();
    expect(lerCursorConversas(cursor, chaveDoCursor(randomBytes(32).toString('base64')), ESCOPO)).toBeNull();
    expect(lerCursorConversas(cursor, CHAVE, ESCOPO)).toEqual(c);
  });

  it('a chave do cursor é derivada com rótulo próprio: não é a CHAVE_CREDENCIAIS crua e é estável', () => {
    const base = randomBytes(32).toString('base64');
    expect(chaveDoCursor(base).equals(chaveDoCursor(base))).toBe(true);
    expect(chaveDoCursor(base).equals(Buffer.from(base, 'base64'))).toBe(false);
    expect(chaveDoCursor(base)).toHaveLength(32);
  });

  it('corpo assinado mas com NUL ou substituto isolado em conversaId/canalTipo, ou fora de 1 a 200 caracteres, é recusado', () => {
    const base = [ATE, SNAP, c.instante];
    expect(ler(assinado([...base, 'conv', 'uppchannel']))).not.toBeNull();
    for (const [conversa, canal] of [['a\u0000b', 'uppchannel'], ['conv', 'upp\u0000channel'], ['\ud800', 'uppchannel'], ['conv', 'x\udc00y'], ['', 'uppchannel'], ['conv', ''], ['c'.repeat(201), 'uppchannel'], ['conv', 'c'.repeat(201)]] as const) {
      expect(ler(assinado([...base, conversa, canal])), JSON.stringify([conversa, canal])).toBeNull();
    }
    expect(ler(assinado([...base, 'c'.repeat(200), 'uppchannel']))).not.toBeNull();
    expect(ler(assinado([...base, 'emoji 😀', 'uppchannel']))).not.toBeNull();
  });
});

describe('identificador de conversa e canal', () => {
  it.each(['a', 'conv/ç "x"', 'c'.repeat(200), 'emoji 😀 ok', '\u0001'.repeat(10)])('%s é válido', (v) => {
    expect(identificadorValido(v)).toBe(true);
  });
  it.each([['vazio', ''], ['NUL', 'a\u0000b'], ['só NUL', '\u0000'], ['201 caracteres', 'c'.repeat(201)], ['substituto alto isolado', 'a\ud800b'], ['substituto baixo isolado', '\udc00'], ['alto no fim', 'ab\ud83d'], ['baixo antes do alto', '\ude00\ud83d']])('%s é inválido', (_n, v) => {
    expect(identificadorValido(v)).toBe(false);
  });
});
