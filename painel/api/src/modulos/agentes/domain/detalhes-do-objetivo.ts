// "Detalhes do objetivo" (`objetivo.descricao`) saiu do produto na Frente P (decisão do João, 20/12/2026). O texto que um agente, uma
// versão antiga ou um padrão de perfil ainda traz vai para o INÍCIO da lista de regras do cliente, sem perder nada. A migração 0005 faz o
// mesmo no banco para os rascunhos e os padrões dos perfis; esta função cobre o que o banco não alcança (versões publicadas, que são
// imutáveis, rascunhos substituídos e os testes gravados) quando a config é lida: restaurar uma versão antiga, comparar, compilar.

/** Mesmo teto de `MAXIMO_ITENS_LISTA` (perfis/domain/campos.ts): lista cheia não recebe item novo, o texto entra na primeira regra. */
const MAXIMO_REGRAS = 50;

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Devolve uma cópia sem `objetivo.descricao`; o texto (sem os espaços das pontas), se houver, passa a ser a primeira regra do cliente. Idempotente. */
export function moverDetalhesDoObjetivo<T>(config: T): T {
  if (!ehRegistro(config) || !ehRegistro(config.objetivo) || !('descricao' in config.objetivo)) return config;
  const { descricao, ...objetivo } = config.objetivo;
  const saida: Record<string, unknown> = { ...config, objetivo };
  const texto = typeof descricao === 'string' ? descricao.trim() : '';
  if (texto) {
    const regras = ehRegistro(config.regras) ? config.regras : {};
    const cliente = Array.isArray(regras.cliente) ? regras.cliente.filter((r): r is string => typeof r === 'string') : [];
    const nova = cliente.length >= MAXIMO_REGRAS ? [`${texto}\n${cliente[0]}`, ...cliente.slice(1)] : [texto, ...cliente];
    saida.regras = { ...regras, cliente: nova };
  }
  return saida as T;
}
