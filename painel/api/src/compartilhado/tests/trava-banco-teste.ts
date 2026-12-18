// SEC-5: trava única dos testes com banco. Roda no `vitest.setup.ts` (toda execução) e aborta antes de qualquer teste
// se uma URL de banco apontar para fora do ambiente local de desenvolvimento. Nunca imprime a URL, o usuário nem a senha.

export const VARIAVEIS_DE_BANCO = ['DATABASE_URL', 'DATABASE_URL_DONO', 'MOTOR_DATABASE_URL'] as const;
const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '::1']);
const PORTA_PADRAO_DESENVOLVIMENTO = '5452';

type Fonte = Record<string, string | undefined>;

function hostEPorta(valor: string): { host: string; porta: string } | undefined {
  try {
    const url = new URL(valor);
    if (!url.protocol.startsWith('postgres')) return undefined;
    const host = url.hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');
    return { host, porta: url.port || '5432' };
  } catch {
    return undefined;
  }
}

/** Problemas encontrados, sem nunca incluir o valor das URLs (só o NOME da variável). Lista vazia = pode rodar. */
export function problemasDaTravaDeBanco(fonte: Fonte): string[] {
  const problemas: string[] = [];
  const definidas = VARIAVEIS_DE_BANCO.filter((n) => (fonte[n] ?? '').trim() !== '');
  if (definidas.length === 0) return problemas; // testes unitários sem banco não são afetados
  if (fonte.NODE_ENV === 'production') problemas.push('NODE_ENV=production: testes com banco não rodam em produção.');
  const liberadas = new Set(
    (fonte.TESTE_BANCO_PORTAS_PERMITIDAS ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter((p) => /^\d+$/.test(p)),
  );
  liberadas.add(PORTA_PADRAO_DESENVOLVIMENTO);
  for (const nome of definidas) {
    const alvo = hostEPorta((fonte[nome] as string).trim());
    if (!alvo) problemas.push(`${nome}: não é uma URL postgres válida.`);
    else if (!HOSTS_LOCAIS.has(alvo.host)) problemas.push(`${nome}: o host não é local (localhost, 127.0.0.1 ou ::1).`);
    else if (!liberadas.has(alvo.porta))
      problemas.push(`${nome}: a porta ${alvo.porta} não é a do banco de desenvolvimento (${PORTA_PADRAO_DESENVOLVIMENTO}); libere em TESTE_BANCO_PORTAS_PERMITIDAS se for de propósito.`);
  }
  return problemas;
}

export function exigirBancoDeTesteLocal(fonte: Fonte = process.env): void {
  const problemas = problemasDaTravaDeBanco(fonte);
  if (problemas.length > 0) {
    throw new Error(`TRAVA DE TESTE: execução abortada, o banco não é o de desenvolvimento local.\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
  }
}
