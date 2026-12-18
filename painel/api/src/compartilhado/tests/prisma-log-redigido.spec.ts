import { describe, expect, it, vi } from 'vitest';
import { linhaRedigidaDoPrisma, registrarLogRedigido } from '../infrastructure/prisma.service';

const MENSAGEM_CRUA =
  'Invalid `prisma.uppRoleGrant.create()` invocation: Raw query failed. ConnectorError(PostgresError { code: "23514", message: "new row for relation \\"upp_role_grants\\" violates check constraint", detail: Some("Failing row contains (pessoa-secreta, Maria Silva, +5511999998888)"), hint: None })';

describe('SEC-B4: log do Prisma redigido', () => {
  it('a linha traz só nível, SQLSTATE e alvo; nunca a mensagem crua, o DETAIL, nomes ou telefones', () => {
    const l = linhaRedigidaDoPrisma('error', { message: MENSAGEM_CRUA, target: 'quaint::connector::postgres' });
    expect(l).toBe('Prisma error redigido: sqlstate=23514 alvo=quaint::connector::postgres');
    expect(l).not.toMatch(/pessoa-secreta|Maria|5511|Failing row|upp_role_grants|detail/i);
  });

  it('sem SQLSTATE reconhecível: "desconhecido"; alvo com conteúdo estranho não é repassado', () => {
    expect(linhaRedigidaDoPrisma('warn', { message: 'qualquer coisa com Maria', target: 'alvo com espaço e Maria' })).toBe('Prisma warn redigido: sqlstate=desconhecido alvo=desconhecido');
    expect(linhaRedigidaDoPrisma('warn', {})).toBe('Prisma warn redigido: sqlstate=desconhecido alvo=desconhecido');
    expect(linhaRedigidaDoPrisma('error', { message: 'Error code P2002 em Maria' })).toContain('sqlstate=P2002');
  });

  it('o cliente é ligado por evento e tudo que sai pelo logger passa pela redação (captura da saída)', () => {
    const ouvintes: Record<string, (e: unknown) => void> = {};
    const cliente = { $on: (nome: string, fn: (e: unknown) => void) => void (ouvintes[nome] = fn) };
    const saida = { warn: vi.fn(), error: vi.fn() };
    registrarLogRedigido(cliente, saida);
    ouvintes.error!({ message: MENSAGEM_CRUA, target: 'quaint::connector::postgres' });
    ouvintes.warn!({ message: MENSAGEM_CRUA, target: 'quaint::connector::postgres' });
    const tudo = JSON.stringify([...saida.error.mock.calls, ...saida.warn.mock.calls]);
    expect(saida.error).toHaveBeenCalledTimes(1);
    expect(saida.warn).toHaveBeenCalledTimes(1);
    expect(tudo).toContain('23514');
    expect(tudo).not.toMatch(/pessoa-secreta|Maria|5511|Failing row/);
  });
});
