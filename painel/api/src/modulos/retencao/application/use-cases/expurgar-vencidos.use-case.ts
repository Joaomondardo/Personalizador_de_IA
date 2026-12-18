import { Inject, Injectable, Logger } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import {
  CATEGORIAS_RETENCAO,
  LOTE_EXPURGO,
  MAX_LOTES_POR_VARREDURA,
  normalizarPrazos,
  TABELA_DA_CATEGORIA,
  type TabelaExpurgo,
} from '../../domain/prazos';
import { RETENCAO_REPOSITORIO, type RetencaoRepositorio } from '../ports/retencao-repositorio.port';

export interface ResultadoTabela {
  tabela: TabelaExpurgo;
  dias: number;
  apagadas: number;
  lotes: number;
  /** Bateu no teto de lotes: ainda há linhas vencidas, ficam para a próxima varredura. */
  restante: boolean;
  /** Nome do erro (nunca a mensagem, que pode trazer dado), quando a tabela falhou. */
  erro?: string;
}

/**
 * Uma varredura do expurgo por prazo: para cada tabela de registro, chama `expurgar_vencidos` em lotes até apagar menos que um lote
 * ou bater o teto de lotes. Falha numa tabela não impede as outras. Loga só contagens, nunca conteúdo.
 */
@Injectable()
export class ExpurgarVencidosUseCase {
  private readonly logger = new Logger('ExpurgoRetencao');

  constructor(@Inject(RETENCAO_REPOSITORIO) private readonly repositorio: RetencaoRepositorio) {}

  async executar(): Promise<ResultadoTabela[]> {
    // Escopo global: a função roda sem RLS, mas ler `settings` exige contexto definido.
    const ctx = ContextoAcesso.sistema('retencao');
    // Sem ler os prazos a varredura não roda: cair no padrão apagaria o que um prazo maior configurado mandava guardar.
    const prazos = normalizarPrazos(await this.repositorio.lerPrazos(ctx));
    const resultados: ResultadoTabela[] = [];
    for (const categoria of CATEGORIAS_RETENCAO) {
      resultados.push(await this.expurgarTabela(ctx, TABELA_DA_CATEGORIA[categoria], prazos[categoria]));
    }
    return resultados;
  }

  private async expurgarTabela(ctx: ContextoAcesso, tabela: TabelaExpurgo, dias: number): Promise<ResultadoTabela> {
    const r: ResultadoTabela = { tabela, dias, apagadas: 0, lotes: 0, restante: false };
    try {
      while (r.lotes < MAX_LOTES_POR_VARREDURA) {
        const n = await this.repositorio.expurgar(ctx, tabela, dias, LOTE_EXPURGO);
        r.lotes += 1;
        r.apagadas += n;
        if (n < LOTE_EXPURGO) break;
        if (r.lotes === MAX_LOTES_POR_VARREDURA) r.restante = true;
      }
    } catch (erro) {
      r.erro = erro instanceof Error ? erro.name : 'erro';
      this.logger.error(`Expurgo de ${tabela} falhou após ${r.apagadas} linha(s) (${r.erro}).`);
      return r;
    }
    if (r.apagadas > 0) {
      this.logger.log(`Expurgo de ${tabela}: ${r.apagadas} linha(s) com mais de ${dias} dia(s)${r.restante ? '; ainda há vencidas, seguem na próxima varredura' : ''}.`);
    }
    return r;
  }
}
