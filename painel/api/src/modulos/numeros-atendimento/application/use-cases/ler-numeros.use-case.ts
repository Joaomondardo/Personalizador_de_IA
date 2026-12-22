import { Inject, Injectable, Logger } from '@nestjs/common';
import { agoraLocal, somarDias } from '../../../../compartilhado/domain/calendario';
import { CANAL_UPPCHANNEL } from '../../../../compartilhado/domain/canal-uppchannel';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { escolhidosDaResposta } from '../../../../compartilhado/domain/escolha-da-resposta';
import { FUSO_EMPRESA_PADRAO } from '../../../../compartilhado/domain/horario-empresa';
import { CanaisApi } from '../../../canais/application/api/canais.api';
import type { LinhaAgora } from '../../domain/agregacao';
import { normalizarConfiguracao } from '../../domain/configuracao';
import { diasDaColeta } from '../../domain/janelas';
import { AVISOS, type AgoraLido, type DadosNumeros, INDISPONIVEIS, type LinhaPeriodo, nomeador, type Nomes, numerosDeAgora, numerosDoPeriodo, type PedidoNumeros, type PeriodoLido, type PeriodoPedido } from '../../domain/leitura';
import type { NumerosAtendimentoApi } from '../api/numeros-atendimento.api';
import { NUMEROS_REPOSITORIO, type NumerosRepositorio, type UltimaColeta } from '../ports/numeros-repositorio.port';

const FUSO = FUSO_EMPRESA_PADRAO;
interface Item {
  id: string;
  nome: string;
}
/** Listas de nomes; `null` = não deu para ler. */
interface Listas {
  equipes: Item[] | null;
  canais: Item[] | null;
  atendentes: Item[] | null;
}

/** Monta a resposta dos Gestores com o que a coleta gravou. Não chama a rota de atendimentos: só as listas de nomes. */
@Injectable()
export class LerNumerosUseCase implements NumerosAtendimentoApi {
  private readonly logger = new Logger('NumerosAtendimento');

  constructor(
    @Inject(NUMEROS_REPOSITORIO) private readonly repo: NumerosRepositorio,
    @Inject(CanaisApi) private readonly canais: CanaisApi,
  ) {}

  ler(ctx: ContextoAcesso, pedido: PedidoNumeros): Promise<DadosNumeros> {
    return this.executar(ctx, pedido);
  }

  async executar(ctx: ContextoAcesso, pedido: PedidoNumeros): Promise<DadosNumeros> {
    const agora = pedido.agora ?? new Date();
    const config = normalizarConfiguracao(await this.repo.lerConfiguracao());
    const ultima = await this.repo.ultimaColeta(ctx);
    const conexao = ultima?.situacao === 'token_invalido' ? [AVISOS.conexao] : [];
    if (!ultima || (!ultima.fotoEm && !ultima.recentesEm)) return { situacao: 'sem_coleta', avisos: [AVISOS.semColeta(config.intervaloColetaMinutos), ...conexao] };

    const { fotoEm, recentesEm } = ultima;
    const foto = fotoEm ? await this.repo.foto(ctx) : [];
    const doPeriodo = async (p: PeriodoPedido | null) => (p && recentesEm ? this.repo.periodo(ctx, p.inicio, p.fim) : []);
    const atual = await doPeriodo(pedido.periodo);
    const anterior = await doPeriodo(pedido.anterior);
    const desde = (await this.repo.primeiroDia(ctx)) ?? diasDaColeta(agora, FUSO).inicioReleitura;

    const listas = await this.listas(ctx, pedido.porAtendente);
    const escolha = escolherEquipes(pedido.equipes, listas.equipes, [...foto, ...atual, ...anterior]);
    const nomes: Nomes = {
      equipe: nomeador('equipe', listas.equipes ?? []),
      canal: nomeador('canal', listas.canais ?? []),
      atendente: pedido.porAtendente ? nomeador('atendente', listas.atendentes ?? []) : null,
    };
    // Nenhuma equipe escolhida existe: não há o que somar, e zero seria número inventado.
    const nenhuma = escolha.ids?.size === 0;
    const filtrar = <T extends { equipeId: string }>(linhas: readonly T[]) => linhas.filter((l) => escolha.ids === null || escolha.ids.has(l.equipeId));
    const montar = (p: PeriodoPedido, linhas: readonly LinhaPeriodo[]): PeriodoLido => ({
      nome: p.nome,
      inicio: p.inicio,
      fim: p.fim,
      em_andamento: p.emAndamento,
      coletado_em: recentesEm!.toISOString(),
      ...(p.inicio < desde ? { dados_desde: desde } : {}),
      ...(p.fim < desde || nenhuma ? { total: null } : numerosDoPeriodo(filtrar(linhas), nomes)),
    });

    const maisAntiga = new Date(Math.min(...[fotoEm, recentesEm].filter((d) => d !== null).map((d) => d.getTime())));
    const velho = agora.getTime() - maisAntiga.getTime() > config.desatualizadoMinutos * 60_000;
    const agoraLido: AgoraLido | null = fotoEm ? { coletado_em: fotoEm.toISOString(), ...(nenhuma ? { total: null } : numerosDeAgora(filtrar(foto), nomes)) } : null;
    const periodos = [pedido.periodo, ...(pedido.anterior ? [pedido.anterior] : [])];
    return {
      situacao: 'ok',
      fuso: FUSO,
      ...(velho ? { desatualizado: true as const } : {}),
      avisos: [
        ...(velho ? [avisoDeIdade(maisAntiga)] : []),
        ...conexao,
        ...(fotoEm ? [] : [AVISOS.semFoto]),
        ...(recentesEm ? avisosDoPeriodo(periodos, desde, ultima, agora) : [AVISOS.semRecentes]),
        ...(pedido.anterior && pedido.periodo.emAndamento ? [AVISOS.comparacaoEmAndamento] : []),
        ...(Object.values(listas).includes(null) ? [AVISOS.semNomes] : []),
      ],
      agora: agoraLido,
      periodo: recentesEm ? montar(pedido.periodo, atual) : null,
      ...(recentesEm && pedido.anterior ? { periodo_anterior: montar(pedido.anterior, anterior) } : {}),
      ...(escolha.naoEncontrados.length > 0 ? { equipes_nao_encontradas: escolha.naoEncontrados } : {}),
      indisponiveis: INDISPONIVEIS,
    };
  }

  /** Os nomes vêm do canal na hora da resposta e não são guardados. Sem eles os números continuam valendo. */
  private async listas(ctx: ContextoAcesso, comAtendentes: boolean): Promise<Listas> {
    const tentar = async (o: string, ler: () => Promise<Item[] | null>): Promise<Item[] | null> => {
      try {
        return await ler();
      } catch (erro) {
        this.logger.warn(`Nomes de ${o} não lidos (${erro instanceof Error ? erro.name : 'erro'}).`);
        return null;
      }
    };
    const doCanal = (recurso: 'atendentes' | 'canais') =>
      tentar(recurso, async () => {
        const r = await this.canais.obter(CANAL_UPPCHANNEL).atendimentos.nomes(await this.canais.obterCredenciais(ctx, ctx.tenantId!), recurso);
        return r.sucesso ? r.itens : null;
      });
    const [equipes, canais, atendentes] = await Promise.all([
      tentar('equipes', async () => (await this.canais.listarCatalogo(ctx, 'equipes')).itens),
      doCanal('canais'),
      comAtendentes ? doCanal('atendentes') : Promise.resolve([]),
    ]);
    return { equipes, canais, atendentes };
  }
}

/** Sem a lista de equipes, só dá para conferir escolha feita por id. Por nome, melhor não responder do que mostrar equipe que não foi escolhida. */
function escolherEquipes(resposta: unknown, equipes: Item[] | null, linhas: ReadonlyArray<LinhaAgora | LinhaPeriodo>) {
  const listadas = new Set((equipes ?? []).map((e) => e.id));
  const soComId = [...new Set(linhas.map((l) => l.equipeId))].filter((id) => id !== '' && !listadas.has(id)).map((id) => ({ id, nome: id }));
  const escolha = escolhidosDaResposta(resposta, [...(equipes ?? []), ...soComId]);
  if (equipes === null && escolha.naoEncontrados.length > 0) throw new Error('EQUIPES_NAO_CONFERIDAS');
  return escolha;
}

function avisoDeIdade(coletadoEm: Date): string {
  const { data, horaMs } = agoraLocal(coletadoEm, FUSO);
  return AVISOS.desatualizado(data, new Date(horaMs).toISOString().slice(11, 16));
}

function avisosDoPeriodo(periodos: readonly PeriodoPedido[], desde: string, ultima: UltimaColeta, agora: Date): string[] {
  const avisos = periodos.some((p) => p.inicio < desde) ? [AVISOS.desde(desde)] : [];
  // A releitura longa nunca terminou: entre onde ela parou e os recentes ainda faltam dias.
  const { inicioRecentes, inicioReleitura } = diasDaColeta(agora, FUSO);
  const [de, ate] = [ultima.releituraContinuaDe ?? inicioReleitura, somarDias(inicioRecentes, -1)];
  if (!ultima.releituraConcluidaEm && de <= ate && periodos.some((p) => p.inicio <= ate && p.fim >= de)) avisos.push(AVISOS.lendo(de, ate));
  return avisos;
}
