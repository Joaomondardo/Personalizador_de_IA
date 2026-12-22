import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import { ErroIndisponivel } from '../domain/erros';
import { type ResultadoTrava, TravaExclusiva } from '../domain/trava-exclusiva';
import { AMBIENTE, type Ambiente } from './ambiente';
import { drenarTudo } from './encerramento';
import { FilaPorChave } from './fila-por-chave';

/**
 * Orçamento de conexões POR CLASSE de chave (prefixo antes do primeiro `:`). Cada trava em posse prende uma conexão
 * durante a chamada ao motor; um pool único deixaria testes e atendimentos lentos esgotarem as conexões e a trava
 * `acao:` (pedida de dentro dessas execuções, pelo gateway) esperaria para sempre. Com pools separados a classe `acao`
 * nunca disputa conexão com `teste` nem com `atendimento`. As conexões nascem sob demanda e ociosas fecham em 10 s.
 * `esperaMs` é quanto se espera por uma conexão livre antes de falhar com erro explícito (nunca fila infinita).
 */
interface OrcamentoClasse {
  max: number;
  esperaMs: number;
}
const ORCAMENTOS: Record<string, OrcamentoClasse> = {
  acao: { max: 6, esperaMs: 1_500 },
  teste: { max: 4, esperaMs: 2_000 },
  atendimento: { max: 6, esperaMs: 5_000 },
  // Segunda trava do atendimento (memória por contato), pedida COM a trava `atendimento` em posse: pool próprio, para as duas
  // nunca disputarem as mesmas conexões.
  'atendimento-contato': { max: 6, esperaMs: 5_000 },
  // Criação de card do CRM por conversa, pedida DENTRO da execução da trava `acao:` (pools separados: nunca se esgotam um ao outro).
  'acao-card': { max: 6, esperaMs: 1_500 },
  // Coleta dos números: fica presa durante a leitura inteira do Uppchannel. Uma empresa por vez em cada processo.
  'coleta-numeros': { max: 1, esperaMs: 1_000 },
  outras: { max: 2, esperaMs: 3_000 },
};
/** Quanto uma espera pela trava pode durar antes de lançar (o job de atendimento é repetido pela fila). */
const ESPERA_MAXIMA_MS = 120_000;

/** Classe da chave: o prefixo até o primeiro `:` quando é uma classe conhecida; as demais caem em `outras`. */
export function classeDaChave(chave: string): string {
  const prefixo = chave.split(':', 1)[0] ?? '';
  return prefixo in ORCAMENTOS ? prefixo : 'outras';
}

/**
 * Trava de sessão do Postgres (`pg_advisory_lock`) numa conexão própria: vale entre processos, e se o processo
 * cair a conexão cai e o banco solta a trava. NÃO usa transação: o contexto de tenant (RLS) não é necessário
 * (a chave é só um número) e nada de negócio roda nessa conexão.
 * Camada local (`FilaPorChave`): dentro do processo a ordem de chegada é preservada e só um esperante por chave
 * usa conexão.
 */
@Injectable()
export class TravaPostgres extends TravaExclusiva implements OnModuleDestroy {
  private readonly logger = new Logger('Trava');
  private readonly local = new FilaPorChave();
  private readonly pools = new Map<string, pg.Pool>();

  constructor(@Inject(AMBIENTE) private readonly ambiente: Ambiente) {
    super();
  }

  executar<T>(chave: string, fn: () => Promise<T>): Promise<T> {
    // A chamada registra na fila local de forma síncrona (ordem de chegada).
    return this.local.executar(chave, async () => {
      const r = await this.comTrava(chave, true, fn);
      return (r as { obtida: true; valor: T }).valor;
    });
  }

  tentar<T>(chave: string, fn: () => Promise<T>): Promise<ResultadoTrava<T>> {
    return this.comTrava(chave, false, fn);
  }

  async onModuleDestroy(): Promise<void> {
    // Quem segura trava (job em andamento) termina antes de as conexões caírem.
    await drenarTudo();
    const pools = [...this.pools.values()];
    this.pools.clear();
    await Promise.all(pools.map((p) => p.end().catch(() => undefined)));
  }

  private obterPool(classe: string): pg.Pool {
    let pool = this.pools.get(classe);
    if (!pool) {
      const orcamento = ORCAMENTOS[classe] as OrcamentoClasse;
      pool = new pg.Pool({
        connectionString: this.ambiente.DATABASE_URL,
        max: orcamento.max,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: orcamento.esperaMs,
        options: `-c lock_timeout=${ESPERA_MAXIMA_MS}`,
      });
      pool.on('error', (erro) => this.logger.warn(`Conexão ociosa das travas caiu: ${erro.message}`));
      this.pools.set(classe, pool);
    }
    return pool;
  }

  /** `avisar: false` (tentativas repetidas por quem tenta, como a criação de card) não loga aqui: quem repete registra UM aviso por pedido. */
  private async conectar(chave: string, avisar: boolean): Promise<pg.PoolClient> {
    const classe = classeDaChave(chave);
    try {
      return await this.obterPool(classe).connect();
    } catch (erro) {
      // Sem conexão livre no prazo (ou banco fora): erro explícito e curto, sem prender a requisição.
      const texto = `Sem conexão de trava para a classe "${classe}": ${erro instanceof Error ? erro.message : 'erro'}`;
      if (avisar) this.logger.warn(texto);
      else this.logger.debug(texto);
      throw new ErroIndisponivel('O sistema está ocupado agora. Tente novamente em instantes.', 'TRAVA_INDISPONIVEL');
    }
  }

  private async comTrava<T>(chave: string, esperar: boolean, fn: () => Promise<T>): Promise<ResultadoTrava<T>> {
    const cliente = await this.conectar(chave, esperar);
    const aoErrar = (erro: Error) => this.logger.warn(`Conexão de trava caiu: ${erro.message}`);
    cliente.on('error', aoErrar);
    let adquirida = false;
    let descartar = false;
    try {
      if (esperar) {
        await cliente.query('SELECT pg_advisory_lock(hashtextextended($1::text, 0))', [chave]);
        adquirida = true;
      } else {
        const r = await cliente.query<{ ok: boolean }>('SELECT pg_try_advisory_lock(hashtextextended($1::text, 0)) AS ok', [chave]);
        if (!r.rows[0]?.ok) return { obtida: false };
        adquirida = true;
      }
      return { obtida: true, valor: await fn() };
    } catch (erro) {
      // Erro ao adquirir deixa a conexão em estado incerto: descarta em vez de devolver ao pool.
      if (!adquirida) descartar = true;
      throw erro;
    } finally {
      if (adquirida) {
        try {
          await cliente.query('SELECT pg_advisory_unlock(hashtextextended($1::text, 0))', [chave]);
        } catch {
          // Sem conseguir soltar, derruba a conexão: o banco libera a trava ao fim da sessão.
          descartar = true;
        }
      }
      cliente.off('error', aoErrar);
      cliente.release(descartar);
    }
  }
}
