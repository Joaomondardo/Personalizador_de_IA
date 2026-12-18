// Item 98: `ENTRADA_SEM_ASSINATURA=true` por HTTP REAL (guard, throttler, caso de uso, cookie, `audit_logs`), com o `AppModule` num banco DESCARTÁVEL.
// Só a conta cliente entra sem assinatura; a conta Upp é sempre recusada. As duas mitigações do risco aceito ficam provadas aqui: toda entrada
// é auditada e há limite de entradas por IP. A variável é ligada ANTES de o app subir (`carregarAmbiente()` é memoizado por arquivo de spec).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, subirApp } from './app-descartavel';

let a: AppDescartavel;
const MASTER = 'pessoa-master';
const original = process.env.ENTRADA_SEM_ASSINATURA;

beforeAll(async () => {
  process.env.ENTRADA_SEM_ASSINATURA = 'true';
  a = await subirApp({ masters: [{ pessoaId: MASTER, rotulo: 'Marta Master' }], quantidadeDeClientes: 2 });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
  if (original === undefined) delete process.env.ENTRADA_SEM_ASSINATURA;
  else process.env.ENTRADA_SEM_ASSINATURA = original;
}, 90_000);

/** `POST /auth/entrar` devolvendo também o cookie de sessão (o `chamar` comum não o expõe). */
async function entrar(corpo: unknown, ip: string) {
  const r = await fetch(`${a.base}/auth/entrar`, { method: 'POST', headers: { 'x-forwarded-for': ip, origin: a.origem, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  const cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).find((c) => c?.startsWith('upp_sessao=') && c !== 'upp_sessao=');
  return { status: r.status, corpo: (await r.json().catch(() => ({}))) as Record<string, unknown>, cookie };
}

describe('ENTRADA_SEM_ASSINATURA=true: entrada só com o id da conta', () => {
  it('conta cliente entra: sessão de gestor, não assinada, ator = conta, e a entrada fica na auditoria com a marca', async () => {
    const cliente = a.clientes[0] as string;
    const r = await entrar({ company: cliente, pessoaId: 'p-1', pessoaNome: 'Maria' }, '198.51.100.1');
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual({ conta: { id: cliente, nome: 'Cliente 0', tipo: 'CLIENTE' }, pessoa: { nome: 'Maria' } });
    expect(r.cookie).toBeDefined();
    expect(a.jwt.decode(r.cookie!.slice('upp_sessao='.length))).toMatchObject({ sub: cliente, tid: cliente, tipo: 'CLIENTE', ass: false });

    const sessao = await chamar(a, r.cookie, 'GET', '/auth/sessao');
    expect(sessao).toMatchObject({ status: 200, corpo: { conta: { id: cliente, tipo: 'CLIENTE' }, papel: 'CLIENTE_GESTOR', assinada: false, pessoa: { nome: 'Maria' } } });
    // a sessão vale como a de qualquer gestor da empresa, e só na empresa dela
    expect((await chamar(a, r.cookie, 'GET', '/agents')).status).toBe(200);
    expect((await chamar(a, r.cookie, 'GET', '/upp-admins')).status).toBe(403);

    const linhas = (await auditorias(a.dono, 'acesso.entrada')).filter((l) => l.tenant_id === cliente);
    expect(linhas.map((l) => [l.tipo, l.autor_id, l.resumo, l.mudancas])).toEqual([['acesso.entrada', cliente, 'Entrada sem assinatura pela conta Cliente 0.', { assinada: false }]]);
    expect(JSON.stringify(linhas)).not.toContain('p-1');
  });

  it('a conta Upp é sempre recusada sem assinatura (401, sem cookie), mesmo com a pessoa de um MASTER; a recusa é auditada', async () => {
    for (const corpo of [{ company: a.upp }, { company: a.upp.toUpperCase() }, { company: a.upp, pessoaId: MASTER, pessoaNome: 'Marta Master' }]) {
      const r = await entrar(corpo, '198.51.100.2');
      expect(r.status).toBe(401);
      expect(r.corpo.codigo).toBe('ACESSO_INDISPONIVEL');
      expect(r.cookie).toBeUndefined();
    }
    const linhas = (await auditorias(a.dono, 'acesso.entrada')).filter((l) => l.tenant_id === a.upp);
    expect(linhas.map((l) => [l.tipo, l.mudancas])).toEqual([['acesso.entrada_recusada', { motivo: 'sem_assinatura' }]]);
  });

  it('conta inexistente e link com assinatura errada têm a mesma recusa da conta Upp', async () => {
    const cliente = a.clientes[0] as string;
    const respostas = [
      await entrar({ company: '00000000-0000-4000-8000-000000000000' }, '198.51.100.3'),
      await entrar({ company: cliente, exp: Math.floor(Date.now() / 1000) + 60, nonce: 'n'.repeat(22), sig: '0'.repeat(64) }, '198.51.100.3'),
      await entrar({ company: a.upp }, '198.51.100.3'),
    ];
    expect(new Set(respostas.map((r) => JSON.stringify([r.status, r.corpo.codigo, r.corpo.mensagem, r.cookie]))).size).toBe(1);
    expect(respostas[0]!.status).toBe(401);
  });

  it('limite por IP: a 11ª entrada do mesmo endereço em um minuto é 429; outro endereço segue entrando', async () => {
    const cliente = a.clientes[1] as string;
    const status: number[] = [];
    for (let i = 0; i < 11; i++) status.push((await entrar({ company: cliente }, '198.51.100.77')).status);
    expect(status).toEqual([...Array<number>(10).fill(200), 429]);
    expect((await entrar({ company: cliente }, '198.51.100.78')).status).toBe(200);
    // cada entrada aceita deixou uma linha na auditoria da empresa
    expect((await auditorias(a.dono, 'acesso.entrada')).filter((l) => l.tenant_id === cliente && l.tipo === 'acesso.entrada')).toHaveLength(11);
  });
});
