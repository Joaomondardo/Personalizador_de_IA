import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../domain/contexto-acesso';
import type { Ambiente } from '../infrastructure/ambiente';
import { AmbienteController } from '../http/ambiente.controller';

const de = (papel: 'MASTER' | 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR') =>
  ContextoAcesso.deUsuario({ usuarioId: 'u', usuarioNome: 'Teste', tenantId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', papel, requestId: 'teste' });

describe('SEC-3: GET /ambiente checa MASTER no controller', () => {
  it.each(['UPP', 'UPP_SEM_ACESSO', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const)('papel %s recebe 403', (papel) => {
    const c = new AmbienteController({ MODO_DEMONSTRACAO: true } as Ambiente);
    expect(() => c.obter(de(papel))).toThrowError(expect.objectContaining({ status: 403 }));
  });
  it('MASTER recebe o modo', () => {
    expect(new AmbienteController({ MODO_DEMONSTRACAO: true } as Ambiente).obter(de('MASTER'))).toEqual({ modo: 'demonstracao' });
    expect(new AmbienteController({ MODO_DEMONSTRACAO: false } as Ambiente).obter(de('MASTER'))).toEqual({ modo: 'producao' });
  });
});
