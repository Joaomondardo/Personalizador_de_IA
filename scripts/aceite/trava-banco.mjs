// SEC-5: os aceites que abrem conexão direta com o Postgres só rodam contra o banco local de desenvolvimento.
// Nunca imprime URL, usuário nem senha: só o NOME da variável.
export const VARIAVEIS_DE_BANCO = ['DATABASE_URL', 'DATABASE_URL_DONO', 'MOTOR_DATABASE_URL'];
const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '::1']);
const PORTA_PADRAO = '5452';

export function problemasDaTrava(fonte) {
  const definidas = VARIAVEIS_DE_BANCO.filter((n) => (fonte[n] ?? '').trim() !== '');
  if (definidas.length === 0) return [];
  const problemas = [];
  if (fonte.NODE_ENV === 'production') problemas.push('NODE_ENV=production: testes com banco não rodam em produção.');
  const liberadas = new Set((fonte.TESTE_BANCO_PORTAS_PERMITIDAS ?? '').split(',').map((p) => p.trim()).filter((p) => /^\d+$/.test(p)));
  liberadas.add(PORTA_PADRAO);
  for (const nome of definidas) {
    let alvo;
    try {
      const u = new URL(fonte[nome].trim());
      if (u.protocol.startsWith('postgres')) alvo = { host: u.hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1'), porta: u.port || '5432' };
    } catch {
      alvo = undefined;
    }
    if (!alvo) problemas.push(`${nome}: não é uma URL postgres válida.`);
    else if (!HOSTS_LOCAIS.has(alvo.host)) problemas.push(`${nome}: o host não é local (localhost, 127.0.0.1 ou ::1).`);
    else if (!liberadas.has(alvo.porta)) problemas.push(`${nome}: a porta ${alvo.porta} não é a do banco de desenvolvimento (${PORTA_PADRAO}); libere em TESTE_BANCO_PORTAS_PERMITIDAS se for de propósito.`);
  }
  return problemas;
}

export function exigirBancoDeTesteLocal(fonte) {
  const problemas = problemasDaTrava(fonte);
  if (problemas.length > 0) {
    throw new Error(`TRAVA DE TESTE: execução abortada, o banco não é o de desenvolvimento local.\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
  }
}
