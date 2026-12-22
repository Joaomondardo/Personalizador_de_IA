// `POST /tenant/integration/test` por HTTP, app inteiro em modo demonstração sobre banco DESCARTÁVEL: chave cifrada de verdade, papéis,
// isolamento entre empresas e o que fica na auditoria.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { simularLeitor } from '../../../compartilhado/tests/leitor-simulado';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, subirApp } from '../../acesso/tests/app-descartavel';

const CHAVE = 'chave-ficticia-do-teste-9876';
const LEITOR = 'Pessoa Leitora';
let a: AppDescartavel;
const testar = (cookie: string | undefined, corpo?: unknown) => chamar(a, cookie, 'POST', '/tenant/integration/test', corpo);
const auditoria = async () => (await a.dono.query(`SELECT tenant_id, resumo, mudancas FROM audit_logs WHERE tipo = 'tenant.integracao_testada' ORDER BY criado_em`)).rows;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: '900001', rotulo: 'Administrador' }], quantidadeDeClientes: 2 });
  simularLeitor(a.app, LEITOR);
}, 240_000);
afterAll(async () => a?.encerrar());

describe('POST /tenant/integration/test', () => {
  it('Upp, leitor e visitante não testam', async () => {
    expect((await testar(cookieDaPessoa(a, '900001'))).status).toBe(403);
    expect((await testar(cookieDeCliente(a, a.clientes[0]!, LEITOR))).status).toBe(403);
    expect((await testar(undefined)).status).toBe(401);
  });

  it('a chave de uma empresa não serve à outra; a resposta e a auditoria trazem só o resultado', async () => {
    const [com, sem] = a.clientes as [string, string];
    expect((await chamar(a, cookieDeCliente(a, com), 'PUT', '/tenant/integration', { uppchannelToken: CHAVE })).status).toBe(200);
    const r = await testar(cookieDeCliente(a, com));
    expect(r).toMatchObject({ status: 200, corpo: { resultado: 'FUNCIONOU', mensagem: 'A ligação funcionou.' } });
    expect(Object.keys(r.corpo).sort()).toEqual(['mensagem', 'resultado']);
    // A outra empresa não tem chave, e mandar o id da primeira no corpo não muda nada.
    expect(await testar(cookieDeCliente(a, sem), { tenantId: com })).toMatchObject({ status: 409, corpo: { codigo: 'SEM_CHAVE_DE_ACESSO' } });
    expect(await auditoria()).toEqual([{ tenant_id: com, resumo: 'Ligação com o Uppchannel testada.', mudancas: { resultado: 'FUNCIONOU' } }]);
  });
});
