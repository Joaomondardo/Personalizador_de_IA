import { createHash } from 'node:crypto';
import type { AtendimentoDoCanal, ConsultaAtendimentos, LeitorAtendimentos, PaginaAtendimentos } from '../../../application/api/atendimentos-canal.api';

const HORA = 3_600_000;
const DIAS = 75;
const POR_PAGINA = 100;
// Os mesmos ids do catálogo simulado (`canal-simulado.ts`), para os nomes aparecerem na demonstração.
const EQUIPES = ['demo-equipe-comercial', 'demo-equipe-suporte', 'demo-equipe-financeiro', ''];
const ATENDENTES = ['demo-atendente-ana', 'demo-atendente-bruno', '', ''];

/** Atendimentos fictícios da demonstração: um a cada 3 horas por 75 dias, sempre os mesmos para a mesma empresa. Só os recentes ficam abertos. */
export class LeitorAtendimentosSimulado implements LeitorAtendimentos {
  constructor(
    private readonly tenantId: string,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async listar(c: ConsultaAtendimentos): Promise<PaginaAtendimentos> {
    const todos = this.gerar().filter(
      (a) => (!c.status || a.status === c.status) && (!c.criadoDepois || a.criadoEm >= c.criadoDepois) && (!c.criadoAntes || a.criadoEm <= c.criadoAntes),
    );
    const inicio = (c.pagina - 1) * POR_PAGINA;
    return { ok: true, itens: todos.slice(inicio, inicio + POR_PAGINA), temMais: todos.length > inicio + POR_PAGINA };
  }

  private gerar(): AtendimentoDoCanal[] {
    const agora = this.agora().getTime();
    const ultimo = Math.floor(agora / (3 * HORA));
    return Array.from({ length: DIAS * 8 }, (_, i) => this.atendimento(ultimo - DIAS * 8 + 1 + i, agora));
  }

  private atendimento(numero: number, agora: number): AtendimentoDoCanal {
    const sorte = createHash('sha256').update(`${this.tenantId}:${numero}`).digest();
    const criado = numero * 3 * HORA;
    const fim = criado + (10 + (sorte[0]! % 120)) * 60_000;
    const aberto = agora - criado < 24 * HORA && (sorte[1]! % 2 === 0 || fim > agora);
    const situacao = numero % 2 === 0 ? 'PENDING' : 'IN_PROGRESS';
    const atendenteId = aberto && situacao === 'PENDING' ? '' : ATENDENTES[sorte[2]! % ATENDENTES.length]!;
    const ultima = new Date(aberto ? Math.min(agora, criado + (sorte[3]! % 60) * 60_000) : fim);
    return {
      id: `demo-atendimento-${numero}`,
      status: aberto ? situacao : 'COMPLETED',
      criadoEm: new Date(criado),
      iniciadoEm: new Date(criado),
      terminadoEm: aberto ? null : new Date(fim),
      primeiraRespostaEm: atendenteId && sorte[4]! % 3 === 0 && criado + 5 * 60_000 <= agora ? new Date(criado + 5 * 60_000) : null,
      ultimaInteracaoEm: ultima,
      atualizadoEm: ultima,
      equipeId: EQUIPES[sorte[5]! % EQUIPES.length]!,
      atendenteId,
      canalId: 'demo-canal-whatsapp',
      temRobo: true,
      origem: 'Contato',
      tipo: 'INDIVIDUAL',
      naoLidas: aberto ? sorte[6]! % 4 : 0,
    };
  }
}
