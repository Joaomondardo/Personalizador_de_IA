import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import type { Papel } from '../../../compartilhado/domain/papeis';
import { CHAVE_PAPEIS } from '../../../compartilhado/http/decorators';
import { GuiaUppController } from '../presentation/controllers/guia-upp.controller';

const de = (papel: Papel) => ContextoAcesso.deUsuario({ usuarioId: 'u', usuarioNome: 'U', tenantId: 't', papel, requestId: 'r' });

describe('guia da equipe Upp: controller', () => {
  it('a rota é só de MASTER e UPP', () => {
    expect(Reflect.getMetadata(CHAVE_PAPEIS, GuiaUppController.prototype.obter)).toEqual(['MASTER', 'UPP']);
  });

  it('a checagem do papel não depende só do guard: MASTER e UPP recebem o guia, qualquer outro papel é recusado', () => {
    const c = new GuiaUppController();
    for (const papel of ['MASTER', 'UPP'] as const) expect(c.obter(de(papel)).tarefas, papel).toHaveLength(26);
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR', 'UPP_SEM_ACESSO'] as const) expect(() => c.obter(de(papel)), papel).toThrow(ErroProibido);
  });
});
