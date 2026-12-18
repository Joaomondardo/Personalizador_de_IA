import { describe, expect, it } from 'vitest';
import { emailValido, limparLinha, limparMensagem, neutralizarFormula, normalizarNumero, tamanhoCodePoints } from '../domain/services/texto-acao';

const SEP_LINHA = String.fromCharCode(0x2028);
const ZERO_LARGURA = String.fromCharCode(0x200b);

describe('limpeza de texto das ações', () => {
  it('linha: tira controle e invisíveis, junta espaços e apara', () => {
    expect(limparLinha('  Ana\u0000\u0007 \t  Souza\n\n Lima ')).toBe('Ana Souza Lima');
    expect(limparLinha(`A${ZERO_LARGURA}na${SEP_LINHA}Souza`)).toBe('Ana Souza');
  });

  it('mensagem: preserva quebras (no máximo uma linha em branco), sem controle', () => {
    expect(limparMensagem('Oi!\r\n\r\n\r\n\r\nTudo  bem?\u0000')).toBe('Oi!\n\nTudo bem?');
    expect(limparMensagem('   ')).toBe('');
  });

  it('fórmula inicial é neutralizada só quando começa por = + - @', () => {
    for (const t of ['=1+1', '+55', '-x', '@cmd']) expect(neutralizarFormula(t)).toBe(`'${t}`);
    expect(neutralizarFormula('Ana = boa')).toBe('Ana = boa');
  });

  it('e-mail: formato simples, sem pontos duplos e até 254', () => {
    expect(emailValido('ana.souza@exemplo.com.br')).toBe(true);
    for (const e of ['ana@', '@exemplo.com', 'ana@exemplo', 'ana@@exemplo.com', 'a..b@exemplo.com', 'ana souza@exemplo.com', `${'a'.repeat(250)}@x.com`]) expect(emailValido(e), e).toBe(false);
  });

  it('número: aceita vírgula ou ponto e devolve com ponto; recusa texto', () => {
    expect(normalizarNumero('2')).toBe('2');
    expect(normalizarNumero('-3,5')).toBe('-3.5');
    for (const t of ['dois', '1e5', '', '1,2,3', '12abc']) expect(normalizarNumero(t), t).toBeNull();
  });

  it('tamanho em code points (emoji conta um)', () => {
    expect(tamanhoCodePoints('ab😀')).toBe(3);
  });
});
