import { Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { FUSO_EMPRESA_PADRAO } from '../../../../compartilhado/domain/horario-empresa';
import type { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import type { AtendimentosCanalApi, ConsultaAtendimentos, LeitorAtendimentos } from '../../../canais/application/api/atendimentos-canal.api';
import type { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { type AtendimentoLido, agregarFoto, agregarPorDia, juntar, STATUS_ABERTOS } from '../../domain/agregacao';
import { normalizarAjustes } from '../../domain/ajustes';
import { diaLocal, inicioDoDia, primeiroDiaDoMesAnterior, somarDias } from '../../domain/calendario';
import { type AbertosEmCurso, type Continuacao, type DiasEmCurso, lerContinuacao, VALIDADE_ABERTOS_MS } from '../../domain/continuacao';
import type { ColetaNumerosRepositorio, GravacaoDaColeta, TrocaDeDias } from '../ports/coleta-numeros.port';

const DIAS_DA_JANELA = 7;
/** O relógio do job anda de minuto em minuto: sem folga, uma coleta de 15 minutos viraria de 16. */
const FOLGA_INTERVALO_MS = 30_000;
const FUSO = FUSO_EMPRESA_PADRAO;

export type FimDaColeta = 'coletou' | 'em_andamento' | 'fora_de_hora' | 'sem_token' | 'interrompida';

class Interrompida extends Error {}
/** Falha do canal: `message` é o motivo curto. */
class FalhaDoCanal extends Error {}

interface Percurso {
  itens: AtendimentoLido[];
  /** Nulo = chegou ao fim. Senão, os criados a partir daqui não estão em `itens`. */
  continuarDe: Date | null;
}

/** Conta páginas e lê em ordem de criação. Um por coleta. */
class Percorredor {
  chamadas = 0;
  paginas = 0;
  lidos = new Set<string>();

  constructor(
    private readonly leitor: LeitorAtendimentos,
    private readonly sinal?: AbortSignal,
  ) {}

  async ler(filtro: Pick<ConsultaAtendimentos, 'status'>, desde: Date | null, antes: Date | null, limite: number): Promise<Percurso> {
    // Um milissegundo antes: não se sabe se `CreatedAt.After` inclui o próprio instante. O que sobrar sai na conferência abaixo.
    const consulta = { ...filtro, ...(desde && { criadoDepois: new Date(desde.getTime() - 1) }), ...(antes && { criadoAntes: antes }) };
    const porId = new Map<string, AtendimentoLido>();
    let ultimo = 0;
    for (let pagina = 1; pagina <= limite; pagina += 1) {
      this.chamadas += 1;
      const r = await this.ouParada(() => this.leitor.listar({ ...consulta, pagina }));
      if (!r.ok) throw new FalhaDoCanal(r.motivo);
      this.paginas += 1;
      for (const a of r.itens) {
        const criado = a.criadoEm.getTime();
        // A continuação depende da ordem crescente de criação, que é o padrão da API.
        if (criado < ultimo) throw new FalhaDoCanal('ordem_inesperada');
        ultimo = criado;
        if ((!desde || criado >= desde.getTime()) && (!antes || criado < antes.getTime())) porId.set(a.id, a);
        this.lidos.add(a.id);
      }
      if (!r.temMais) return { itens: [...porId.values()], continuarDe: null };
    }
    // O último instante lido pode continuar na página seguinte: ele fica inteiro para a próxima coleta.
    const corte = limite > 0 && porId.size > 0 ? new Date(ultimo) : (desde ?? new Date(0));
    return { itens: [...porId.values()].filter((a) => a.criadoEm < corte), continuarDe: corte };
  }

  /** O desligamento não espera a página em curso, que pode levar até o tempo limite do canal. */
  private ouParada<T>(ler: () => Promise<T>): Promise<T> {
    const { sinal } = this;
    if (!sinal) return ler();
    return new Promise<T>((resolver, rejeitar) => {
      const parar = () => rejeitar(new Interrompida());
      if (sinal.aborted) return parar();
      sinal.addEventListener('abort', parar, { once: true });
      ler().then(resolver, rejeitar).finally(() => sinal.removeEventListener('abort', parar));
    });
  }
}

/**
 * Uma coleta dos números de uma empresa (PR D4, seção 3 da especificação). Lê os abertos, os criados nos últimos 7 dias e, uma vez por dia,
 * desde o primeiro dia do mês anterior. Só grava agregados. A falha do canal vira linha com o motivo; o que já estava gravado fica.
 */
export class ColetarNumerosUseCase {
  private readonly logger = new Logger('ColetaNumeros');

  constructor(
    private readonly repositorio: ColetaNumerosRepositorio,
    private readonly atendimentos: AtendimentosCanalApi,
    private readonly empresas: Pick<EmpresasApi, 'dadosParaInstrucoes'>,
    private readonly trava: TravaExclusiva,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async executar(ctx: ContextoAcesso, sinal?: AbortSignal): Promise<FimDaColeta> {
    const r = await this.trava.tentar(`coleta-numeros:${ctx.exigirTenant()}`, () => this.coletar(ctx, sinal));
    return r.obtida ? r.valor : 'em_andamento';
  }

  private async coletar(ctx: ContextoAcesso, sinal?: AbortSignal): Promise<FimDaColeta> {
    const tenantId = ctx.exigirTenant();
    const iniciadaEm = this.agora();
    const ajustes = normalizarAjustes(await this.repositorio.lerAjustes(ctx));
    const anterior = await this.repositorio.anterior(ctx);
    if (anterior && iniciadaEm.getTime() - anterior.iniciadaEm.getTime() < ajustes.intervaloColetaMinutos * 60_000 - FOLGA_INTERVALO_MS) return 'fora_de_hora';
    const leitor = await this.atendimentos.abrir(ctx);
    if (!leitor) return 'sem_token';

    const hoje = diaLocal(iniciadaEm, FUSO);
    const continuacao = lerContinuacao(anterior?.continuacao);
    const percorredor = new Percorredor(leitor, sinal);
    const restam = () => ajustes.maxPaginasPorColeta - percorredor.chamadas;
    const g: GravacaoDaColeta = {
      foto: null,
      dias: [],
      coleta: { iniciadaEm, terminadaEm: iniciadaEm, situacao: 'ok', motivo: null, chamadas: 0, paginas: 0, atendimentosLidos: 0, periodoEm: null, diariaDia: null, continuacao: null },
    };
    const desconhecidos = new Map<string, number>();
    try {
      // Cada leitura tem um teto do que resta, para uma empresa muito grande não deixar as outras duas para sempre sem vez.
      await this.lerAbertos(ctx, percorredor, continuacao, g, Math.ceil(ajustes.maxPaginasPorColeta / 2), ajustes.paradoMinutos);

      const inicioDaJanela = somarDias(hoje, -DIAS_DA_JANELA);
      if (!continuacao.diaria && anterior?.ultimaDiaria !== hoje) continuacao.diaria = this.novaLeitura(iniciadaEm, primeiroDiaDoMesAnterior(hoje), inicioDaJanela);
      const janela = continuacao.janela ?? this.novaLeitura(iniciadaEm, inicioDaJanela, null);
      continuacao.janela = await this.lerDias(percorredor, janela, hoje, g.dias, desconhecidos, continuacao.diaria ? Math.ceil(restam() / 2) : restam());
      if (!continuacao.janela) g.coleta.periodoEm = new Date(janela.iniciadaEm);

      if (continuacao.diaria) {
        const diaria = continuacao.diaria;
        continuacao.diaria = await this.lerDias(percorredor, diaria, hoje, g.dias, desconhecidos, restam());
        if (!continuacao.diaria) g.coleta.diariaDia = diaLocal(new Date(diaria.iniciadaEm), FUSO);
      }
      if (continuacao.abertos || continuacao.janela || continuacao.diaria) Object.assign(g.coleta, { situacao: 'parcial', motivo: 'limite_paginas' });
    } catch (erro) {
      if (erro instanceof Interrompida) return 'interrompida';
      if (!(erro instanceof FalhaDoCanal)) throw erro;
      // A leitura que falhou não muda nada: a próxima coleta recomeça de onde esta começou.
      Object.assign(g.coleta, { situacao: erro.message === 'token_invalido' ? 'token_invalido' : 'falhou', motivo: erro.message });
      this.logger.warn(`Coleta dos números da empresa ${tenantId} falhou: ${erro.message}.`);
    }
    const temContinuacao = continuacao.abertos ?? continuacao.janela ?? continuacao.diaria;
    Object.assign(g.coleta, {
      terminadaEm: this.agora(),
      chamadas: percorredor.chamadas,
      paginas: percorredor.paginas,
      atendimentosLidos: percorredor.lidos.size,
      continuacao: temContinuacao ? continuacao : null,
    });
    await this.repositorio.gravar(ctx, g);
    for (const [status, n] of desconhecidos) this.logger.warn(`Situação de atendimento desconhecida na empresa ${tenantId}: ${status} (${n}), contada em "outros".`);
    return 'coletou';
  }

  private novaLeitura(iniciadaEm: Date, de: string, ate: string | null): DiasEmCurso {
    return { iniciadaEm: iniciadaEm.toISOString(), de, ate, desde: inicioDoDia(de, FUSO).toISOString(), linhas: [] };
  }

  /** Uma leitura por situação aberta. Só vira foto quando as três terminam. */
  private async lerAbertos(ctx: ContextoAcesso, percorredor: Percorredor, continuacao: Continuacao, g: GravacaoDaColeta, limite: number, paradoMinutos: number): Promise<void> {
    const agora = g.coleta.iniciadaEm;
    const guardado = continuacao.abertos;
    const vale = guardado && agora.getTime() - Date.parse(guardado.iniciadaEm) <= VALIDADE_ABERTOS_MS;
    const emCurso: AbertosEmCurso = vale ? { ...guardado } : { iniciadaEm: agora.toISOString(), status: 0, desde: null, linhas: [] };
    const horario = (await this.empresas.dadosParaInstrucoes(ctx, ctx.exigirTenant(), 'publicado'))?.dados?.horario ?? null;
    const vistos = new Set<string>();
    while (emCurso.status < STATUS_ABERTOS.length) {
      const r = await percorredor.ler({ status: STATUS_ABERTOS[emCurso.status] }, emCurso.desde ? new Date(emCurso.desde) : null, null, limite - percorredor.chamadas);
      // Quem mudou de situação entre uma leitura e outra conta uma vez só.
      const novos = r.itens.filter((a) => !vistos.has(a.id));
      for (const a of novos) vistos.add(a.id);
      emCurso.linhas = juntar([...emCurso.linhas, ...agregarFoto(novos, { agora, horario, fuso: FUSO, paradoMinutos })]);
      if (r.continuarDe) {
        // Época zero = esta situação nem começou.
        emCurso.desde = r.continuarDe.getTime() === 0 ? null : r.continuarDe.toISOString();
        continuacao.abertos = emCurso;
        return;
      }
      emCurso.status += 1;
      emCurso.desde = null;
    }
    delete continuacao.abertos;
    g.foto = { coletadoEm: new Date(emCurso.iniciadaEm), linhas: emCurso.linhas };
  }

  /** Grava em `trocas` os dias de criação lidos por inteiro e devolve o que falta (`undefined` = terminou). */
  private async lerDias(percorredor: Percorredor, leitura: DiasEmCurso, hoje: string, trocas: TrocaDeDias[], desconhecidos: Map<string, number>, limite: number): Promise<DiasEmCurso | undefined> {
    const r = await percorredor.ler({}, new Date(leitura.desde), leitura.ate ? inicioDoDia(leitura.ate, FUSO) : null, limite);
    const lido = agregarPorDia(r.itens, FUSO);
    // A diária e a janela não se cruzam, então cada situação desconhecida é contada uma vez.
    for (const [status, n] of lido.desconhecidos) desconhecidos.set(status, (desconhecidos.get(status) ?? 0) + n);
    const linhas = juntar([...leitura.linhas, ...lido.linhas]);
    const ate = r.continuarDe ? diaLocal(r.continuarDe, FUSO) : (leitura.ate ?? somarDias(hoje, 1));
    if (ate > leitura.de) trocas.push({ de: leitura.de, ate, linhas: linhas.filter((l) => l.diaCriacao < ate) });
    if (!r.continuarDe) return undefined;
    return { ...leitura, de: ate, desde: r.continuarDe.toISOString(), linhas: linhas.filter((l) => l.diaCriacao >= ate) };
  }
}
