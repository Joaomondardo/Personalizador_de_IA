// DEV-361, entrega 1 (João, 21/12): quem lê o nome gravado é o cliente, então quem é da Upp vira "Equipe Upp" antes de gravar.
import { describe, expect, it } from 'vitest';
import { nomeParaOCliente } from '../domain/autoria';
import { ContextoAcesso } from '../domain/contexto-acesso';
import type { Papel } from '../domain/papeis';

const contexto = (papel: Papel) =>
  ContextoAcesso.deUsuario({ usuarioId: '11111111-1111-4111-8111-111111111111', usuarioNome: 'Pessoa Fictícia', tenantId: '22222222-2222-4222-8222-222222222222', papel, requestId: 'teste-autoria' });

describe('nomeParaOCliente', () => {
  it.each(['MASTER', 'UPP', 'UPP_SEM_ACESSO'] as const)('%s é da conta Upp: "Equipe Upp"', (papel) => {
    expect(nomeParaOCliente(contexto(papel))).toBe('Equipe Upp');
  });

  it('continua "Equipe Upp" com o contexto fechado numa empresa cliente', () => {
    expect(nomeParaOCliente(contexto('MASTER').paraTenant('33333333-3333-4333-8333-333333333333'))).toBe('Equipe Upp');
  });

  it.each(['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const)('%s é do cliente: o próprio nome', (papel) => {
    expect(nomeParaOCliente(contexto(papel))).toBe('Pessoa Fictícia');
  });

  it('rotina do sistema: continua "Sistema"', () => {
    expect(nomeParaOCliente(ContextoAcesso.sistema())).toBe('Sistema');
    expect(nomeParaOCliente(ContextoAcesso.doJob('33333333-3333-4333-8333-333333333333', 'job-1'))).toBe('Sistema');
  });
});
