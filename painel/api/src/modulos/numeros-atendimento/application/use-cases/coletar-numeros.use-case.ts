import { Inject, Injectable, Logger } from '@nestjs/common';
import { instanteLocal, somarDias } from '../../../../compartilhado/domain/calendario';
import { CANAL_UPPCHANNEL } from '../../../../compartilhado/domain/canal-uppchannel';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { FUSO_EMPRESA_PADRAO } from '../../../../compartilhado/domain/horario-empresa';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { CanaisApi, type FiltroAtendimentos } from '../../../canais/application/api/canais.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { agregarPorDia, diaLocal, fotoDosAbertos, valoresDesconhecidos, type Atendimento } from '../../domain/agregacao';
import { type PontoDaColeta, PONTO_INICIAL, type ResultadoColeta } from '../../domain/coleta';
import { type ConfiguracaoNumeros, normalizarConfiguracao } from '../../domain/configuracao';
import { diasDaColeta } from '../../domain/janelas';
import { NUMEROS_REPOSITORIO, type NumerosRepositorio } from '../ports/numeros-repositorio.port';

const FUSO = FUSO_EMPRESA_PADRAO;

/** Interrompe a coleta com um motivo registrável. `parcial`: o que já foi lido vale e a próxima continua. */
class ColetaInterrompida extends Error {
  constructor(
    readonly situacao: 'falhou' | 'token_invalido',
    readonly motivo: string,
  ) {
    super(motivo);
  }
}

interface EmAndamento extends PontoDaColeta {
  chamadas: number;
  paginas: number;
  atendimentosLidos: number;
  /** Motivo de a coleta ter ficado parcial. */
  incompleta: string | null;
  desconhecidos: Set<string>;
}
type LerPagina = (filtro: FiltroAtendimentos, pagina: number) => Promise<{ itens: Atendimento[]; temMais: boolean }>;

/**
 * Uma coleta dos números do atendimento de uma empresa (docs/especificacoes/gestores-leitura-dos-numeros.md, seções 3 e 10), só com leituras:
 * 1. não concluídos, por status: a foto só é trocada quando a leitura termina inteira;
 * 2. criados nos últimos 7 dias (não há filtro confirmado por data de atualização);
 * 3. uma vez por dia, criados desde o primeiro dia do mês anterior.
 * Em 2 e 3 só entram dias de criação lidos por inteiro; o limite de páginas deixa o resto para a coleta seguinte. Nunca lança.
 */
@Injectable()
export class ColetarNumerosUseCase {
  private readonly logger = new Logger('ColetaNumeros');

  constructor(
    @Inject(NUMEROS_REPOSITORIO) private readonly repo: NumerosRepositorio,
    @Inject(CanaisApi) private readonly canais: CanaisApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly trava: TravaExclusiva,
  ) {}

  /** `null`: já há uma coleta desta empresa em andamento. */
  async executar(tenantId: string, agora: Date = new Date()): Promise<ResultadoColeta | null> {
    const r = await this.trava.tentar(`coleta-numeros:${tenantId}`, () => this.coletar(tenantId, agora));
    return r.obtida ? r.valor : null;
  }

  private async coletar(tenantId: string, agora: Date): Promise<ResultadoColeta> {
    const inicio = Date.now();
    const ctx = ContextoAcesso.doJob(tenantId, 'coleta-numeros');
    const c: EmAndamento = { ...PONTO_INICIAL, chamadas: 0, paginas: 0, atendimentosLidos: 0, incompleta: null, desconhecidos: new Set() };
    let situacao: ResultadoColeta['situacao'] = 'ok';
    let motivo: string | null = null;
    // Sem o ponto anterior não se grava coleta nenhuma: a linha nova apagaria a continuação.
    Object.assign(c, (await this.repo.ultimoPonto(ctx)) ?? PONTO_INICIAL);
    try {
      await this.lerTudo(ctx, tenantId, agora, c);
      if (c.incompleta) [situacao, motivo] = ['parcial', c.incompleta];
    } catch (erro) {
      if (erro instanceof ColetaInterrompida) [situacao, motivo] = [erro.situacao, erro.motivo];
      else {
        [situacao, motivo] = ['falhou', 'erro_interno'];
        this.logger.error(`Erro inesperado na coleta da empresa ${tenantId} (${erro instanceof Error ? erro.name : 'erro'}).`);
      }
    }
    const { incompleta: _i, desconhecidos, ...andamento } = c;
    await this.repo.registrarColeta(ctx, { ...andamento, situacao, motivo, iniciadaEm: agora, terminadaEm: new Date(agora.getTime() + Date.now() - inicio) });
    if (motivo) this.logger.warn(`Coleta da empresa ${tenantId}: ${situacao} (${motivo}), ${c.paginas} página(s) lida(s).`);
    if (desconhecidos.size > 0) this.logger.warn(`Coleta da empresa ${tenantId}: valores que o painel não conhece, contados em "outros": ${[...desconhecidos].sort().join(', ')}.`);
    return { situacao, motivo, chamadas: c.chamadas, paginas: c.paginas, atendimentosLidos: c.atendimentosLidos };
  }

  private async lerTudo(ctx: ContextoAcesso, tenantId: string, agora: Date, c: EmAndamento): Promise<void> {
    const cfg = normalizarConfiguracao(await this.repo.lerConfiguracao());
    const credenciais = await this.canais.obterCredenciais(ctx, tenantId);
    const canal = this.canais.obter(CANAL_UPPCHANNEL);
    const ler: LerPagina = async (filtro, pagina) => {
      c.chamadas += 1;
      const r = await canal.atendimentos.listar(credenciais, filtro, pagina, agora);
      if (!r.sucesso) throw new ColetaInterrompida(r.tokenInvalido ? 'token_invalido' : 'falhou', r.motivo);
      c.paginas += 1;
      return r;
    };
    const dias = diasDaColeta(agora, FUSO);

    await this.lerAbertos(ctx, tenantId, agora, cfg, ler, c);

    const recentes = await this.lerCriados(ctx, { de: maior(c.recentesContinuaDe, dias.inicioRecentes), ate: null, hoje: dias.hoje }, cfg, ler, c, (d) => (c.recentesContinuaDe = d));
    if (!recentes) return;
    c.recentesEm = agora;

    if (c.releituraConcluidaEm === dias.hoje) return;
    const ate = somarDias(dias.inicioRecentes, -1);
    const releitura = await this.lerCriados(ctx, { de: maior(c.releituraContinuaDe, dias.inicioReleitura), ate, hoje: dias.hoje }, cfg, ler, c, (d) => (c.releituraContinuaDe = d));
    if (releitura) c.releituraConcluidaEm = dias.hoje;
  }

  /** Até metade do limite de páginas, para os recentes nunca ficarem sem vez. */
  private async lerAbertos(ctx: ContextoAcesso, tenantId: string, agora: Date, cfg: ConfiguracaoNumeros, ler: LerPagina, c: EmAndamento): Promise<void> {
    const limite = Math.floor(cfg.maxPaginasPorColeta / 2);
    const abertos = new Map<string, Atendimento>();
    for (const status of cfg.statusAbertos) {
      for (let pagina = 1, temMais = true; temMais; pagina++) {
        if (c.paginas >= limite) {
          c.incompleta = 'limite_paginas';
          return;
        }
        const r = await ler({ status }, pagina);
        for (const a of r.itens) abertos.set(a.id, a);
        temMais = r.temMais;
      }
    }
    const lista = [...abertos.values()];
    this.anotar(lista, cfg, c);
    const horario = (await this.empresas.dadosParaInstrucoes(ctx, tenantId, 'publicado'))?.dados?.horario ?? null;
    await this.repo.trocarFoto(ctx, agora, fotoDosAbertos(lista, { paradoMinutos: cfg.paradoMinutos, agora, horario, fuso: FUSO }));
    c.fotoEm = agora;
  }

  /**
   * Atendimentos criados de `de` a `ate` (nulo = até agora), em ordem de criação. Um dia está completo quando aparece um atendimento de um dia
   * seguinte ou a lista acaba. Grava os completos mesmo quando a leitura para no meio, e diz se chegou ao fim.
   */
  private async lerCriados(
    ctx: ContextoAcesso,
    janela: { de: string; ate: string | null; hoje: string },
    cfg: ConfiguracaoNumeros,
    ler: LerPagina,
    c: EmAndamento,
    continuarDe: (dia: string | null) => void,
  ): Promise<boolean> {
    const { de, ate } = janela;
    // Um milissegundo antes da meia-noite: não depende de o filtro incluir ou não o próprio instante. A sobra é descartada abaixo.
    const filtro: FiltroAtendimentos = {
      criadoDe: new Date(instanteLocal(de, 0, FUSO).getTime() - 1),
      ...(ate === null ? {} : { criadoAte: instanteLocal(somarDias(ate, 1), 0, FUSO) }),
    };
    const lidos = new Map<string, { item: Atendimento; dia: string }>();
    let ultimoInstante = 0;
    /** Dia em que a leitura está: pode ainda ter atendimentos por vir. */
    let diaAberto = de;
    const gravar = async (ultimoCompleto: string): Promise<void> => {
      if (ultimoCompleto < de) return;
      const itens = [...lidos.values()].filter((x) => x.dia <= ultimoCompleto).map((x) => x.item);
      this.anotar(itens, cfg, c);
      await this.repo.trocarDias(ctx, de, ultimoCompleto, agregarPorDia(itens, cfg.soRobo, FUSO, cfg.statusAbertos));
    };
    const pararNoMeio = async (): Promise<void> => {
      await gravar(somarDias(diaAberto, -1));
      continuarDe(diaAberto);
    };

    for (let pagina = 1, temMais = true; temMais; pagina++) {
      if (c.paginas >= cfg.maxPaginasPorColeta) {
        await pararNoMeio();
        // Páginas lidas e nem um dia avançado: sozinho, o dia não coube.
        c.incompleta = pagina > 1 && diaAberto === primeiroDia(lidos, de) ? 'dia_acima_do_limite' : (c.incompleta ?? 'limite_paginas');
        return false;
      }
      try {
        const r = await ler(filtro, pagina);
        for (const item of r.itens) {
          const dia = diaLocal(item.criadoEm, FUSO);
          if (dia < de || (ate !== null && dia > ate) || lidos.has(item.id)) continue;
          // O corte por dia depende da ordem de criação: se ela mudar, a leitura não vale.
          if (item.criadoEm.getTime() < ultimoInstante) throw new ColetaInterrompida('falhou', 'ordem_inesperada');
          ultimoInstante = item.criadoEm.getTime();
          lidos.set(item.id, { item, dia });
          diaAberto = dia;
        }
        temMais = r.temMais;
      } catch (erro) {
        if (erro instanceof ColetaInterrompida && erro.motivo !== 'ordem_inesperada') await pararNoMeio();
        throw erro;
      }
    }
    await gravar(ate ?? maior(diaAberto, janela.hoje));
    continuarDe(null);
    return true;
  }

  private anotar(itens: readonly Atendimento[], cfg: ConfiguracaoNumeros, c: EmAndamento): void {
    c.atendimentosLidos += itens.length;
    for (const v of valoresDesconhecidos(itens, cfg.statusAbertos)) c.desconhecidos.add(v);
  }
}

/** O mais recente de dois dias AAAA-MM-DD. */
const maior = (a: string | null, b: string): string => (a !== null && a > b ? a : b);
const primeiroDia = (lidos: ReadonlyMap<string, { dia: string }>, padrao: string): string => lidos.values().next().value?.dia ?? padrao;
